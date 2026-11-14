"""Prepare an exact two-module public Maven repository without invoking Gradle."""
from __future__ import annotations
import argparse, hashlib, json
from pathlib import Path
from scripts.launch_recovery03 import verification as v

MODULES=(('com.facebook.react','react-android','0.86.3'),('com.facebook.hermes','hermes-android','250829098.0.17'))
POLICY_SHA='31e43f092629148284b4dbf48ee2e13953bc8b9f9489eedbd744f4654d2a64bd'
PROOF=Path('coordination/reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE')

def require(ok,code):
    if not ok:raise ValueError(code)

def select_files(cache,pins,provenance):
    verified={(r['group'],r['module'],r['version'],r['name']):r for r in provenance}
    selected=[]
    for group,module,version in MODULES:
        folder=cache/group/module/version
        for suffix in ('.module','.pom','-release.aar'):
            name=module+'-'+version+suffix;key=(group,module,version,name)
            candidates=list(folder.glob('*/'+name));require(len(candidates)==1,'EXACT_ONE_PUBLIC_SOURCE')
            source=candidates[0]
            for parent in (cache,cache/group,cache/group/module,folder,source.parent):v._plain(parent,True)
            st=v._plain(source);raw=v._stable_bytes(source,st.st_size);sha=hashlib.sha256(raw).hexdigest()
            require(sha in pins.get(key,()),'REVIEWED_POLICY_DIGEST')
            proof=verified.get(key)
            require(proof is not None and proof['sha256']==sha and proof['bytes']==len(raw),'PUBLIC_PROVENANCE_DIGEST')
            if suffix=='-release.aar':
                require(proof.get('cacheMatchesOfficial') is True and proof.get('publishedChecksums')
                        and proof.get('status')=='NEW_OFFICIAL_BYTES_AND_CHECKSUM_MATCH','RELEASE_OFFICIAL_PROVENANCE')
            relative='/'.join((group.replace('.','/'),module,version,name))
            selected.append({'source':source,'relativePath':relative,'bytes':len(raw),'sha256':sha,'key':key})
    return selected

def prepare(task_root,repo_root):
    root=Path(task_root).resolve(strict=True);repo=Path(repo_root).resolve(strict=True)
    for parent in reversed((root,*root.parents)):v._plain(parent,True)
    base=(repo/PROOF/'verification-metadata.xml').read_bytes()
    require(hashlib.sha256(base).hexdigest()==POLICY_SHA,'REVIEWED_POLICY_IDENTITY')
    provenance=json.loads((repo/PROOF/'cache-provenance.json').read_bytes())
    cache=root/'home/.gradle/caches/modules-2/files-2.1'
    selected=select_files(cache,v._pins(base),provenance)
    control=root/'control/local87-r2';output=control/'public-maven'
    require(not output.exists(),'PUBLIC_REPOSITORY_ALREADY_EXISTS')
    require(output.is_relative_to(root),'TASK_BOUNDARY')
    for parent in (root/'control',control):
        if parent.exists():v._plain(parent,True)
    require(not (control/'public-repository-manifest.json').exists() and not (control/'local87-release-repository.init.gradle').exists(),'CONTROL_OUTPUT_EXISTS')
    output.mkdir(parents=True,exist_ok=False)
    rows=[]
    for row in selected:
        raw=v._stable_bytes(row['source'],row['bytes'])
        require(hashlib.sha256(raw).hexdigest()==row['sha256'],'SOURCE_CHANGED')
        dest=output/row['relativePath'];dest.parent.mkdir(parents=True,exist_ok=True)
        with dest.open('xb') as f:f.write(raw)
        require(hashlib.sha256(v._stable_bytes(dest,row['bytes'])).hexdigest()==row['sha256'],'COPY_INTEGRITY')
        rows.append({k:row[k] for k in ('relativePath','bytes','sha256','key')})
    manifest={'schema':1,'scope':'EXACT_TWO_PUBLIC_RELEASE_MODULES','reviewedPolicySha256':POLICY_SHA,
              'files':rows,'fileCount':6,'bytes':sum(r['bytes'] for r in rows),'GradleCalls':0,'privateInputsRead':0,'existingInputsChanged':0}
    raw=(json.dumps(manifest,indent=2)+'\n').encode()
    with (control/'public-repository-manifest.json').open('xb') as f:f.write(raw)
    template=(Path(__file__).with_name('local87-release-repository.init.gradle')).read_text()
    require(template.count('__MANIFEST_SHA256__')==1,'INIT_TEMPLATE_BINDING')
    rendered=template.replace('__MANIFEST_SHA256__',hashlib.sha256(raw).hexdigest())
    with (control/'local87-release-repository.init.gradle').open('x',encoding='utf-8',newline='\n') as f:f.write(rendered)
    return {**manifest,'manifestSha256':hashlib.sha256(raw).hexdigest(),'initSha256':hashlib.sha256(rendered.encode()).hexdigest(),
            'repositoryRelativePath':'control/local87-r2/public-maven','initRelativePath':'control/local87-r2/local87-release-repository.init.gradle',
            'actualGradleCompatibilityVerified':False}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--task-root',required=True)
    args=parser.parse_args();print(json.dumps(prepare(args.task_root,Path(__file__).resolve().parents[2]),indent=2))
