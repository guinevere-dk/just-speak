"""Ephemeral GitHub Linux host controller; never run this on the user's PC.

The trusted host owns Docker, counters, command approvals and receipts. Untrusted
npm/Gradle see only the public task mount and exact read-only tool roots. Runtime
proof is required before each invocation; unit tests are not that proof.
"""
from __future__ import annotations

import datetime as dt
import hashlib
import ipaddress
import json
import os
from pathlib import Path, PurePosixPath
import platform
import re
import secrets
import socket
import stat
import subprocess
import time

GIB = 1024**3
LIMITS = dict(taskSeconds=3600, invocationSeconds=1200, receivedBytes=8*GIB,
              storedBytes=10*GIB, entryFreeBytes=12*GIB,
              runtimeFreeBytes=8*GIB+128*1024**2, gradleInvocations=2)
STOP_RESERVES = dict(taskSeconds=300,invocationSeconds=10,receivedBytes=64*1024**2,storedBytes=640*1024**2)
PRIVATE_V4 = ('0.0.0.0/8','10.0.0.0/8','100.64.0.0/10','127.0.0.0/8',
              '169.254.0.0/16','172.16.0.0/12','192.0.0.0/24',
              '192.168.0.0/16','198.18.0.0/15','224.0.0.0/4','240.0.0.0/4')
ENV_KEYS = {'HOME','TMPDIR','TMP','TEMP','PATH','JAVA_HOME','JDK17_HOME','JDK21_HOME',
            'ANDROID_HOME','ANDROID_SDK_ROOT','ANDROID_USER_HOME','GRADLE_USER_HOME','NPM_CONFIG_CACHE',
            'npm_config_cache','CI','LANG','LC_ALL','TZ','GRADLE_OPTS',
            'EXPO_NO_DOTENV','EXPO_NO_TELEMETRY','npm_config_update_notifier','JAVA_TOOL_OPTIONS'}
PUBLIC_CA_OPTION='-Djavax.net.ssl.trustStore=/tools/publicca/cacerts'
FOOJAY_MARKER_SHA256='f133249a18754ae6a1d2701d00d849b1afba7b0683ddb5fc1b18a70071cec2fa'
PUBLIC_TLS_PROBE_SOURCE=r'''import java.io.*;import java.net.*;import java.nio.file.*;import java.security.*;import java.util.*;import javax.net.ssl.*;
class PublicTlsProbe {
 public static void main(String[] args) {
  try {
   if(args.length!=1||!args[0].matches("[a-f0-9]{64}"))throw new Exception("ARGUMENT");
   Path p=Path.of("/tools/publicca/cacerts");long size=Files.size(p);
   if(size<=0||size>2097152)throw new Exception("CA_SIZE");
   String ca=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(Files.readAllBytes(p)));
   if(!ca.equals(args[0]))throw new Exception("CA_DIGEST");
   KeyStore store=KeyStore.getInstance(p.toFile(),"changeit".toCharArray());int certificates=0;
   for(var aliases=store.aliases();aliases.hasMoreElements();) {
    String alias=aliases.nextElement();
    if(store.isKeyEntry(alias)||!store.isCertificateEntry(alias))throw new Exception("KEY_ENTRY_FORBIDDEN");
    if(!(store.getCertificate(alias) instanceof java.security.cert.X509Certificate))throw new Exception("CA_TYPE");certificates++;
   }
   if(certificates==0)throw new Exception("CA_EMPTY");
   URL url=new URI("https://plugins.gradle.org/m2/org/gradle/toolchains/foojay-resolver-convention/org.gradle.toolchains.foojay-resolver-convention.gradle.plugin/1.0.0/org.gradle.toolchains.foojay-resolver-convention.gradle.plugin-1.0.0.pom").toURL();
   HttpsURLConnection c=(HttpsURLConnection)url.openConnection();c.setInstanceFollowRedirects(false);
   c.setConnectTimeout(10000);c.setReadTimeout(10000);c.setRequestProperty("User-Agent","launch-recovery03-public-java-tls-probe");
   int status=c.getResponseCode();if(status!=200)throw new Exception("HTTPS_STATUS");
   byte[] body;try(var input=c.getInputStream()){body=input.readNBytes(716);}finally{c.disconnect();}
   String hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body));
   if(body.length!=715||!hash.equals("f133249a18754ae6a1d2701d00d849b1afba7b0683ddb5fc1b18a70071cec2fa"))throw new Exception("MARKER_DIGEST");
   System.out.print("{\"status\":\"PUBLIC_JAVA_TLS_PASS\",\"caSha256\":\""+ca+"\",\"certificateEntries\":"+certificates+",\"keyEntries\":0,\"httpStatus\":200,\"markerBytes\":715,\"markerSha256\":\""+hash+"\"}");
  } catch(Exception failure) {
   var codes=Set.of("ARGUMENT","CA_SIZE","CA_DIGEST","KEY_ENTRY_FORBIDDEN","CA_TYPE","CA_EMPTY","HTTPS_STATUS","MARKER_DIGEST");
   String category=codes.contains(String.valueOf(failure.getMessage()))?failure.getMessage():failure.getClass().getSimpleName();
   System.out.print("{\"status\":\"FAILED\",\"category\":\""+category+"\"}");System.exit(3);
  }
 }
}
'''
AUDIT_KINDS={'aab-validate','aab-manifest','aab-certificates'}
_IMAGE_SIZES = {}
NETWORK_CANARY = r"""
const net=require('node:net');
const gateway=process.argv[1], port=Number(process.argv[2]);
const server=net.createServer(s=>{s.end();});
const fail=()=>{process.exitCode=3;server.close();};
server.on('error',fail);
server.listen(0,'127.0.0.1',()=>{
  const positive=net.connect(server.address().port,'127.0.0.1');
  positive.on('error',fail);
  positive.on('connect',()=>{
    positive.destroy();server.close();
    const negative=net.connect(port,gateway);
    let ended=false;
    const blocked=()=>{if(ended)return;ended=true;negative.destroy();
      process.stdout.write(JSON.stringify({loopbackTransportWorks:true,hostUnreachable:true}));};
    negative.setTimeout(2500,blocked);
    negative.on('error',blocked);
    negative.on('connect',()=>{ended=true;negative.destroy();process.exitCode=4;});
  });
});
setTimeout(()=>process.exit(5),6000).unref();
"""


TRUSTSTORE_PROBE = r'''
import json,os,stat,sys
from pathlib import Path
rows=[]
for root in sys.argv[1:]:
    base=Path(root);row={'tool':base.name,'contained':False,'regular':False,'readable':False,'nonempty':False}
    try:
        target=(base/('cacerts' if base.name=='publicca' else 'lib/security/cacerts')).resolve(strict=True)
        row['contained']=target.is_relative_to(base)
        if row['contained']:
            info=target.stat();row['regular']=stat.S_ISREG(info.st_mode)
            row['readable']=row['regular'] and os.access(target,os.R_OK)
            row['nonempty']=row['regular'] and info.st_size>0
    except OSError:
        pass
    rows.append(row)
print(json.dumps(rows,sort_keys=True))
'''
GRADLE_PROJECT_CANARIES=('/work/source/android','/work/source/android/app',
    '/work/source/node_modules/@react-native/gradle-plugin/shared')
PROJECT_DIRECTORY_PROBE=r'''
import json,os,stat,sys
from pathlib import Path
rows=[]
for name in sys.argv[1:]:
    p=Path(name);row={'path':name,'directorySafe':False,'buildFileCount':0,'buildFilesFrozen':False}
    try:
        s=p.lstat()
        row['directorySafe']=(stat.S_ISDIR(s.st_mode) and s.st_uid==0 and stat.S_IMODE(s.st_mode)==0o1777
            and p.resolve(strict=True)==p and os.access(p,os.W_OK) and os.access(p,os.X_OK))
        files=[p/n for n in ('build.gradle','build.gradle.kts') if (p/n).exists()]
        row['buildFileCount']=len(files);checks=[]
        for f in files:
            t=f.lstat();checks.append(stat.S_ISREG(t.st_mode) and t.st_nlink==1 and t.st_uid==0
                and t.st_mode&0o222==0 and f.resolve(strict=True)==f and not os.access(f,os.W_OK))
        row['buildFilesFrozen']=bool(files) and all(checks)
    except OSError:
        pass
    rows.append(row)
print(json.dumps(rows,sort_keys=True))
'''


NATIVE_TOOLS = {
    'cmake':('/tools/sdk/cmake/3.22.1/bin/cmake',['--version'],r'(?m)^cmake version (3\.22\.1(?:-g37088a8)?)$'),
    'ninja':('/tools/sdk/cmake/3.22.1/bin/ninja',['--version'],r'(?m)^([0-9]+\.[0-9]+(?:\.[0-9]+)?)$'),
    'clang':('/tools/sdk/ndk/27.1.12297006/toolchains/llvm/prebuilt/linux-x86_64/bin/clang',['--version'],r'clang version (18\.[0-9]+\.[0-9]+)'),
    'aapt2':('/tools/sdk/build-tools/36.0.0/aapt2',['version'],r'Android Asset Packaging Tool \(aapt\) ([0-9][A-Za-z0-9._-]{0,60})'),
    'hermes':('/work/source/node_modules/hermes-compiler/hermesc/linux64-bin/hermesc',['--version'],r'Hermes (?:release version:|JavaScript compiler version)\s*([0-9][A-Za-z0-9._-]{0,60})'),
}
NATIVE_TOOL_PROBE = r'''
import hashlib,json,os,re,selectors,signal,subprocess,sys,time
spec=json.loads(sys.argv[1]);argv=spec['command'];raw=bytearray();start=time.monotonic();process=None
result={'exitCode':None,'failure':None,'version':None,'outputBytes':0,'outputSha256':None,'safeError':None}
try:
    process=subprocess.Popen(argv,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,start_new_session=True)
    selector=selectors.DefaultSelector()
    for stream in (process.stdout,process.stderr):selector.register(stream,selectors.EVENT_READ)
    while selector.get_map():
        if time.monotonic()-start>=10:raise TimeoutError('NATIVE_VERSION_TIMEOUT')
        for key,_ in selector.select(0.1):
            chunk=os.read(key.fd,min(4097-len(raw),1024))
            if not chunk:selector.unregister(key.fileobj);continue
            raw.extend(chunk)
            if len(raw)>4096:raise ValueError('NATIVE_VERSION_OUTPUT_LIMIT')
    result['exitCode']=process.wait(timeout=max(0.01,10-(time.monotonic()-start)))
    text=raw.decode('utf-8','replace');match=re.search(spec['pattern'],text)
    if result['exitCode']!=0:result['failure']='NATIVE_VERSION_EXIT'
    elif not match:result['failure']='NATIVE_VERSION_UNRECOGNIZED'
    else:result['version']=match.group(1)
except (OSError,ValueError,TimeoutError,subprocess.TimeoutExpired) as failure:
    result['failure']=str(failure) if str(failure) in ('NATIVE_VERSION_TIMEOUT','NATIVE_VERSION_OUTPUT_LIMIT') else type(failure).__name__
    if isinstance(failure,OSError):raw.extend(str(failure).encode()[:max(0,4096-len(raw))])
finally:
    if process is not None and process.poll() is None:
        os.killpg(process.pid,signal.SIGKILL);process.wait(timeout=2)
    raw=raw[:4096]
    if result['failure']:
        for line in raw.decode('utf-8','replace').splitlines():
            if re.search(r'error while loading shared libraries|cannot open shared object|not found|No such file|Exec format|Permission denied',line,re.I):
                line=re.sub(r'(?:https?://|/(?:work|tools|home|usr|opt|mnt|tmp)/)\S+','[PATH]',line)
                line=re.sub(r'(?i)(?:password|token|secret|authorization|credential)\s*[:=].*','[REDACTED]',line)
                result['safeError']=line[:300];break
    result['outputBytes']=len(raw);result['outputSha256']=hashlib.sha256(raw).hexdigest()
    result['elapsedSeconds']=round(time.monotonic()-start,3)
print(json.dumps(result,sort_keys=True))
'''


ANDROID_PREFERENCES_PROBE = r'''
import errno,json,os,re,stat,sys
from pathlib import Path
prefs=Path('/work/android-user-home');home=Path('/work/home')
proof={'preferencesPath':str(prefs),'environmentBound':False,'preferencesPrivate':False,
       'preferencesWritable':False,'homeReadOnly':False,'homeEmpty':False}
try:
    assert len(sys.argv)==2 and re.fullmatch('[a-f0-9]{12}',sys.argv[1])
    proof['environmentBound']=(os.getuid()==10001 and os.environ.get('ANDROID_USER_HOME')==str(prefs)
        and os.environ.get('HOME')==str(home))
    ps=prefs.lstat();hs=home.lstat()
    proof['preferencesPrivate']=(stat.S_ISDIR(ps.st_mode) and ps.st_uid==10001
        and stat.S_IMODE(ps.st_mode)==0o700 and prefs.resolve(strict=True)==prefs)
    readonly=(stat.S_ISDIR(hs.st_mode) and hs.st_uid==0 and stat.S_IMODE(hs.st_mode)==0o555
        and home.resolve(strict=True)==home and not os.access(home,os.W_OK))
    assert proof['environmentBound'] and proof['preferencesPrivate'] and readonly
    flags=os.O_WRONLY|os.O_CREAT|os.O_EXCL|os.O_NOFOLLOW
    name='.lr03-preferences-canary-'+sys.argv[1]
    try:
        fd=os.open(home/name,flags,0o600)
    except OSError as failure:
        proof['homeReadOnly']=failure.errno in (errno.EACCES,errno.EROFS)
    else:
        os.close(fd)
    proof['homeEmpty']=not any(home.iterdir())
    assert proof['homeReadOnly'] and proof['homeEmpty']
    payload=b'SYNTHETIC_ANDROID_PREFERENCES_WRITE'
    with os.fdopen(os.open(prefs/name,flags,0o600),'wb') as stream:
        stream.write(payload)
    with os.fdopen(os.open(prefs/name,os.O_RDONLY|os.O_NOFOLLOW),'rb') as stream:
        current=os.fstat(stream.fileno())
        proof['preferencesWritable']=(stat.S_ISREG(current.st_mode) and current.st_uid==10001
            and current.st_nlink==1 and stat.S_IMODE(current.st_mode)==0o600 and stream.read(128)==payload)
except (OSError,ValueError,AssertionError):
    pass
print(json.dumps(proof,sort_keys=True))
'''


class IsolationError(RuntimeError):
    pass


def require(condition, code):
    if not condition:
        raise IsolationError(code)


def canonical_bytes(value):
    return json.dumps(value,sort_keys=True,separators=(',',':')).encode()


def digest(value):
    return hashlib.sha256(canonical_bytes(value)).hexdigest()


def command(argv, *, timeout=30, check=True):
    """Trusted infrastructure calls; never shell-expand caller strings."""
    result=subprocess.run(argv,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE,timeout=timeout,check=False)
    require(len(result.stdout)<=4*1024**2 and len(result.stderr)<=1024**2,
            'ISOLATION_CONTROL_OUTPUT_LIMIT')
    if check:
        require(result.returncode==0,'ISOLATION_CONTROL_COMMAND_FAILED')
    return result


def json_command(argv):
    try:
        return json.loads(command(argv).stdout)
    except (ValueError,UnicodeError):
        raise IsolationError('ISOLATION_CONTROL_JSON') from None


def assert_host():
    require(platform.system()=='Linux' and os.environ.get('GITHUB_ACTIONS')=='true'
            and os.environ.get('RUNNER_ENVIRONMENT')=='github-hosted'
            and os.environ.get('RUNNER_OS')=='Linux', 'ISOLATION_EPHEMERAL_HOST_REQUIRED')
    info=json_command(['docker','info','--format','{{json .}}'])
    require(info.get('OSType')=='linux' and any('seccomp' in s and 'unconfined' not in s
            for s in info.get('SecurityOptions',[])), 'ISOLATION_HOST_SECCOMP_REQUIRED')


def physical_rx():
    """Physical host interfaces only; no loopback/bridge/veth double counting."""
    result={}
    for entry in Path('/sys/class/net').iterdir():
        if entry.name=='lo' or not (entry/'device').exists():
            continue
        value=int((entry/'statistics/rx_bytes').read_text().strip())
        require(value>=0,'ISOLATION_RX_COUNTER')
        result[entry.name]=value
    require(result,'ISOLATION_PHYSICAL_RX_UNAVAILABLE')
    return result


def images():
    raw=command(['docker','image','ls','--no-trunc','--format','{{.ID}}']).stdout.decode('ascii')
    ids=sorted(set(raw.split()))
    require(all(re.fullmatch(r'sha256:[a-f0-9]{64}',s) for s in ids),'ISOLATION_IMAGE_ID')
    for identity in ids:
        if identity not in _IMAGE_SIZES:
            _IMAGE_SIZES[identity]=int(json_command(['docker','image','inspect',identity])[0]['Size'])
    return {x:_IMAGE_SIZES[x] for x in ids}


def capture_baseline():
    """Call before downloads/image preparation, on the new execution VM only."""
    assert_host()
    return {'images':images(),'physicalInterfaces':sorted(physical_rx()),
            'capturedUtc':dt.datetime.now(dt.timezone.utc).isoformat(),
            'receivedAccounting':'all physical received bytes since this ephemeral VM boot'}


def _path(value):
    require(isinstance(value,str) and value.startswith('/') and '\\' not in value
            and ',' not in value and not re.search(r'[\x00-\x1f]',value) and
            str(PurePosixPath(value))==value and '..' not in PurePosixPath(value).parts,
            'ISOLATION_PATH')
    return value


def validate_commands(commands):
    require(isinstance(commands,dict) and {'npm','gradle-observation','gradle-strict'}<=set(commands)
            and set(commands)<={'npm','gradle-observation','gradle-strict'}|AUDIT_KINDS,
            'ISOLATION_COMMAND_SET')
    for kind,argv in commands.items():
        require(isinstance(argv,list) and argv and all(isinstance(x,str) and x and
                not re.search(r'[\x00-\x1f]',x) for x in argv),'ISOLATION_COMMAND_ARGUMENT')
        if kind=='npm':
            require(argv==['/tools/node/bin/node','/tools/node/lib/node_modules/npm/bin/npm-cli.js',
                           'ci','--ignore-scripts','--no-audit','--no-fund','--fetch-retries=0'],
                    'ISOLATION_NPM_COMMAND')
        elif kind in AUDIT_KINDS:
            require(argv[0]=='/tools/jdk17/bin/java','ISOLATION_AUDIT_COMMAND')
            if kind=='aab-certificates':
                require(len(argv)==3 and argv[1]=='/work/audit/UnsignedRead.java','ISOLATION_AUDIT_COMMAND')
                bundle=argv[2]
            else:
                expected=['/tools/jdk17/bin/java','-jar','/work/audit/bundletool.jar']
                expected+=['validate'] if kind=='aab-validate' else ['dump','manifest']
                require(argv[:len(expected)]==expected and
                        len(argv) in (len(expected)+1,len(expected)+2),'ISOLATION_AUDIT_COMMAND')
                require(argv[len(expected)].startswith('--bundle='),'ISOLATION_AUDIT_COMMAND')
                bundle=argv[len(expected)].split('=',1)[1]
                require(len(argv)==len(expected)+1 or kind=='aab-manifest' and argv[-1]=='--module=base',
                        'ISOLATION_AUDIT_COMMAND')
            require(re.fullmatch(r'/work/source/android/app/build/outputs/bundle/[A-Za-z0-9_-]+/[A-Za-z0-9_.-]+\.aab',bundle),
                    'ISOLATION_AUDIT_BUNDLE_PATH')
        else:
            value_flags={'--project-dir','--gradle-user-home','--project-cache-dir',
                         '--init-script','--write-verification-metadata','--max-workers'}
            tasks=[];index=1
            while index<len(argv):
                token=argv[index]
                if token in value_flags:
                    require(index+1<len(argv) and not argv[index+1].startswith('-'),
                            'ISOLATION_GRADLE_FLAG_VALUE')
                    index+=2;continue
                if not token.startswith('-'):
                    tasks.append(token)
                index+=1
            require(argv[0] in ('/work/gradle/gradle-9.3.1/bin/gradle','/tools/gradle/bin/gradle')
                    and tasks==[':app:bundleRelease']
                    and '--no-daemon' in argv and '--console=plain' in argv,
                    'ISOLATION_GRADLE_COMMAND')
            if kind=='gradle-observation':
                require('--write-verification-metadata' in argv
                        and argv[argv.index('--write-verification-metadata')+1]=='sha256'
                        and not any('dependency-verification=off' in x for x in argv),
                        'ISOLATION_OBSERVATION_COMMAND')
            else:
                require('--dependency-verification=strict' in argv
                        and '--write-verification-metadata' not in argv,
                        'ISOLATION_STRICT_COMMAND')


def make_plan(*, image_digest, work_root, tool_mounts, environment, commands,
              task_started_utc, baseline, prior_stored_bytes,prior_storage_complete,prior_gradle_starts,
              prior_received_bytes=0,task_storage_root=None,public_ca_sha256=None):
    require(re.fullmatch(r'sha256:[a-f0-9]{64}',image_digest or ''),'ISOLATION_IMAGE_PIN')
    _path(work_root);storage=task_storage_root or work_root;_path(storage)
    require(re.fullmatch(r'/(?:mnt|tmp)/lr03-[a-z0-9-]{6,48}',storage)
            and work_root in (storage,storage+'/work'),'ISOLATION_WORK_ROOT')
    require(isinstance(tool_mounts,dict) and {'jdk17','jdk21','node','sdk'}<=set(tool_mounts)
            and set(tool_mounts)<={'jdk17','jdk21','node','sdk','gradle','publicca'},
            'ISOLATION_TOOLS')
    for key,path in tool_mounts.items():
        _path(path)
        public_host=path.startswith(('/opt/hostedtoolcache/','/usr/lib/jvm/')) or key=='sdk' and path=='/usr/local/lib/android/sdk'
        public_task=(work_root==storage+'/work' and key in ('sdk','gradle','publicca') and
                     path.startswith(storage+'/tools/'+key))
        if key=='publicca':
            require(work_root==storage+'/work' and path==storage+'/tools/publicca','ISOLATION_PUBLIC_CA_SOURCE')
        require((public_host or public_task) and not(path==work_root or path.startswith(work_root+'/')),
                'ISOLATION_TOOL_SOURCE')
    require(isinstance(environment,dict) and set(environment)<=ENV_KEYS
            and all(isinstance(v,str) and len(v)<4096 and not re.search(r'[\x00-\x1f]',v)
                    for v in environment.values()),'ISOLATION_ENVIRONMENT')
    require(environment.get('HOME')=='/work/home' and re.fullmatch(r'/work/gradle-[a-zA-Z0-9_-]+',environment.get('GRADLE_USER_HOME',''))
            and environment.get('JAVA_HOME') in ('/tools/jdk17','/tools/jdk21')
            and environment.get('ANDROID_HOME')=='/tools/sdk'
            and environment.get('ANDROID_USER_HOME')=='/work/android-user-home', 'ISOLATION_ENVIRONMENT_PATHS')
    require(all(key not in environment or environment[key]==value for key,value in
            {'EXPO_NO_DOTENV':'1','EXPO_NO_TELEMETRY':'1','npm_config_update_notifier':'false'}.items()),
            'ISOLATION_ENVIRONMENT_PROTECTION')
    if 'publicca' in tool_mounts:
        require(isinstance(public_ca_sha256,str) and re.fullmatch('[a-f0-9]{64}',public_ca_sha256)
                and environment.get('JAVA_TOOL_OPTIONS')==PUBLIC_CA_OPTION,'ISOLATION_PUBLIC_CA_BINDING')
    else:
        require(public_ca_sha256 is None and 'JAVA_TOOL_OPTIONS' not in environment,'ISOLATION_PUBLIC_CA_BINDING')
    require(type(prior_received_bytes) is int and 0<=prior_received_bytes<8*GIB,'ISOLATION_RX_PRIOR')
    require(type(prior_stored_bytes) is int and 0<=prior_stored_bytes<LIMITS['storedBytes'],
            'ISOLATION_STORAGE_PRIOR')
    require(type(prior_storage_complete) is bool,'ISOLATION_STORAGE_PRIOR_COVERAGE')
    require(type(prior_gradle_starts) is int and 0<=prior_gradle_starts<=LIMITS['gradleInvocations'],
            'ISOLATION_GRADLE_PRIOR')
    validate_commands(commands)
    try:
        start=dt.datetime.fromisoformat(task_started_utc.replace('Z','+00:00'))
        require(start.utcoffset()==dt.timedelta(0),'ISOLATION_TASK_CLOCK')
    except (ValueError,TypeError,AttributeError):
        raise IsolationError('ISOLATION_TASK_CLOCK') from None
    require(isinstance(baseline,dict) and isinstance(baseline.get('images'),dict)
            and baseline.get('physicalInterfaces'),'ISOLATION_BASELINE')
    return {'schemaVersion':1,'task':'RELEASE-004-LAUNCH-RECOVERY-03',
            'imageId':image_digest,'workRoot':work_root,'taskStorageRoot':storage,'toolMounts':dict(tool_mounts),
            'environment':dict(environment),'commands':commands,'commandsSha256':digest(commands),
            'taskStartedUtc':start.isoformat(),'baseline':baseline,
            'priorReceivedBytes':prior_received_bytes,'priorStoredBytes':prior_stored_bytes,
            'priorStorageComplete':prior_storage_complete,'priorGradleStarts':prior_gradle_starts,
            'publicCaSha256':public_ca_sha256,
            'limits':dict(LIMITS),'stopReserves':dict(STOP_RESERVES)}


def inspect_proof(plan, container, network, expected_cid, expected_network, expected_bridge):
    require(container.get('Id')==expected_cid and re.fullmatch('[a-f0-9]{64}',expected_cid),
            'ISOLATION_CONTAINER_IDENTITY')
    h=container.get('HostConfig',{});c=container.get('Config',{})
    require(container.get('Image')==plan['imageId'] and c.get('User')=='10001:10001'
            and c.get('Entrypoint')==['/bin/sh'] and c.get('Cmd')==['-c','exec sleep infinity']
            and h.get('ReadonlyRootfs') is True and h.get('Privileged') is False
            and h.get('PidMode','')=='' and h.get('IpcMode')=='private'
            and h.get('CgroupnsMode')=='private' and h.get('NetworkMode')==expected_network
            and h.get('CapDrop')==['ALL'] and not h.get('CapAdd')
            and any(x in ('no-new-privileges','no-new-privileges:true') for x in h.get('SecurityOpt',[]))
            and not any('unconfined' in x for x in h.get('SecurityOpt',[]))
            and h.get('PidsLimit')==512 and h.get('RestartPolicy',{}).get('Name')=='no'
            and not h.get('Devices') and not h.get('DeviceRequests')
            and h.get('LogConfig',{}).get('Type')=='none','ISOLATION_CONTAINER_SECURITY')
    expected={('/work',plan['workRoot'],True)}|{('/tools/'+k,v,False) for k,v in plan['toolMounts'].items()}
    actual={(x.get('Destination'),x.get('Source'),x.get('RW')) for x in container.get('Mounts',[]) if x.get('Type')=='bind'}
    require(actual==expected and all(x.get('Type') in ('bind','tmpfs') for x in container.get('Mounts',[])),
            'ISOLATION_MOUNT_ALLOWLIST')
    tmpfs=h.get('Tmpfs',{})
    require(set(tmpfs)=={'/tmp'} and 'size=67108864' in tmpfs['/tmp'] and 'nosuid' in tmpfs['/tmp']
            and 'nodev' in tmpfs['/tmp'],'ISOLATION_TMPFS_LIMIT')
    actual_env=dict(x.split('=',1) for x in c.get('Env',[]) if '=' in x)
    require(actual_env==plan['environment'],'ISOLATION_ENVIRONMENT_LEAK')
    require(network.get('Name')==expected_network and network.get('Driver')=='bridge'
            and network.get('EnableIPv6') is False
            and network.get('Options',{}).get('com.docker.network.bridge.name')==expected_bridge,
            'ISOLATION_NETWORK_IDENTITY')
    require(set(container.get('NetworkSettings',{}).get('Networks',{}))=={expected_network},
            'ISOLATION_NETWORK_ATTACHMENTS')
    return {'identity':True,'nonRoot':True,'privatePid':True,'publicMountAllowlist':True,
            'readOnlyRoot':True,'capabilitiesDropped':True,'noNewPrivileges':True,'credentialEnvironmentAbsent':True}


def tree_bytes(root):
    """FD-relative metadata walk: a child cannot race a symlink into host HOME."""
    require(hasattr(os,'O_DIRECTORY') and hasattr(os,'O_NOFOLLOW'),'ISOLATION_DIRFD_REQUIRED')
    flags=os.O_RDONLY|os.O_DIRECTORY|os.O_NOFOLLOW;total=0;count=0
    def visit(fd,depth):
        nonlocal total,count
        require(depth<128,'ISOLATION_STORAGE_DEPTH_LIMIT')
        with os.scandir(fd) as entries:
            for entry in entries:
                count+=1;require(count<=300000,'ISOLATION_STORAGE_ENTRY_LIMIT')
                try:item=os.stat(entry.name,dir_fd=fd,follow_symlinks=False)
                except FileNotFoundError:continue  # A mutable build temp already disappeared.
                if stat.S_ISDIR(item.st_mode):
                    try:child=os.open(entry.name,flags,dir_fd=fd)
                    except FileNotFoundError:continue
                    except OSError:raise IsolationError('ISOLATION_STORAGE_DIRECTORY_CHANGED') from None
                    try:
                        opened=os.fstat(child)
                        require((opened.st_dev,opened.st_ino)==(item.st_dev,item.st_ino),'ISOLATION_STORAGE_DIRECTORY_CHANGED')
                        visit(child,depth+1)
                    finally:os.close(child)
                else:total+=item.st_size  # Includes link inode bytes, never follows its target.
    fd=os.open(root,flags)
    try:visit(fd,0)
    finally:os.close(fd)
    return total


def assert_protected_work_root(info):
    writable=(info.st_uid==10001 and info.st_mode&stat.S_IWUSR or
              info.st_gid==10001 and info.st_mode&stat.S_IWGRP or info.st_mode&stat.S_IWOTH)
    require(stat.S_ISDIR(info.st_mode) and not writable,'ISOLATION_WORK_ROOT_CHILD_WRITABLE')


class IsolatedDockerController:
    def __init__(self,plan,control_root):
        self.plan=plan;self.control=Path(control_root);self.cid=None;self.preflight=None
        self.network=None;self.bridge=None;self.chain=None;self.last_rx=None
        require(type(plan.get('priorStoredBytes')) is int and 0<=plan['priorStoredBytes']<LIMITS['storedBytes'],
                'ISOLATION_STORAGE_PRIOR')
        require(type(plan.get('priorStorageComplete')) is bool,'ISOLATION_STORAGE_PRIOR_COVERAGE')
        require(type(plan.get('priorGradleStarts')) is int and 0<=plan['priorGradleStarts']<=LIMITS['gradleInvocations'],
                'ISOLATION_GRADLE_PRIOR')
        # A fresh VM cannot reset the task's already charged storage. The caller
        # binds this cumulative high-water amount to prior execution receipts.
        self.prior_stored_bytes=plan['priorStoredBytes'];self.storage_high_water=0
        self.prior_storage_complete=plan['priorStorageComplete'];self.prior_gradle_starts=plan['priorGradleStarts']
        self.local_gradle_starts=0
        self.public_ca_sha256=plan.get('publicCaSha256');self.public_tls_proof=None
        require(not self.control.exists(),'ISOLATION_CONTROL_ALREADY_EXISTS')
        require(not str(self.control).startswith(plan['workRoot']+'/'),'ISOLATION_CONTROL_EXPOSED')
        self.control.mkdir(mode=0o700,parents=True)
        self.counts={'npm':0,'gradle':self.prior_gradle_starts,**{k:0 for k in AUDIT_KINDS}};self.strict_success=False
        self.start=dt.datetime.fromisoformat(plan['taskStartedUtc'])
        self.created_elapsed=(dt.datetime.now(dt.timezone.utc)-self.start).total_seconds()
        self.created_monotonic=time.monotonic()
        self._write('plan.json',plan)

    def _write(self,name,data):
        with (self.control/name).open('x',encoding='utf-8') as stream:
            json.dump(data,stream,sort_keys=True,indent=2);stream.write('\n')

    def _prior_contract(self):
        p=self.plan
        require(type(p.get('priorStoredBytes')) is int and p['priorStoredBytes']==self.prior_stored_bytes,
                'ISOLATION_STORAGE_PRIOR_CHANGED')
        require(type(p.get('priorStorageComplete')) is bool and p['priorStorageComplete']==self.prior_storage_complete,
                'ISOLATION_STORAGE_PRIOR_COVERAGE_CHANGED')
        require(self.prior_storage_complete,'ISOLATION_STORAGE_PRIOR_INCOMPLETE')
        require(type(p.get('priorGradleStarts')) is int and p['priorGradleStarts']==self.prior_gradle_starts,
                'ISOLATION_GRADLE_PRIOR_CHANGED')
        require(p.get('publicCaSha256')==self.public_ca_sha256,'ISOLATION_PUBLIC_CA_CHANGED')

    def sample(self,entry=False):
        self._prior_contract()
        p=self.plan;now=dt.datetime.now(dt.timezone.utc)
        elapsed=max((now-self.start).total_seconds(),self.created_elapsed+time.monotonic()-self.created_monotonic)
        self.last_resource_observation={'observedUtc':now.isoformat(),'elapsedSeconds':round(elapsed,3),
                                        'status':'OBSERVED_NOT_VALIDATED'}
        rx=physical_rx();v=os.statvfs(p['workRoot']);free=v.f_bavail*v.f_frsize
        received=p['priorReceivedBytes']+sum(rx.values())
        self.last_resource_observation.update(freeBytes=free,receivedBytes=received)
        require(0<=elapsed<LIMITS['taskSeconds']-STOP_RESERVES['taskSeconds'],'ISOLATION_TASK_TIME_LIMIT')
        require(sorted(rx)==p['baseline']['physicalInterfaces'],'ISOLATION_RX_INTERFACE_CHANGED')
        if self.last_rx:
            require(all(rx[k]>=self.last_rx[k] for k in rx),'ISOLATION_RX_RESET')
        self.last_rx=rx
        require(received<LIMITS['receivedBytes']-STOP_RESERVES['receivedBytes'],'ISOLATION_RX_LIMIT')
        now_images=images();new_images=sum(size for key,size in now_images.items() if key not in p['baseline']['images'])
        extra_control=0 if self.control.is_relative_to(Path(p['taskStorageRoot'])) else tree_bytes(self.control)
        current=tree_bytes(p['taskStorageRoot'])+extra_control+new_images+64*1024**2
        self.storage_high_water=max(self.storage_high_water,current)
        stored=self.prior_stored_bytes+self.storage_high_water
        self.last_resource_observation.update({
                'taskAndNewImagesBytesIncludingTmpfsReserve':current,'freeBytes':free,'newImageBytes':new_images,
                'priorStoredBytes':self.prior_stored_bytes,'currentStorageHighWaterBytes':self.storage_high_water,
                'cumulativeStoredBytes':stored,
                'storageMeasurementLimitation':'Current task files and finalized Docker images are sampled; transient BuildKit layers and between-sample peaks are not fully measured.'})
        require(stored<LIMITS['storedBytes']-STOP_RESERVES['storedBytes'],'ISOLATION_STORAGE_LIMIT')
        require(free>=LIMITS['entryFreeBytes' if entry else 'runtimeFreeBytes'],'ISOLATION_FREE_SPACE')
        self.last_resource_observation['status']='WITHIN_LIMITS'
        return self.last_resource_observation

    def _network(self):
        suffix=secrets.token_hex(5);self.network='lr03-'+suffix;self.bridge='br-lr03'+suffix[:7];self.chain='LR03_'+suffix.upper()
        command(['docker','network','create','--driver','bridge','--ipv6=false',
                 '--opt','com.docker.network.bridge.name='+self.bridge,self.network])
        ipt=['sudo','-n','iptables','-w','10']
        command(ipt+['-N',self.chain])
        for destination in PRIVATE_V4:
            command(ipt+['-A',self.chain,'-d',destination,'-j','DROP'])
        command(ipt+['-A',self.chain,'-p','tcp','--dport','443','-j','RETURN'])
        command(ipt+['-A',self.chain,'-p','udp','--dport','53','-j','RETURN'])
        command(ipt+['-A',self.chain,'-p','tcp','--dport','53','-j','RETURN'])
        command(ipt+['-A',self.chain,'-j','DROP'])
        command(ipt+['-I','DOCKER-USER','1','-i',self.bridge,'-j',self.chain])
        command(ipt+['-I','INPUT','1','-i',self.bridge,'-j','DROP'])
        for check in (['DOCKER-USER','-i',self.bridge,'-j',self.chain],['INPUT','-i',self.bridge,'-j','DROP']):
            command(ipt+['-C']+check)
        for destination in PRIVATE_V4:
            command(ipt+['-C',self.chain,'-d',destination,'-j','DROP'])
        command(ipt+['-C',self.chain,'-j','DROP'])

    def prepare(self):
        require(self.cid is None,'ISOLATION_PREVIOUS_CONTAINER_ACTIVE')
        self._prior_contract()
        assert_host();p=self.plan
        require(digest(p['commands'])==p['commandsSha256'],'ISOLATION_COMMAND_PIN')
        validate_commands(p['commands'])
        for path in [p['workRoot'],p['taskStorageRoot'],*p['toolMounts'].values()]:
            require(str(Path(path).resolve(strict=True))==path and Path(path).is_dir(),'ISOLATION_REAL_PATH')
        assert_protected_work_root(Path(p['workRoot']).stat())
        # Task entry (before tool acquisition) was checked by SetupMonitor.
        # A fresh container is a later phase of that same task, not a new task.
        initial=self.sample()
        require(json_command(['docker','image','inspect',p['imageId']])[0]['Id']==p['imageId'],'ISOLATION_IMAGE_PIN')
        self._network()
        argv=['docker','create','--pull=never','--user','10001:10001','--read-only',
              '--cap-drop','ALL','--security-opt','no-new-privileges:true','--ipc','private',
              '--cgroupns','private','--pids-limit','512','--memory','5g','--memory-swap','5g',
              '--cpus','2','--restart','no','--log-driver','none','--network',self.network,
              '--tmpfs','/tmp:rw,nosuid,nodev,size=67108864','--workdir','/work/source',
              '--mount','type=bind,src='+p['workRoot']+',dst=/work']
        for key,path in sorted(p['toolMounts'].items()):
            argv+=['--mount','type=bind,src='+path+',dst=/tools/'+key+',readonly']
        # Image ENV must also be absent except these exact public values (inspect checks it).
        for key,value in sorted(p['environment'].items()):argv+=['--env',key+'='+value]
        argv += ['--entrypoint','/bin/sh',p['imageId'],'-c','exec sleep infinity']
        self.cid=command(argv).stdout.decode('ascii').strip();require(re.fullmatch('[a-f0-9]{64}',self.cid),'ISOLATION_CONTAINER_IDENTITY')
        try:
            command(['docker','start',self.cid])
            container=json_command(['docker','inspect',self.cid])[0];network=json_command(['docker','network','inspect',self.network])[0]
            proof=inspect_proof(p,container,network,self.cid,self.network,self.bridge)
            pid=int(container['State']['Pid']);require(pid>0,'ISOLATION_HOST_PID')
            require(os.readlink('/proc/'+str(pid)+'/ns/pid')!=os.readlink('/proc/self/ns/pid'),'ISOLATION_PID_NAMESPACE')
            cgroup=(Path('/proc')/str(pid)/'cgroup').read_text().strip()
            require(cgroup.startswith('0::/') and '\n' not in cgroup,'ISOLATION_CGROUP_V2_REQUIRED')
            self.cgroup=Path('/sys/fs/cgroup')/cgroup[4:]/'cgroup.procs'
            self.canary_checks(pid,network)
            proof['publicJdkTruststoreVisible']=self.truststore_checks()
            if 'publicca' in p['toolMounts']:
                self.verify_public_ca_files()
                if self.public_tls_proof is None:self.public_tls_proof=self.java_tls_checks()
                proof['publicJavaTls']=self.public_tls_proof
            self.preflight={'status':'ISOLATION_PREFLIGHT_PASSED','containerId':self.cid,
              'proof':proof,'initialResources':initial,'negativeCanaries':'PASS',
              'network':'IPv4 public DNS/HTTPS only; private/link-local/multicast and host INPUT denied; no IPv6',
              'networkLimitation':'Public HTTPS destinations are not an official-repository allowlist; TLS/application integrity is separate.',
              'limits':'host monitored with reserve; not a zero-overshoot disk/network quota'}
            self._write('preflight-'+self.cid[:12]+'.json',self.preflight)
            return self.preflight
        except BaseException:
            self.stop();raise

    def truststore_checks(self):
        # Public CA metadata only, inside the container. Never open certificate
        # bytes, Java keystores, user paths, or a real signing key.
        keys=('publicca',) if 'publicca' in self.plan['toolMounts'] else ('jdk17','jdk21')
        result=command(['docker','exec',self.cid,'python3','-c',TRUSTSTORE_PROBE,
                        *['/tools/'+key for key in keys]],check=False)
        try:rows=json.loads(result.stdout)
        except (ValueError,UnicodeError):rows=None
        expected=[{'tool':key,'contained':True,'regular':True,'readable':True,'nonempty':True}
                  for key in keys]
        require(result.returncode==0 and not result.stderr and rows==expected,
                'ISOLATION_PUBLIC_JDK_TRUSTSTORE_UNAVAILABLE')
        return True

    def verify_public_ca_files(self):
        root=Path(self.plan['toolMounts']['publicca'])
        for name,expected,maximum in (
            ('cacerts',self.public_ca_sha256,2*1024**2),
            ('PublicTlsProbe.java',hashlib.sha256(PUBLIC_TLS_PROBE_SOURCE.encode()).hexdigest(),64*1024)):
            path=root/name;info=path.lstat()
            require(path.resolve(strict=True)==path and stat.S_ISREG(info.st_mode) and info.st_nlink==1
                    and 0<info.st_size<=maximum and info.st_uid==0 and info.st_mode&0o222==0,
                    'ISOLATION_PUBLIC_CA_FILE')
            require(hashlib.sha256(path.read_bytes()).hexdigest()==expected,'ISOLATION_PUBLIC_CA_FILE_DIGEST')

    def java_tls_checks(self):
        proofs=[]
        for key in ('jdk17','jdk21'):
            self.sample()
            result=command(['docker','exec',self.cid,'/tools/'+key+'/bin/java',PUBLIC_CA_OPTION,
                            '/tools/publicca/PublicTlsProbe.java',self.public_ca_sha256],timeout=35,check=False)
            try:row=json.loads(result.stdout)
            except (ValueError,UnicodeError):row=None
            permitted_stderr=('Picked up JAVA_TOOL_OPTIONS: '+PUBLIC_CA_OPTION).encode()
            if isinstance(row,dict) and set(row)=={'status','category'} and row['status']=='FAILED':
                category=row.get('category')
                category=category if isinstance(category,str) and re.fullmatch('[A-Za-z_]{1,80}',category) else 'UNKNOWN'
                self._write('public-java-tls-'+key+'-'+self.cid[:12]+'.json',{'jdk':key,'status':'FAILED','category':category})
                raise IsolationError('ISOLATION_PUBLIC_JAVA_TLS_FAILED_'+category)
            require(result.returncode==0 and result.stderr.strip() in (b'',permitted_stderr)
                    and isinstance(row,dict) and set(row)=={'status','caSha256','certificateEntries','keyEntries','httpStatus','markerBytes','markerSha256'}
                    and row['status']=='PUBLIC_JAVA_TLS_PASS' and row['caSha256']==self.public_ca_sha256
                    and type(row['certificateEntries']) is int and row['certificateEntries']>0
                    and type(row['keyEntries']) is int and row['keyEntries']==0 and row['httpStatus']==200
                    and row['markerBytes']==715 and row['markerSha256']==FOOJAY_MARKER_SHA256,
                    'ISOLATION_PUBLIC_JAVA_TLS_FAILED')
            proofs.append({'jdk':key,**row});self.sample()
        return {'checks':proofs,'defaultCertificateAndHostnameValidation':True,'gradleStarts':0}

    def project_directory_checks(self):
        require(self.cid and self.preflight and self.preflight['status']=='ISOLATION_PREFLIGHT_PASSED',
                'ISOLATION_RUN_NOT_PREPARED')
        result=command(['docker','exec',self.cid,'python3','-c',PROJECT_DIRECTORY_PROBE,
                        *GRADLE_PROJECT_CANARIES],check=False)
        try:rows=json.loads(result.stdout)
        except (ValueError,UnicodeError):rows=None
        require(result.returncode==0 and not result.stderr and isinstance(rows,list)
                and len(rows)==len(GRADLE_PROJECT_CANARIES),'ISOLATION_PROJECT_DIRECTORY_PROOF')
        for row,path in zip(rows,GRADLE_PROJECT_CANARIES):
            require(isinstance(row,dict) and set(row)=={'path','directorySafe','buildFileCount','buildFilesFrozen'}
                    and row['path']==path and row['directorySafe'] is True and row['buildFilesFrozen'] is True
                    and type(row['buildFileCount']) is int and row['buildFileCount'] in (1,2),
                    'ISOLATION_PROJECT_DIRECTORY_PROOF')
        proof={'status':'PROJECT_DIRECTORIES_WRITABLE_INPUTS_FROZEN','rows':rows,'sourceMutations':0}
        self.preflight['gradleProjectDirectories']=proof
        self._write('project-directories-'+self.cid[:12]+'.json',proof)
        return proof

    def native_tool_checks(self,hermes_sha256):
        require(self.cid and self.preflight and self.preflight['status']=='ISOLATION_PREFLIGHT_PASSED'
                and self.counts['gradle']==0,'ISOLATION_RUN_NOT_PREPARED')
        require(isinstance(hermes_sha256,str) and re.fullmatch('[a-f0-9]{64}',hermes_sha256),'ISOLATION_HERMES_INPUT_PIN')
        rows=[]
        for key,(executable,args,pattern) in NATIVE_TOOLS.items():
            self.sample()
            if key=='hermes':
                root=Path(self.plan['workRoot'])/'source/node_modules/hermes-compiler'
                path=root/'hermesc/linux64-bin/hermesc'
                package=json.loads((root/'package.json').read_text())
                require(package.get('name')=='hermes-compiler' and package.get('version')=='250829098.0.17','ISOLATION_HERMES_PACKAGE')
            else:
                root=Path(self.plan['toolMounts']['sdk']);path=root/executable.removeprefix('/tools/sdk/')
            target=path.resolve(strict=True)
            require(target.is_relative_to(root.resolve(strict=True)) and target.is_file()
                    and target.stat().st_size<=512*1024**2,'ISOLATION_NATIVE_TOOL_PATH')
            hasher=hashlib.sha256()
            with target.open('rb') as stream:
                for chunk in iter(lambda:stream.read(1024*1024),b''):hasher.update(chunk)
            pin=hasher.hexdigest()
            if key=='hermes':require(pin==hermes_sha256,'ISOLATION_HERMES_INPUT_PIN')
            argv=[executable,*args];spec={'command':argv,'pattern':pattern}
            result=command(['docker','exec',self.cid,'python3','-c',NATIVE_TOOL_PROBE,json.dumps(spec)],timeout=15,check=False)
            try:row=json.loads(result.stdout)
            except (ValueError,UnicodeError):row={}
            proof={'tool':key,'commandSha256':digest(argv),'executableSha256':pin,**row}
            self._write('native-'+key+'-'+self.cid[:12]+'.json',proof)
            self.preflight['nativeTools']={'status':'NATIVE_VERSION_CHECKING','checks':rows+[proof]}
            require(result.returncode==0 and not result.stderr and row.get('exitCode')==0 and row.get('failure') is None
                    and isinstance(row.get('version'),str) and re.fullmatch('[A-Za-z0-9._-]{1,80}',row['version'])
                    and type(row.get('outputBytes')) is int and 0<=row['outputBytes']<=4096
                    and isinstance(row.get('elapsedSeconds'),(int,float)) and row['elapsedSeconds']<=10,
                    'ISOLATION_NATIVE_VERSION_FAILED_'+key)
            rows.append(proof);self.sample()
        proof={'status':'FIXED_NATIVE_VERSION_CANARIES_PASSED','imageId':self.plan['imageId'],'checks':rows,'gradleStarts':0}
        self.native_tools_proof=proof;self.preflight['nativeTools']=proof
        return proof

    def android_preferences_checks(self):
        require(self.cid and self.preflight and self.preflight['status']=='ISOLATION_PREFLIGHT_PASSED',
                'ISOLATION_RUN_NOT_PREPARED')
        result=command(['docker','exec',self.cid,'python3','-c',ANDROID_PREFERENCES_PROBE,self.cid[:12]],check=False)
        try:row=json.loads(result.stdout)
        except (ValueError,UnicodeError):row=None
        flags={'environmentBound','preferencesPrivate','preferencesWritable','homeReadOnly','homeEmpty'}
        require(result.returncode==0 and not result.stderr and isinstance(row,dict)
                and set(row)==flags|{'preferencesPath'} and row['preferencesPath']=='/work/android-user-home'
                and all(row[key] is True for key in flags),'ISOLATION_ANDROID_PREFERENCES_PROOF')
        proof={'status':'ANDROID_PREFERENCES_WRITABLE_HOME_FROZEN',**row,
               'retainedSyntheticCanaryFiles':1,'protectedHomeWrites':0}
        self.preflight['androidPreferences']=proof
        self._write('android-preferences-'+self.cid[:12]+'.json',proof)
        return proof

    def canary_checks(self,host_pid,network):
        canary=self.control/('synthetic-host-only-canary-'+self.cid[:12])
        with canary.open('x',encoding='utf-8') as f:f.write('SYNTHETIC_HOST_ONLY_'+secrets.token_hex(16))
        forbidden=[str(canary),'/var/run/docker.sock','/home/runner','/github/home','/github/workspace','/proc/'+str(os.getpid())+'/environ']
        for path in forbidden:
            r=command(['docker','exec',self.cid,'/bin/sh','-c','test ! -e "$1"','probe',path],check=False)
            require(r.returncode==0 and not r.stdout and not r.stderr,'ISOLATION_HOST_PATH_VISIBLE')
        gateway=network['IPAM']['Config'][0]['Gateway']
        require(str(ipaddress.IPv4Address(gateway))==gateway,'ISOLATION_GATEWAY_ADDRESS')
        listener=socket.socket();listener.bind(('0.0.0.0',0));listener.listen(1);listener.settimeout(0.1)
        try:
            port=listener.getsockname()[1]
            r=command(['docker','exec',self.cid,'/tools/node/bin/node','-e',
                       NETWORK_CANARY,gateway,str(port)],timeout=8,check=False)
            try:result=json.loads(r.stdout)
            except (ValueError,UnicodeError):result=None
            require(r.returncode==0 and not r.stderr and result=={
                'loopbackTransportWorks':True,'hostUnreachable':True},'ISOLATION_HOST_NETWORK_REACHABLE')
            try:
                connection,_=listener.accept();connection.close();raise IsolationError('ISOLATION_HOST_NETWORK_REACHABLE')
            except socket.timeout:
                pass
        finally:
            listener.close()

    def stop(self):
        if self.cid is None:return {'stopped':True,'remainingContainerProcesses':0}
        cid=self.cid
        require(re.fullmatch('[a-f0-9]{64}',cid),'ISOLATION_STOP_IDENTITY')
        state=json_command(['docker','inspect',cid])[0]
        require(state['Id']==cid,'ISOLATION_STOP_IDENTITY')
        if state['State']['Running']:
            command(['docker','kill','--signal','KILL',cid],timeout=20)
        command(['docker','wait',cid],timeout=20)
        state=json_command(['docker','inspect',cid])[0]
        require(state['State']['Running'] is False and state['State']['Pid']==0,'ISOLATION_STOP_UNCONFIRMED')
        if hasattr(self,'cgroup') and self.cgroup.exists():
            require(not self.cgroup.read_text().strip(),'ISOLATION_DESCENDANTS_REMAIN')
        self.cid=None;self.preflight=None
        return {'stopped':True,'remainingContainerProcesses':0,'containerId':cid}

    def run(self,kind):
        require(kind in self.plan['commands'] and self.cid and self.preflight
                and self.preflight['status']=='ISOLATION_PREFLIGHT_PASSED','ISOLATION_RUN_NOT_PREPARED')
        require(digest(self.plan['commands'])==self.plan['commandsSha256'],'ISOLATION_COMMAND_PIN')
        gradle=kind.startswith('gradle-')
        require((kind=='npm' and self.counts['npm']==0) or
                (kind=='gradle-observation' and self.counts['gradle']==0 and self.local_gradle_starts==0) or
                (kind=='gradle-strict' and self.counts['gradle']==1 and self.local_gradle_starts==1) or
                (kind in AUDIT_KINDS and self.counts[kind]==0 and self.strict_success),
                'ISOLATION_INVOCATION_LIMIT')
        if gradle:
            require(self.preflight.get('gradleProjectDirectories',{}).get('status')=='PROJECT_DIRECTORIES_WRITABLE_INPUTS_FROZEN',
                    'ISOLATION_PROJECT_DIRECTORY_PROOF_REQUIRED')
            require(self.preflight.get('androidPreferences',{}).get('status')=='ANDROID_PREFERENCES_WRITABLE_HOME_FROZEN',
                    'ISOLATION_ANDROID_PREFERENCES_PROOF_REQUIRED')
            require(getattr(self,'native_tools_proof',{}).get('status')=='FIXED_NATIVE_VERSION_CANARIES_PASSED'
                    and self.native_tools_proof.get('imageId')==self.plan['imageId'],'ISOLATION_NATIVE_VERSION_PROOF_REQUIRED')
        self.sample();self.counts['gradle' if gradle else kind]+=1
        if gradle:self.local_gradle_starts+=1
        attempt=self.counts['gradle'] if gradle else 0
        marker={'kind':kind,'gradleAttempt':attempt,'counts':dict(self.counts),'commandSha256':digest(self.plan['commands'][kind]),
                'startedUtc':dt.datetime.now(dt.timezone.utc).isoformat(),'containerId':self.cid}
        self._write('invocation-'+kind+'.json',marker)
        start=time.monotonic();process=None;failure=None;failure_resources=None;samples=[];exit_code=None
        # Raw output never enters Actions stdout and lives outside the child mount.
        with (self.control/(kind+'.stdout')).open('xb') as out,(self.control/(kind+'.stderr')).open('xb') as err:
            try:
                process=subprocess.Popen(['docker','exec',self.cid,*self.plan['commands'][kind]],
                    stdin=subprocess.DEVNULL,stdout=out,stderr=err)
                while process.poll() is None:
                    require(time.monotonic()-start<LIMITS['invocationSeconds']-STOP_RESERVES['invocationSeconds'],'ISOLATION_INVOCATION_TIMEOUT')
                    require(os.fstat(out.fileno()).st_size+os.fstat(err.fileno()).st_size<8*1024**2,'ISOLATION_LOG_LIMIT')
                    samples.append(self.sample());time.sleep(1)
                exit_code=process.returncode
            except BaseException as error:
                failure=str(error) if isinstance(error,IsolationError) else 'ISOLATION_CONTROL_FAILURE'
                observation=getattr(self,'last_resource_observation',None)
                if observation and observation.get('status')=='OBSERVED_NOT_VALIDATED':failure_resources=dict(observation)
            finally:
                try:stop=self.stop()
                except BaseException:
                    stop={'stopped':False,'remainingContainerProcesses':None}
                    failure='ISOLATION_STOP_UNCONFIRMED'
                if process is not None:
                    try:process.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        process.kill();process.wait(timeout=10)
                # A process may exit before the first poll or between samples.
                # Final bounds are still mandatory; early exit is no exemption.
                if failure is None:
                    if os.fstat(out.fileno()).st_size+os.fstat(err.fileno()).st_size>=8*1024**2:
                        failure='ISOLATION_LOG_LIMIT'
                    elif time.monotonic()-start>=LIMITS['invocationSeconds']:
                        failure='ISOLATION_INVOCATION_TIMEOUT'
        try:final_resources=self.sample()
        except BaseException as error:
            final_resources=None
            if failure is None:
                failure=str(error) if isinstance(error,IsolationError) else 'ISOLATION_RESOURCE_OBSERVATION_FAILED'
                observation=getattr(self,'last_resource_observation',None)
                if observation and observation.get('status')=='OBSERVED_NOT_VALIDATED':failure_resources=dict(observation)
        receipt={**marker,'completedUtc':dt.datetime.now(dt.timezone.utc).isoformat(),
                 'elapsedSeconds':round(time.monotonic()-start,3),'exitCode':exit_code,'failure':failure,
                 'stop':stop,'finalResources':final_resources,'resourceSamples':samples,
                 'resourceFailureObservation':failure_resources,
                 'terminalResourceObservation':getattr(self,'last_resource_observation',None),
                 'gradleStartCount':self.counts['gradle'],'priorGradleStarts':self.prior_gradle_starts,
                 'localGradleStarts':self.local_gradle_starts,
                 'storageCounters':{'priorStoredBytes':self.prior_stored_bytes,
                    'currentStorageHighWaterBytes':self.storage_high_water,
                    'cumulativeStoredBytes':self.prior_stored_bytes+self.storage_high_water,
                    'priorStorageComplete':self.prior_storage_complete},'AAB_READY':False}
        self._write('receipt-'+kind+'.json',receipt)
        if kind=='gradle-strict':
            self.strict_success=exit_code==0 and failure is None and stop.get('stopped') is True
        return receipt
