"""Bound public-only transfer and manual two-VM workflow for RECOVERY-03.

This module creates no workflow registration, dispatch or build by itself.
The execution VM receives only a digest-bound archive; no checkout or repository
credential is transferred. The separate reviewed execute/isolation modules must
prove their OS/process boundary before starting Gradle.
"""
from __future__ import annotations
import argparse
import base64
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import zipfile

APP_SHA = '0e632c59d775e072936044d5dce247ae74fb8cc2'
RUNNER_SHA = 'b48b187cc959e177dea71d8363c3daacdee7bfad'
TASK = 'RELEASE-004-LAUNCH-RECOVERY-03'
AUTHORIZATION = 'RECOVERY-03-BUILD-SESSION-04-KNOWN-GOOD-COMPARISON'
WORKFLOW_PATH = '.github/workflows/release004-launch-recovery-03.yml'
STARTED_UTC = '2026-11-14T09:32:00Z'
EXPECTED_RUN_NUMBER = 6
SESSION_ID = 'RELEASE-004-LAUNCH-RECOVERY-03-BUILD-SESSION-04'
SESSION_AUTH_PATH = 'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-03-BUILD-COMPARE-AUTHORIZATION.json'
SESSION_AUTH_SHA = '82741619722a7a884236a0929b797f5abbebafd58e529702ec3b0144b4646621'
HISTORY_PATH = 'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-03-BUILD-RETRY-EVIDENCE/run-accounting.json'
HISTORY_SHA = '39f503c627860549b32519ad60ed9623f7da85c6a466e1ed71a97f2a2e6f3289'
SESSION_BINDING = {'id':SESSION_ID,'authorizationRecord':{'path':SESSION_AUTH_PATH,'sha256':SESSION_AUTH_SHA},
    'priorHistory':{'path':HISTORY_PATH,'sha256':HISTORY_SHA,'commit':'e6ab777a0c8f424b5cb7954fdc49932d05735a36',
                    'previousGradleStarts':3,'previousSessionGradleStarts':1,'previousEarlierSessionGradleStarts':2,
                    'previousStoragePeak':'UNPROVEN'},'newBudgetExplicitlyAuthorized':True}
CHECKOUT = '11bd71901bbe5b1630ceea73d27597364c9af683'
UPLOAD = 'ea165f8d65b6e75b540449e92b4886f43607fa02'
DOWNLOAD = 'd3f86a106a0bac45b974a628896c90dbdf5c8093'
MAX_BUNDLE = 64 * 1024**2
MAX_ARTIFACT = 200 * 1024**2
POLICY_PATH = 'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/verification-metadata-a3-candidate.xml'
REQUIRED_CONTROLS = {'scripts/launch_recovery03/workflow.py', 'scripts/launch_recovery03/unsigned.py',
                     'scripts/launch_recovery03/isolation.py', 'scripts/launch_recovery03/execute.py',
                     'scripts/launch_recovery03/verification.py','scripts/launch_recovery02/strict_policy.py',
                     SESSION_AUTH_PATH,HISTORY_PATH}


class WorkflowError(ValueError):
    pass


def require(ok, code):
    if not ok:
        raise WorkflowError(code)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def canonical(value):
    return (json.dumps(value, ensure_ascii=True, sort_keys=True, indent=2)+'\n').encode()


def unique(pairs):
    value = {}
    for key, item in pairs:
        require(key not in value, 'DUPLICATE_JSON_KEY')
        value[key] = item
    return value


def safe_path(name):
    require(isinstance(name, str) and 0 < len(name) < 240 and name.isascii(), 'PATH')
    p = PurePosixPath(name)
    require(not p.is_absolute() and str(p) == name and all(
        re.fullmatch(r'[A-Za-z0-9_.@+-]+', x) and x not in ('.', '..') and
        not x.endswith(('.', ' ')) and x.lower().split('.')[0] not in
        {'con','prn','aux','nul', *('com'+str(n) for n in range(1,10)),
         *('lpt'+str(n) for n in range(1,10))} for x in p.parts), 'PATH')
    return name


def secret_scan(raw):
    patterns = (rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
        rb'gh[pousr]_[A-Za-z0-9]{20,}', rb'github_pat_[A-Za-z0-9_]{20,}',
        rb'AKIA[0-9A-Z]{16}', rb'AIza[0-9A-Za-z_-]{30,}',
        rb'(?i)[A-Z]:[\\/]+Users[\\/]+')
    require(not any(re.search(pattern, raw) for pattern in patterns), 'PUBLIC_INPUT_SCAN')


def protected_path(name):
    parts = PurePosixPath(name).parts
    return (any(p.lower() in ('.git', 'node_modules', 'local.properties', '.npmrc') or
                p.lower().startswith('.env') for p in parts)
            or re.search(r'(?i)\.(?:p12|pfx|jks|keystore|db|sqlite|sqlite3|pem|key)$', name)
            or 'google-services.json' in name.lower())

def validate_session(value):
    require(isinstance(value,dict) and value==SESSION_BINDING and value.get('newBudgetExplicitlyAuthorized') is True,
            'EXPLICIT_SESSION_AUTHORIZATION_REQUIRED')
    return value

def validate_carryover(value,*,execution_session=None):
    require(isinstance(value,dict) and set(value)=={'priorStoredBytes','priorGradleStarts','historyComplete','previousRuns'},'CARRYOVER_SCHEMA')
    require(value['historyComplete'] is True and isinstance(value['previousRuns'],list),'PRIOR_RUN_HISTORY_UNPROVEN')
    if execution_session is None:
        require(len(value['previousRuns'])>=EXPECTED_RUN_NUMBER-1,'PRIOR_RUN_HISTORY_MISSING')
    else:
        validate_session(execution_session)
    require(type(value['priorStoredBytes']) is int and type(value['priorGradleStarts']) is int
            and 0<=value['priorStoredBytes']<10*1024**3 and 0<=value['priorGradleStarts']<=2,'CARRYOVER_RANGE')
    ids=set();stored=0;starts=0
    for row in value['previousRuns']:
        require(isinstance(row,dict) and set(row)=={'runId','observedStorageHighWaterBytes','conservativeStorageUpperBoundBytes',
                    'measurementComplete','receiptSha256','gradleStarts'},'PRIOR_RUN_EVIDENCE_SCHEMA')
        require(isinstance(row['runId'],str) and re.fullmatch('[0-9]{1,20}',row['runId']) and row['runId'] not in ids,'PRIOR_RUN_ID')
        ids.add(row['runId'])
        require(isinstance(row['receiptSha256'],str) and re.fullmatch('[a-f0-9]{64}',row['receiptSha256']),'PRIOR_RUN_RECEIPT_PIN')
        require(row['measurementComplete'] is True,'PRIOR_STORAGE_UPPER_BOUND_UNPROVEN')
        observed=row['observedStorageHighWaterBytes'];bound=row['conservativeStorageUpperBoundBytes']
        require(type(observed) is int and type(bound) is int and 0<=observed<=bound<10*1024**3
                and type(row['gradleStarts']) is int and 0<=row['gradleStarts']<=2,'PRIOR_RUN_COUNTER')
        stored+=bound;starts+=row['gradleStarts']
    require(stored==value['priorStoredBytes'] and starts==value['priorGradleStarts'],'PRIOR_RUN_COUNTER_SUM')
    return value


def manifest_check(value):
    require(isinstance(value, dict) and set(value) == {
        'schemaVersion','task','appSha','runnerSha','implementationSha','startedUtc',
        'files','controlFiles','executionPolicy','carryover','executionSession'}, 'MANIFEST_SCHEMA')
    session=validate_session(value['executionSession'])
    carryover=validate_carryover(value['carryover'],execution_session=session)
    require(carryover['priorGradleStarts']+2<=2,'GRADLE_BUDGET_REQUIRES_NEW_APPROVAL')
    require(type(value['schemaVersion']) is int and value['schemaVersion'] == 1 and
            value['task'] == TASK and value['appSha'] == APP_SHA and
            value['runnerSha'] == RUNNER_SHA and value['startedUtc'] == STARTED_UTC and
            isinstance(value['implementationSha'], str) and
            re.fullmatch('[a-f0-9]{40}', value['implementationSha']), 'BINDING')
    policy = {'workflowPath':WORKFLOW_PATH,'authorization':AUTHORIZATION,
        'branch':'p1-ai-quality-spike','runNumber':EXPECTED_RUN_NUMBER,'runAttempt':1,
        'gradleStartsMaximum':2,'gradleSecondsMaximum':1200,'activitySecondsMaximum':3600,'reportReserveSeconds':300,
        'receiveBytesMaximum':8*1024**3,'storageBytesMaximum':10*1024**3,
        'entryFreeBytesMinimum':12*1024**3,'runtimeFreeBytesMinimum':8*1024**3+128*1024**2,
        'prepareMinutes':5,'executeMinutes':50,'artifactBytesMaximum':MAX_ARTIFACT,
        'costMaximum':0,'signingAllowed':False}
    require(value['executionPolicy'] == policy and all(type(value['executionPolicy'][k]) is type(v)
            for k,v in policy.items()), 'EXECUTION_POLICY')
    seen = set()
    for kind in ('files','controlFiles'):
        rows = value[kind]
        require(isinstance(rows,list) and 0 < len(rows) <= (700 if kind == 'files' else 32), 'FILE_LIMIT')
        for row in rows:
            require(isinstance(row,dict) and set(row)=={'path','bytes','sha256','gitBlobSha1'}, 'ENTRY')
            name = safe_path(row['path'])
            require(not protected_path(name), 'PROTECTED_PATH')
            if kind == 'files':
                require(not name.startswith(('coordination/','docs/','tests/','artifacts/')),
                        'SOURCE_PATH')
            else:
                require(bool(re.fullmatch(r'scripts/launch_recovery03/[A-Za-z0-9_]+\.py',name))
                        or name in (POLICY_PATH,'scripts/launch_recovery02/strict_policy.py',SESSION_AUTH_PATH,HISTORY_PATH), 'CONTROL_PATH')
            require((kind,name.lower()) not in seen, 'DUPLICATE_FILE')
            seen.add((kind,name.lower()))
            require(type(row['bytes']) is int and 0 <= row['bytes'] <= 8*1024**2 and
                    isinstance(row['sha256'],str) and re.fullmatch('[a-f0-9]{64}',row['sha256']) and
                    isinstance(row['gitBlobSha1'],str) and re.fullmatch('[a-f0-9]{40}',row['gitBlobSha1']), 'ENTRY')
    require(REQUIRED_CONTROLS <= {r['path'] for r in value['controlFiles']}, 'CONTROL_IMPORTS')
    control_pins={r['path']:r['sha256'] for r in value['controlFiles']}
    require(control_pins.get(SESSION_AUTH_PATH)==SESSION_AUTH_SHA and control_pins.get(HISTORY_PATH)==HISTORY_SHA,
            'SESSION_DOCUMENT_BINDING')
    require(sum(r['bytes'] for k in ('files','controlFiles') for r in value[k]) < MAX_BUNDLE,
            'TOTAL_LIMIT')
    return value


def _git(repo, *args):
    return subprocess.check_output(['git','-C',str(repo),*args])


def _tree(repo, sha):
    result = {}
    for line in _git(repo,'ls-tree','-rz',sha).split(b'\0'):
        if not line:
            continue
        metadata, name = line.split(b'\t',1)
        mode, kind, blob = metadata.decode().split()
        result[name.decode('utf-8')] = (mode,kind,blob)
    return result


def _blobs(repo, names):
    ids = list(dict.fromkeys(names))
    process = subprocess.run(['git','-C',str(repo),'cat-file','--batch'],
        input=('\n'.join(ids)+'\n').encode(),stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
    result = {}; offset = 0; raw = process.stdout
    for expected in ids:
        end = raw.index(b'\n',offset)
        actual,kind,size = raw[offset:end].decode().split(); size=int(size);offset=end+1
        require(actual==expected and kind=='blob' and 0<=size<=8*1024**2,'GIT_BLOB')
        body=raw[offset:offset+size];offset+=size
        require(len(body)==size and raw[offset:offset+1]==b'\n','GIT_BLOB')
        offset+=1;result[expected]=body
    require(offset==len(raw),'GIT_TRAILING_BYTES')
    return result


def manifest_from_git(repo, implementation_sha, control_paths, *, carryover=None):
    """Read selected immutable Git blobs only; never execute app/npm/Gradle."""
    from scripts.launch_recovery03.unsigned import source_allowed
    validate_carryover(carryover,execution_session=SESSION_BINDING)
    require(isinstance(implementation_sha,str) and re.fullmatch('[a-f0-9]{40}',implementation_sha),'IMPLEMENTATION_SHA')
    trees = {'files':_tree(repo,APP_SHA),'controlFiles':_tree(repo,implementation_sha)}
    chosen = {'files':sorted(n for n in trees['files'] if source_allowed(n)),
              'controlFiles':sorted(control_paths)}
    rows = {}
    for kind in chosen:
        require(len(chosen[kind])==len(set(chosen[kind])),'DUPLICATE_FILE')
        for name in chosen[kind]:
            require(name in trees[kind] and trees[kind][name][:2]==('100644','blob'),'GIT_FILE_MODE')
        bodies=_blobs(repo,[trees[kind][n][2] for n in chosen[kind]])
        rows[kind]=[]
        for name in chosen[kind]:
            blob=trees[kind][name][2];raw=bodies[blob];secret_scan(raw)
            rows[kind].append({'path':name,'bytes':len(raw),'sha256':digest(raw),'gitBlobSha1':blob})
    value={'schemaVersion':1,'task':TASK,'appSha':APP_SHA,'runnerSha':RUNNER_SHA,
        'implementationSha':implementation_sha,'startedUtc':STARTED_UTC,'carryover':carryover,
        'executionSession':json.loads(json.dumps(SESSION_BINDING)),**rows,
        'executionPolicy':{'workflowPath':WORKFLOW_PATH,'authorization':AUTHORIZATION,
        'branch':'p1-ai-quality-spike','runNumber':EXPECTED_RUN_NUMBER,'runAttempt':1,
        'gradleStartsMaximum':2,'gradleSecondsMaximum':1200,'activitySecondsMaximum':3600,'reportReserveSeconds':300,
        'receiveBytesMaximum':8*1024**3,'storageBytesMaximum':10*1024**3,
        'entryFreeBytesMinimum':12*1024**3,'runtimeFreeBytesMinimum':8*1024**3+128*1024**2,
        'prepareMinutes':5,'executeMinutes':50,'artifactBytesMaximum':MAX_ARTIFACT,
        'costMaximum':0,'signingAllowed':False}}
    return manifest_check(value)


def make_bundle(source_repo, control_repo, manifest_raw, expected_sha, output):
    require(digest(manifest_raw)==expected_sha,'MANIFEST_DIGEST')
    m=manifest_check(json.loads(manifest_raw,object_pairs_hook=unique))
    entries={'INPUTS.json':manifest_raw}
    for kind,repo,ref,prefix in [('files',source_repo,APP_SHA,'source/'),
            ('controlFiles',control_repo,m['implementationSha'],'control/')]:
        require(_git(repo,'rev-parse','HEAD').decode().strip()==ref,'CHECKOUT_HEAD')
        tree=_tree(repo,ref)
        for row in m[kind]:
            require(tree.get(row['path'])==('100644','blob',row['gitBlobSha1']),'SOURCE_GIT_BINDING')
        blobs=_blobs(repo,[row['gitBlobSha1'] for row in m[kind]])
        for row in m[kind]:
            raw=blobs[row['gitBlobSha1']];secret_scan(raw)
            require(len(raw)==row['bytes'] and digest(raw)==row['sha256'],'FILE_DIGEST')
            entries[prefix+row['path']]=raw
    output=Path(output);require(not output.exists(),'OUTPUT_EXISTS')
    with zipfile.ZipFile(output,'x',zipfile.ZIP_DEFLATED,compresslevel=6) as archive:
        for name,raw in sorted(entries.items()):
            info=zipfile.ZipInfo(name,(2026,11,14,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED
            info.external_attr=(stat.S_IFREG|0o644)<<16;archive.writestr(info,raw)
    require(output.stat().st_size<=MAX_BUNDLE,'BUNDLE_SIZE')
    return {'bundleSha256':digest(output.read_bytes()),'manifestSha256':expected_sha,
            'sourceFiles':len(m['files']),'controlFiles':len(m['controlFiles']),
            'bundleBytes':output.stat().st_size,'protectedInputsTransferred':0}


def extract_bundle(archive, destination, bundle_sha, manifest_sha):
    """Standalone digest-first ZIP verifier, copied into trusted workflow bootstrap."""
    archive=Path(archive);destination=Path(destination);info=archive.lstat()
    require(stat.S_ISREG(info.st_mode) and info.st_nlink==1 and
            not getattr(info,'st_file_attributes',0)&0x400 and info.st_size<=MAX_BUNDLE,'ARCHIVE_FILE')
    raw=archive.read_bytes();require(digest(raw)==bundle_sha,'BUNDLE_DIGEST')
    require(not destination.exists(),'DESTINATION_EXISTS')
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        rows=z.infolist()
        require(4<len(rows)<=733 and len({r.filename.lower() for r in rows})==len(rows),'ZIP_LIST')
        require(sum(r.file_size for r in rows)<=MAX_BUNDLE,'ZIP_SIZE')
        for row in rows:
            safe_path(row.filename)
            require(not row.is_dir() and row.external_attr>>16==(stat.S_IFREG|0o644)
                    and not row.flag_bits&1 and row.file_size<=8*1024**2 and
                    row.compress_type in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED),'ZIP_MODE')
        manifest=z.read('INPUTS.json');require(digest(manifest)==manifest_sha,'MANIFEST_DIGEST')
        m=manifest_check(json.loads(manifest,object_pairs_hook=unique))
        expected={'INPUTS.json':(len(manifest),manifest_sha,None)}
        for kind,prefix in [('files','source/'),('controlFiles','control/')]:
            for row in m[kind]:
                expected[prefix+row['path']]=(row['bytes'],row['sha256'],row['gitBlobSha1'])
        require(set(expected)==set(z.namelist()),'UNLISTED_INPUT')
        checked={}
        for name,(size,pin,blob) in expected.items():
            body=z.read(name);secret_scan(body)
            require(len(body)==size and digest(body)==pin,'FILE_DIGEST')
            if blob is not None:
                require(hashlib.sha1(b'blob '+str(len(body)).encode()+b'\0'+body).hexdigest()==blob,'GIT_BLOB')
            checked[name]=body
    destination.mkdir()
    for name,body in checked.items():
        path=destination/name;path.parent.mkdir(parents=True,exist_ok=True)
        with path.open('xb') as stream:stream.write(body)
    return m


def host_received_bytes():
    """Charge physical NIC absolute counters since boot, including setup traffic."""
    interfaces=[p for p in Path('/sys/class/net').iterdir() if (p/'device').exists()]
    require(bool(interfaces),'PHYSICAL_NIC_UNAVAILABLE')
    amounts=[int((p/'statistics/rx_bytes').read_text()) for p in interfaces]
    require(all(n>=0 for n in amounts),'NETWORK_COUNTER')
    return sum(amounts)


def _bootstrap(manifest_sha):
    import inspect
    names=(WorkflowError,require,digest,unique,safe_path,secret_scan,protected_path,validate_session,validate_carryover,manifest_check,extract_bundle)
    header='import datetime as dt,hashlib,io,json,os,re,stat,subprocess,sys,zipfile\nfrom pathlib import Path,PurePosixPath\n'
    for name in ('APP_SHA','RUNNER_SHA','TASK','AUTHORIZATION','WORKFLOW_PATH','STARTED_UTC','EXPECTED_RUN_NUMBER','SESSION_ID','SESSION_AUTH_PATH','SESSION_AUTH_SHA','HISTORY_PATH','HISTORY_SHA','SESSION_BINDING','MAX_BUNDLE','MAX_ARTIFACT','POLICY_PATH','REQUIRED_CONTROLS'):
        value=globals()[name]
        expression='set('+repr(tuple(sorted(value)))+')' if isinstance(value,set) else repr(value)
        header+=name+'='+expression+'\n'
    text=header+'\n'.join(inspect.getsource(value) for value in names)
    text+='''
if __name__ == '__main__':
    try:
        root=Path(os.environ['RUNNER_TEMP'])
        payload=root/'lr03-payload'
        bound_manifest=extract_bundle(root/'lr03-received/public-inputs.zip',payload,
            os.environ['LR03_BUNDLE_SHA'],'MANIFEST_DIGEST_PIN')
        prior=int(os.environ['LR03_PRIOR_RX'])
        require(0<=prior<8*1024**3,'RECEIVE_BUDGET')
        tool=Path(os.environ['RUNNER_TOOL_CACHE'])
        nodes=sorted((tool/'node').glob('22.*/x64'),key=lambda p:tuple(map(int,p.parent.name.split('.'))))
        require(bool(nodes),'NODE22_MISSING')
        safe_env={'PATH':'/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
                  'LANG':'C.UTF-8','HOME':str(root/'lr03-controller-home')}
        for name,expected in [('GITHUB_ACTIONS','true'),('RUNNER_ENVIRONMENT','github-hosted'),('RUNNER_OS','Linux')]:
            require(os.environ.get(name)==expected,'HOSTED_IDENTITY')
            safe_env[name]=expected
        Path(safe_env['HOME']).mkdir()
        output=root/'lr03-unpublished'
        deadline=dt.datetime.fromisoformat(STARTED_UTC.replace('Z','+00:00'))+dt.timedelta(seconds=3600-300)
        remaining=int((deadline-dt.datetime.now(dt.timezone.utc)).total_seconds())
        require(remaining>120,'SESSION_TIME_REMAINING')
        result=subprocess.run(['sudo','-n','/usr/bin/env','-i',
            *[key+'='+value for key,value in sorted(safe_env.items())],
            sys.executable,'-B','-m','scripts.launch_recovery03.execute',
            '--payload',str(payload),'--output',str(output),
            '--jdk17',os.environ['JAVA_HOME_17_X64'],'--jdk21',os.environ['JAVA_HOME_21_X64'],
            '--node-root',str(nodes[-1]),'--android-sdk',os.environ['ANDROID_HOME'],
            '--started-utc',STARTED_UTC,'--prior-rx-bytes',str(prior),
            '--prior-stored-bytes',str(bound_manifest['carryover']['priorStoredBytes']),
            '--prior-gradle-starts',str(bound_manifest['carryover']['priorGradleStarts']),
            '--prior-storage-complete','true'],
            cwd=payload/'control',env=safe_env,stdin=subprocess.DEVNULL,
            stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=min(3000,remaining),check=False)
        expected={'execution-receipt.json','source-integrity.json','dependency-verification.json',
                  'aab-verification.json','candidate.aab'}
        if output.exists():
            names={p.name for p in output.iterdir()}
            require(names<=expected and 'execution-receipt.json' in names,'PUBLICATION_LIST')
            total=0;checked={}
            for p in output.iterdir():
                info=p.lstat()
                require(stat.S_ISREG(info.st_mode) and info.st_nlink==1,'PUBLICATION_FILE')
                total+=info.st_size
                require(info.st_size<=MAX_ARTIFACT,'PUBLICATION_SIZE')
                body=p.read_bytes()
                if p.suffix=='.json':
                    secret_scan(body)
                    require(isinstance(json.loads(body,object_pairs_hook=unique),dict),'PUBLICATION_JSON')
                checked[p.name]=body
            require(total<=MAX_ARTIFACT,'PUBLICATION_SIZE')
            if 'candidate.aab' in checked:
                require('aab-verification.json' in checked,'AAB_PROOF_MISSING')
                aab=json.loads(checked['aab-verification.json'],object_pairs_hook=unique)
                require(aab.get('status')=='UNSIGNED_AAB_CANDIDATE' and
                        aab.get('sha256')==digest(checked['candidate.aab']) and
                        aab.get('package')=='com.justspeak.app' and
                        type(aab.get('versionCode')) is int and aab['versionCode']==88 and
                        aab.get('signed') is False,'AAB_PROOF_INVALID')
        else:raise WorkflowError('RECEIPT_MISSING')
        published=root/'lr03-published'
        require(not published.exists(),'PUBLICATION_EXISTS')
        published.mkdir()
        for name,body in checked.items():
            with (published/name).open('xb') as stream:stream.write(body)
        print(json.dumps({'status':'CONTROLLER_FINISHED','exitCode':result.returncode,
                          'publishedFiles':sorted(names)},sort_keys=True))
        raise SystemExit(result.returncode)
    except Exception:
        print('RECOVERY03_BOOTSTRAP_STOP')
        raise SystemExit(1)
'''.replace('MANIFEST_DIGEST_PIN',manifest_sha)
    return text


def render(manifest):
    m=manifest_check(manifest);raw=canonical(m);pin=digest(raw)
    manifest_b64=base64.b64encode(raw).decode();bootstrap_b64=base64.b64encode(_bootstrap(pin).encode()).decode()
    text=f'''name: RELEASE-004-LAUNCH-RECOVERY-03 unsigned candidate
on:
  workflow_dispatch:
    inputs:
      expected_commit:
        description: Exact reviewed workflow registration SHA
        required: true
        type: string
      expected_manifest_sha:
        description: Exact reviewed public manifest SHA256
        required: true
        type: string
      authorization:
        description: {AUTHORIZATION}
        required: true
        type: string
      prior_local_rx_bytes:
        description: Conservatively measured task-local receive bytes before dispatch
        required: true
        type: string
permissions: {{}}
concurrency:
  group: release004-launch-recovery03-one-shot
  cancel-in-progress: false
jobs:
  prepare:
    if: >-
      github.repository == 'guinevere-dk/just-speak' &&
      github.ref == 'refs/heads/p1-ai-quality-spike' &&
      github.event.inputs.expected_commit == github.sha &&
      github.workflow_ref == format('guinevere-dk/just-speak/{WORKFLOW_PATH}@{{0}}', github.ref) &&
      github.event.inputs.expected_manifest_sha == '{pin}' &&
      github.event.inputs.authorization == '{AUTHORIZATION}' &&
      github.run_number == {EXPECTED_RUN_NUMBER} && github.run_attempt == 1
    runs-on: ubuntu-24.04
    timeout-minutes: 5
    permissions:
      contents: read
    outputs:
      artifact_id: ${{{{ steps.transfer.outputs.artifact-id }}}}
      bundle_sha: ${{{{ steps.package.outputs.bundle_sha }}}}
      received_bytes: ${{{{ steps.package.outputs.received_bytes }}}}
    steps:
      - name: Checkout fixed reviewed controls on preparation VM only
        uses: actions/checkout@{CHECKOUT}
        with:
          ref: {m['implementationSha']}
          path: controls
          fetch-depth: 1
          persist-credentials: false
          submodules: false
          lfs: false
      - name: Checkout frozen app on preparation VM only
        uses: actions/checkout@{CHECKOUT}
        with:
          ref: {APP_SHA}
          path: frozen
          fetch-depth: 1
          persist-credentials: false
          submodules: false
          lfs: false
'''
    for index,offset in enumerate(range(0,len(manifest_b64),14000)):
        mode='>' if index==0 else '>>'
        text+=f'''      - name: Materialize exact manifest part {index+1}
        shell: bash
        run: |
          printf '%s' '{manifest_b64[offset:offset+14000]}' {mode} "$RUNNER_TEMP/lr03-manifest.b64"
'''
    text+=f'''      - name: Package only reviewed public Git blobs
        id: package
        shell: bash
        env:
          LR03_LOCAL_RX: ${{{{ github.event.inputs.prior_local_rx_bytes }}}}
        run: |
          set -euo pipefail
          base64 --decode "$RUNNER_TEMP/lr03-manifest.b64" > "$RUNNER_TEMP/lr03-manifest.json"
          cd "$GITHUB_WORKSPACE/controls"
          python3 -B -m scripts.launch_recovery03.workflow prepare --source "$GITHUB_WORKSPACE/frozen" --control "$GITHUB_WORKSPACE/controls" --manifest "$RUNNER_TEMP/lr03-manifest.json" --manifest-sha '{pin}' --output "$RUNNER_TEMP/public-inputs.zip" --prior-local-rx "$LR03_LOCAL_RX"
      - name: Transfer only public bundle
        id: transfer
        uses: actions/upload-artifact@{UPLOAD}
        with:
          name: recovery03-public-inputs
          path: ${{{{ runner.temp }}}}/public-inputs.zip
          if-no-files-found: error
          retention-days: 1
          compression-level: 0
  execute:
    needs: prepare
    if: >-
      github.run_number == {EXPECTED_RUN_NUMBER} && github.run_attempt == 1 &&
      github.event.inputs.expected_commit == github.sha &&
      github.event.inputs.expected_manifest_sha == '{pin}' &&
      github.event.inputs.authorization == '{AUTHORIZATION}'
    runs-on: ubuntu-22.04
    timeout-minutes: 50
    permissions: {{}}
    steps:
      - name: Receive public bundle on new execution VM
        uses: actions/download-artifact@{DOWNLOAD}
        with:
          artifact-ids: ${{{{ needs.prepare.outputs.artifact_id }}}}
          path: ${{{{ runner.temp }}}}/lr03-received
          merge-multiple: true
'''
    for index,offset in enumerate(range(0,len(bootstrap_b64),14000)):
        mode='>' if index==0 else '>>'
        text+=f'''      - name: Materialize pinned bootstrap part {index+1}
        shell: bash
        run: |
          printf '%s' '{bootstrap_b64[offset:offset+14000]}' {mode} "$RUNNER_TEMP/lr03-bootstrap.b64"
'''
    text+=f'''      - name: Prove isolation before any Gradle execution
        id: execution
        shell: bash
        env:
          LR03_BUNDLE_SHA: ${{{{ needs.prepare.outputs.bundle_sha }}}}
          LR03_PRIOR_RX: ${{{{ needs.prepare.outputs.received_bytes }}}}
        run: |
          set -euo pipefail
          base64 --decode "$RUNNER_TEMP/lr03-bootstrap.b64" > "$RUNNER_TEMP/lr03-bootstrap.py"
          python3 -B "$RUNNER_TEMP/lr03-bootstrap.py"
      - name: Publish explicit sanitized evidence and verified unsigned candidate
        if: always()
        uses: actions/upload-artifact@{UPLOAD}
        with:
          name: recovery03-result
          path: |
            ${{{{ runner.temp }}}}/lr03-published/execution-receipt.json
            ${{{{ runner.temp }}}}/lr03-published/source-integrity.json
            ${{{{ runner.temp }}}}/lr03-published/dependency-verification.json
            ${{{{ runner.temp }}}}/lr03-published/aab-verification.json
            ${{{{ runner.temp }}}}/lr03-published/candidate.aab
          if-no-files-found: warn
          retention-days: 1
          compression-level: 0
'''
    require(len(bootstrap_b64)<64000,'BOOTSTRAP_LIMIT')
    return text,raw,{'workflowSha256':digest(text.encode()),'manifestSha256':pin,
        'bootstrapSha256':digest(_bootstrap(pin).encode()),'workflowPath':WORKFLOW_PATH,
        'sourceFiles':len(m['files']),'controlFiles':len(m['controlFiles']),
        'implementationSha':m['implementationSha'],'dispatchPerformed':False}


def main():
    parser=argparse.ArgumentParser();sub=parser.add_subparsers(dest='mode',required=True)
    p=sub.add_parser('prepare')
    for name in ('source','control','manifest','manifest-sha','output','prior-local-rx'):
        p.add_argument('--'+name,required=True)
    args=parser.parse_args()
    try:
        require(re.fullmatch('[0-9]{1,12}',args.prior_local_rx) is not None,'LOCAL_RX')
        local=int(args.prior_local_rx);require(local<8*1024**3,'RECEIVE_BUDGET')
        result=make_bundle(Path(args.source),Path(args.control),Path(args.manifest).read_bytes(),
                           args.manifest_sha,Path(args.output))
        received=local+host_received_bytes()+16*1024**2
        require(received<8*1024**3,'RECEIVE_BUDGET')
        with open(os.environ['GITHUB_OUTPUT'],'a',encoding='utf-8') as f:
            f.write('bundle_sha='+result['bundleSha256']+'\nreceived_bytes='+str(received)+'\n')
        print(json.dumps({**result,'chargedReceiveBytes':received,
            'tailReceiveReserveBytes':16*1024**2},sort_keys=True))
        return 0
    except Exception:
        print('RECOVERY03_PREPARATION_STOP')
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
