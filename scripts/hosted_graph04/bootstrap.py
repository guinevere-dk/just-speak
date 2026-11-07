"""Standalone fail-closed HG04 archive validator; imported code is never trusted first."""
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
import zipfile

APP_SHA = '0e632c59d775e072936044d5dce247ae74fb8cc2'
RUNNER_SHA = 'b48b187cc959e177dea71d8363c3daacdee7bfad'
TASK = 'RELEASE-004-HOSTED-GRAPH-04'
WORKFLOW_PATH = '.github/workflows/release004-hosted-graph-04.yml'
LIMIT = 64 * 1024 * 1024
REQUIRED_CONTROLS = frozenset(('scripts/hosted_graph04/execute.py',
    'scripts/hosted_graph04/prepare.py', 'scripts/hosted_graph04/bootstrap.py',
    'scripts/hosted_graph04/security.py',
    'scripts/hosted_graph02/timings.py', 'scripts/hosted_graph02/error_observations.py',
    'scripts/hosted_graph02/cache_observations.py', 'scripts/hosted_graph/guard_patch.py',
    'scripts/aab88_public/graph.py'))

class PreparationError(ValueError):
    pass

def demand(ok, code):
    if not ok: raise PreparationError(code)

def safe_path(name):
    demand(isinstance(name, str) and 0 < len(name) < 240 and name.isascii(), 'PATH')
    p=PurePosixPath(name)
    demand(bool(p.parts) and not p.is_absolute() and str(p)==name and all(
        re.fullmatch(r'[A-Za-z0-9_.@+-]+',part) and part not in ('.','..') and
        not part.endswith(('.', ' ')) and part.lower().split('.')[0] not in
        {'con','prn','aux','nul',*('com'+str(n) for n in range(1,10)),
         *('lpt'+str(n) for n in range(1,10))} for part in p.parts), 'PATH')
    return name

def source_allowed(name):
    safe_path(name)
    parts=PurePosixPath(name).parts
    demand(not any(p.lower() in ('.git','node_modules','artifacts','coordination','docs','tests','local.properties')
        or p.lower().startswith(('.env','.npmrc')) for p in parts), 'SOURCE_PATH')
    demand(not re.search(r'(?i)\.(?:p12|pfx|jks|keystore|db|sqlite|sqlite3|wav|mp3|m4a|pem|key)$',name), 'SOURCE_PATH')
    demand('google-services.json' not in name.lower(), 'SOURCE_PATH')
    demand('password' not in name.lower() or name.startswith('src/') and name.endswith(('.ts','.tsx')), 'SOURCE_PATH')
    allowed=name in {'index.ts','App.tsx','AppMain.tsx','app.json','package.json','package-lock.json',
        'tsconfig.json','scripts/firebaseAndroidClientConfig.cjs'} or name.startswith(('src/','assets/','android/'))
    demand(allowed and (not name.startswith('src/server/') or name=='src/server/accounts/contracts.ts'), 'SOURCE_PATH')

def secret_scan(raw):
    patterns=(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----',
        rb'gh[pousr]_[A-Za-z0-9]{20,}',rb'github_pat_[A-Za-z0-9_]{20,}',
        rb'AKIA[0-9A-Z]{16}',rb'AIza[0-9A-Za-z_-]{30,}',rb'(?i)[A-Z]:[\\/]+Users[\\/]+')
    demand(not any(re.search(pattern,raw) for pattern in patterns), 'PUBLIC_INPUT_SCAN')

def manifest_check(m):
    fields={'schemaVersion','task','appSha','runnerSha','guardImplementationSha','inspectorSha',
        'files','controlFiles','probeSha256','executionPolicy'}
    demand(isinstance(m,dict) and set(m)==fields, 'MANIFEST_SCHEMA')
    demand(type(m['schemaVersion']) is int and m['schemaVersion']==1 and m['task']==TASK and
        m['appSha']==APP_SHA and m['runnerSha']==RUNNER_SHA, 'BINDING')
    demand(m['guardImplementationSha']=='dad67b414676d5de7efc9eda4f48e08c6995d514' and
        m['inspectorSha']=='7eccf3ac5fd4b87c376062c680013f14806c4ac2', 'CONTROL_BINDING')
    demand(isinstance(m['executionPolicy'],dict) and all(type(m['executionPolicy'].get(k)) is int
        for k in ('runNumber','runAttempt','prepareMinutes','diagnoseMinutes','processDeadlineSeconds','driverDeadlineSeconds')), 'EXECUTION_POLICY')
    demand(m['executionPolicy']=={'workflowPath':WORKFLOW_PATH,'authorization':'HOSTED-GRAPH-04-ONE-SHOT',
        'branch':'p1-ai-quality-spike','runNumber':1,'runAttempt':1,'prepareMinutes':5,
        'diagnoseMinutes':25,'processDeadlineSeconds':1200,'driverDeadlineSeconds':1320}, 'EXECUTION_POLICY')
    demand(isinstance(m['files'],list) and isinstance(m['controlFiles'],list) and
        0<len(m['files'])<=500 and 0<len(m['controlFiles'])<=32, 'FILE_LIMIT')
    seen=set()
    for kind in ('files','controlFiles'):
        for f in m[kind]:
            required={'path','bytes','sha256'}|({'gitBlobSha1'} if kind=='files' else set())
            demand(isinstance(f,dict) and set(f)==required, 'ENTRY')
            name=safe_path(f['path'])
            if kind=='files':
                source_allowed(name)
                demand(isinstance(f['gitBlobSha1'],str) and re.fullmatch('[a-f0-9]{40}',f['gitBlobSha1']), 'GIT_BLOB')
            else:
                allowed=REQUIRED_CONTROLS|{'scripts/aab88_public/__init__.py','scripts/aab88_public/cli.py',
                    'scripts/aab88_public/inputs.py','scripts/aab88_public/maven.py',
                    'scripts/hosted_graph/__init__.py','scripts/hosted_graph02/__init__.py',
                    'scripts/hosted_graph04/__init__.py'}
                demand(name in allowed, 'CONTROL_PATH')
            demand((kind,name.lower()) not in seen, 'DUPLICATE');seen.add((kind,name.lower()))
            demand(type(f['bytes']) is int and 0<=f['bytes']<=8*1024*1024 and
                isinstance(f['sha256'],str) and re.fullmatch('[a-f0-9]{64}',f['sha256']), 'ENTRY')
    demand(REQUIRED_CONTROLS <= {f['path'] for f in m['controlFiles']}, 'CONTROL_IMPORTS')
    demand(sum(f['bytes'] for k in ('files','controlFiles') for f in m[k])<LIMIT, 'TOTAL_LIMIT')
    demand(isinstance(m['probeSha256'],str) and re.fullmatch('[a-f0-9]{64}',m['probeSha256']), 'PROBE_BINDING')

def unique_object(pairs):
    value={}
    for k,v in pairs:
        demand(k not in value, 'DUPLICATE_JSON_KEY');value[k]=v
    return value

def extract_bundle(archive, destination, bundle_sha, manifest_sha):
    info=archive.lstat()
    demand(stat.S_ISREG(info.st_mode) and not getattr(info,'st_file_attributes',0)&0x400 and
        info.st_nlink==1 and info.st_size<=LIMIT, 'ARCHIVE_FILE')
    raw=archive.read_bytes()
    demand(hashlib.sha256(raw).hexdigest()==bundle_sha, 'BUNDLE_DIGEST')
    demand(not destination.exists(), 'DESTINATION_EXISTS')
    with zipfile.ZipFile(archive) as z:
        infos=z.infolist()
        demand(2<len(infos)<=540 and len({x.filename.lower() for x in infos})==len(infos), 'ZIP_LIST')
        demand(sum(x.file_size for x in infos)<=LIMIT, 'ZIP_SIZE')
        for x in infos:
            safe_path(x.filename)
            demand(not x.is_dir() and x.external_attr>>16==(stat.S_IFREG|0o644) and
                x.file_size<=8*1024*1024 and not x.flag_bits&1 and
                x.compress_type in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED), 'ZIP_MODE')
        manifest=z.read('INPUTS.json')
        demand(hashlib.sha256(manifest).hexdigest()==manifest_sha, 'MANIFEST_DIGEST')
        m=json.loads(manifest,object_pairs_hook=unique_object);manifest_check(m)
        expected={'INPUTS.json':(len(manifest),manifest_sha),'probe.init.gradle':(None,m['probeSha256'])}
        for kind,prefix in [('files','source/'),('controlFiles','control/')]:
            for f in m[kind]:
                name=prefix+f['path'];demand(name not in expected, 'MANIFEST_DUPLICATE')
                expected[name]=(f['bytes'],f['sha256'])
        demand(set(expected)=={x.filename for x in infos}, 'UNLISTED_INPUT')
        checked={}
        for name,(size,sha) in expected.items():
            b=z.read(name)
            secret_scan(b)
            demand((size is None or len(b)==size) and hashlib.sha256(b).hexdigest()==sha, 'FILE_DIGEST')
            if name.startswith('source/'):
                f=next(f for f in m['files'] if 'source/'+f['path']==name)
                demand(hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==f['gitBlobSha1'], 'GIT_BLOB')
            checked[name]=b
    destination.mkdir()
    for name,b in checked.items():
        path=destination/name;path.parent.mkdir(parents=True,exist_ok=True)
        with path.open('xb') as f:f.write(b)
    return m
