"""Create-only v89 reuse of the successful R8 public inputs. Never builds/signs.

Existing caches, source, receipts and protected inputs are never changed. This
uses the ordinary Windows Job route authorized by the owner, not an OS sandbox.
"""
from __future__ import annotations
import argparse, datetime, hashlib, json, os, re, shutil, stat, subprocess
from pathlib import Path, PurePosixPath
from scripts.launch_recovery03 import unsigned
from scripts.launch_recovery03.prepare_local87_continuation import wrapper

APP = '0981bf78fd55dea8c6f3a46e98c14842216666aa'
BASE_APP = '0e632c59d775e072936044d5dce247ae74fb8cc2'
ROOT = Path('C:/b/v89-0981bf78')
OLD = Path('C:/b/r03-w87-f8200aa')
TASK = 'RELEASE-004-OVERNIGHT-20261116-V89'
ATTEMPT = 'v89-r1'
POLICY = 'f1567ebd19c06a5bbe13ff065b5e24ef00460aef7343a0cdf5ee89f4c2cc22c3'
JOB = '62394a18101141ba23750f6c4929a76b8c165084f6d6d96d2dd8e789efd71d22'
ORIGINAL_WRAPPER = 'ea7dc5fd6c8270721404eb21f1e75a3b4a08f614fd2b74b7499ef83849d5954f'
R8_CONTRACT = '8b3f7bf5826433a6bba788143ee980888e788e92f15fabde1f8b5437dfbfbb59'
NODE_MANIFEST = '8d905a4209f8ea6139684577935d2d622d51146b838db7c20712bdc649222f20'
R8_PREPARED = 'e3444250f8acccba5594f7503f9c3965fa5691f6e09eabb567fd36f6c80fbf42'
CACHE_MANIFEST = 'af58cb9f2b3f8c8f919a077a958d4117c651f293065c7e773ef306306c0bdf3c'
LOCK = 'd9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce'
DEADLINE = '2026-11-16T03:43:00Z'
START = '2026-11-15T21:42:53Z'
MIN_FREE = 8 * 1024**3 + 128 * 1024**2
MAX_ROOT = 10 * 1024**3
HELPERS = {
    'run_local87_once.ps1':'f250017c2363eaf30aec9af403857fed3fac051adb2ec296ecccb0a09ecc3902',
    'run_local87_continuation.ps1':'3cadeded92cb3629cbf197f34e4525a272a9ea4e1232099c58d08fe1a709fa1b',
}

def require(ok, code):
    if not ok: raise ValueError(code)

def sha(raw): return hashlib.sha256(raw).hexdigest()
def encoded(value): return (json.dumps(value, sort_keys=True, indent=2)+'\n').encode()

def plain(path, directory=False):
    path=Path(path); s=path.lstat()
    require(not stat.S_ISLNK(s.st_mode) and not getattr(s,'st_file_attributes',0)&0x400, 'LINK_FORBIDDEN')
    require(stat.S_ISDIR(s.st_mode) if directory else stat.S_ISREG(s.st_mode) and s.st_nlink==1, 'PLAIN_INPUT_REQUIRED')
    return s

def relative(path):
    require(isinstance(path,str) and '\\' not in path and ':' not in path and '\x00' not in path, 'RELATIVE_PATH')
    p=PurePosixPath(path)
    require(not p.is_absolute() and str(p)==path and all(x not in ('','.','..') for x in p.parts), 'RELATIVE_PATH')
    return path

def read(path, expected=None, size=None):
    p=Path(path)
    for parent in reversed(p.absolute().parents): plain(parent,True)
    before=plain(p); require(before.st_size<=512*1024**2,'INPUT_SIZE_LIMIT');raw=p.read_bytes(); after=plain(p)
    require((before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns)==(after.st_dev,after.st_ino,after.st_size,after.st_mtime_ns), 'INPUT_CHANGED')
    require(expected is None or sha(raw)==expected, 'INPUT_HASH')
    require(size is None or len(raw)==size, 'INPUT_SIZE')
    return raw

def auth_record():
    return {'schemaVersion':1,'task':TASK,'status':'OWNER_APPROVED','sourceSha':APP,
            'candidateRoot':str(ROOT).replace('/','\\'),'versionCode':89,'versionName':'1.1.10',
            'startedUtc':START,'deadlineUtc':DEADLINE,'attemptPolicy':'SEQUENTIAL_UNTIL_VERIFIED_AAB',
            'maximumAttempts':None,'maximumReceivedBytes':None,'stopOnSuccess':True,
            'maximumAttemptSeconds':1200,'maximumRootBytes':MAX_ROOT,'minimumFreeBytes':MIN_FREE,
            'maximumOutputBytes':4*1024**2,'downloadDuringPreparation':False,
            'playUpload':False,'deviceInstall':False,'productionChange':False,
            'existingEvidencePreserved':True,'privateInputs':'EXISTING_APPROVED_PATHS_READ_ONLY_AT_BUILD',
            'approvalEvidence':['CURRENT_USER_SIX_HOUR_INTERNAL_TEST_PREPARATION',
                                'EXISTING_USER_UNLIMITED_BUILD_ATTEMPTS',
                                'EXISTING_USER_UNLIMITED_RECEIVE'],
            'approvalBoundary':'This record binds the existing direct user approvals; it is not a new grant or a replay of the source88 authorization.'}

def validate_auth(raw, now=None):
    require(json.loads(raw)==auth_record(), 'AUTHORIZATION_SCOPE')
    now=now or datetime.datetime.now(datetime.timezone.utc)
    require(datetime.datetime.fromisoformat(START.replace('Z','+00:00'))<=now<datetime.datetime.fromisoformat(DEADLINE.replace('Z','+00:00')), 'AUTHORIZATION_TIME')

def git(repo,*args):
    return subprocess.check_output(['git','-C',str(repo),*args])

def source_inputs(repo):
    entries=git(repo,'ls-tree','-rz',APP).split(b'\0'); files={}
    for entry in entries:
        if not entry: continue
        head,path=entry.split(b'\t',1); path=path.decode('utf-8')
        if not unsigned.source_allowed(path): continue
        mode,kind,oid=head.decode().split(' ')
        require(mode in ('100644','100755') and kind=='blob', 'SOURCE_MODE')
        raw=git(repo,'cat-file','blob',oid)
        row=unsigned.validate_public_payload(path,raw)
        require(hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==oid, 'SOURCE_GIT_OBJECT')
        files[path]=(raw,{**row,'gitBlobSha1':oid})
    require(unsigned.REQUIRED_PUBLIC_PATHS<=files.keys() and len(files)==390, 'SOURCE_SET')
    require(sha(files['package-lock.json'][0])==LOCK, 'DEPENDENCY_LOCK_CHANGED')
    for path in ('package.json','package-lock.json','android/play-upload-signing-policy.json',
                 'src/config/aiDataDisclosure.ts','src/config/privacyPolicy.ts','src/config/accountDeletion.ts'):
        require(files[path][0]==git(repo,'show',BASE_APP+':'+path), 'PROTECTED_SOURCE_CHANGED')
    expo=json.loads(files['app.json'][0])['expo']
    require(expo['version']=='1.1.10' and expo['android']['versionCode']==89, 'SOURCE_VERSION')
    require(re.search(rb'versionCode\s+89\b',files['android/app/build.gradle'][0]) and
            re.search(rb"versionName\s+[\"']1\.1\.10[\"']",files['android/app/build.gradle'][0]), 'GRADLE_VERSION')
    return files

def build_wrapper(original, root=ROOT):
    require(sha(original)==ORIGINAL_WRAPPER, 'ORIGINAL_WRAPPER')
    # R9 is only the pure generator selector for the already-tested stderr fix.
    raw=wrapper(original,'local87-r9',('local87-public-repository-r8.init.gradle','local87-public-repository-r6.init.gradle'))
    require(raw.count(BASE_APP.encode())==1,'SOURCE_REVISION_ANCHOR')
    raw=raw.replace(BASE_APP.encode(),APP.encode()).replace(b'local87-r9',ATTEMPT.encode())
    raw=raw.replace(b'C:/b/r03-w87-f8200aa',str(root).replace('\\','/').encode())
    # PS5 splits unquoted dotted JVM options into '-J-Duser', '.language=en'.
    # Quote both literal argv elements in future wrappers; old evidence stays fixed.
    bad=b' -J-Duser.language=en -J-Duser.country=US '
    require(raw.count(bad)==2,'PUBLIC_JVM_OPTION_ANCHORS')
    raw=raw.replace(bad,b" '-J-Duser.language=en' '-J-Duser.country=US' ")
    require(b'C:/b/r03-w87-f8200aa' not in raw and b'signed-v89-r1' in raw and b'$jarVerifyExit' in raw, 'WRAPPER_BINDING')
    return raw

class Stager:
    def __init__(self, root, dry=False): self.root=Path(root); self.rows={}; self.total=0;self.origins={};self.dry=dry
    def put(self, rel, raw, trust):
        relative(rel); dst=self.root/rel
        if rel in self.rows:
            require(self.rows[rel]['sha256']==sha(raw) and (self.dry or read(dst)==raw),'DUPLICATE_MISMATCH'); return
        require(self.total+len(raw)<MAX_ROOT-1024**3,'PREPARE_STORAGE_LIMIT')
        require(shutil.disk_usage(self.root.parent if self.dry else self.root).free-len(raw)-(self.total if self.dry else 0)>=MIN_FREE,'PREPARE_FREE_SPACE')
        if not self.dry:
            dst.parent.mkdir(parents=True,exist_ok=True)
            for parent in reversed(dst.parent.parents): plain(parent,True)
            plain(dst.parent,True)
            with dst.open('xb') as out: out.write(raw);out.flush();os.fsync(out.fileno())
            require(read(dst)==raw,'COPY_MISMATCH')
        self.rows[rel]={'relativePath':rel,'bytes':len(raw),'sha256':sha(raw),'trust':trust}
        self.total+=len(raw)
    def copy(self, old, rel, pin=None, size=None, trust='PRIOR_PUBLIC_CACHE_COPY_IDENTITY'):
        src=Path(old); before=plain(src); self.put(rel,read(src,pin,size),trust)
        if not self.dry:
            dst=plain(self.root/rel)
            require((before.st_dev,before.st_ino)!=(dst.st_dev,dst.st_ino),'PHYSICAL_COPY_REQUIRED')
        if src.is_relative_to(OLD):
            self.origins[src.relative_to(OLD).as_posix()]={'bytes':before.st_size,'sha256':self.rows[rel]['sha256']}

def files_under(root, limit=5000):
    stack=[Path(root)]; count=0
    while stack:
        folder=stack.pop();plain(folder,True)
        for p in sorted(folder.iterdir()):
            s=p.lstat()
            if stat.S_ISDIR(s.st_mode):plain(p,True);stack.append(p)
            else:
                plain(p);count+=1;require(count<=limit,'CACHE_FILE_LIMIT');yield p

def prepare(repo, authorization, authorization_sha, preflight_only=False):
    require(os.name=='nt','WINDOWS_REQUIRED')
    repo=Path(repo).resolve(strict=True)
    auth=read(authorization,authorization_sha);validate_auth(auth)
    require(not ROOT.exists(),'NEW_ROOT_REQUIRED');plain(ROOT.parent,True);plain(OLD,True)
    require(shutil.disk_usage(ROOT.parent).free>=MIN_FREE+2*1024**3,'PREPARE_FREE_SPACE')
    source=source_inputs(repo)
    contract_raw=read(OLD/'control/local87-r8/launch-contract.json',R8_CONTRACT);old_contract=json.loads(contract_raw)
    require(old_contract['appSha']==BASE_APP and old_contract['strictPolicySha256']==POLICY and old_contract['jobSha256']==JOB,'R8_CONTRACT')
    public=json.loads(read(OLD/'control/local87-r8/public-inputs.json',old_contract['publicInventorySha256']))
    node_raw=read(OLD/'control/node-manifest.json',NODE_MANIFEST);node=json.loads(node_raw)
    require(node['sourceSha']==BASE_APP and node['nodeFileCount']==28968 and len(node['nodeFiles'])==28968,'NODE_MANIFEST')
    original=git(repo,'show',APP+':scripts/buildAndroidPlayBundle.ps1');wrapped=build_wrapper(original)
    policy=read(OLD/'source/android/gradle/verification-metadata.xml',POLICY)
    prep=json.loads(read(OLD/'control/prepared.json',R8_PREPARED))
    require(prep['sourceSha']==BASE_APP and prep['gradleStage']['archiveSha256']=='b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06','GRADLE_DISTRIBUTION')
    # Validate fixed public descriptors before creating the root. No private binding is read.
    if not preflight_only:ROOT.mkdir()
    stage=Stager(ROOT,dry=preflight_only)
    if not preflight_only:
        for d in ('control/'+ATTEMPT,'home','temp','native','android-user-home','npm-cache','metro-cache','home/AppData/Roaming','home/AppData/Local'):
            (ROOT/d).mkdir(parents=True,exist_ok=True)
    for path,(raw,row) in source.items():
        if path!='android/gradle/verification-metadata.xml':stage.put('source/'+path,raw,'PINNED_V89_GIT')
    stage.put('source/android/gradle/verification-metadata.xml',policy,'UNCHANGED_R8_STRICT_POLICY')
    for row in node['nodeFiles']:
        path=relative(row['path']);stage.copy(OLD/'source/node_modules'/path,'source/node_modules/'+path,row['sha256'],row['bytes'])
    for row in public:
        path=relative(row['relativePath'])
        require(path.startswith(('control/local87-','source/node_modules/')) or path=='source/package-lock.json','PUBLIC_INVENTORY_PATH')
        require(not re.search(r'(?i)(private|password|credential|\.p12|\.dpapi|google-services)',path),'PUBLIC_PRIVATE_PATH')
        stage.copy(OLD/path,path,row['sha256'],row['bytes'],'R8_PINNED_PUBLIC_REPOSITORY')
    # Copy only the public module artifact and descriptor namespaces, never daemon,
    # transforms, scripts, credentials, compiled project output or signing inputs.
    prior={r['path']:r for r in json.loads(read(OLD/'control/cache-copy-manifest.json',CACHE_MANIFEST))}
    known=set(re.findall(rb'<sha256 value="([a-f0-9]{64})"',policy))
    cache=OLD/'home/.gradle/caches/modules-2'
    for prefix in ('files-2.1','metadata-2.107'):
        for p in files_under(cache/prefix):
            rel=p.relative_to(cache).as_posix();raw=read(p)
            if prefix=='files-2.1':
                require(p.suffix.lower() in ('.jar','.aar','.pom','.module','.xml'),'CACHE_ARTIFACT_EXTENSION')
                require(sha(raw).encode() in known or rel in prior and prior[rel]['sha256']==sha(raw),'CACHE_PUBLIC_PROVENANCE')
            else:require(p.suffix=='.bin','CACHE_METADATA_EXTENSION')
            stage.put('home/.gradle/caches/modules-2/'+rel,raw,'PRIOR_PUBLIC_CACHE_COPY_IDENTITY_NOT_NEW_PUBLISHER_ATTESTATION')
            stage.origins[p.relative_to(OLD).as_posix()]={'bytes':len(raw),'sha256':sha(raw)}
    dist='home/.gradle/wrapper/dists/gradle-9.3.1-bin/23ovyewtku6u96viwx3xl3oks'
    require(len(prep['gradleStage']['files'])==314,'GRADLE_FILE_SET')
    for row in prep['gradleStage']['files']:
        rel=relative(row['path']);stage.copy(OLD/dist/rel,dist+'/'+rel,row['sha256'],row['bytes'],'OFFICIAL_GRADLE_ARCHIVE_MEMBER')
    stage.put(dist+'/gradle-9.3.1-bin.zip.ok',b'','WRAPPER_DISTRIBUTION_MARKER')
    props=b'org.gradle.java.installations.auto-download=false\norg.gradle.java.installations.auto-detect=false\norg.gradle.java.installations.paths=C:/Program Files/Eclipse Adoptium/jdk-17.0.19.10-hotspot,C:/Program Files/Eclipse Adoptium/jdk-21.0.11.10-hotspot\norg.gradle.workers.max=2\nandroid.builder.sdkDownload=false\n'
    stage.put('home/.gradle/gradle.properties',props,'EXACT_R8_TOOLCHAIN_POLICY')
    for row in old_contract['inits']:
        name=PurePosixPath(row['relativePath']).name
        stage.copy(OLD/row['relativePath'],'control/'+ATTEMPT+'/'+name,row['sha256'],trust='UNCHANGED_R8_INIT')
    stage.copy(OLD/'control/playWindowsJob.cs','control/playWindowsJob.cs',JOB,trust='PINNED_EXISTING_JOB_HELPER')
    for name,pin in HELPERS.items():stage.copy(repo/'scripts/launch_recovery03'/name,'control/helpers/'+name,pin,trust='PINNED_EXISTING_LAUNCHER_HELPER')
    stage.put('source/scripts/buildAndroidPlayBundle-v89-r1.ps1',wrapped,'MINIMAL_SOURCE_VERSION_ROOT_BINDING_AND_TESTED_POSTCHECK')
    stage.put('control/run-v89.ps1',read(repo/'scripts/overnight_v89/launch.ps1'),'REVIEWED_V89_LAUNCHER')
    stage.put('control/authorization.json',auth,'CURRENT_USER_AUTHORIZATION_RECORD')
    source_manifest={'sourceSha':APP,'files':[r for _,r in source.values()],'derivativePolicySha256':POLICY,'protectedInputsTransferred':0}
    stage.put('control/source-manifest.json',encoded(source_manifest),'PINNED_GIT_MANIFEST')
    stage.put('control/node-manifest.json',node_raw,'PRESERVED_R8_NODE_MANIFEST')
    origins=encoded([{'relativePath':path,**row} for path,row in sorted(stage.origins.items())])
    stage.put('control/original-public-manifest.json',origins,'READ_ONLY_ORIGINAL_PUBLIC_INPUT_BASELINE')
    rows=list(stage.rows.values());inv=encoded(rows)
    stage.put('control/input-manifest.json',inv,'COPIED_PUBLIC_INPUT_DIGESTS')
    contract={'schemaVersion':1,'task':TASK,'appSha':APP,'versionCode':89,'versionName':'1.1.10','candidateRoot':str(ROOT).replace('/','\\'),
              'attemptId':ATTEMPT,'authorizationSha256':sha(auth),'jobSha256':JOB,'strictPolicySha256':POLICY,
              'wrapperSha256':sha(wrapped),'launcherSha256':stage.rows['control/run-v89.ps1']['sha256'],
              'inputManifestSha256':sha(inv),'originalPublicManifestSha256':sha(origins),'inputFiles':len(rows),'inputBytes':sum(r['bytes'] for r in rows),
              'r8ContractSha256':R8_CONTRACT,'originalWrapperSha256':ORIGINAL_WRAPPER,'sourceManifestSha256':stage.rows['control/source-manifest.json']['sha256'],
              'publicOnly':True,'protectedInputsTransferred':0,'downloadCalls':0,'gradleCalls':0}
    raw=encoded(contract);stage.put('control/launch-contract.json',raw,'NEW_V89_EXECUTION_CONTRACT')
    result={'status':'V89_PUBLIC_INPUTS_PREFLIGHT' if preflight_only else 'V89_PUBLIC_INPUTS_PREPARED','sourceSha':APP,'contractSha256':sha(raw),'authorizationSha256':sha(auth),
            'copiedFiles':len(stage.rows),'copiedBytes':stage.total,'privateInputsRead':0,'downloads':0,'gradleCalls':0,
            'filesystemMutations':0 if preflight_only else 'NEW_ROOT_ONLY','newRootOnly':True,'existingEvidenceChanged':False,'AAB_READY':False}
    stage.put('control/preparation.json',encoded(result),'PREPARATION_RECEIPT')
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--authorization');parser.add_argument('--authorization-sha256');parser.add_argument('--authorization-template',action='store_true');parser.add_argument('--preflight',action='store_true')
    args=parser.parse_args()
    if args.authorization_template:print(encoded(auth_record()).decode(),end='')
    else:
        require(args.authorization and re.fullmatch('[a-f0-9]{64}',args.authorization_sha256 or ''),'AUTHORIZATION_ARGUMENTS')
        print(json.dumps(prepare(Path(__file__).resolve().parents[2],args.authorization,args.authorization_sha256,args.preflight)))
