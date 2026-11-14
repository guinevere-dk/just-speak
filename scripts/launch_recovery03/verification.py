"""Post-execution official-byte verification and inert unsigned AAB inspection.

Never execute Gradle, trust generated verification XML, or update a cache. The
caller stops the isolated build before calling this module and supplies bounded
HTTPS transport. Same-origin checksums are not independent publisher signatures.
"""
from __future__ import annotations
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import time
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET
import zipfile

from scripts.launch_recovery02.strict_policy import _xml_summary

BASE_POLICY_SHA256='ac8614ad1e36dc3f8fad606c3e748abb62f6b7ee819fa42d80d636c0c1c7b8c7'
NS='https://schema.gradle.org/dependency-verification'
REPOSITORIES=('https://repo.maven.apache.org/maven2','https://dl.google.com/dl/android/maven2','https://plugins.gradle.org/m2')
MAX_FILES=1500
MAX_BYTES=2*1024**3
MAX_FILE_BYTES=256*1024**2
MAX_REQUESTS=6000
MAX_NETWORK_BODY_BYTES=2*1024**3
MAX_SECONDS=600
_PART=re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.-]{0,255}\Z')


class VerificationError(ValueError):
    def __init__(self,code,evidence=None):
        super().__init__(code)
        self.evidence=[] if evidence is None else evidence


def require(ok,code):
    if not ok:raise VerificationError(code)


def digest(raw):return hashlib.sha256(raw).hexdigest()


def validate_redirect_chain(requested,final,redirects):
    """Permit only bounded Portal CDN/Central redirects for the identical GAV file."""
    require(isinstance(redirects,list) and len(redirects)<=3,'OFFICIAL_REDIRECT_LIMIT')
    require(isinstance(requested,str) and isinstance(final,str),'OFFICIAL_REDIRECT_URL')
    if not redirects:
        require(final==requested,'OFFICIAL_RESPONSE_OR_REDIRECT');return
    prefix=REPOSITORIES[2]+'/'
    require(requested.startswith(prefix),'OFFICIAL_REDIRECT_ORIGIN')
    suffix=requested[len(prefix):];original=suffix.split('/')
    require(len(original)>=4 and all(_PART.fullmatch(p) and '..' not in p for p in original),'OFFICIAL_REDIRECT_GAV')
    group='.'.join(original[:-3]);tail=original[-3:];current=requested;seen={requested}
    for hop in redirects:
        require(isinstance(hop,dict) and set(hop)=={'from','to','status'}
            and hop['from']==current and type(hop['status']) is int
            and hop['status'] in (301,302,303,307,308),'OFFICIAL_REDIRECT_CHAIN')
        target=hop['to'];require(isinstance(target,str) and not any(c in target for c in ('?','#','%','\\'))
            and not re.search(r'[\x00-\x20\x7f]',target),'OFFICIAL_REDIRECT_URL')
        u=urlsplit(target)
        require(u.scheme=='https' and u.netloc in ('plugins-artifacts.gradle.org','repo.maven.apache.org')
            and not u.query and not u.fragment and not u.path.startswith('//') and target not in seen,'OFFICIAL_REDIRECT_HOST_OR_CYCLE')
        parts=u.path.lstrip('/').split('/')
        if u.netloc=='repo.maven.apache.org':
            require(u.path=='/maven2/'+suffix,'OFFICIAL_REDIRECT_GAV')
        else:
            if parts and parts[0]=='m2':parts=parts[1:]
            # The Portal CDN inserts exactly one SHA256 content address between
            # version and filename. Body equality is checked after the fetch.
            layout=parts[:-2]+parts[-1:] if len(parts)>=5 and re.fullmatch('[a-f0-9]{64}',parts[-2]) else parts
            require(len(layout)>=4 and layout[-3:]==tail and '.'.join(layout[:-3])==group
                and all(_PART.fullmatch(p) and '..' not in p for p in parts),'OFFICIAL_REDIRECT_GAV')
        seen.add(target);current=target
    require(current==final,'OFFICIAL_REDIRECT_FINAL')


def _redirect_content_addresses(redirects):
    """Use only after validate_redirect_chain; never treat URL hashes as trust."""
    pins=[]
    for hop in redirects:
        u=urlsplit(hop['to']);parts=u.path.split('/')
        if u.netloc=='plugins-artifacts.gradle.org' and len(parts)>=6 and re.fullmatch('[a-f0-9]{64}',parts[-2]):
            if parts[-2] not in pins:pins.append(parts[-2])
    return pins


def _pins(xml):
    root=ET.fromstring(xml)
    out={}
    for c in root.find('{'+NS+'}components'):
        for a in c:
            key=(c.get('group'),c.get('name'),c.get('version'),a.get('name'))
            out[key]=tuple(n.get('value') for n in a.iter() if n.tag in ('{'+NS+'}sha256','{'+NS+'}also-trust'))
    return out


def _base(xml):
    require(type(xml) is bytes and len(xml)<=4*1024**2 and digest(xml)==BASE_POLICY_SHA256,'BASE_POLICY_PIN')
    pins=_pins(xml);alternatives={k:v for k,v in pins.items() if len(v)>1}
    result=_xml_summary(xml,BASE_POLICY_SHA256,alternatives)
    require(len(pins)==818 and sum(map(len,pins.values()))==821 and len(alternatives)==3
            and result['artifact_count']==818,'BASE_POLICY_COUNTS')
    return pins,alternatives


def _plain(path,directory=False):
    s=path.lstat()
    require(not path.is_symlink() and not getattr(s,'st_file_attributes',0)&0x400,'CACHE_LINK_OR_REPARSE')
    require(stat.S_ISDIR(s.st_mode) if directory else stat.S_ISREG(s.st_mode) and s.st_nlink==1,'CACHE_SPECIAL_OR_HARDLINK')
    return s


def _stable_bytes(path,size):
    before=_plain(path)
    require(before.st_size==size and size<=MAX_FILE_BYTES,'CACHE_FILE_LIMIT')
    with path.open('rb') as f:
        opened=os.fstat(f.fileno())
        require((opened.st_dev,opened.st_ino)==(before.st_dev,before.st_ino) and opened.st_nlink==1,'CACHE_READ_RACE')
        raw=f.read(size+1)
        after=os.fstat(f.fileno())
    last=_plain(path)
    require(len(raw)==size and all((s.st_dev,s.st_ino,s.st_size,s.st_mtime_ns)==
            (before.st_dev,before.st_ino,before.st_size,before.st_mtime_ns) for s in (after,last)),'CACHE_READ_RACE')
    return raw


def _cache_inventory(cache_root):
    root=Path(cache_root)
    require(root.is_absolute() and '..' not in root.parts,'CACHE_ROOT')
    for parent in reversed((root,*root.parents)):_plain(parent,True)
    rows=[];total=0;entries=0
    pending=[(root,())]
    while pending:
        folder,parts=pending.pop()
        for p in sorted(folder.iterdir()):
            entries+=1;require(entries<=8000,'CACHE_ENTRY_LIMIT')
            s=p.lstat()
            if stat.S_ISDIR(s.st_mode):
                _plain(p,True);require(len(parts)<4,'CACHE_DEPTH')
                require(_PART.fullmatch(p.name) and '..' not in p.name,'CACHE_COORDINATE')
                pending.append((p,parts+(p.name,)))
            else:
                _plain(p);require(len(parts)==4,'CACHE_LAYOUT')
                group,module,version,hashdir=parts
                require(_PART.fullmatch(p.name) and '..' not in p.name
                    and re.fullmatch('[a-f0-9]{1,40}',hashdir)
                    and p.name.endswith(('.jar','.aar','.pom','.module','.zip','.klib'))
                    and 'snapshot' not in version.lower()
                    and version.lower() not in ('latest','release','latest.release','latest.integration'),'CACHE_ARTIFACT_IDENTITY')
                total+=s.st_size
                require(0<s.st_size<=MAX_FILE_BYTES and total<=MAX_BYTES and len(rows)<MAX_FILES,'CACHE_TOTAL_LIMIT')
                # Gradle's hexadecimal cache address may omit leading zeroes.
                # Normalize only the comparison value; SHA1 bytes and SHA256
                # policy checks below remain exact, and no cache path changes.
                rows.append(((group,module,version,p.name),p,s.st_size,hashdir.zfill(40)))
    require(rows,'CACHE_EMPTY')
    return sorted(rows,key=lambda r:(r[0],r[3])),total


def _module_file_aliases(key,raw,selected_keys=None):
    """Read same-directory filename aliases only after authenticating the module."""
    if not key[3].endswith('.module'):return {}
    try:document=json.loads(raw)
    except (ValueError,UnicodeError):raise VerificationError('MODULE_ALIAS_JSON') from None
    require(isinstance(document,dict) and isinstance(document.get('variants',[]),list),'MODULE_ALIAS_SCHEMA')
    out={}
    for variant in document.get('variants',[]):
        require(isinstance(variant,dict) and isinstance(variant.get('files',[]),list),'MODULE_ALIAS_SCHEMA')
        for f in variant.get('files',[]):
            require(isinstance(f,dict),'MODULE_ALIAS_SCHEMA')
            name,url=f.get('name'),f.get('url')
            if name==url:continue
            if selected_keys is not None and isinstance(name,str) and key[:3]+(name,) not in selected_keys:continue
            require(isinstance(name,str) and isinstance(url,str) and _PART.fullmatch(name)
                    and _PART.fullmatch(url) and '..' not in name and '..' not in url,'MODULE_ALIAS_FILENAME')
            require(type(f.get('size')) is int and 0<f['size']<=MAX_FILE_BYTES
                    and isinstance(f.get('sha256'),str) and re.fullmatch('[a-f0-9]{64}',f['sha256']),'MODULE_ALIAS_DIGEST')
            target=key[:3]+(name,)
            row={'remoteName':url,'bytes':f['size'],'sha256':f['sha256'],
                 'authenticatedModule':list(key),'moduleSha256':digest(raw)}
            require(target not in out or out[target]==row,'MODULE_ALIAS_CONFLICT')
            out[target]=row
    return out


def _merge_module_aliases(existing,incoming):
    for key,row in incoming.items():
        require(key not in existing or existing[key]==row,'MODULE_ALIAS_CONFLICT')
    existing.update(incoming)


def _parse_published_checksum(raw,kind,name):
    try:text=raw.decode('ascii').strip()
    except UnicodeError:raise VerificationError('OFFICIAL_CHECKSUM_ENCODING') from None
    size=64 if kind=='sha256' else 40
    match=re.fullmatch(r'([a-fA-F0-9]{'+str(size)+r'})(?:[ \t]+\*?([A-Za-z0-9_./-]+))?',text)
    require(match is not None,'OFFICIAL_CHECKSUM_FORMAT')
    if match[2]:
        p=PurePosixPath(match[2])
        require(p.name==name and '..' not in p.parts,'OFFICIAL_CHECKSUM_FILENAME')
    return match[1].lower()


def verify_observed_cache(cache_root,base_policybytes,fetchfunc):
    """Verify a NEW, stopped-task modules-2/files-2.1 tree without modifying it.

    ``fetchfunc(url,max_bytes)`` returns exactly ``{url,status,body}``; status is
    200 or404, body is bytes, url is the final URL. Optional ``redirects`` records
    up to three validated Portal CDN/Central hops. The caller validates each hop
    BEFORE following it and applies transport timeouts, TLS verification and the
    whole-task physical-network/time budget. This function also bounds bodies,
    request count and elapsed time; no retry of a URL occurs.

    Existing821 pin matches are reused without downloads. New files need exact
    official bytes plus at least one matching published SHA1/SHA256. A changed
    existing artifact is diagnosed then STOPPED, never added as a new alternate.
    Generated Gradle XML is not an input. Local file dependencies and tools are
    outside this tree and must be verified by their separate source/tool ledger.
    """
    pins,alternatives=_base(base_policybytes)
    require(callable(fetchfunc),'OFFICIAL_TRANSPORT_REQUIRED')
    rows,total=_cache_inventory(cache_root);start=time.monotonic()
    used=0;request_count=0;seen=set();observed={};provenance=[];additions={};aliases={};selected_keys={r[0] for r in rows}
    def fetch(url,maximum):
        nonlocal used,request_count
        require(time.monotonic()-start<=MAX_SECONDS,'VERIFICATION_TIME_LIMIT')
        require(any(url.startswith(r+'/') for r in REPOSITORIES) and not any(c in url for c in ('?','#','%','\\'))
                and '..' not in PurePosixPath(url.split('://',1)[1]).parts,'OFFICIAL_URL')
        require(url not in seen and request_count<MAX_REQUESTS,'OFFICIAL_REQUEST_LIMIT')
        seen.add(url)
        response=fetchfunc(url,maximum)
        require(isinstance(response,dict) and set(response) in ({'url','status','body'},{'url','status','body','redirects'})
                and type(response['status']) is int
                and response['status'] in (200,404) and type(response['body']) is bytes,'OFFICIAL_RESPONSE_OR_REDIRECT')
        validate_redirect_chain(url,response['url'],response.get('redirects',[]))
        request_count+=1+len(response.get('redirects',[]))
        require(request_count<=MAX_REQUESTS,'OFFICIAL_REQUEST_LIMIT')
        body=response['body'];used+=len(body)
        require(len(body)<=maximum and used<=MAX_NETWORK_BODY_BYTES and time.monotonic()-start<=MAX_SECONDS,'OFFICIAL_BODY_OR_TIME_LIMIT')
        if response['status']==200:
            require(all(digest(body)==pin for pin in _redirect_content_addresses(response.get('redirects',[]))),
                    'OFFICIAL_CONTENT_ADDRESS_MISMATCH')
        return response
    def official(key,cached):
        group,module,version,name=key
        alias=aliases.get(key)
        if alias:
            require(len(cached)==alias['bytes'] and digest(cached)==alias['sha256'],'MODULE_ALIAS_CACHE_BYTES')
            name=alias['remoteName']
        suffix='/'+group.replace('.','/')+'/'+module+'/'+version+'/'+name
        attempts=[];found=None
        for repo in REPOSITORIES:
            url=repo+suffix;r=fetch(url,MAX_FILE_BYTES)
            attempts.append({'url':url,'finalUrl':r['url'],'redirects':r.get('redirects',[]),
                'redirectContentAddresses':_redirect_content_addresses(r.get('redirects',[])),
                'status':r['status'],'responseBytes':len(r['body'])})
            if r['status']==404:continue
            require(r['body']==cached,'OFFICIAL_CACHE_BYTES_MISMATCH')
            found=(url,r['url'],r['body']);break
        require(found is not None,'OFFICIAL_ARTIFACT_NOT_FOUND')
        url,final_url,body=found;checks={};sidecars=[]
        for kind in ('sha256','sha1'):
            side=fetch(url+'.'+kind,1024)
            row={'url':url+'.'+kind,'finalUrl':side['url'],'redirects':side.get('redirects',[]),
                'redirectContentAddresses':_redirect_content_addresses(side.get('redirects',[])),
                'status':side['status'],'responseBytes':len(side['body'])}
            sidecars.append(row)
            if side['status']==404:continue
            text=_parse_published_checksum(side['body'],kind,name)
            require(hashlib.new(kind,body).hexdigest()==text,'OFFICIAL_CHECKSUM_MISMATCH')
            checks[kind]=text;row['value']=text
        require(checks,'OFFICIAL_CHECKSUM_ABSENT')
        return {'group':group,'module':module,'version':version,'name':key[3],'officialUrl':url,'officialFinalUrl':final_url,
                'bytes':len(body),'sha256':digest(body),'cacheMatchesOfficial':True,
                'moduleFileMapping':alias,
                'publishedChecksums':checks,'originAttempts':attempts,'sidecars':sidecars,
                'checksumFinalOriginMatchesArtifact':all(urlsplit(s['finalUrl']).netloc==urlsplit(final_url).netloc for s in sidecars if s['status']==200),
                'evidenceTier':'OFFICIAL_HTTPS_BYTES_AND_PUBLISHED_CHECKSUM','independentPublisherSignatureVerified':False}
    # A cached display filename can differ from its repository filename. Only
    # already-authenticated .module bytes may supply that same-directory alias.
    for key,path,size,hashdir in sorted(rows,key=lambda r:(not r[0][3].endswith('.module'),r[0],r[3])):
        require(time.monotonic()-start<=MAX_SECONDS,'VERIFICATION_TIME_LIMIT')
        raw=_stable_bytes(path,size);h=digest(raw)
        require(hashlib.sha1(raw).hexdigest()==hashdir,'CACHE_CONTENT_ADDRESS_MISMATCH')
        if key in observed:
            if h in observed[key]:continue
            require(h in pins.get(key,()) and observed[key].issubset(set(pins.get(key,()))),'CACHE_DUPLICATE_IDENTITY_MISMATCH')
            observed[key].add(h)
        else:observed[key]={h}
        if h in pins.get(key,()):
            provenance.append({'group':key[0],'module':key[1],'version':key[2],'name':key[3],
                'bytes':size,'sha256':h,'status':'EXISTING_REVIEWED_PIN_MATCH','officialRedownloaded':False})
            _merge_module_aliases(aliases,_module_file_aliases(key,raw,selected_keys))
            continue
        row=official(key,raw)
        if key in pins:
            row['status']='EXISTING_PIN_MISMATCH_REQUIRES_EXPLICIT_REVIEW'
            raise VerificationError('EXISTING_POLICY_HASH_MISMATCH',provenance+[row])
        row['status']='NEW_OFFICIAL_BYTES_AND_CHECKSUM_MATCH';provenance.append(row);additions[key]=h
        _merge_module_aliases(aliases,_module_file_aliases(key,raw,selected_keys))
    root=ET.fromstring(base_policybytes);components=root.find('{'+NS+'}components')
    by_id={(c.get('group'),c.get('name'),c.get('version')):c for c in components}
    for key,h in sorted(additions.items()):
        c=by_id.get(key[:3])
        if c is None:
            c=ET.SubElement(components,'{'+NS+'}component',dict(zip(('group','name','version'),key[:3])))
            by_id[key[:3]]=c
        a=ET.SubElement(c,'{'+NS+'}artifact',{'name':key[3]})
        ET.SubElement(a,'{'+NS+'}sha256',{'value':h})
    ET.register_namespace('',NS);ET.indent(root,space='  ')
    candidate=ET.tostring(root,encoding='utf-8',xml_declaration=True)+b'\n'
    actual=_pins(candidate)
    require(all(actual.get(k)==v for k,v in pins.items()) and set(actual)==set(pins)|set(additions),'POLICY_PIN_PRESERVATION')
    validation=_xml_summary(candidate,digest(candidate),alternatives)
    return {'xml_bytes':candidate,'provenance':provenance,'summary':{
        'status':'OBSERVED_CACHE_OFFICIAL_VERIFIED_CANDIDATE','observedFiles':len(rows),'observedUniqueArtifacts':len(observed),
        'observedBytes':total,'existingPinMatches':len(observed)-len(additions),'addedArtifacts':len(additions),
        'originalPinsPreserved':821,'originalAlternativesPreserved':3,'checksumCount':821+len(additions),
        'basePolicySha256':BASE_POLICY_SHA256,'policySha256':digest(candidate),'requests':request_count,
        'officialResponseBodyBytes':used,'elapsedSeconds':round(time.monotonic()-start,3),
        'strictPolicyValidation':validation,'independentPublisherSignatureVerified':False,
        'generatedGradleMetadataTrusted':False,'localFileDependenciesVerifiedHere':False,
        'GradleCalls':0,'releaseBuildPassed':False,'AAB_READY':False}}


def inspect_unsigned_aab(aab_bytes,bundletool_manifest_xml,jar_verification):
    """Inspect supplied bytes plus exact-AAB-bound trusted-host Java proof.

    The caller must obtain manifest XML using its verified bundletool and Java
    proof by reading every JarFile entry with verification enabled. Supplied
    proof is not independently executed/authenticated by this pure function.
    """
    require(type(aab_bytes) is bytes and 0<len(aab_bytes)<=512*1024**2,'AAB_SIZE')
    h=digest(aab_bytes)
    require(isinstance(jar_verification,dict) and set(jar_verification)==
        {'aabSha256','allEntriesRead','signedEntryCount','entryCount','verifier'}
        and jar_verification['aabSha256']==h and jar_verification['allEntriesRead'] is True
        and type(jar_verification['signedEntryCount']) is int and jar_verification['signedEntryCount']==0
        and type(jar_verification['entryCount']) is int and jar_verification['entryCount']>0
        and jar_verification['verifier']=='java.util.jar.JarFile','AAB_JAR_PROOF')
    require(type(bundletool_manifest_xml) is bytes and 0<len(bundletool_manifest_xml)<=2*1024**2
            and b'<!' not in bundletool_manifest_xml and b'\0' not in bundletool_manifest_xml,'AAB_MANIFEST_XML')
    try:manifest=ET.fromstring(bundletool_manifest_xml)
    except ET.ParseError:raise VerificationError('AAB_MANIFEST_XML') from None
    android='{http://schemas.android.com/apk/res/android}'
    require(manifest.tag=='manifest' and manifest.get('package')=='com.justspeak.app'
        and manifest.get(android+'versionCode')=='88' and manifest.get(android+'versionName')=='1.1.9','AAB_IDENTITY')
    app=manifest.find('application')
    require(app is not None and app.get(android+'debuggable','false')=='false'
        and app.get(android+'testOnly','false')=='false','AAB_DEBUG_OR_TEST_ONLY')
    try:
        with zipfile.ZipFile(io.BytesIO(aab_bytes)) as z:
            infos=z.infolist();names=[x.filename for x in infos]
            require(0<len(infos)<=60000 and len({n.casefold() for n in names})==len(names),'AAB_ENTRY_LIMIT_OR_DUPLICATE')
            require(jar_verification['entryCount']==len(infos),'AAB_JAR_ENTRY_COUNT')
            require(sum(x.file_size for x in infos)<=2*1024**3,'AAB_UNCOMPRESSED_LIMIT')
            for info in infos:
                name=info.filename;p=PurePosixPath(name.rstrip('/'))
                require(not p.is_absolute() and '\\' not in name and ':' not in name
                    and '..' not in p.parts and str(p)==name.rstrip('/')
                    and stat.S_IFMT(info.external_attr>>16) in (0,stat.S_IFREG,stat.S_IFDIR)
                    and not (info.flag_bits&1) and info.file_size<=MAX_FILE_BYTES,'AAB_UNSAFE_ENTRY')
                upper=name.upper()
                require(not (upper.startswith('META-INF/') and (upper.endswith(('.SF','.RSA','.DSA','.EC')) or upper.split('/')[-1].startswith('SIG-'))),'AAB_SIGNATURE_METADATA')
                require(not name.lower().endswith(('.jks','.keystore','.p12','.pfx','.dpapi','.pem','.key'))
                    and not name.lower().endswith('google-services.json'),'AAB_PROTECTED_ENTRY')
                with z.open(info) as f:
                    while f.read(1024**2):pass
            require({'BundleConfig.pb','base/manifest/AndroidManifest.xml','base/resources.pb','base/assets/index.android.bundle'}<=set(names),'AAB_REQUIRED_ENTRIES')
            require(any(re.fullmatch(r'base/dex/classes\d*\.dex',n) for n in names),'AAB_DEX_MISSING')
            libraries=[n for n in names if re.fullmatch(r'[^/]+/lib/[^/]+/[^/]+\.so',n)]
            require(libraries and all(n.split('/')[2]=='arm64-v8a' for n in libraries)
                    and any('hermes' in n.lower() for n in libraries),'AAB_ABI_OR_HERMES_LIBRARY')
            bundle=z.read('base/assets/index.android.bundle')
            require(bundle[:8].hex()=='c61fbc03c103191f','AAB_HERMES_MAGIC')
    except (zipfile.BadZipFile,RuntimeError,EOFError):raise VerificationError('AAB_ZIP_INVALID') from None
    return {'status':'UNSIGNED_AAB_CANDIDATE','sha256':h,'bytes':len(aab_bytes),
        'package':'com.justspeak.app','versionCode':88,'versionName':'1.1.9','variant':'release',
        'candidateKind':'UNSIGNED_DEFAULT_FEATURES_DISABLED','signatureState':'UNSIGNED_NO_ENTRY_CERTIFICATES',
        'entryCount':len(infos),'abi':['arm64-v8a'],'nativeLibraryCount':len(libraries),
        'hermesBundleBytes':len(bundle),'hermesBundleSha256':digest(bundle),
        'bundletoolManifestSha256':digest(bundletool_manifest_xml),'deviceQA':'NOT_RUN',
        'AAB_READY':False,'PRODUCTION_NO_GO':True}
