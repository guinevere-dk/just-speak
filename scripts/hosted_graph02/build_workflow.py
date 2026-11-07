"""Render a self-contained, manual-only two-VM workflow, without network or CI.

Only its generated YAML is registered on the default branch. Code/inputs remain
reviewable on the separate task branch. Uses immutable Git objects, not caches.
"""
import argparse
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import stat
import subprocess
import zipfile

from scripts.hosted_graph02.prepare import APP_SHA,RUNNER_SHA,TASK,manifest_check,secret_scan,source_allowed

ROOT=Path(__file__).resolve().parents[2]
CHECKOUT='11bd71901bbe5b1630ceea73d27597364c9af683'
UPLOAD='ea165f8d65b6e75b540449e92b4886f43607fa02'
DOWNLOAD='d3f86a106a0bac45b974a628896c90dbdf5c8093'
WORKFLOW_PATH='.github/workflows/release004-hosted-graph-02.yml'


def git(*args):return subprocess.check_output(['git',*args],cwd=ROOT)
def sha(b):return hashlib.sha256(b).hexdigest()
def canonical(o):return (json.dumps(o,ensure_ascii=True,sort_keys=True,indent=2)+'\n').encode()


def generate_inputs():
    # Prior reviewed selector, NOT prior blob hashes or newline transformations.
    old=git('show','e29c693cf9857f43766966e817d953dd4a545bde:coordination/reports/TASK-028-IMPLEMENTATION.md').decode()
    prior=json.loads(old.split('## Public input manifest',1)[1].split('```json',1)[1].split('```',1)[0])
    tree={}
    for row in git('ls-tree','-r',APP_SHA).decode().splitlines():
        meta,path=row.split('\t'); mode,kind,blob=meta.split();tree[path]=(mode,kind,blob)
    selected={x['path'] for x in prior['files'] if x['path'] in tree}
    # Include new literal relative dependencies of selected public source files.
    scanned=set(); blobs={}
    while selected-scanned:
        for name in sorted(selected-scanned):
            source_allowed(name)
            mode,kind,blob=tree[name]
            assert mode=='100644' and kind=='blob','UNSAFE_GIT_MODE'
            b=git('cat-file','blob',blob);secret_scan(b);blobs[name]=b;scanned.add(name)
            if name.endswith(('.ts','.tsx','.js','.cjs')):
                s=b.decode('utf-8')
                refs=re.findall(r'''(?:from\s*|require\s*\(\s*|import\s*\(\s*|import\s*)['"](\.[^'"\r\n]+)['"]''',s)
                for ref in refs:
                    parts=list(Path(name).parent.parts)
                    for piece in ref.split('/'):
                        if piece=='..':assert parts;parts.pop()
                        elif piece not in ('','.'):parts.append(piece)
                    base='/'.join(parts)
                    choices=[base]+[base+x for x in ('.ts','.tsx','.js','.json','/index.ts','/index.tsx','/index.js')]
                    found=[x for x in choices if x in tree]
                    assert found,'UNRESOLVED_LITERAL_IMPORT'
                    selected.add(found[0])
    files=[{'path':name,'bytes':len(blobs[name]),'sha256':sha(blobs[name]),'gitBlobSha1':tree[name][2]}
           for name in sorted(selected)]
    control=[]; controls={}
    for folder in ('scripts/aab88_public','scripts/hosted_graph','scripts/hosted_graph02'):
        for p in sorted((ROOT/folder).glob('*.py')):
            if p.name=='build_workflow.py':continue
            name=p.relative_to(ROOT).as_posix();b=p.read_bytes();secret_scan(b)
            control.append({'path':name,'bytes':len(b),'sha256':sha(b)});controls[name]=b
    probe=(ROOT/'scripts/hosted_graph02/probe.init.gradle').read_bytes()
    m={'schemaVersion':1,'task':TASK,'appSha':APP_SHA,'runnerSha':RUNNER_SHA,
       'guardImplementationSha':'dad67b414676d5de7efc9eda4f48e08c6995d514',
       'inspectorSha':'7eccf3ac5fd4b87c376062c680013f14806c4ac2',
       'files':files,'controlFiles':control,'probeSha256':sha(probe)}
    manifest_check(m)
    return m,controls,probe


def render():
    m,controls,probe=generate_inputs();manifest=canonical(m)
    toolkit=io.BytesIO()
    with zipfile.ZipFile(toolkit,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
        for name,b in sorted({**controls,'INPUTS.json':manifest,'probe.init.gradle':probe}.items()):
            i=zipfile.ZipInfo(name,(2026,11,7,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED;i.external_attr=(stat.S_IFREG|0o644)<<16
            z.writestr(i,b)
    packed=toolkit.getvalue();encoded=base64.b64encode(packed).decode()
    chunks=[encoded[n:n+14000] for n in range(0,len(encoded),14000)]
    # App source is never executed in this VM. Checkout credentials are not retained.
    text='''name: RELEASE-004-HOSTED-GRAPH-02 one public graph
on:
  workflow_dispatch:
    inputs:
      expected_commit:
        description: Exact reviewed workflow registration SHA
        required: true
        type: string
      authorization:
        description: HOSTED-GRAPH-02-ONE-SHOT
        required: true
        type: string
permissions: {}
concurrency:
  group: release004-hosted-graph-02-one-shot
  cancel-in-progress: false
jobs:
  prepare:
    if: >-
      github.repository == 'guinevere-dk/just-speak' &&
      github.ref == 'refs/heads/p1-ai-quality-spike' &&
      github.event.inputs.expected_commit == github.sha &&
      github.event.inputs.authorization == 'HOSTED-GRAPH-02-ONE-SHOT' &&
      github.run_number == 1 && github.run_attempt == 1
    runs-on: windows-2022
    timeout-minutes: 5
    permissions:
      contents: read
    outputs:
      artifact_id: ${{ steps.transfer.outputs.artifact-id }}
      bundle_sha: ${{ steps.package.outputs.bundle_sha }}
    steps:
      - name: Checkout fixed source only in preparation VM
        uses: actions/checkout@CHECKOUT_PIN
        with:
          ref: APP_PIN
          path: frozen
          fetch-depth: 1
          persist-credentials: false
          submodules: false
          lfs: false
'''.replace('CHECKOUT_PIN',CHECKOUT).replace('APP_PIN',APP_SHA)
    for n,chunk in enumerate(chunks):
        mode='WriteAllText' if n==0 else 'AppendAllText'
        text+=f'''      - name: Materialize pinned public controls part {n+1}
        shell: pwsh
        run: |
          [IO.File]::{mode}("$env:RUNNER_TEMP\\hg02-controls.b64", '{chunk}', [Text.Encoding]::ASCII)
'''
    text+=f'''      - name: Validate controls and package allowlisted public inputs
        id: package
        shell: pwsh
        run: |
          $ErrorActionPreference = 'Stop'
          $zip = "$env:RUNNER_TEMP\\hg02-controls.zip"
          [IO.File]::WriteAllBytes($zip, [Convert]::FromBase64String([IO.File]::ReadAllText("$env:RUNNER_TEMP\\hg02-controls.b64")))
          if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant() -ne '{sha(packed)}') {{ throw 'CONTROL_DIGEST' }}
          $toolkit = "$env:RUNNER_TEMP\\hg02-toolkit"
          Expand-Archive -LiteralPath $zip -DestinationPath $toolkit
          Set-Location -LiteralPath $toolkit
          $python = Get-ChildItem -Path "$env:RUNNER_TOOL_CACHE\\Python\\3.12.*\\x64\\python.exe" | Sort-Object FullName -Descending | Select-Object -First 1
          if (!$python) {{ throw 'HOSTED_PYTHON_MISSING' }}
          & $python.FullName -B -m scripts.hosted_graph02.prepare --checkout "$env:GITHUB_WORKSPACE\\frozen" --toolkit $toolkit --manifest-sha '{sha(manifest)}' --output "$env:RUNNER_TEMP\\public-inputs.zip"
          if ($LASTEXITCODE -ne 0) {{ throw 'PUBLIC_PREPARATION_FAILED' }}
      - name: Transfer only public bundle
        id: transfer
        uses: actions/upload-artifact@{UPLOAD}
        with:
          name: hosted-graph-02-public-inputs
          path: ${{{{ runner.temp }}}}/public-inputs.zip
          if-no-files-found: error
          retention-days: 1
          compression-level: 0
  diagnose:
    needs: prepare
    if: github.run_number == 1 && github.run_attempt == 1
    runs-on: windows-2022
    timeout-minutes: 15
    permissions: {{}}
    steps:
      - name: Receive exact public bundle on a separate fresh VM
        uses: actions/download-artifact@{DOWNLOAD}
        with:
          artifact-ids: ${{{{ needs.prepare.outputs.artifact_id }}}}
          path: ${{{{ runner.temp }}}}/hg02-received
          merge-multiple: true
      - name: Validate bundle and invoke the single diagnostic
        id: diagnostic
        shell: pwsh
        env:
          HG02_BUNDLE_SHA: ${{{{ needs.prepare.outputs.bundle_sha }}}}
        run: |
          $ErrorActionPreference = 'Stop'
          $python = Get-ChildItem -Path "$env:RUNNER_TOOL_CACHE\\Python\\3.12.*\\x64\\python.exe" | Sort-Object FullName -Descending | Select-Object -First 1
          if (!$python) {{ throw 'HOSTED_PYTHON_MISSING' }}
          $bootstrap = "$env:RUNNER_TEMP\\hg02-bootstrap.py"
'''
    boot=(ROOT/'scripts/hosted_graph02/bootstrap.py').read_text()
    boot+='''
if __name__ == '__main__':
    import os,sys,subprocess
    try:
        root=Path(os.environ['RUNNER_TEMP'])
        payload=root/'hg02-payload'
        extract_bundle(root/'hg02-received/public-inputs.zip',payload,os.environ['HG02_BUNDLE_SHA'],'MANIFEST_PIN')
        nodes=sorted((Path(os.environ['RUNNER_TOOL_CACHE'])/'node').glob('22.*/x64/node.exe'),key=lambda p:tuple(map(int,p.parent.parent.name.split('.'))))
        assert nodes,'HOSTED_NODE_MISSING'
        java=Path(os.environ['JAVA_HOME_17_X64'])
        sdk=Path(os.environ['ANDROID_HOME'])
        # No checkout or repository token exists in this VM. Child is separately allowlisted.
        code=subprocess.call([sys.executable,'-B','-m','scripts.hosted_graph02.execute',
             '--payload',str(payload),'--work-root',str(root/'hg02-work'),
             '--output',str(root/'hg02-public'),'--node',str(nodes[-1]),
             '--java-home',str(java),'--android-sdk',str(sdk)],cwd=payload/'control')
        raise SystemExit(code)
    except Exception:
        print('PUBLIC_BOOTSTRAP_FAILED')
        raise SystemExit(1)
'''.replace('MANIFEST_PIN',sha(manifest))
    b64=base64.b64encode(boot.encode()).decode()
    text+=f'''          [IO.File]::WriteAllBytes($bootstrap, [Convert]::FromBase64String('{b64}'))
          & $python.FullName -B $bootstrap
          exit $LASTEXITCODE
      - name: Publish only explicit sanitized evidence
        if: always()
        uses: actions/upload-artifact@{UPLOAD}
        with:
          name: hosted-graph-02-evidence
          path: |
            ${{{{ runner.temp }}}}/hg02-public/execution-receipt.json
            ${{{{ runner.temp }}}}/hg02-public/observed-artifacts.json
            ${{{{ runner.temp }}}}/hg02-public/verification-observations.json
            ${{{{ runner.temp }}}}/hg02-public/source-integrity.json
            ${{{{ runner.temp }}}}/hg02-public/runtime-graph.json
          if-no-files-found: warn
          retention-days: 1
          compression-level: 6
'''
    assert len(boot)<12000,'BOOTSTRAP_LIMIT'
    return text,manifest,{'workflowSha256':sha(text.encode()),'manifestSha256':sha(manifest),
        'toolkitSha256':sha(packed),'sourceFiles':len(m['files']),'sourceBytes':sum(f['bytes'] for f in m['files']),
        'probeSha256':sha(probe),'controls':len(controls),'toolkitBytes':len(packed)}


def main():
    p=argparse.ArgumentParser();p.add_argument('--out-dir',required=True);a=p.parse_args()
    target=Path(a.out_dir);target.mkdir(parents=True,exist_ok=True)
    workflow,manifest,receipt=render()
    (target/'release004-hosted-graph-02.yml').write_text(workflow,encoding='utf-8',newline='\n')
    (target/'INPUTS.json').write_bytes(manifest)
    (target/'generation.json').write_bytes(canonical(receipt))
    print(json.dumps(receipt,sort_keys=True))


if __name__=='__main__':main()
