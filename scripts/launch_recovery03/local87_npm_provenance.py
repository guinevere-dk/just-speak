"""Authenticate installed Expo Maven files against frozen npm SRI archives.

Policy-only supplement: no downloads, extraction, Gradle, source edits, cache
edits, or repository routing changes. Caller supplies any missing public tgz.
"""
from __future__ import annotations
import argparse,base64,hashlib,io,json,re,tarfile
from pathlib import Path,PurePosixPath
import xml.etree.ElementTree as ET
from scripts.launch_recovery03 import verification as v
from scripts.launch_recovery03.local87_transform_repository import read,create,digest,require

LOCK_SHA='d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce'
NODE_SHA='8d905a4209f8ea6139684577935d2d622d51146b838db7c20712bdc649222f20'
PACKAGES=(('node_modules/expo-asset','57.0.17'),('node_modules/expo-audio','57.0.5'),
          ('node_modules/expo-file-system','57.0.7'),('node_modules/expo-font','57.0.4'),
          ('node_modules/expo-sqlite','57.0.3'),('node_modules/expo-status-bar','57.0.1'),
          ('node_modules/expo/node_modules/expo-keep-awake','57.0.2'),
          ('node_modules/expo/node_modules/@expo/dom-webview','57.0.1'))
STATUS='NPM_SRI_PUBLIC_FILES_AUTHENTICATED'
MAX_ARCHIVE=128*1024**2;MAX_UNPACKED=512*1024**2

def sri_digest(integrity):
    require(isinstance(integrity,str) and integrity.startswith('sha512-'),'NPM_SHA512_SRI_REQUIRED')
    try:raw=base64.b64decode(integrity[7:],validate=True)
    except ValueError:raise ValueError('NPM_SRI_ENCODING') from None
    require(len(raw)==64,'NPM_SRI_LENGTH');return raw

def selected_lock(raw):
    require(digest(raw)==LOCK_SHA,'FROZEN_NPM_LOCK_IDENTITY')
    lock=json.loads(raw);require(lock.get('lockfileVersion')==3,'NPM_LOCK_SCHEMA');rows=[]
    for path,version in PACKAGES:
        row=lock['packages'][path];name=path.rsplit('node_modules/',1)[1]
        expected='https://registry.npmjs.org/'+name+'/-/'+name.rsplit('/',1)[-1]+'-'+version+'.tgz'
        require(row.get('version')==version and row.get('resolved')==expected and not row.get('link'),'EXACT_NPM_PACKAGE')
        sri_digest(row['integrity']);rows.append({'packagePath':path,'name':name,'version':version,'resolved':expected,'integrity':row['integrity']})
    return rows

def verify_tarball(raw,integrity,installed):
    require(len(raw)<=MAX_ARCHIVE and hashlib.sha512(raw).digest()==sri_digest(integrity),'NPM_ARCHIVE_SRI_MISMATCH')
    seen=set();members={};total=0
    with tarfile.open(fileobj=io.BytesIO(raw),mode='r:gz') as archive:
        for index,member in enumerate(archive):
            require(index<30000,'NPM_ARCHIVE_MEMBER_LIMIT')
            path=PurePosixPath(member.name)
            require(not path.is_absolute() and '..' not in path.parts and '\\' not in member.name,'NPM_ARCHIVE_UNSAFE_PATH')
            total+=max(member.size,0);require(total<=MAX_UNPACKED,'NPM_ARCHIVE_EXPANDED_LIMIT')
            prefix='package/local-maven-repo/'
            if not member.name.startswith(prefix) or member.isdir():continue
            require(member.isfile() and not member.issym() and not member.islnk(),'NPM_MAVEN_SPECIAL_MEMBER')
            relative=member.name[len(prefix):]
            require(relative and relative not in seen,'NPM_MAVEN_DUPLICATE_MEMBER');seen.add(relative)
            require(relative in installed,'NPM_MAVEN_MEMBER_NOT_INSTALLED')
            with archive.extractfile(member) as stream:data=stream.read(MAX_ARCHIVE+1)
            require(len(data)==member.size and len(data)<=MAX_ARCHIVE and data==installed[relative],'NPM_MAVEN_MEMBER_BYTES')
            members[relative]={'archiveMember':member.name,'bytes':len(data),'sha256':digest(data)}
    require(set(members)==set(installed) and members,'NPM_MAVEN_INVENTORY_MISMATCH')
    return {'archiveSha256':digest(raw),'archiveSha512':hashlib.sha512(raw).hexdigest(),'archiveBytes':len(raw),
            'archiveSriVerified':True,'members':members}

def artifact_key(relative,data):
    parts=PurePosixPath(relative).parts
    if not relative.endswith(('.pom','.module','.aar','.jar')):return None
    require(len(parts)>=4,'NPM_MAVEN_LAYOUT');group='.'.join(parts[:-3]);artifact,version,name=parts[-3:]
    require(all(v._PART.fullmatch(p) and '..' not in p for p in (group,artifact,version,name)),'NPM_MAVEN_GAV')
    require(name.startswith(artifact+'-'+version) and name in (artifact+'-'+version+'.pom',artifact+'-'+version+'.module',artifact+'-'+version+'.aar',artifact+'-'+version+'-sources.jar',artifact+'-'+version+'.jar'),'NPM_MAVEN_ARTIFACT_NAME')
    if name.endswith('.module'):
        component=json.loads(data)['component'];require((component['group'],component['module'],component['version'])==(group,artifact,version),'NPM_MODULE_COORDINATE')
    if name.endswith('.pom'):
        xml=ET.fromstring(data);ns={'m':'http://maven.apache.org/POM/4.0.0'}
        require(tuple(xml.findtext('m:'+k,namespaces=ns) for k in ('groupId','artifactId','version'))==(group,artifact,version),'NPM_POM_COORDINATE')
    return (group,artifact,version,name)

def append_policy(base,rows):
    before=v._pins(base);root=ET.fromstring(base);components=root.find('{'+v.NS+'}components')
    indexed={(c.get('group'),c.get('name'),c.get('version')):c for c in components};added={}
    for row in rows:
        key=tuple(row['key']);pin=row['sha256']
        require(key not in added,'NPM_DUPLICATE_ARTIFACT')
        if key in before:require(pin in before[key],'NPM_EXISTING_PIN_MISMATCH');continue
        component=indexed.get(key[:3])
        if component is None:
            component=ET.SubElement(components,'{'+v.NS+'}component',dict(zip(('group','name','version'),key[:3])));indexed[key[:3]]=component
        element=ET.SubElement(component,'{'+v.NS+'}artifact',{'name':key[3]});ET.SubElement(element,'{'+v.NS+'}sha256',{'value':pin});added[key]=(pin,)
    ET.register_namespace('',v.NS);ET.indent(root,space='  ');candidate=ET.tostring(root,encoding='utf-8',xml_declaration=True)+b'\n'
    require(v._pins(candidate)==before|added,'NPM_PIN_PRESERVATION')
    # Components alone change: trusted/ignored artifacts and verification config stay.
    old=ET.fromstring(base)
    for tree in (old,root):tree.remove(tree.find('{'+v.NS+'}components'))
    shape=lambda e:(e.tag,sorted(e.attrib.items()),(e.text or '').strip(),[shape(c) for c in e])
    require(shape(old)==shape(root),'NPM_POLICY_CONFIGURATION_CHANGE');return candidate

def locate_archive(package,archive_dirs):
    filename=package['resolved'].rsplit('/',1)[-1];expected=sri_digest(package['integrity']);hex_digest=expected.hex()
    cache=Path.home()/'AppData/Local/npm-cache/_cacache/content-v2/sha512'
    candidates=[Path(folder)/filename for folder in archive_dirs]+[cache/hex_digest[:2]/hex_digest[2:4]/hex_digest[4:]]
    for path in candidates:
        if not path.exists():continue
        for parent in path.resolve(strict=True).parents:v._plain(parent,True)
        data=read(path)
        if len(data)<=MAX_ARCHIVE and hashlib.sha512(data).digest()==expected:return data
    raise ValueError('NPM_VALID_ARCHIVE_REQUIRED:'+package['name']+'@'+package['version'])

def installed_repository(root,package_path,node_files):
    repo=root/'source'/package_path/'local-maven-repo';v._plain(repo,True);files={};pending=[repo]
    while pending:
        folder=pending.pop();v._plain(folder,True)
        for path in folder.iterdir():
            if path.is_dir():v._plain(path,True);pending.append(path);continue
            raw=read(path);relative=path.relative_to(repo).as_posix();node_relative=path.relative_to(root/'source/node_modules').as_posix()
            expected=node_files.get(node_relative)
            require(expected and expected['bytes']==len(raw) and expected['sha256']==digest(raw),'FROZEN_NPM_MEMBER_DRIFT')
            require(len(files)<512 and len(raw)<=MAX_ARCHIVE,'NPM_INSTALLED_MEMBER_LIMIT');files[relative]=raw
    return files

def prepare(root,package,archive_dirs):
    root=Path(root).resolve(strict=True);require(re.fullmatch(r'local87-npm-r[1-9][0-9]*',package),'NPM_PACKAGE_OUTPUT_NAME')
    for parent in reversed((root,*root.parents)):v._plain(parent,True)
    v._plain(root/'control',True)
    control=root/'control'/package;require(not control.exists(),'NPM_OUTPUT_EXISTS')
    lock=read(root/'source/package-lock.json');packages=selected_lock(lock)
    node_raw=read(root/'control/node-manifest.json');require(digest(node_raw)==NODE_SHA,'FROZEN_NODE_MANIFEST_IDENTITY')
    node_files={r['path']:r for r in json.loads(node_raw)['nodeFiles']}
    base=read(root/'source/android/gradle/verification-metadata.xml');rows=[];repository=[];proofs=[]
    for package_row in packages:
        files=installed_repository(root,package_row['packagePath'],node_files)
        proof=verify_tarball(locate_archive(package_row,archive_dirs),package_row['integrity'],files)
        package_proof={**package_row,**{k:proof[k] for k in ('archiveSha256','archiveSha512','archiveBytes','archiveSriVerified')},'members':[]}
        for relative,data in sorted(files.items()):
            member=proof['members'][relative];source_relative='source/'+package_row['packagePath']+'/local-maven-repo/'+relative
            row={'relativePath':source_relative,'bytes':len(data),'sha256':digest(data),'packagePath':package_row['packagePath'],'archiveMember':member['archiveMember']}
            repository.append(row);package_proof['members'].append(row);key=artifact_key(relative,data)
            if key:rows.append({**row,'key':list(key)})
        proofs.append(package_proof)
    require(len(proofs)==8 and len(rows)==32 and len(repository)==200,'EXACT_EIGHT_NPM_REPOSITORIES')
    candidate=append_policy(base,rows);control.mkdir()
    provenance={'schema':1,'provenanceType':'NPM_LOCK_SHA512_TARBALL_MEMBERS','lockSha256':LOCK_SHA,'nodeManifestSha256':NODE_SHA,'packages':proofs,'networkRequests':0,'sourceFilesChanged':0}
    proof_raw=(json.dumps(provenance,indent=2)+'\n').encode()
    manifest={'schema':1,'status':STATUS,'provenanceType':provenance['provenanceType'],'basePolicySha256':digest(base),'policySha256':digest(candidate),
              'npmProvenanceSha256':digest(proof_raw),'lockSha256':LOCK_SHA,'files':rows,'repositoryFiles':repository,'repositoryRoutingChanged':False}
    create(control/'base-verification-metadata.xml',base);create(control/'verification-metadata.xml',candidate)
    create(control/'npm-provenance.json',proof_raw);create(control/'public-repository-manifest.json',(json.dumps(manifest,indent=2)+'\n').encode())
    result={'status':STATUS,**verify_ready(root,'control/'+package),'packages':8,'artifactFiles':32,'repositoryFiles':200,
            'addedPins':len(v._pins(candidate))-len(v._pins(base)),'networkRequests':0,'GradleCalls':0,'privateInputsRead':0,'sourcePolicyApplied':False}
    create(control/'preparation.json',(json.dumps(result,indent=2)+'\n').encode());return result

def verify_ready(root,relative='control/local87-npm-r7'):
    root=Path(root).resolve(strict=True);require(re.fullmatch(r'control/local87-npm-r[1-9][0-9]*',relative),'NPM_PACKAGE_PATH');control=root/relative
    for parent in reversed((control,*control.parents)):v._plain(parent,True)
    raw=read(control/'public-repository-manifest.json');manifest=json.loads(raw);proof_raw=read(control/'npm-provenance.json');proof=json.loads(proof_raw)
    require(manifest.get('status')==STATUS and manifest.get('provenanceType')=='NPM_LOCK_SHA512_TARBALL_MEMBERS' and digest(proof_raw)==manifest['npmProvenanceSha256'],'NPM_PROVENANCE_BINDING')
    lock=read(root/'source/package-lock.json');selected=selected_lock(lock)
    require(proof['lockSha256']==LOCK_SHA and proof['nodeManifestSha256']==NODE_SHA and len(proof['packages'])==8,'NPM_FROZEN_BINDING')
    proven={};expected_packages={p['packagePath']:p for p in selected}
    for p in proof['packages']:
        expected=expected_packages.pop(p['packagePath']);require(all(p[k]==expected[k] for k in expected),'NPM_PROOF_PACKAGE')
        require(p['archiveSriVerified'] is True and p['archiveSha512']==sri_digest(p['integrity']).hex(),'NPM_PROOF_SRI')
        for member in p['members']:
            require(member['relativePath'] not in proven and member['relativePath'].startswith('source/'+p['packagePath']+'/local-maven-repo/'),'NPM_PROOF_MEMBER_PATH')
            proven[member['relativePath']]=member
    require(not expected_packages and len(proven)==200 and len(manifest['repositoryFiles'])==200 and len(manifest['files'])==32,'NPM_PROOF_COUNT')
    inputs=[]
    for row in manifest['repositoryFiles']:
        rel=PurePosixPath(row['relativePath']);require(not rel.is_absolute() and '..' not in rel.parts and '\\' not in row['relativePath'],'NPM_SOURCE_PATH')
        require(row==proven[row['relativePath']],'NPM_PROOF_MEMBER_BINDING');path=root.joinpath(*rel.parts)
        for parent in path.parents:
            v._plain(parent,True)
            if parent==root:break
        data=read(path);require(len(data)==row['bytes'] and digest(data)==row['sha256'],'NPM_VERIFIED_SOURCE_DRIFT')
        inputs.append({k:row[k] for k in ('relativePath','bytes','sha256')})
    for row in manifest['files']:
        require(all(row[k]==proven[row['relativePath']][k] for k in ('relativePath','bytes','sha256','packagePath','archiveMember')),'NPM_ARTIFACT_PROOF')
        rel=row['relativePath'].split('/local-maven-repo/',1)[1]
        require(list(artifact_key(rel,read(root/row['relativePath'])))==row['key'],'NPM_ARTIFACT_GAV')
    base=read(control/'base-verification-metadata.xml');candidate=read(control/'verification-metadata.xml')
    require(digest(base)==manifest['basePolicySha256'] and candidate==append_policy(base,manifest['files']) and digest(candidate)==manifest['policySha256'],'NPM_POLICY_BINDING')
    require(digest(read(root/'source/android/gradle/verification-metadata.xml')) in (digest(base),digest(candidate)),'NPM_APPLIED_POLICY_DRIFT')
    for path in (control/'base-verification-metadata.xml',control/'verification-metadata.xml',control/'public-repository-manifest.json',control/'npm-provenance.json',root/'source/package-lock.json'):
        data=read(path);inputs.append({'relativePath':path.relative_to(root).as_posix(),'bytes':len(data),'sha256':digest(data)})
    return {'policySha256':digest(candidate),'manifestSha256':digest(raw),'provenanceSha256':digest(proof_raw),'publicFiles':inputs,
            'gavs':sorted({tuple(row['key'][:3]) for row in manifest['files']}),'repositoryRoutingChanged':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--root',required=True);parser.add_argument('--package',default='local87-npm-r7');parser.add_argument('--archive-dir',action='append',default=[])
    args=parser.parse_args()
    try:result=prepare(args.root,args.package,args.archive_dir)
    except (ValueError,OSError,tarfile.TarError) as error:
        print(json.dumps({'status':'BLOCKED','errorCode':str(error) if isinstance(error,ValueError) else type(error).__name__,'GradleCalls':0,'sourcePolicyApplied':False}));raise SystemExit(1)
    print(json.dumps({k:value for k,value in result.items() if k not in ('publicFiles','gavs')},indent=2))
