"""Prepare exact public blobs on the credentialed VM, without executing source.

The execution VM receives this bundle only, never a checkout or Git database.
Local use is limited to tests/manifest generation; main() is the CI entry point.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import subprocess
import zipfile

APP_SHA = '0e632c59d775e072936044d5dce247ae74fb8cc2'
RUNNER_SHA = 'b48b187cc959e177dea71d8363c3daacdee7bfad'
TASK = 'RELEASE-004-HOSTED-GRAPH-02'
LIMIT = 64 * 1024 * 1024
PATTERNS = (
    rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
    rb'gh[pousr]_[A-Za-z0-9]{20,}', rb'github_pat_[A-Za-z0-9_]{20,}',
    rb'AKIA[0-9A-Z]{16}', rb'AIza[0-9A-Za-z_-]{30,}',
    rb'(?i)[A-Z]:[\\/]+Users[\\/]+',
)


class PreparationError(ValueError):
    pass


def demand(ok, code):
    if not ok:
        raise PreparationError(code)


def safe_path(name):
    demand(isinstance(name, str) and len(name) < 240 and name.isascii(), 'PATH')
    p = PurePosixPath(name)
    demand(not p.is_absolute() and str(p) == name and
           all(part not in ('', '.', '..') and re.fullmatch(r'[A-Za-z0-9_.@+-]+', part)
               for part in p.parts), 'PATH')
    demand(not any(part.lower().split('.')[0] in
                   {'con', 'prn', 'aux', 'nul', *('com'+str(n) for n in range(1,10)),
                    *('lpt'+str(n) for n in range(1,10))} for part in p.parts), 'PATH')
    return name


def secret_scan(raw):
    demand(not any(re.search(pattern, raw) for pattern in PATTERNS), 'PUBLIC_INPUT_SCAN')


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def source_allowed(name):
    safe_path(name)
    parts = PurePosixPath(name).parts
    demand(not any(x.lower() in ('.git', '.env', '.npmrc', 'node_modules', 'artifacts',
                                  'coordination', 'docs', 'tests', 'local.properties')
                   for x in parts), 'SOURCE_PATH')
    demand(not any(x.lower().startswith(('.env', '.npmrc')) for x in parts), 'SOURCE_PATH')
    demand(not re.search(r'(?i)\.(?:p12|pfx|jks|keystore|db|sqlite|sqlite3|wav|mp3|m4a|pem|key)$', name), 'SOURCE_PATH')
    demand('google-services.json' not in name.lower(), 'SOURCE_PATH')
    # Public password-reset UI source is not a password file. Non-code password
    # material remains excluded; the exact immutable manifest is authoritative.
    demand('password' not in name.lower() or name.startswith('src/') and name.endswith(('.ts','.tsx')), 'SOURCE_PATH')
    allowed = name in {'index.ts','App.tsx','AppMain.tsx','app.json','package.json',
                      'package-lock.json','tsconfig.json','scripts/firebaseAndroidClientConfig.cjs'}
    allowed |= name.startswith(('src/', 'assets/', 'android/'))
    demand(allowed and (not name.startswith('src/server/') or name == 'src/server/accounts/contracts.ts'), 'SOURCE_PATH')


def manifest_check(m):
    demand(m.get('schemaVersion') == 1 and m.get('task') == TASK and
           m.get('appSha') == APP_SHA and m.get('runnerSha') == RUNNER_SHA, 'BINDING')
    demand(0 < len(m['files']) <= 500 and 0 < len(m['controlFiles']) <= 32, 'FILE_LIMIT')
    seen = set()
    for kind in ('files','controlFiles'):
        for f in m[kind]:
            name=safe_path(f['path'])
            if kind == 'files': source_allowed(name)
            else: demand(name.startswith('scripts/') and name.endswith('.py'), 'CONTROL_PATH')
            demand((kind, name.lower()) not in seen, 'DUPLICATE')
            seen.add((kind, name.lower()))
            demand(type(f['bytes']) is int and 0 <= f['bytes'] <= 8*1024*1024 and
                   re.fullmatch('[a-f0-9]{64}', f['sha256']) is not None, 'ENTRY')
    demand(sum(x['bytes'] for k in ('files','controlFiles') for x in m[k]) < LIMIT, 'TOTAL_LIMIT')
    demand(re.fullmatch('[a-f0-9]{64}', m['probeSha256']) is not None, 'PROBE_BINDING')


def make_bundle(checkout, toolkit, manifest_raw, expected_manifest_hash, output):
    demand(digest(manifest_raw) == expected_manifest_hash, 'MANIFEST_HASH')
    m=json.loads(manifest_raw)
    manifest_check(m)
    head=subprocess.check_output(['git','-C',str(checkout),'rev-parse','HEAD']).decode().strip()
    demand(head == APP_SHA, 'SOURCE_SHA')
    entries={'INPUTS.json':manifest_raw}
    for f in m['files']:
        path=f['path']
        tree=subprocess.check_output(['git','-C',str(checkout),'ls-tree',APP_SHA,'--',path]).decode().strip()
        demand(tree.split('\t')[0] == '100644 blob '+f['gitBlobSha1'], 'GIT_MODE_OR_BLOB')
        raw=subprocess.check_output(['git','-C',str(checkout),'cat-file','blob',f['gitBlobSha1']])
        demand(len(raw)==f['bytes'] and digest(raw)==f['sha256'], 'SOURCE_BYTES')
        secret_scan(raw)
        entries['source/'+path]=raw
    for f in m['controlFiles']:
        p=toolkit/f['path']
        demand(p.is_file() and not p.is_symlink(), 'CONTROL_FILE')
        raw=p.read_bytes()
        demand(len(raw)==f['bytes'] and digest(raw)==f['sha256'], 'CONTROL_BYTES')
        secret_scan(raw)
        entries['control/'+f['path']]=raw
    probe=(toolkit/'probe.init.gradle').read_bytes()
    demand(digest(probe)==m['probeSha256'], 'PROBE_BYTES')
    secret_scan(probe)
    entries['probe.init.gradle']=probe
    demand(not output.exists(), 'OUTPUT_EXISTS')
    with zipfile.ZipFile(output,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=6) as z:
        for name,raw in sorted(entries.items()):
            i=zipfile.ZipInfo(name, (2026,11,7,0,0,0)); i.compress_type=zipfile.ZIP_DEFLATED
            i.external_attr=(stat.S_IFREG|0o644)<<16
            z.writestr(i,raw)
    demand(output.stat().st_size < LIMIT, 'BUNDLE_LIMIT')
    return {'sourceSha':APP_SHA,'manifestSha256':digest(manifest_raw),
            'bundleSha256':digest(output.read_bytes()),'sourceFiles':len(m['files']),
            'bundleFiles':len(entries),'sourceBytes':sum(x['bytes'] for x in m['files']),
            'bundleBytes':output.stat().st_size,'protectedInputsTransferred':0}


def main():
    a=argparse.ArgumentParser(); a.add_argument('--checkout',required=True);a.add_argument('--toolkit',required=True)
    a.add_argument('--manifest-sha',required=True);a.add_argument('--output',required=True)
    v=a.parse_args()
    try:
        toolkit=Path(v.toolkit)
        result=make_bundle(Path(v.checkout),toolkit,(toolkit/'INPUTS.json').read_bytes(),v.manifest_sha,Path(v.output))
        print(json.dumps(result,sort_keys=True))
        with open(os.environ['GITHUB_OUTPUT'],'a',encoding='utf-8') as f:
            f.write('bundle_sha='+result['bundleSha256']+'\n')
    except Exception:
        print('{"status":"PUBLIC_PREPARATION_FAILED"}')
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
