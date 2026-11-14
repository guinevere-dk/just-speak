"""Copy two existing reviewed public files to a task-only repository; never build."""
from __future__ import annotations
import argparse, hashlib, json
from pathlib import Path
from scripts.launch_recovery03 import verification as v

GAV=('com.android.tools.build','transform-api','2.0.0-deprecated-use-gradle-api')
POLICY_SHA='4d6f7314381b6394cacef7807b06a9647d9f0dcdbe0b4c26ba0a791175c35e10'
CENTRAL_SHA='e8b4151ae1679f1abe7a14ee371ac9b3c651ae7b63290d1f586bdd0f78face9a'
POM_SHA='d49d179f707d3f3a00b2a7d36136b54aa8d44fa22770703cd82fe52fb39e22eb'
ORIGINS_SHA='9403914e9faf56e5051d1a206210888f55fac958e1c2ad004d9d9fd7686a9ba9'
PROVENANCE_SHA='a0dc1024b3b93bda0c2fb81109a37f871ff61614a26f7e096c4ce370da801f5a'
PROOF=Path('coordination/reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE')
CONTROL=Path('control/local87-transform')

def require(ok,code):
    if not ok:raise ValueError(code)

def digest(raw):return hashlib.sha256(raw).hexdigest()

def read(path):
    st=v._plain(path);return v._stable_bytes(path,st.st_size)

def select_files(cache,pins,provenance,origins):
    group,module,version=GAV;folder=cache/group/module/version
    for parent in (cache,cache/group,cache/group/module,folder):v._plain(parent,True)
    selected=[]
    for suffix,expected in (('pom',POM_SHA),('jar',CENTRAL_SHA)):
        name=module+'-'+version+'.'+suffix;key=(*GAV,name)
        require(expected in pins.get(key,()),'REVIEWED_POLICY_DIGEST')
        official=origins['origins']['central'][suffix]
        require(official['sha256']==expected and official['checksumMatch'] is True
                and official['publishedChecksums'].get('sha1')==official['sha1'],
                'CENTRAL_OFFICIAL_PROVENANCE')
        matches=[]
        for source in sorted(folder.glob('*/'+name)):
            v._plain(source.parent,True);raw=read(source)
            if digest(raw)==expected:matches.append((source,raw))
        require(len(matches)==1,'EXACT_ONE_CENTRAL_SOURCE')
        source,raw=matches[0]
        require(len(raw)==official['bytes'] and hashlib.sha1(raw).hexdigest()==official['sha1'],
                'CENTRAL_OFFICIAL_BYTES')
        if suffix=='pom':
            require(any(tuple(p.get(k) for k in ('group','module','version','name'))==key
                        and p.get('sha256')==expected and p.get('bytes')==len(raw)
                        and p.get('status')=='EXISTING_REVIEWED_PIN_MATCH' for p in provenance),
                    'POM_REVIEWED_PROVENANCE')
        selected.append({'source':source,'relativePath':'/'.join((group.replace('.','/'),module,version,name)),
                         'bytes':len(raw),'sha256':expected,'key':key})
    return selected

def create(path,raw):
    path.parent.mkdir(parents=True,exist_ok=True)
    with path.open('xb') as f:f.write(raw)
    require(digest(read(path))==digest(raw),'COPY_INTEGRITY')

def verify_ready(task_root):
    root=Path(task_root).resolve(strict=True)
    for parent in reversed((root,*root.parents)):v._plain(parent,True)
    require(digest(read(root/'source/android/gradle/verification-metadata.xml'))==POLICY_SHA,'APPLIED_POLICY_IDENTITY')
    control=root/CONTROL;output=control/'public-maven'
    for parent in (root/'control',control,output):v._plain(parent,True)
    raw=read(control/'public-repository-manifest.json');manifest=json.loads(raw)
    require(manifest.get('schema')==1 and manifest.get('scope')=='EXACT_TRANSFORM_API_CENTRAL'
            and manifest.get('fileCount')==2 and len(manifest.get('files',[]))==2
            and manifest.get('reviewedPolicySha256')==POLICY_SHA
            and manifest.get('officialOriginsSha256')==ORIGINS_SHA
            and manifest.get('cacheProvenanceSha256')==PROVENANCE_SHA,'TRANSFORM_MANIFEST_SCOPE')
    expected=[]
    for suffix,sha,size in (('pom',POM_SHA,1083),('jar',CENTRAL_SHA,261)):
        name=GAV[1]+'-'+GAV[2]+'.'+suffix
        expected.append({'relativePath':'/'.join((GAV[0].replace('.','/'),GAV[1],GAV[2],name)),
                         'bytes':size,'sha256':sha,'key':list((*GAV,name))})
    require(manifest['files']==expected and manifest.get('bytes')==1344,'TRANSFORM_MANIFEST_FILES')
    for row in expected:
        source=output/row['relativePath']
        for parent in source.parents:
            if parent==output:break
            v._plain(parent,True)
        data=read(source)
        require(len(data)==row['bytes'] and digest(data)==row['sha256'],'TRANSFORM_INPUT_DIGEST')
    init=read(control/'local87-transform-repository.init.gradle')
    template=Path(__file__).with_name('local87-transform-repository.init.gradle').read_text()
    require(init==template.replace('__TRANSFORM_MANIFEST_SHA256__',digest(raw)).encode(),'TRANSFORM_INIT_IDENTITY')
    return {'manifestSha256':digest(raw),'initSha256':digest(init)}

def prepare(task_root,repo_root):
    root=Path(task_root).resolve(strict=True);repo=Path(repo_root).resolve(strict=True)
    for parent in reversed((root,*root.parents)):v._plain(parent,True)
    policy=read(root/'source/android/gradle/verification-metadata.xml')
    require(digest(policy)==POLICY_SHA,'APPLIED_POLICY_IDENTITY')
    origins_raw=read(repo/PROOF/'transform-api-official-origins.json')
    provenance_raw=read(repo/PROOF/'cache-provenance.json')
    require(digest(origins_raw)==ORIGINS_SHA and digest(provenance_raw)==PROVENANCE_SHA,'FROZEN_PROVENANCE_IDENTITY')
    cache=root/'home/.gradle/caches/modules-2/files-2.1'
    rows=select_files(cache,v._pins(policy),json.loads(provenance_raw),json.loads(origins_raw))
    control=root/CONTROL;v._plain(root/'control',True)
    require(not control.exists(),'TRANSFORM_REPOSITORY_ALREADY_EXISTS')
    template=Path(__file__).with_name('local87-transform-repository.init.gradle').read_text()
    require(template.count('__TRANSFORM_MANIFEST_SHA256__')==1,'INIT_TEMPLATE_BINDING')
    control.mkdir();output=control/'public-maven';output.mkdir()
    for row in rows:
        raw=read(row['source']);require(digest(raw)==row['sha256'],'SOURCE_CHANGED')
        create(output/row['relativePath'],raw)
    manifest={'schema':1,'scope':'EXACT_TRANSFORM_API_CENTRAL','reviewedPolicySha256':POLICY_SHA,
              'officialOriginsSha256':ORIGINS_SHA,'cacheProvenanceSha256':PROVENANCE_SHA,
              'files':[{k:r[k] for k in ('relativePath','bytes','sha256','key')} for r in rows],
              'fileCount':2,'bytes':sum(r['bytes'] for r in rows),'GradleCalls':0,
              'privateInputsRead':0,'existingInputsChanged':0}
    raw=(json.dumps(manifest,indent=2)+'\n').encode();manifest_sha=digest(raw)
    rendered=template.replace('__TRANSFORM_MANIFEST_SHA256__',manifest_sha).encode()
    create(control/'public-repository-manifest.json',raw)
    create(control/'local87-transform-repository.init.gradle',rendered)
    return {**manifest,'manifestSha256':manifest_sha,'initSha256':digest(rendered),
            'repositoryRelativePath':(CONTROL/'public-maven').as_posix(),
            'initRelativePath':(CONTROL/'local87-transform-repository.init.gradle').as_posix(),
            'actualGradleCompatibilityVerified':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--task-root',required=True)
    args=parser.parse_args();print(json.dumps(prepare(args.task_root,Path(__file__).resolve().parents[2]),indent=2))
