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
TASK = 'RELEASE-004-HOSTED-GRAPH-04'
LIMIT = 64 * 1024 * 1024
PATTERNS = (
    rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
    rb'gh[pousr]_[A-Za-z0-9]{20,}', rb'github_pat_[A-Za-z0-9_]{20,}',
    rb'AKIA[0-9A-Z]{16}', rb'AIza[0-9A-Za-z_-]{30,}',
    rb'(?i)[A-Z]:[\\/]+Users[\\/]+',
)


from scripts.hosted_graph04.bootstrap import (PreparationError, demand, safe_path,
    source_allowed, manifest_check, unique_object)


def secret_scan(raw):
    demand(not any(re.search(pattern, raw) for pattern in PATTERNS), 'PUBLIC_INPUT_SCAN')


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def make_bundle(checkout, toolkit, manifest_raw, expected_manifest_hash, output):
    demand(digest(manifest_raw) == expected_manifest_hash, 'MANIFEST_HASH')
    m=json.loads(manifest_raw, object_pairs_hook=unique_object)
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
        info=p.lstat()
        demand(stat.S_ISREG(info.st_mode) and not getattr(info,'st_file_attributes',0)&0x400 and info.st_nlink==1, 'CONTROL_FILE')
        raw=p.read_bytes()
        demand(len(raw)==f['bytes'] and digest(raw)==f['sha256'], 'CONTROL_BYTES')
        secret_scan(raw)
        entries['control/'+f['path']]=raw
    probe_path=toolkit/'probe.init.gradle'
    info=probe_path.lstat()
    demand(stat.S_ISREG(info.st_mode) and not getattr(info,'st_file_attributes',0)&0x400 and info.st_nlink==1, 'PROBE_FILE')
    probe=probe_path.read_bytes()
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
