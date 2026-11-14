"""Trusted, bounded Linux controller for the approved unsigned two-call attempt.

No command runs on import. This controller never consumes host user files or
credentials. Unknown package/plugin code only runs after the separate Docker
controller has proved the mount, namespace, network and process boundaries.
"""
from __future__ import annotations
import argparse
import base64
import contextlib
import datetime as dt
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import secrets
import signal
import shutil
import stat
import subprocess
import time
import urllib.error
import urllib.request
import urllib.parse
import zipfile

from scripts.launch_recovery03 import isolation, unsigned, verification, workflow

GIB=1024**3
GRADLE_URL='https://downloads.gradle.org/distributions/gradle-9.3.1-bin.zip'
GRADLE_SHA='b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06'
GRADLE_BYTES=137037885
GRADLE_GITHUB_URL='https://github.com/gradle/gradle-distributions/releases/download/v9.3.1/gradle-9.3.1-bin.zip'
BASE_IMAGE='ubuntu:24.04@sha256:77eb101c607d6e3d4f5ad0c8a02c2136c689b98aba1f359e6502ba517e5c57ec'
BUNDLETOOL_URL='https://github.com/google/bundletool/releases/download/1.18.1/bundletool-all-1.18.1.jar'
BUNDLETOOL_SHA='a73341a7945abcb0e6b8971c7b1b2801bd765006447ca0d2437a4260d572ceac'
POLICY_PATH='coordination/reports/RELEASE-004-LAUNCH-RECOVERY-02-A3-PREFLIGHT-EVIDENCE/verification-metadata-a3-candidate.xml'
SDK=(
 ('platforms/android-36','https://dl.google.com/android/repository/platform-36_r02.zip',65878410,'2c1a80dd4d9f7d0e6dd336ec603d9b5c55a6f576','2'),
 ('ndk/27.1.12297006','https://dl.google.com/android/repository/android-ndk-r27b-linux.zip',663976775,'6fc476b2e57d7c01ac0c95817746b927035b9749','27.1.12297006'),
 ('build-tools/36.0.0','https://dl.google.com/android/repository/build-tools_r36_linux.zip',63737259,'b0b6376977657e8ad9b969bacf4093601da2c6fb','36.0.0'),
 ('cmake/3.22.1','https://dl.google.com/android/repository/cmake-3.22.1-linux.zip',22308647,'fd0a48b4a758310df8c7aa51f59840ed48fe7ed8','3.22.1'),
)
DOCKERFILE=('FROM '+BASE_IMAGE+'\nRUN apt-get update && apt-get install -y --no-install-recommends '
            'python3 ca-certificates libstdc++6 zlib1g unzip\n')
GENERATED={'build','.gradle','.cxx','.kotlin'}
OBSERVED_POLICY='android/gradle/verification-metadata.xml'
JAVA_AUDIT=r'''import java.nio.file.*;import java.security.*;import java.util.*;import java.util.jar.*;
class UnsignedRead {public static void main(String[] args)throws Exception{
 if(args.length!=1)throw new Exception("ARGUMENT");Path p=Path.of(args[0]);
 MessageDigest d=MessageDigest.getInstance("SHA-256");try(var s=Files.newInputStream(p)){byte[] b=new byte[65536];int n;while((n=s.read(b))!=-1)d.update(b,0,n);}
 int count=0,signed=0;try(JarFile j=new JarFile(p.toFile(),true)){var es=j.entries();while(es.hasMoreElements()){var e=es.nextElement();count++;try(var s=j.getInputStream(e)){byte[] b=new byte[65536];while(s.read(b)!=-1){}}if(e.getCertificates()!=null||e.getCodeSigners()!=null)signed++;}}
 System.out.print("{\"aabSha256\":\""+HexFormat.of().formatHex(d.digest())+"\",\"allEntriesRead\":true,\"signedEntryCount\":"+signed+",\"entryCount\":"+count+",\"verifier\":\"java.util.jar.JarFile\"}");}}
'''

class ExecutionError(RuntimeError):
    def __init__(self,code,evidence=None):
        super().__init__(code);self.evidence=evidence
def require(ok,code):
    if not ok:raise ExecutionError(code)
def sha(raw):return hashlib.sha256(raw).hexdigest()
def write_json(path,value):
    with Path(path).open('x',encoding='utf-8') as f:json.dump(value,f,sort_keys=True,indent=2);f.write('\n')
def plain(path):
    p=Path(path);s=p.lstat()
    require(stat.S_ISREG(s.st_mode) and s.st_nlink==1 and not p.is_symlink(),'INPUT_NOT_PLAIN_FILE')
    return s
def read_plain(path,maximum):
    for parent in Path(path).parents:require(not parent.is_symlink(),'INPUT_PARENT_SYMLINK')
    s=plain(path);require(s.st_size<=maximum,'INPUT_FILE_LIMIT')
    raw=Path(path).read_bytes();require(len(raw)==s.st_size,'INPUT_CHANGED_DURING_READ');return raw

class SetupMonitor:
    def __init__(self,root,baseline,started,prior,prior_stored):
        self.root=Path(root);self.baseline=baseline;self.started=dt.datetime.fromisoformat(started.replace('Z','+00:00'))
        self.prior=prior;self.last_rx=None;self.last=None;self.begin=time.monotonic()
        require(type(prior_stored) is int and 0<=prior_stored<10*GIB,'PRIOR_STORAGE_REQUIRED')
        self.prior_stored=prior_stored;self.storage_high_water=0;self.sample_count=0
        self.initial_elapsed=(dt.datetime.now(dt.timezone.utc)-self.started).total_seconds()
    def sample(self,entry=False):
        elapsed=max((dt.datetime.now(dt.timezone.utc)-self.started).total_seconds(),self.initial_elapsed+time.monotonic()-self.begin)
        self.last={'observedUtc':dt.datetime.now(dt.timezone.utc).isoformat(),'elapsedSeconds':round(elapsed,3),
                   'status':'OBSERVED_NOT_VALIDATED','measurementComplete':False}
        free=shutil.disk_usage(self.root).free;rx=isolation.physical_rx()
        received=self.prior+sum(rx.values());self.last.update(freeBytes=free,receivedBytes=received)
        require(0<=elapsed<isolation.LIMITS['taskSeconds']-isolation.STOP_RESERVES['taskSeconds'],'TASK_TIME_LIMIT')
        require(sorted(rx)==self.baseline['physicalInterfaces'],'NETWORK_INTERFACE_CHANGED')
        require(self.last_rx is None or all(rx[k]>=self.last_rx[k] for k in rx),'NETWORK_COUNTER_RESET');self.last_rx=rx
        require(received<8*GIB-64*1024**2,'NETWORK_LIMIT')
        new_images=sum(v for k,v in isolation.images().items() if k not in self.baseline['images'])
        stored=isolation.tree_bytes(self.root)+new_images+64*1024**2
        self.storage_high_water=max(self.storage_high_water,stored);self.sample_count+=1
        cumulative=self.prior_stored+self.storage_high_water
        self.last.update({'taskAndImagesBytes':stored,'freeBytes':free,
                   'priorStoredBytes':self.prior_stored,'currentStorageHighWaterBytes':self.storage_high_water,
                   'cumulativeStoredBytes':cumulative,'sampleCount':self.sample_count,
                   'measurementMethod':'Sampled high water; not a proven absolute peak or kernel quota.'})
        require(free>=(12*GIB if entry else 8*GIB+128*1024**2),'FREE_SPACE_LIMIT')
        require(cumulative<10*GIB-isolation.STOP_RESERVES['storedBytes'],'CUMULATIVE_STORAGE_LIMIT')
        self.last['status']='WITHIN_LIMITS'
        return self.last

def capacity_admission(*,free_bytes,current_stored_bytes,prior_stored_bytes,entry=False):
    """Reserve room for the remaining budget, not for already present bytes again."""
    limit=isolation.LIMITS['storedBytes'];floor=isolation.LIMITS['runtimeFreeBytes']
    require(all(type(v) is int and v>=0 for v in (free_bytes,current_stored_bytes,prior_stored_bytes))
            and current_stored_bytes+prior_stored_bytes<=limit,'CAPACITY_STORAGE_ACCOUNTING_INVALID')
    remaining=limit-prior_stored_bytes-current_stored_bytes
    required=max(floor+remaining,isolation.LIMITS['entryFreeBytes'] if entry else floor)
    proof={'admitted':free_bytes>=required,'freeBytes':free_bytes,'requiredFreeBytes':required,
           'runtimeReserveBytes':floor,'authorizedStorageLimitBytes':limit,
           'priorChargedStorageBytes':prior_stored_bytes,'currentAccountedStorageBytes':current_stored_bytes,
           'remainingAuthorizedGrowthBytes':remaining,
           'equation':'free >= max(entry floor when applicable, runtime floor + storage limit - prior charged storage - current accounted storage)',
           'limitation':'Capacity admission at this instant; existing runtime monitoring remains mandatory, not a kernel quota or absolute-peak proof.'}
    if not proof['admitted']:raise ExecutionError('TASK_CAPACITY_ADMISSION_FAILED',proof)
    return proof

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):return None

def validate_tool_redirect(original,current,target,hops):
    require(1<=hops<=3,'DOWNLOAD_REDIRECT_LIMIT')
    p=urllib.parse.urlsplit(target)
    require(p.scheme=='https' and p.username is None and p.password is None and p.port is None and not p.fragment,'DOWNLOAD_REDIRECT_SECURITY')
    if original==GRADLE_URL and current==GRADLE_URL:
        require(target==GRADLE_GITHUB_URL,'DOWNLOAD_GRADLE_RELEASE_IDENTITY');return
    expected=GRADLE_GITHUB_URL if original==GRADLE_URL else BUNDLETOOL_URL if original==BUNDLETOOL_URL else None
    require(expected is not None and current==expected and p.hostname=='release-assets.githubusercontent.com'
            and p.path.startswith('/github-production-release-asset/'),'DOWNLOAD_OFFICIAL_ASSET_ORIGIN')
    filename='gradle-9.3.1-bin.zip' if original==GRADLE_URL else 'bundletool-all-1.18.1.jar'
    disposition=urllib.parse.parse_qs(p.query).get('response-content-disposition',[])
    require(len(disposition)==1 and re.fullmatch(r'attachment; filename='+re.escape(filename),disposition[0]),'DOWNLOAD_OFFICIAL_ASSET_FILENAME')

def public_download_url(url):
    p=urllib.parse.urlsplit(url)
    return urllib.parse.urlunsplit((p.scheme,p.netloc,p.path,'',''))

def download(url,destination,*,monitor,maximum,expected_size=None,checksum=None,algorithm='sha256',github_release=False,memory=False):
    """One transfer only, bounded exact official release routes, pinned checksum."""
    require(url.startswith('https://') and (destination is None if memory else not Path(destination).exists()),'DOWNLOAD_CONTRACT')
    if memory:require(type(expected_size) is int and 0<expected_size==maximum<=700*1024**2 and checksum is not None,'MEMORY_ARCHIVE_BOUND')
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect)
    monitor.sample();h=hashlib.new(algorithm);h256=hashlib.sha256();n=0;current=url;redirects=[];buffer=io.BytesIO() if memory else None
    try:
        while True:
            try:
                response=opener.open(urllib.request.Request(current,headers={'User-Agent':'launch-recovery03-public-integrity'}),timeout=30);break
            except urllib.error.HTTPError as error:
                if error.code not in (301,302,303,307,308):raise
                location=error.headers.get('Location','');target=urllib.parse.urljoin(current,location);status=error.code;error.close()
                validate_tool_redirect(url,current,target,len(redirects)+1)
                redirects.append({'from':public_download_url(current),'to':public_download_url(target),'status':status,
                                  'assetQueryOmitted':bool(urllib.parse.urlsplit(target).query)})
                current=target;monitor.sample()
        with response as r:
            final=r.geturl()
            require(final==current,'DOWNLOAD_REDIRECT')
            require(r.status==200,'DOWNLOAD_STATUS')
            with (contextlib.nullcontext(buffer) if memory else Path(destination).open('xb')) as out:
                while True:
                    block=r.read(1024**2)
                    if not block:break
                    n+=len(block);require(n<=maximum,'DOWNLOAD_SIZE_LIMIT');out.write(block);h.update(block);h256.update(block);monitor.sample()
    except urllib.error.HTTPError as e:raise ExecutionError('DOWNLOAD_HTTP_'+str(e.code)) from None
    require((expected_size is None or n==expected_size) and (checksum is None or h.hexdigest()==checksum),'DOWNLOAD_INTEGRITY')
    result={'url':url,'redirects':redirects,'bytes':n,'checksumAlgorithm':algorithm,'checksum':h.hexdigest(),'sha256':h256.hexdigest(),
            'evidence':'PINNED_OFFICIAL_DISTRIBUTION_CHECKSUM','independentPublisherSignatureVerified':False}
    if memory:
        buffer.seek(0);result['archiveStorage']='BOUNDED_MEMORY_ONLY_NO_ZIP_FILE_CREATED'
        return buffer,result
    require(sha(read_plain(destination,maximum))==result['sha256'],'DOWNLOAD_POST_WRITE_INTEGRITY')
    return result


def validate_public_ca_listing(result):
    require(result.returncode==0 and len(result.stdout)+len(result.stderr)<=2*1024**2,'PUBLIC_CA_INSPECTION_FAILED')
    require(b'PrivateKeyEntry' not in result.stdout and b'SecretKeyEntry' not in result.stdout
            and result.stdout.count(b'trustedCertEntry')>0,'PUBLIC_CA_CONTAINS_KEYS_OR_EMPTY')
    return result.stdout.count(b'trustedCertEntry')


def prepare_public_ca(jdk17,jdk21,destination):
    """Copy only the fresh hosted-image public certificate store, never keys."""
    target=Path(destination);require(not target.exists(),'PUBLIC_CA_DESTINATION_EXISTS')
    stores=[]
    for home in (Path(jdk17),Path(jdk21)):
        require(home.is_absolute() and str(home).startswith(('/usr/lib/jvm/','/opt/hostedtoolcache/')),'PUBLIC_CA_JDK_PATH')
        store=home/'lib/security/cacerts';resolved=store.resolve(strict=True)
        require(str(resolved)=='/etc/ssl/certs/adoptium/cacerts' or resolved==store and not store.is_symlink(),'PUBLIC_CA_SOURCE')
        raw=read_plain(resolved,2*1024**2);require(1024<=len(raw)<=2*1024**2,'PUBLIC_CA_SIZE')
        listing=subprocess.run([str(home/'bin/keytool'),'-list','-keystore',str(resolved),'-storepass','changeit'],
            stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=15,
            env={'PATH':'/usr/bin:/bin','LANG':'C','LC_ALL':'C','JAVA_HOME':str(home)})
        certificate_count=validate_public_ca_listing(listing)
        require(sha(read_plain(resolved,2*1024**2))==sha(raw),'PUBLIC_CA_SOURCE_CHANGED')
        stores.append((raw,sha(raw)))
    require(stores[0][1]==stores[1][1],'PUBLIC_CA_JDK_STORES_DIFFER')
    target.mkdir(mode=0o755)
    with (target/'cacerts').open('xb') as f:f.write(stores[0][0])
    (target/'cacerts').chmod(0o444)
    with (target/'PublicTlsProbe.java').open('x',encoding='utf-8') as f:f.write(isolation.PUBLIC_TLS_PROBE_SOURCE)
    (target/'PublicTlsProbe.java').chmod(0o444)
    return {'sha256':stores[0][1],'bytes':len(stores[0][0]),'source':'FRESH_HOSTED_IMAGE_PUBLIC_CA_ONLY',
            'certificateEntries':certificate_count,'privateKeyEntries':0,
            'privateKeyInspection':'Trusted host keytool checked certificate-only before copy; isolated Java rechecks before Gradle',
            'originalChanged':False}

def official_fetch(monitor):
    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),NoRedirect)
    def fetch(url,maximum):
        monitor.sample();current=url;redirects=[]
        while True:
            try:
                with opener.open(urllib.request.Request(current,headers={'User-Agent':'launch-recovery03-public-integrity'}),timeout=20) as r:
                    require(r.geturl()==current and r.status==200,'OFFICIAL_REDIRECT_OR_STATUS');parts=[];size=0
                    while True:
                        b=r.read(min(1024**2,maximum+1-size))
                        if not b:break
                        parts.append(b);size+=len(b);require(size<=maximum,'OFFICIAL_BODY_LIMIT');monitor.sample()
                    return {'url':current,'status':200,'body':b''.join(parts),**({'redirects':redirects} if redirects else {})}
            except urllib.error.HTTPError as error:
                if error.code==404:
                    error.close();return {'url':current,'status':404,'body':b'',**({'redirects':redirects} if redirects else {})}
                if error.code in (301,302,303,307,308):
                    location=error.headers.get('Location','');next_url=urllib.parse.urljoin(current,location)
                    candidate=redirects+[{'from':current,'to':next_url,'status':error.code}];error.close()
                    verification.validate_redirect_chain(url,next_url,candidate)
                    redirects=candidate;current=next_url;monitor.sample();continue
                code=error.code;error.close();raise ExecutionError('OFFICIAL_HTTP_'+str(code)) from None
    return fetch

def prove_case_sensitive(directory):
    """Preserve an actual two-file/inode proof on the new tool filesystem."""
    root=Path(directory);require(not root.exists(),'CASE_PROBE_ALREADY_EXISTS');root.mkdir()
    lower=root/'case-a';upper=root/'case-A'
    try:
        with lower.open('xb') as f:f.write(b'LOWER_CASE_PROOF')
        with upper.open('xb') as f:f.write(b'UPPER_CASE_PROOF')
    except FileExistsError:raise ExecutionError('CASE_INSENSITIVE_FILESYSTEM') from None
    a=plain(lower);b=plain(upper)
    require(a.st_dev==b.st_dev and a.st_ino!=b.st_ino and lower.read_bytes()==b'LOWER_CASE_PROOF'
            and upper.read_bytes()==b'UPPER_CASE_PROOF','CASE_INSENSITIVE_FILESYSTEM')
    return {'status':'CASE_SENSITIVE_FILESYSTEM_PROVED','device':a.st_dev,
            'lowerInode':a.st_ino,'upperInode':b.st_ino,'distinctContents':True}

def validate_archive_names(names,*,case_sensitive=False):
    require(len(set(names))==len(names),'ARCHIVE_EXACT_DUPLICATE')
    require(case_sensitive or len({n.casefold() for n in names})==len(names),'ARCHIVE_DUPLICATE')

def extract_zip(archive,destination,*,strip_top=False,maximum=3*GIB,case_proof=None):
    dest=Path(destination);require(not dest.exists(),'EXTRACTION_DESTINATION_EXISTS')
    case_sensitive=False
    if case_proof is not None:
        parent=dest.parent
        while not parent.exists():parent=parent.parent
        require(isinstance(case_proof,dict) and case_proof.get('status')=='CASE_SENSITIVE_FILESYSTEM_PROVED'
                and type(case_proof.get('device')) is int and case_proof['device']==parent.stat().st_dev
                and type(case_proof.get('lowerInode')) is int and type(case_proof.get('upperInode')) is int
                and case_proof['lowerInode']!=case_proof['upperInode'] and case_proof.get('distinctContents') is True,
                'ARCHIVE_CASE_PROOF_REQUIRED')
        case_sensitive=True
    with zipfile.ZipFile(archive) as z:
        infos=z.infolist();require(infos and len(infos)<=100000,'ARCHIVE_ENTRY_LIMIT')
        require(sum(x.file_size for x in infos)<=maximum,'ARCHIVE_EXPANSION_LIMIT')
        names=[];tops=set()
        for x in infos:
            p=PurePosixPath(x.filename.rstrip('/'));mode=x.external_attr>>16
            require(not p.is_absolute() and '..' not in p.parts and '\\' not in x.filename and ':' not in x.filename and str(p)==x.filename.rstrip('/')
                    and not x.flag_bits&1 and stat.S_IFMT(mode) in (0,stat.S_IFREG,stat.S_IFDIR,stat.S_IFLNK),'ARCHIVE_UNSAFE_ENTRY')
            tops.add(p.parts[0]);names.append(p)
        validate_archive_names([str(p) for p in names],case_sensitive=case_sensitive)
        require(not strip_top or len(tops)==1,'ARCHIVE_TOP_DIRECTORY')
        dest.mkdir(parents=True)
        links=[]
        for info,p in zip(infos,names):
            parts=p.parts[1:] if strip_top else p.parts
            if not parts:continue
            target=dest.joinpath(*parts)
            if info.is_dir():target.mkdir(parents=True,exist_ok=True);continue
            target.parent.mkdir(parents=True,exist_ok=True)
            if stat.S_IFMT(info.external_attr>>16)==stat.S_IFLNK:
                require(info.file_size<4096,'ARCHIVE_LINK_LIMIT')
                link=z.read(info).decode('utf-8');require(link and not PurePosixPath(link).is_absolute() and '\\' not in link and ':' not in link,'ARCHIVE_LINK_UNSAFE')
                require((target.parent/link).resolve().is_relative_to(dest.resolve()),'ARCHIVE_LINK_ESCAPE')
                links.append((target,link));continue
            with z.open(info) as src,target.open('xb') as out:shutil.copyfileobj(src,out,1024**2)
            target.chmod(0o755 if info.external_attr>>16&0o111 else 0o644)
        for target,link in links:target.symlink_to(link)
        for target,link in links:require(target.resolve(strict=True).is_relative_to(dest.resolve()),'ARCHIVE_LINK_ESCAPE')

def run_setup(argv,monitor,logroot,name,timeout=600):
    """Only trusted fixed tool preparation, never project or downloaded scripts."""
    start=time.monotonic();p=None
    with (logroot/(name+'.stdout')).open('xb') as out,(logroot/(name+'.stderr')).open('xb') as err:
        try:
            p=subprocess.Popen(argv,stdin=subprocess.DEVNULL,stdout=out,stderr=err,start_new_session=True)
            while p.poll() is None:
                require(time.monotonic()-start<timeout,'SETUP_TIMEOUT');monitor.sample()
                require(out.tell()+err.tell()<8*1024**2,'SETUP_OUTPUT_LIMIT');time.sleep(1)
            require(time.monotonic()-start<timeout,'SETUP_TIMEOUT')
            require(os.fstat(out.fileno()).st_size+os.fstat(err.fileno()).st_size<8*1024**2,'SETUP_OUTPUT_LIMIT')
            monitor.sample()
            if p.returncode!=0:
                out.flush();err.flush()
                summary=safe_summary(read_plain(logroot/(name+'.stdout'),8*1024**2)+read_plain(logroot/(name+'.stderr'),8*1024**2))
                raise ExecutionError('SETUP_'+name.upper().replace('-','_')+'_FAILED',summary)
        finally:
            if p is not None and p.poll() is None:
                os.killpg(p.pid,9);p.wait(timeout=15)
    return {'step':name,'exitCode':p.returncode,'elapsedSeconds':round(time.monotonic()-start,3)}

def snapshot(root,*,allow_links=False):
    """Stable byte inventory; npm links must stay within its own public tree."""
    root=Path(root);result={};total=0
    for directory,dirs,files in os.walk(root,followlinks=False):
        for name in sorted(dirs+files):
            p=Path(directory)/name;rel=p.relative_to(root).as_posix();s=p.lstat()
            require(len(result)<200000,'INPUT_INVENTORY_LIMIT')
            if stat.S_ISLNK(s.st_mode):
                require(allow_links and p.resolve(strict=True).is_relative_to(root.resolve()),'INPUT_SYMLINK_ESCAPE')
                result[rel]={'link':os.readlink(p)}
            elif stat.S_ISDIR(s.st_mode):continue
            else:
                require(stat.S_ISREG(s.st_mode) and s.st_nlink==1 and s.st_size<=512*1024**2,'INPUT_SPECIAL_FILE')
                total+=s.st_size;require(total<4*GIB,'INPUT_INVENTORY_BYTES')
                result[rel]={'bytes':s.st_size,'sha256':sha(p.read_bytes())}
    return result

def generated_roots(inputs):
    parents={PurePosixPath(p).parent for p in inputs if PurePosixPath(p).name in GRADLE_PROJECT_MARKERS}
    candidates={str(p/name) for p in parents for name in GENERATED}
    return sorted(r for r in candidates if not any(p==r or p.startswith(r+'/') for p in inputs))

def generated_path(path,roots):
    return any(path==r or path.startswith(r+'/') for r in roots)

def validate_npm_lock(raw):
    lock=json.loads(raw);require(lock.get('lockfileVersion')==3 and isinstance(lock.get('packages'),dict),'NPM_LOCK_SCHEMA')
    count=0
    for path,row in lock['packages'].items():
        if not path:continue
        require(path.startswith('node_modules/') and '..' not in PurePosixPath(path).parts and not row.get('link'),'NPM_LOCK_PATH')
        require(re.fullmatch(r'https://registry\.npmjs\.org/[A-Za-z0-9@._~/-]+\.tgz',row.get('resolved','')),'NPM_PUBLIC_REGISTRY')
        integrity=row.get('integrity','');require(integrity.startswith('sha512-'),'NPM_SRI_REQUIRED')
        try:decoded=base64.b64decode(integrity[7:],validate=True)
        except ValueError:raise ExecutionError('NPM_SRI_ENCODING') from None
        require(len(decoded)==64,'NPM_SRI_LENGTH');count+=1
    require(count>0,'NPM_LOCK_EMPTY')
    return {'lockSha256':sha(raw),'tarballEntries':count,'requiredRegistry':'https://registry.npmjs.org',
            'integrity':'Every tarball has SHA512 SRI; npm ci enforces archive integrity; lifecycle scripts disabled.'}

def verify_source(root,baseline,node_baseline=None,*,observation=False):
    all_files=snapshot(root,allow_links=True)
    roots=generated_roots(set(baseline)|{'node_modules/'+p for p in (node_baseline or {})})
    original={p:r for p,r in all_files.items() if not p.startswith('node_modules/')}
    for p,row in baseline.items():require(original.get(p)==row,'SOURCE_BYTES_CHANGED')
    require(all(p in baseline or generated_path(p,roots) or observation and p==OBSERVED_POLICY for p in original),'SOURCE_UNEXPECTED_ENTRY')
    if node_baseline is not None:
        current={p[len('node_modules/'):]:r for p,r in all_files.items() if p.startswith('node_modules/')}
        require(all(current.get(p)==r for p,r in node_baseline.items()),'NODE_BYTES_CHANGED')
        require(all(p in node_baseline or generated_path('node_modules/'+p,roots) for p in current),'NODE_UNEXPECTED_ENTRY')
    return {'status':'SOURCE_AND_NODE_INPUTS_UNCHANGED','sourceFiles':len(baseline),'nodeFiles':len(node_baseline or {}),
            'sourceInventorySha256':sha(isolation.canonical_bytes(baseline)),
            'nodeInventorySha256':sha(isolation.canonical_bytes(node_baseline or {}))}

GRADLE_PROJECT_MARKERS={'build.gradle','build.gradle.kts','settings.gradle','settings.gradle.kts'}


def gradle_project_directories(paths):
    """Exact public input roots; arbitrary source directories stay unwritable."""
    require(all(not PurePosixPath(p).is_absolute() and '..' not in PurePosixPath(p).parts and '\\' not in p for p in paths),'GRADLE_PROJECT_DIRECTORY_PLAN')
    result={str(PurePosixPath(p).parent) for p in paths if PurePosixPath(p).name in GRADLE_PROJECT_MARKERS}
    require('android' in result and '.' not in result and len(result)<=512,'GRADLE_PROJECT_DIRECTORY_PLAN')
    return sorted(result)


def freeze_inputs(source,*,observation=False):
    """Writable sticky Gradle roots, root-owned immutable files and parents."""
    inventory=snapshot(source,allow_links=True)
    projects=gradle_project_directories(inventory)
    output_roots=generated_roots(inventory)
    script=r'''import json,os,re,stat,sys
from pathlib import Path
r=Path(sys.argv[1]);assert re.fullmatch(r'/(?:mnt|tmp)/lr03-[a-f0-9]{20}/work/source',str(r)) and not r.is_symlink()
projects=json.loads(sys.argv[3]);assert 'android' in projects and len(projects)<=512
assert all(not Path(p).is_absolute() and '..' not in Path(p).parts for p in projects)
outputs=json.loads(sys.argv[4]);assert all(not Path(p).is_absolute() and '..' not in Path(p).parts for p in outputs)
def generated(p):
 rel=p.relative_to(r).as_posix();return any(rel==q or rel.startswith(q+'/') for q in outputs)
all_dirs=[];seen=[]
for d,dirs,files in os.walk(r,followlinks=False):
 p=Path(d)
 if generated(p):
  dirs[:]=[];continue
 all_dirs.append(p)
 for n in dirs:
  q=p/n
  if q.is_symlink():os.chown(q,0,0,follow_symlinks=False)
 for n in files:
  q=p/n;s=q.lstat()
  if stat.S_ISLNK(s.st_mode):os.chown(q,0,0,follow_symlinks=False);continue
  assert stat.S_ISREG(s.st_mode) and s.st_nlink==1
  if sys.argv[2]=='observation' and q==r/'android/gradle/verification-metadata.xml':
   os.chown(q,10001,10001);os.chmod(q,0o644)
  else:
   os.chown(q,0,0);os.chmod(q,0o555 if s.st_mode&0o111 else 0o444)
 if p.relative_to(r).as_posix() in projects:
  seen.append(p.relative_to(r).as_posix())
  for n in ('build','.gradle','.cxx','.kotlin'):
   q=p/n
   if q.relative_to(r).as_posix() not in outputs:continue
   if not q.exists():q.mkdir()
   assert q.is_dir() and not q.is_symlink()
   os.chown(q,10001,10001);os.chmod(q,0o755)
for p in sorted(all_dirs,key=lambda p:len(p.parts),reverse=True):
 writable=p.relative_to(r).as_posix() in projects or sys.argv[2]=='observation' and p==r/'android/gradle'
 os.chown(p,0,0);os.chmod(p,0o1777 if writable else 0o555)
assert sorted(seen)==sorted(projects)
print(json.dumps({'boundary':'ROOT_OWNED_STICKY_WRITABLE_PROJECT_DIRS_READONLY_INPUT_FILES','projectDirectories':sorted(projects),'projectMode':'01777','inputFileModes':['0444','0555'],'sourceAndNodeHashChecksRequired':True,'observationPolicyWritable':sys.argv[2]=='observation'}))
'''
    r=subprocess.run(['sudo','-n','python3','-c',script,str(source),'observation' if observation else 'strict',json.dumps(projects),json.dumps(output_roots)],stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=90)
    require(r.returncode==0 and len(r.stdout)<=64*1024,'INPUT_FREEZE_FAILED')
    proof=json.loads(r.stdout)
    require(proof.get('projectDirectories')==projects and proof.get('projectMode')=='01777','INPUT_FREEZE_PROOF')
    return proof

def command_map():
    base=['/tools/gradle/bin/gradle','--project-dir','/work/source/android',':app:bundleRelease',
      '--no-daemon','--no-configuration-cache','--no-build-cache','--no-problems-report','--max-workers','2','--console=plain',
      '-PveroryRecovery03UnsignedAab=true','-PreactNativeArchitectures=arm64-v8a',
      '-Pandroid.builder.sdkDownload=false','-Porg.gradle.java.installations.auto-download=false',
      '-Porg.gradle.java.installations.auto-detect=false','-Porg.gradle.java.installations.paths=/tools/jdk17,/tools/jdk21',
      '-Duser.home=/work/home','-Djava.io.tmpdir=/work/temp',
      '-Dorg.gradle.jvmargs=-Xmx2048m -XX:MaxMetaspaceSize=512m -Duser.home=/work/home -Djava.io.tmpdir=/work/temp',
      '-Pkotlin.compiler.execution.strategy=in-process']
    base+=['-P'+x+'=false' for x in unsigned.FEATURE_FLAGS]
    aab='/work/source/android/app/build/outputs/bundle/release/app-release.aab'
    return {'npm':['/tools/node/bin/node','/tools/node/lib/node_modules/npm/bin/npm-cli.js','ci','--ignore-scripts','--no-audit','--no-fund','--fetch-retries=0'],
      'gradle-observation':base+['--gradle-user-home','/work/gradle-home1','--project-cache-dir','/work/projectcache1','--write-verification-metadata','sha256'],
      'gradle-strict':base+['--gradle-user-home','/work/gradle-home2','--project-cache-dir','/work/projectcache2','--dependency-verification=strict','--rerun-tasks'],
      'aab-validate':['/tools/jdk17/bin/java','-jar','/work/audit/bundletool.jar','validate','--bundle='+aab],
      'aab-manifest':['/tools/jdk17/bin/java','-jar','/work/audit/bundletool.jar','dump','manifest','--bundle='+aab,'--module=base'],
      'aab-certificates':['/tools/jdk17/bin/java','/work/audit/UnsignedRead.java',aab]}

def safe_summary(raw):
    """Prefer actual failure sections and nested causes within a fixed safe cap."""
    text=raw.decode('utf-8','replace')
    # A private-key header makes its entire PEM body sensitive, including a
    # truncated/unterminated body. Never redact only the BEGIN/END lines.
    text=re.sub(r'-----BEGIN[ \t]+((?:[A-Z0-9]+[ \t]+)*PRIVATE[ \t]+KEY)-----.*?(?:-----END[ \t]+\1-----|\Z)',
                '[REDACTED_PRIVATE_KEY_PEM]',text,flags=re.I|re.S)
    lines=[];all_lines=text.splitlines();groups=[]
    headings=[i for i,line in enumerate(all_lines) if re.match(r'^\s*\*\s*What went wrong:\s*$',line,re.I)]
    boundary=re.compile(r'^\s*(?:\*\s*(?:Try|Exception is|Get more help):|BUILD (?:FAILED|SUCCESSFUL)|={5,}|FAILURE:|\d+:\s+Task failed)',re.I)
    for number,start in enumerate(headings):
        end=headings[number+1] if number+1<len(headings) else len(all_lines)
        block=[]
        for i in range(start,end):
            if i>start and boundary.match(all_lines[i]):break
            if all_lines[i].strip():block.append(i)
        # Gradle stack traces may put the deepest cause after '* Exception is:'.
        # Retain the cause message, never an unbounded stack trace.
        block+= [i for i in range(start,end) if re.match(r'^\s*Caused by:',all_lines[i],re.I) and i not in block]
        causes=[i for i in block if re.match(r'^\s*(?:Caused by:|>\s*)',all_lines[i],re.I)]
        priority=block[:2]+list(reversed(causes))+block[2:]
        groups.append(list(dict.fromkeys(priority)))
    if not groups:
        # Anchor short markers: the former unanchored 'E:' matched 'Here:' and
        # 'release:', allowing startup notes to exhaust all sixteen slots.
        diagnostic=re.compile(r'^\s*(?:FAILURE:|(?:e|error):|CMake Error|Caused by:|A problem occurred|Plugin \[|Could not|Execution failed|E:)',re.I)
        detail=re.compile(r'plugin artifact|Searched in the following repositories|UnknownHostException|SSLHandshakeException|PKIX|timed out|Connection reset|Connection refused|trustAnchors|status code|HTTP [45][0-9][0-9]',re.I)
        selected=set()
        for i,line in enumerate(all_lines):
            if not re.match(r'^\s*(?:warning:|w:)',line,re.I) and (diagnostic.search(line) or detail.search(line)):
                selected.update(j for j in range(i,min(i+4,len(all_lines))) if all_lines[j].strip())
        if selected:groups=[sorted(selected)]
    # Round-robin keeps separate Gradle failures represented; within each,
    # the main message and deepest nested causes precede optional context.
    selected=[];offset=0
    while len(selected)<16 and any(offset<len(group) for group in groups):
        for group in groups:
            if offset<len(group) and group[offset] not in selected:selected.append(group[offset])
            if len(selected)==16:break
        offset+=1
    candidates=set(i for group in groups for i in group)
    for i in sorted(selected):
        line=all_lines[i]
        line=re.sub(r'https?://[^\s<>\x22]+','[PUBLIC_URL]',line)
        line=re.sub(r'(?:[A-Za-z]:[\\/]|/(?:home|mnt|tmp|work|opt|usr)/)[^\s\x22\x27]+','[PATH]',line)
        line=re.sub(r'(?:sk-[A-Za-z0-9_-]+|gh[pousr]_[A-Za-z0-9_]+|AIza[A-Za-z0-9_-]+)','[REDACTED]',line)
        if re.search(r'password|secret|credential|token\s*[:=]|private.key|authorization|bearer|cookie|api[_ -]?key',line,re.I):line='[REDACTED_SENSITIVE_ERROR_LINE]'
        line=re.sub(r'[\x00-\x1f\x7f]',' ',line)[:400];lines.append(line)
    categories=[]
    for name,pattern in [('PLUGIN_RESOLUTION',r'plugin \[|plugin artifact'),('DNS',r'UnknownHostException'),
                         ('TLS',r'SSLHandshakeException|PKIX|trustAnchors'),('CONNECTION_REFUSED',r'Connection refused'),
                         ('TIMEOUT',r'timed out'),('HTTP_STATUS',r'status code|HTTP [45][0-9][0-9]')]:
        if re.search(pattern,text,re.I):categories.append(name)
    return {'lines':lines,'categories':categories,'rootCauseConfirmed':False,'rawLogSha256':sha(raw),'rawLogBytes':len(raw),'rawLogPublished':False,
            'selection':'FAILURE_BLOCKS_FIRST_WITH_NESTED_CAUSES' if headings else 'ANCHORED_DIAGNOSTICS',
            'failureBlocksDetected':len(headings),'truncated':len(candidates)>len(selected),'omittedCandidateLines':len(candidates)-len(selected)}

def retry_reason(raw):
    """Only observed dependency verification failure may justify the second call."""
    low=raw.lower()
    return 'OBSERVED_DEPENDENCY_POLICY_COMPLETED' if b'dependency verification failed' in low else None

def validate_cache_relocation_scope(source,dest):
    source=Path(source);dest=Path(dest)
    match=re.fullmatch(r'(/(?:mnt|tmp)/lr03-[a-f0-9]{20}/work)/gradle-home1/caches/modules-2/files-2\.1',str(source))
    require(match and str(dest)==match.group(1)+'/gradle-home2/caches/modules-2/files-2.1','CACHE_RELOCATION_SCOPE')
    for path in (source,dest):
        for parent in path.parents:require(not parent.is_symlink(),'CACHE_RELOCATION_PARENT_LINK')

def seed_verified_cache(source,dest,provenance,*,monitor=None,relocate=False):
    if relocate:validate_cache_relocation_scope(source,dest)
    require(not Path(dest).exists(),'SECOND_CACHE_ALREADY_EXISTS');Path(dest).mkdir(parents=True)
    approved={(x['group'],x['module'],x['version'],x['name']):x['sha256'] for x in provenance}
    rows,_=verification._cache_inventory(source);copied=[]
    require(len(approved)==len(provenance),'SECOND_CACHE_DUPLICATE_PROVENANCE')
    checked=[]
    for key,p,size,hashdir in rows:
        if monitor is not None:monitor.sample()
        raw=verification._stable_bytes(p,size);require(approved.get(key)==sha(raw),'SECOND_CACHE_NOT_VERIFIED')
        checked.append((key,p,size,plain(p)))
    if relocate:
        require(set(approved)=={row[0] for row in rows},'CACHE_RELOCATION_PROVENANCE_SET')
        require(Path(source).stat().st_dev==Path(dest).stat().st_dev,'CACHE_RELOCATION_CROSS_FILESYSTEM')
    remaining=0 if relocate else sum(row[2] for row in rows)
    if monitor is not None:
        resources=monitor.sample()
        require(resources['freeBytes']-remaining>=isolation.LIMITS['runtimeFreeBytes'],'SECOND_CACHE_PROJECTED_FREE_SPACE')
        require(resources['cumulativeStoredBytes']+remaining<isolation.LIMITS['storedBytes']-isolation.STOP_RESERVES['storedBytes'],'SECOND_CACHE_PROJECTED_STORAGE_LIMIT')
    for key,p,size,before in checked:
        if monitor is not None:monitor.sample()
        raw=verification._stable_bytes(p,size);require(approved.get(key)==sha(raw),'SECOND_CACHE_NOT_VERIFIED')
        rel=p.relative_to(source);target=Path(dest)/rel;target.parent.mkdir(parents=True,exist_ok=True)
        require(not target.exists() and not target.is_symlink(),'CACHE_RELOCATION_DESTINATION_EXISTS')
        if relocate:
            require((plain(p).st_dev,plain(p).st_ino)==(before.st_dev,before.st_ino),'CACHE_RELOCATION_SOURCE_CHANGED')
            os.rename(p,target);after=plain(target)
            require((before.st_dev,before.st_ino)==(after.st_dev,after.st_ino) and sha(read_plain(target,size))==approved[key],'CACHE_RELOCATION_CHANGED')
        else:
            with target.open('xb') as f:f.write(raw)
        copied.append({'path':rel.as_posix(),'sha256':sha(raw),'bytes':size})
        if monitor is not None:monitor.sample()
    return {'files':len(copied),'bytes':sum(r['bytes'] for r in copied),'inventorySha256':sha(isolation.canonical_bytes(copied)),
            'compiledMetadataCopied':False,'initScriptsCopied':False,'mode':'VERIFIED_SAME_FILESYSTEM_RENAME' if relocate else 'VERIFIED_COPY',
            'deletedFiles':0,'sourceRelativeRoot':'work/gradle-home1/caches/modules-2/files-2.1',
            'destinationRelativeRoot':'work/gradle-home2/caches/modules-2/files-2.1','relocatedFiles':copied if relocate else []}

def generated_quarantine_plan(source,source_baseline,node_baseline):
    """Only Gradle project output roots containing zero immutable input files."""
    source=Path(source)
    inputs=set(source_baseline)|{'node_modules/'+p for p in node_baseline}
    parents={PurePosixPath(p).parent for p in inputs if PurePosixPath(p).name in GRADLE_PROJECT_MARKERS}
    candidates=sorted({str(p/name) for p in parents for name in GENERATED},key=lambda x:(len(PurePosixPath(x).parts),x))
    selected=[]
    for rel in candidates:
        target=source/rel
        if not target.exists():continue
        require(not target.is_symlink() and target.is_dir() and target.resolve().is_relative_to(source.resolve()),'GENERATED_ROOT_BOUNDARY')
        for parent in target.parents:
            if parent==source:break
            require(not parent.is_symlink(),'GENERATED_ROOT_PARENT_LINK')
        require(not any(p==rel or p.startswith(rel+'/') for p in inputs),'GENERATED_ROOT_CONTAINS_INPUT')
        if any(rel.startswith(p+'/') for p in selected):continue
        selected.append(rel)
    return selected

QUARANTINE_SCRIPT=r'''import hashlib,json,os,re,stat,sys
from pathlib import Path,PurePosixPath
p=json.load(sys.stdin);source=Path(p['source']);destination=Path(p['destination'])
assert re.fullmatch(r'/(?:mnt|tmp)/lr03-[a-f0-9]{20}/work/source',str(source))
task=source.parent.parent
assert destination==task/'tools/observation-generated' and not destination.exists()
assert source.resolve(strict=True)==source and not source.is_symlink()
for x in (task,task/'tools'):assert x.resolve(strict=True)==x and not x.is_symlink()
destination.mkdir(mode=0o755);rows=[];total_files=0;total_bytes=0
for rel in p['roots']:
 q=PurePosixPath(rel);assert not q.is_absolute() and '..' not in q.parts and q.name in ('build','.gradle','.cxx','.kotlin')
 origin=source/rel;target=destination/rel
 assert origin.is_dir() and not origin.is_symlink() and origin.resolve(strict=True)==origin
 for ancestor in origin.parents:
  assert not ancestor.is_symlink()
  if ancestor==source:break
 entries=[];size=0;count=0
 for folder,dirs,files in os.walk(origin,followlinks=False):
  for name in sorted(dirs+files):
   item=Path(folder)/name;s=item.lstat();name=item.relative_to(origin).as_posix()
   if stat.S_ISDIR(s.st_mode):continue
   count+=1;total_files+=1;assert total_files<=200000
   if stat.S_ISLNK(s.st_mode):
    assert item.resolve(strict=True).is_relative_to(source)
    entries.append({'path':name,'link':os.readlink(item)})
   else:
    assert stat.S_ISREG(s.st_mode) and s.st_nlink==1
    size+=s.st_size;total_bytes+=s.st_size;assert total_bytes<10*1024**3
    h=hashlib.sha256()
    with item.open('rb') as f:
     while True:
      b=f.read(1024**2)
      if not b:break
      h.update(b)
    entries.append({'path':name,'bytes':s.st_size,'sha256':h.hexdigest()})
 target.parent.mkdir(parents=True,exist_ok=True);assert not target.exists()
 before=origin.stat();os.rename(origin,target);after=target.stat()
 assert (before.st_dev,before.st_ino)==(after.st_dev,after.st_ino)
 origin.mkdir(mode=0o755);os.chown(origin,10001,10001)
 assert not list(origin.iterdir())
 rows.append({'path':rel,'preservedUnder':'tools/observation-generated/'+rel,'files':count,'bytes':size,
  'inventorySha256':hashlib.sha256(json.dumps(sorted(entries,key=lambda r:r['path']),sort_keys=True,separators=(',',':')).encode()).hexdigest()})
result={'status':'OBSERVATION_GENERATED_OUTPUTS_PRESERVED_AND_REMOVED_FROM_ACTIVE_TREE','roots':rows,'files':total_files,'bytes':total_bytes,'deletedFiles':0,'compiledOutputsReused':False}
with (destination/'quarantine-receipt.json').open('x') as f:json.dump(result,f,sort_keys=True)
print(json.dumps(result,sort_keys=True))
'''

def quarantine_generated(source,source_baseline,node_baseline,destination):
    roots=generated_quarantine_plan(source,source_baseline,node_baseline)
    request={'source':str(source),'destination':str(destination),'roots':roots}
    result=subprocess.run(['sudo','-n','python3','-c',QUARANTINE_SCRIPT],input=json.dumps(request).encode(),
                          stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=180)
    require(result.returncode==0 and len(result.stdout)<2*1024**2,'GENERATED_QUARANTINE_FAILED')
    proof=json.loads(result.stdout);require(proof.get('compiledOutputsReused') is False and proof.get('deletedFiles')==0,'GENERATED_QUARANTINE_PROOF')
    return proof

def _set_public_permissions(root):
    for directory,dirs,files in os.walk(root,followlinks=False):
        Path(directory).chmod(0o777)
        for name in files:
            p=Path(directory)/name;require(not p.is_symlink(),'PREPARED_LINK');p.chmod(0o666)

def initialize_android_preferences(work):
    """A fresh task-owned preferences root; never the host/user Android home."""
    target=Path(work)/'android-user-home'
    target.mkdir(mode=0o700)
    os.chown(target,10001,10001)
    target.chmod(0o700)
    require(not target.is_symlink() and not list(target.iterdir()),'ANDROID_PREFERENCES_NOT_EMPTY')
    return target

def protected_empty_directory(path):
    p=Path(path);s=p.lstat()
    require(stat.S_ISDIR(s.st_mode) and not p.is_symlink() and s.st_uid==os.getuid()
            and s.st_mode&0o022==0 and not list(p.iterdir()),'PROTECTED_DIRECTORY_CHANGED')

def select_task_volume(prior_stored_bytes=0):
    candidates=[]
    for name in ('/mnt','/tmp'):
        path=Path(name)
        require(path.resolve(strict=True)==path and path.is_dir() and not path.is_symlink(),'TASK_VOLUME_IDENTITY')
        candidates.append({'path':name,'device':path.stat().st_dev,'freeBytes':shutil.disk_usage(path).free})
    selected=max(candidates,key=lambda row:row['freeBytes'])
    require(selected['freeBytes']>=12*GIB,'TASK_ENTRY_FREE_SPACE')
    admission=capacity_admission(free_bytes=selected['freeBytes'],current_stored_bytes=0,
                                 prior_stored_bytes=prior_stored_bytes,entry=True)
    return Path(selected['path']),{'candidates':candidates,'selected':selected['path'],
                                 'capacityAdmission':admission,'existingFilesChanged':False}

def final_source_verification(source,source_baseline,node_baseline,stop):
    require(isinstance(stop,dict) and stop.get('stopped') is True and stop.get('remainingContainerProcesses')==0,
            'FINAL_INPUT_CHECK_REQUIRES_CONFIRMED_STOP')
    result=verify_source(source,source_baseline,node_baseline,observation=OBSERVED_POLICY not in source_baseline)
    return {**result,'afterConfirmedStop':True,'observedUtc':dt.datetime.now(dt.timezone.utc).isoformat(),
            'nodeBaselineAvailable':node_baseline is not None}

def publish_verified_candidate(output,payload,receipt,source_proof):
    """Expose a complete AAB only after all terminal checks have succeeded."""
    stop=receipt.get('finalStop',{});inputs=source_proof.get('finalVerification',{})
    resources=receipt.get('finalResources',{})
    require(receipt.get('status')=='UNSIGNED_AAB_CANDIDATE_VERIFIED' and not receipt.get('failure')
            and not receipt.get('resourceFailure') and not receipt.get('inputIntegrityFailure')
            and stop.get('stopped') is True and stop.get('remainingContainerProcesses')==0
            and inputs.get('status')=='SOURCE_AND_NODE_INPUTS_UNCHANGED'
            and inputs.get('afterConfirmedStop') is True and inputs.get('nodeBaselineAvailable') is True
            and resources.get('status')=='WITHIN_LIMITS','CANDIDATE_FINAL_GATES_NOT_PASSED')
    require(type(payload) is bytes and 0<len(payload)<=200*1024**2
            and sha(payload)==receipt.get('strictAabSha256'),'CANDIDATE_MEMORY_BYTES_INVALID')
    floor=isolation.LIMITS['runtimeFreeBytes'];cumulative=resources.get('cumulativeStoredBytes')
    require(type(cumulative) is int and cumulative+len(payload)<isolation.LIMITS['storedBytes']-isolation.STOP_RESERVES['storedBytes'],
            'CANDIDATE_PUBLICATION_STORAGE_LIMIT')
    output=Path(output);destination=output/'candidate.aab'
    pending=output.parent/(output.name+'-candidate.pending')
    require(not destination.exists() and not pending.exists(),'CANDIDATE_PUBLICATION_ALREADY_EXISTS')
    require(shutil.disk_usage(output).free>=floor+len(payload),'CANDIDATE_PUBLICATION_FREE_SPACE')
    # A failed/partial copy stays beside the publication directory, whose exact
    # filename allowlist must still permit receipt publication on failure.
    with pending.open('xb') as stream:stream.write(payload);stream.flush();os.fsync(stream.fileno())
    require(sha(read_plain(pending,200*1024**2))==receipt['strictAabSha256'],'CANDIDATE_PUBLICATION_DIGEST')
    free=shutil.disk_usage(output).free
    require(free>=floor and not destination.exists(),'CANDIDATE_PUBLICATION_FREE_SPACE')
    os.rename(pending,destination)
    return {'publishedAfterFinalChecks':True,'bytes':len(payload),'sha256':receipt['strictAabSha256'],
            'cumulativeStoredBytesIncludingPublication':cumulative+len(payload),'outputVolumeFreeBytesAfterCopy':free}

def install_receipt_signal_handlers(receipt):
    previous={}
    def interrupted(number,frame):
        receipt['interruption']={'signal':signal.Signals(number).name,'receiptPreservation':'best_effort; SIGKILL cannot be handled'}
        for name in (signal.SIGTERM,signal.SIGINT):signal.signal(name,signal.SIG_IGN)
        raise ExecutionError('CONTROLLER_SIGNAL_'+signal.Signals(number).name)
    for name in (signal.SIGTERM,signal.SIGINT):previous[name]=signal.signal(name,interrupted)
    return previous

def execute(args):
    os.umask(0o022)
    output=Path(args.output);require(not output.exists(),'OUTPUT_ALREADY_EXISTS');output.mkdir()
    output.chmod(0o755)
    receipt={'task':workflow.TASK,'authorization':workflow.AUTHORIZATION,'status':'BLOCKED','step':'host-preflight','gradleStarts':0,'npmStarts':0,
             'signedAabApprovalUsed':0,'oldRecovery02A3Used':0,'AAB_READY':False,'PRODUCTION_NO_GO':True,'steps':[],
             'networkBoundary':'Public HTTPS/DNS; destination allowlist not enforced. Host/private network denied by isolated controller.',
             'storageBoundary':'Host sampling with reserve, not a kernel byte quota.'}
    ctl=None;monitor=None;source_proof={};dependency={};aab_proof={};root=None
    source=None;source_baseline=None;node_baseline=None;aab_payload=None;previous_signals=install_receipt_signal_handlers(receipt)
    try:
        baseline=isolation.capture_baseline()
        require(os.getuid()==0,'TRUSTED_CONTROLLER_ROOT_REQUIRED')
        payload=Path(args.payload);manifest=workflow.manifest_check(json.loads(read_plain(payload/'INPUTS.json',8*1024**2)))
        receipt['executionSession']=manifest['executionSession']
        carry=manifest['carryover']
        require(args.prior_stored_bytes==carry['priorStoredBytes'] and args.prior_gradle_starts==carry['priorGradleStarts']
                and args.prior_storage_complete=='true','CARRYOVER_ARGUMENT_BINDING')
        receipt['priorStoredBytes']=args.prior_stored_bytes;receipt['priorGradleStarts']=args.prior_gradle_starts
        receipt['priorStorageEvidence']=carry
        volume,volume_proof=select_task_volume(args.prior_stored_bytes);receipt['taskVolume']=volume_proof
        root=volume/('lr03-'+secrets.token_hex(10));require(not root.exists(),'TASK_ROOT_EXISTS')
        create=subprocess.run(['sudo','-n','install','-d','-m','0700','-o',str(os.getuid()),'-g',str(os.getgid()),'--',str(root)],
                              stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=10)
        require(create.returncode==0 and root.is_dir() and not root.is_symlink(),'TASK_ROOT_CREATE_FAILED')
        work=root/'work';work.mkdir();tools=root/'tools';tools.mkdir()
        monitor=SetupMonitor(root,baseline,args.started_utc,args.prior_rx_bytes,args.prior_stored_bytes);receipt['taskEntryResources']=monitor.sample(entry=True)
        require(manifest['appSha']==unsigned.APP_SHA and manifest['runnerSha']==unsigned.RUNNER_SHA,'SOURCE_BINDING')
        receipt.update({'sourceSha':manifest['appSha'],'implementationSha':manifest['implementationSha'],'frozenRunnerSha':manifest['runnerSha']})
        source=work/'source';source.mkdir()
        for row in manifest['files']:
            path=row['path'];require(unsigned.source_allowed(path),'SOURCE_PATH')
            raw=read_plain(payload/'source'/path,8*1024**2);unsigned.validate_public_payload(path,raw)
            require(sha(raw)==row['sha256'] and len(raw)==row['bytes'],'SOURCE_DIGEST')
            target=source/path;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(raw)
        patch=unsigned.patch_unsigned_sources({p:(source/p).read_bytes() for p in unsigned.SOURCE_SHA256})
        for p,raw in patch['files'].items():(source/p).write_bytes(raw)
        source_baseline=snapshot(source)
        source_proof={'sourceSha':unsigned.APP_SHA,'frozenRunnerSha':unsigned.RUNNER_SHA,'copyPatch':patch['proof'],'inputFiles':len(source_baseline),'checks':[]}
        receipt['step']='public-tools-prepare';downloads=[];receipt['downloads']=downloads
        case_proof=prove_case_sensitive(tools/'case-sensitivity-proof');receipt['toolFilesystemCaseProof']=case_proof
        gp,download_proof=download(GRADLE_URL,None,monitor=monitor,maximum=GRADLE_BYTES,expected_size=GRADLE_BYTES,checksum=GRADLE_SHA,memory=True)
        downloads.append(download_proof)
        try:extract_zip(gp,tools/'gradle',case_proof=case_proof)
        finally:gp.close()
        sdk=tools/'sdk';sdk.mkdir()
        for i,(rel,url,size,pin,revision) in enumerate(SDK):
            archive,download_proof=download(url,None,monitor=monitor,maximum=size,expected_size=size,checksum=pin,algorithm='sha1',memory=True)
            downloads.append(download_proof)
            # Official central-directory evidence: CMake is already rooted at
            # bin/doc/share/source.properties; the other three have one prefix.
            try:extract_zip(archive,sdk/rel,strip_top=rel!='cmake/3.22.1',case_proof=case_proof)
            finally:archive.close()
            props=read_plain(sdk/rel/'source.properties',64*1024).decode('utf-8')
            require(re.search(r'^Pkg\.Revision\s*=\s*'+re.escape(revision)+r'\s*$',props,re.M),'SDK_REVISION')
            monitor.sample()
        # Exact official license text files are already part of SDK archives; no
        # interactive acceptance, sdkmanager, or auto-download is performed.
        receipt['downloads']=downloads
        buildcontext=tools/'image-context';buildcontext.mkdir();(buildcontext/'Dockerfile').write_text(DOCKERFILE,encoding='utf-8')
        setup_logs=root/'setup-logs';setup_logs.mkdir()
        receipt['steps'].append(run_setup(['docker','build','--pull=false','--no-cache','--tag','lr03-'+root.name,'--file',str(buildcontext/'Dockerfile'),str(buildcontext)],monitor,setup_logs,'image-build',600))
        image=isolation.json_command(['docker','image','inspect','lr03-'+root.name])[0]
        image_id=image['Id'];receipt['image']={'base':BASE_IMAGE,'builtConfigId':image_id,'dockerfileSha256':sha(DOCKERFILE.encode()),'aptTrust':'Ubuntu repository signed metadata; installed versions recorded in isolated image, not independently pinned'}
        for name in ('home','temp','gradle-home','gradle-home1','gradle-home2','projectcache1','projectcache2','npm-cache','audit'):(work/name).mkdir()
        _set_public_permissions(work)
        # The child may write inside its assigned directories but cannot rename
        # source/audit/future-cache roots or replace them with host-facing links.
        work.chmod(0o755)
        for name in ('audit','gradle-home2','projectcache2'):(work/name).chmod(0o755)
        initialize_android_preferences(work)
        mounts={'jdk17':str(Path(args.jdk17).resolve(strict=True)),'jdk21':str(Path(args.jdk21).resolve(strict=True)),
                'node':str(Path(args.node_root).resolve(strict=True)),'sdk':str(sdk),'gradle':str(tools/'gradle/gradle-9.3.1'),
                'publicca':str(tools/'publicca')}
        receipt['publicCa']=prepare_public_ca(mounts['jdk17'],mounts['jdk21'],tools/'publicca')
        require((Path(mounts['node'])/'bin/node').is_file() and re.search(r'/22\.[0-9]+\.[0-9]+/x64$',mounts['node']),'NODE22_IDENTITY')
        env={'HOME':'/work/home','TMPDIR':'/work/temp','PATH':'/tools/node/bin:/tools/jdk21/bin:/usr/bin:/bin',
          'JAVA_HOME':'/tools/jdk21','JDK17_HOME':'/tools/jdk17','JDK21_HOME':'/tools/jdk21','ANDROID_HOME':'/tools/sdk','ANDROID_SDK_ROOT':'/tools/sdk',
          'ANDROID_USER_HOME':'/work/android-user-home',
          'JAVA_TOOL_OPTIONS':'-Djavax.net.ssl.trustStore=/tools/publicca/cacerts',
          'GRADLE_USER_HOME':'/work/gradle-home','NPM_CONFIG_CACHE':'/work/npm-cache','CI':'true','LANG':'C.UTF-8','LC_ALL':'C.UTF-8','TZ':'UTC',
          'EXPO_NO_DOTENV':'1','EXPO_NO_TELEMETRY':'1','npm_config_update_notifier':'false'}
        plan=isolation.make_plan(image_digest=image_id,work_root=str(work),task_storage_root=str(root),tool_mounts=mounts,environment=env,
          commands=command_map(),task_started_utc=args.started_utc,baseline=baseline,prior_received_bytes=args.prior_rx_bytes,
          prior_stored_bytes=args.prior_stored_bytes,prior_storage_complete=True,prior_gradle_starts=args.prior_gradle_starts,
          public_ca_sha256=receipt['publicCa']['sha256'])
        ctl=isolation.IsolatedDockerController(plan,str(root/'control'))
        ctl.storage_high_water=max(ctl.storage_high_water,monitor.storage_high_water)
        def run(kind):
            if kind.startswith('gradle-'):
                current=monitor.sample()
                admission=capacity_admission(free_bytes=current['freeBytes'],current_stored_bytes=current['taskAndImagesBytes'],
                                             prior_stored_bytes=current['priorStoredBytes'])
                receipt.setdefault('buildCapacityAdmissions',[]).append({'kind':kind,**admission})
            receipt['step']=kind;preflight=ctl.prepare();receipt['isolationLastProof']=preflight
            if kind.startswith('gradle-'):
                ctl.project_directory_checks();ctl.android_preferences_checks()
                if kind=='gradle-observation':
                    receipt['nativeTools']=ctl.native_tool_checks(node_baseline['hermes-compiler/hermesc/linux64-bin/hermesc']['sha256'])
            result=ctl.run(kind);receipt['steps'].append(result)
            receipt['isolationLastProof']=preflight;receipt['gradleStarts']=ctl.counts['gradle'];receipt['npmStarts']=ctl.counts['npm']
            require(result['stop']['stopped'] and result['stop']['remainingContainerProcesses']==0,'DESCENDANTS_NOT_STOPPED')
            raw=read_plain(ctl.control/(kind+'.stdout'),8*1024**2)+read_plain(ctl.control/(kind+'.stderr'),8*1024**2)
            result['errorSummary']=safe_summary(raw);result.pop('resourceSamples',None)
            require(result['failure'] is None,'ISOLATED_EXECUTION_BOUNDARY_FAILURE')
            return result,raw
        receipt['npmIntegrity']=validate_npm_lock(read_plain(source/'package-lock.json',8*1024**2))
        result,_=run('npm');require(result['exitCode']==0,'NPM_INSTALL_FAILED')
        source_proof['checks'].append(verify_source(source,source_baseline))
        require(not list((work/'home').iterdir()),'NPM_HOME_UNEXPECTED_CONTENT')
        require(not list((work/'android-user-home').iterdir()),'NPM_ANDROID_PREFERENCES_UNEXPECTED_CONTENT')
        (work/'home').chmod(0o555)
        node_baseline=snapshot(source/'node_modules',allow_links=True)
        base=read_plain(payload/'control'/POLICY_PATH,4*1024**2)
        require(sha(base)==verification.BASE_POLICY_SHA256,'BASE_POLICY_PIN')
        policy=source/OBSERVED_POLICY;require(not policy.exists(),'FROZEN_POLICY_ALREADY_EXISTS')
        policy.write_bytes(base)
        source_proof['permissionBoundaries']=[freeze_inputs(source,observation=True)]
        first,firstlog=run('gradle-observation')
        source_proof['checks'].append(verify_source(source,source_baseline,node_baseline,observation=True))
        candidate=source/'android/app/build/outputs/bundle/release/app-release.aab'
        if candidate.exists():receipt['firstAab']={'sha256':sha(read_plain(candidate,200*1024**2)),'bytes':plain(candidate).st_size,'trust':'UNVERIFIED_OBSERVATION_NOT_PUBLISHED'}
        require(first['exitCode']==0 or retry_reason(firstlog) is not None,'OBSERVATION_BUILD_FAILED_NO_SAFE_RETRY')
        receipt['step']='official-observation-verification'
        verified=verification.verify_observed_cache(work/'gradle-home1/caches/modules-2/files-2.1',base,official_fetch(monitor))
        dependency={'summary':verified['summary'],'provenance':verified['provenance'],'observedMetadataTrusted':False}
        observed_policy=read_plain(policy,8*1024**2)
        (tools/'observation-verification-metadata.xml').write_bytes(observed_policy)
        dependency['observedMetadataSha256']=sha(observed_policy)
        # Generated observation metadata is quarantined, never adopted. The
        # trusted policy is written only while the plugin container is stopped.
        replacement=tools/'verified-policy.xml';replacement.write_bytes(verified['xml_bytes'])
        replace_script="import os,re,stat,sys;from pathlib import Path;p=Path(sys.argv[1]);q=Path(sys.argv[2]);assert re.fullmatch(r'/(?:mnt|tmp)/lr03-[a-f0-9]{20}/work/source/android/gradle/verification-metadata.xml',str(p));s=p.lstat();assert stat.S_ISREG(s.st_mode) and s.st_nlink==1 and not p.is_symlink();p.write_bytes(q.read_bytes());os.chown(p,0,0);os.chmod(p,0o444)"
        replaced=subprocess.run(['sudo','-n','python3','-c',replace_script,str(policy),str(replacement)],stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=10)
        require(replaced.returncode==0,'TRUSTED_POLICY_WRITE_FAILED')
        source_baseline['android/gradle/verification-metadata.xml']={'bytes':len(verified['xml_bytes']),'sha256':sha(verified['xml_bytes'])}
        receipt['generatedOutputsQuarantine']=quarantine_generated(source,source_baseline,node_baseline,tools/'observation-generated')
        if 'firstAab' in receipt:
            receipt['firstAab']['preservedUnder']='tools/observation-generated/android/app/build/outputs/bundle/release/app-release.aab'
        source_proof['checks'].append(verify_source(source,source_baseline,node_baseline))
        protected_empty_directory(work/'gradle-home2');protected_empty_directory(work/'projectcache2')
        dependency['secondCache']=seed_verified_cache(work/'gradle-home1/caches/modules-2/files-2.1',work/'gradle-home2/caches/modules-2/files-2.1',verified['provenance'],monitor=monitor,relocate=True)
        _set_public_permissions(work/'gradle-home2');source_proof['permissionBoundaries'].append(freeze_inputs(source))
        (work/'projectcache2').chmod(0o777)
        second,_=run('gradle-strict');source_proof['checks'].append(verify_source(source,source_baseline,node_baseline))
        require(second['exitCode']==0,'STRICT_BUILD_FAILED')
        aab=read_plain(candidate,200*1024**2);receipt['strictAabSha256']=sha(aab)
        receipt['step']='unsigned-aab-audit';audit=work/'audit'
        protected_empty_directory(audit)
        receipt['downloads'].append(download(BUNDLETOOL_URL,audit/'bundletool.jar',monitor=monitor,maximum=50*1024**2,checksum=BUNDLETOOL_SHA,github_release=True))
        with (audit/'UnsignedRead.java').open('x',encoding='utf-8') as f:f.write(JAVA_AUDIT)
        for kind in ('aab-validate','aab-manifest','aab-certificates'):
            result,_=run(kind);require(result['exitCode']==0,'AAB_AUDIT_FAILED')
        require(sha(read_plain(candidate,200*1024**2))==sha(aab),'AAB_CHANGED_DURING_AUDIT')
        aab_proof=verification.inspect_unsigned_aab(aab,read_plain(ctl.control/'aab-manifest.stdout',2*1024**2),json.loads(read_plain(ctl.control/'aab-certificates.stdout',64*1024)))
        aab_proof['signed']=False
        aab_payload=aab
        receipt.update(status='UNSIGNED_AAB_CANDIDATE_VERIFIED',step='complete',strictVerificationPassed=True,
          buildReuse='Second call uses fresh Gradle home/project cache and empty declared Gradle build/.gradle/.cxx/.kotlin roots; observation intermediates preserved outside active source. Verified raw Maven files are relocated with byte/inode proof; compiled caches are not reused.')
    except BaseException as e:
        receipt['failure']=str(e) if isinstance(e,(ExecutionError,isolation.IsolationError,verification.VerificationError,unsigned.UnsignedCopyError,workflow.WorkflowError)) else 'UNEXPECTED_CONTROLLER_FAILURE_'+type(e).__name__
        if isinstance(e,verification.VerificationError):dependency['failureEvidence']=e.evidence
        if isinstance(e,ExecutionError) and e.evidence is not None:receipt['failureSummary']=e.evidence
    finally:
        for name in previous_signals:signal.signal(name,signal.SIG_IGN)
        if ctl is not None:
            try:receipt['finalStop']=ctl.stop()
            except BaseException:receipt['finalStop']={'stopped':False};receipt['status']='BLOCKED';receipt['failure']='FINAL_STOP_UNCONFIRMED'
            receipt['gradleStarts']=ctl.counts['gradle'];receipt['npmStarts']=ctl.counts['npm']
            if source is not None and source_baseline is not None:
                try:
                    source_proof['finalVerification']=final_source_verification(source,source_baseline,node_baseline,receipt['finalStop'])
                except BaseException as error:
                    code=str(error) if isinstance(error,ExecutionError) else type(error).__name__
                    source_proof['finalVerification']={'status':'FAILED_OR_NOT_RUN','reason':code}
                    receipt['inputIntegrityFailure']=code;receipt['status']='BLOCKED'
                    if not receipt.get('failure'):receipt['failure']='FINAL_INPUT_INTEGRITY_NOT_PROVEN'
        if monitor is not None:
            try:receipt['finalResources']=monitor.sample()
            except BaseException as e:
                receipt['resourceFailure']=str(e) if isinstance(e,ExecutionError) else type(e).__name__
                receipt['terminalResourceObservation']=monitor.last
                receipt['status']='BLOCKED'
                if not receipt.get('failure'):receipt['failure']='FINAL_RESOURCE_CHECK_FAILED'
            observed=monitor.storage_high_water
            if ctl is not None:observed=max(observed,getattr(ctl,'storage_high_water',0))
            receipt['storageObservation']={'priorStoredBytes':monitor.prior_stored,'currentObservedHighWaterBytes':observed,
                'cumulativeObservedHighWaterBytes':monitor.prior_stored+observed,'setupSampleCount':monitor.sample_count,
                'measurementComplete':False,'conservativeUpperBoundProven':False,
                'limitation':'Sampled setup/runtime high water is not proof of an absolute peak. Cannot authorize a future VM carry as complete.'}
        if aab_payload is not None and receipt['status']=='UNSIGNED_AAB_CANDIDATE_VERIFIED':
            try:receipt['publication']=publish_verified_candidate(output,aab_payload,receipt,source_proof)
            except BaseException as error:
                receipt['status']='BLOCKED'
                receipt['failure']=str(error) if isinstance(error,ExecutionError) else 'CANDIDATE_PUBLICATION_FAILED_'+type(error).__name__
        receipt['completedUtc']=dt.datetime.now(dt.timezone.utc).isoformat()
        write_json(output/'execution-receipt.json',receipt)
        if source_proof:write_json(output/'source-integrity.json',source_proof)
        if dependency:write_json(output/'dependency-verification.json',dependency)
        if aab_proof:write_json(output/'aab-verification.json',aab_proof)
        for name,handler in previous_signals.items():signal.signal(name,handler)
    return 0 if receipt['status']=='UNSIGNED_AAB_CANDIDATE_VERIFIED' else 2

def main():
    p=argparse.ArgumentParser();p.add_argument('--payload',required=True);p.add_argument('--output',required=True)
    p.add_argument('--jdk17',required=True);p.add_argument('--jdk21',required=True);p.add_argument('--node-root',required=True)
    p.add_argument('--android-sdk',required=True);p.add_argument('--started-utc',required=True);p.add_argument('--prior-rx-bytes',required=True,type=int)
    p.add_argument('--prior-stored-bytes',required=True,type=int);p.add_argument('--prior-gradle-starts',required=True,type=int)
    p.add_argument('--prior-storage-complete',required=True,choices=['true'])
    return execute(p.parse_args())
if __name__=='__main__':raise SystemExit(main())
