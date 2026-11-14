"""Authenticate a finite public lint cache delta; no builds, keys, or source writes."""
from __future__ import annotations
import argparse,base64,concurrent.futures,hashlib,json,time
from pathlib import Path
import xml.etree.ElementTree as ET
from scripts.launch_recovery03 import verification as v
from scripts.launch_recovery03 import official_cache_prefetch as network
from scripts.launch_recovery03.local87_transform_repository import read,create,digest,require

BASE_SHA='4d6f7314381b6394cacef7807b06a9647d9f0dcdbe0b4c26ba0a791175c35e10'
PLAN_SHA='64bd5c74ac18c2af2abdf2ff0a2230c6d5ca8ebca686e332a10fd3036f2938f2'
PLAN=Path('coordination/reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R5-LINT-CANDIDATES.json')
CONTROL=Path('control/local87-lint')
CACHE=Path.home()/'.gradle/caches/modules-2/files-2.1'
GAVS=tuple([('com.android.tools.lint',a,'31.12.0') for a in ('lint-gradle','lint','lint-api','lint-checks')]
    +[('com.android.tools.external.com-intellij',a,'31.12.0') for a in ('intellij-core','kotlin-compiler')]
    +[('com.android.tools.external.org-jetbrains','uast','31.12.0'),('com.android.tools','play-sdk-proto','31.12.0'),('org.codehaus.groovy','groovy','3.0.22')])
MAX_BYTES=512*1024**2;MAX_SECONDS=600;MAX_REQUESTS=128

def expected_url(key):
    group,module,version,name=key
    base='https://repo.maven.apache.org/maven2/' if group=='org.codehaus.groovy' else 'https://dl.google.com/dl/android/maven2/'
    return base+group.replace('.','/')+'/'+module+'/'+version+'/'+name

def select_files(cache,plan,base):
    # This authenticates the nine-module delta only. A referenced POM pin is
    # declaration evidence, never proof of its runtime files, inherited graph,
    # repository metadata, or a version selection in the lint configuration.
    # Use local87_dependency_preflight for a separately reviewed complete graph.
    expected={(*gav,gav[1]+'-'+gav[2]+'.'+ext) for gav in GAVS for ext in ('pom','jar')}
    require(len(plan['files'])==18 and {tuple(r[k] for k in ('group','module','version','name')) for r in plan['files']}==expected,'LINT_EXACT_PLAN')
    pins=v._pins(base);rows=[]
    for row in plan['files']:
        key=tuple(row[k] for k in ('group','module','version','name'));g,a,ver,name=key
        require(key not in pins,'LINT_PIN_ALREADY_EXISTS')
        matches=list((cache/g/a/ver).glob('*/'+name));require(len(matches)==1,'LINT_EXACT_ONE_SOURCE')
        source=matches[0]
        for parent in (cache,cache/g,cache/g/a,cache/g/a/ver,source.parent):v._plain(parent,True)
        raw=read(source)
        require(len(raw)==row['bytes'] and digest(raw)==row['sha256'] and hashlib.sha1(raw).hexdigest()==row['sha1'],'LINT_SOURCE_DRIFT')
        require(expected_url(key)==row['url'],'LINT_OFFICIAL_URL')
        if name.endswith('.pom'):
            require(b'do_not_remove: published-with-gradle-metadata' not in raw,'LINT_MODULE_METADATA_REQUIRED')
            xml=ET.fromstring(raw);ns={'m':'http://maven.apache.org/POM/4.0.0'}
            require(xml.find('m:parent',ns) is None,'LINT_UNREVIEWED_PARENT')
            for dep in xml.findall('m:dependencies/m:dependency',ns):
                field=lambda n:dep.findtext('m:'+n,default='',namespaces=ns)
                if field('optional')=='true' or field('scope') in ('test','provided','system'):continue
                dg,da,dv=(field(n) for n in ('groupId','artifactId','version'))
                require(all((dg,da,dv)) and '$' not in dg+da+dv and
                        ((dg,da,dv) in GAVS or (dg,da,dv,da+'-'+dv+'.pom') in pins),'LINT_TRANSITIVE_OUTSIDE_REVIEWED_SET')
        require(not list((cache/g/a/ver).glob('*/*.module')),'LINT_EXISTING_MODULE_REQUIRES_REVIEW')
        rows.append({'source':source,'key':key,'bytes':len(raw),'sha256':digest(raw),'sha1':hashlib.sha1(raw).hexdigest(),
                     'relativePath':g.replace('.','/')+'/'+a+'/'+ver+'/'+name,'cacheRelativePath':source.relative_to(cache).as_posix()})
    return rows

def candidate_policy(base,rows):
    require(digest(base)==BASE_SHA,'LINT_BASE_POLICY_IDENTITY')
    before=v._pins(base);require(sum(map(len,before.values()))==1652,'LINT_BASE_PIN_COUNT')
    root=ET.fromstring(base);components=root.find('{'+v.NS+'}components')
    by_id={(c.get('group'),c.get('name'),c.get('version')):c for c in components}
    for row in sorted(rows,key=lambda r:r['key']):
        key=tuple(row['key']);require(key not in before,'LINT_EXISTING_PIN_CHANGE')
        component=by_id.get(key[:3])
        if component is None:
            component=ET.SubElement(components,'{'+v.NS+'}component',dict(zip(('group','name','version'),key[:3])));by_id[key[:3]]=component
        artifact=ET.SubElement(component,'{'+v.NS+'}artifact',{'name':key[3]})
        ET.SubElement(artifact,'{'+v.NS+'}sha256',{'value':row['sha256']})
    ET.register_namespace('',v.NS);ET.indent(root,space='  ')
    candidate=ET.tostring(root,encoding='utf-8',xml_declaration=True)+b'\n';after=v._pins(candidate)
    additions={tuple(r['key']):(r['sha256'],) for r in rows}
    require(after==before|additions and len(after)==len(before)+18 and sum(map(len,after.values()))==1670,'LINT_PIN_PRESERVATION')
    return candidate

def render(manifest_sha,policy_sha):
    template=Path(__file__).with_name('local87-lint-repository.init.gradle').read_text()
    require(template.count('__LINT_MANIFEST_SHA256__')==1 and template.count('__LINT_POLICY_SHA256__')==1,'LINT_TEMPLATE_BINDING')
    return template.replace('__LINT_MANIFEST_SHA256__',manifest_sha).replace('__LINT_POLICY_SHA256__',policy_sha).encode()

def verify_ready(task_root):
    """Verify the preserved 18-file delta; this is not full lint closure proof."""
    root=Path(task_root).resolve(strict=True);control=root/CONTROL
    for parent in reversed((control,*control.parents)):v._plain(parent,True)
    base=read(control/'base-verification-metadata.xml');candidate=read(control/'verification-metadata-r5.xml')
    raw=read(control/'public-repository-manifest.json');manifest=json.loads(raw);rows=manifest['files']
    expected={(*gav,gav[1]+'-'+gav[2]+'.'+ext) for gav in GAVS for ext in ('pom','jar')}
    require(manifest['scope']=='EXACT_NINE_LINT_GAVS' and manifest['fileCount']==18 and len(rows)==18
            and {tuple(r['key']) for r in rows}==expected and manifest['planSha256']==PLAN_SHA,'LINT_MANIFEST_SCOPE')
    plan_raw=read(Path(__file__).resolve().parents[2]/PLAN);require(digest(plan_raw)==PLAN_SHA,'LINT_PLAN_IDENTITY')
    planned={tuple(p[k] for k in ('group','module','version','name')):p for p in json.loads(plan_raw)['files']}
    require(all(all(r[k]==planned[tuple(r['key'])][k] for k in ('bytes','sha256','sha1')) for r in rows),'LINT_MANIFEST_PLAN_DIGEST')
    require(candidate==candidate_policy(base,rows) and digest(candidate)==manifest['policySha256'],'LINT_CANDIDATE_POLICY')
    require(digest(read(root/'source/android/gradle/verification-metadata.xml')) in (BASE_SHA,digest(candidate)),'LINT_APPLIED_POLICY_DRIFT')
    for row in rows:
        key=tuple(row['key']);relative=key[0].replace('.','/')+'/'+key[1]+'/'+key[2]+'/'+key[3]
        require(relative==row['relativePath'],'LINT_INPUT_PATH')
        source=control/'public-maven'/relative
        for parent in source.parents:
            if parent==control:break
            v._plain(parent,True)
        data=read(source);require(len(data)==row['bytes'] and digest(data)==row['sha256'] and hashlib.sha1(data).hexdigest()==row['sha1'],'LINT_INPUT_DIGEST')
    proof=read(control/'official-proof/artifact-observations.jsonl')
    require(digest(proof)==manifest['officialProofSha256'],'LINT_OFFICIAL_PROOF_DIGEST')
    observed={tuple(r['key']):r for r in map(json.loads,proof.splitlines())}
    require(len(observed)==18,'LINT_OFFICIAL_PROOF_COUNT')
    for row in rows:
        p=observed[tuple(row['key'])]
        require(p['sha256']==row['sha256'] and p['bytes']==row['bytes'] and p['officialUrl']==expected_url(row['key'])
                and p['publishedChecksums'] and all(value==row[kind] for kind,value in p['publishedChecksums'].items()),'LINT_OFFICIAL_PROOF_MISMATCH')
    init=read(control/'local87-lint-repository.init.gradle')
    require(init==render(digest(raw),digest(candidate)),'LINT_INIT_IDENTITY')
    return {'policySha256':digest(candidate),'manifestSha256':digest(raw),'initSha256':digest(init)}

def prepare(task_root,repo_root):
    root=Path(task_root).resolve(strict=True);repo=Path(repo_root).resolve(strict=True)
    for parent in reversed((root,*root.parents)):v._plain(parent,True)
    base=read(root/'source/android/gradle/verification-metadata.xml');require(digest(base)==BASE_SHA,'LINT_BASE_POLICY_IDENTITY')
    plan_raw=read(repo/PLAN);require(digest(plan_raw)==PLAN_SHA,'LINT_PLAN_IDENTITY')
    rows=select_files(CACHE,json.loads(plan_raw),base);candidate=candidate_policy(base,rows)
    control=root/CONTROL;v._plain(root/'control',True);require(not control.exists(),'LINT_OUTPUT_EXISTS')
    control.mkdir();proof=control/'official-proof';proof.mkdir()
    network.MAX_BYTES=MAX_BYTES;network.MAX_SECONDS=MAX_SECONDS;network.MAX_REQUESTS=MAX_REQUESTS
    transport=network.PublicTransport(proof)
    try:
        def authenticate(row):
            artifact={**row,'relativePath':row['cacheRelativePath']};transport.official(artifact)
        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            futures=[pool.submit(authenticate,row) for row in rows]
            for future in concurrent.futures.as_completed(futures):
                try:future.result()
                except BaseException:transport.failed.set();raise
        groovy=next(r for r in rows if r['key'][0]=='org.codehaus.groovy' and r['key'][3].endswith('.pom'))
        module=transport.fetch(expected_url(groovy['key'])[:-4]+'.module',1024*1024)
        require(module['status']==404,'LINT_GROOVY_MODULE_REQUIRES_REVIEW')
        for row in rows:
            raw=read(row['source']);require(digest(raw)==row['sha256'],'LINT_SOURCE_CHANGED_AFTER_AUTHENTICATION')
            create(control/'public-maven'/row['relativePath'],raw)
        create(control/'base-verification-metadata.xml',base);create(control/'verification-metadata-r5.xml',candidate)
        manifest={'schema':1,'scope':'EXACT_NINE_LINT_GAVS','planSha256':PLAN_SHA,'basePolicySha256':BASE_SHA,
                  'policySha256':digest(candidate),'officialProofSha256':digest(read(proof/'artifact-observations.jsonl')),
                  'files':[{k:r[k] for k in ('key','relativePath','bytes','sha256','sha1')} for r in rows],
                  'fileCount':18,'bytes':sum(r['bytes'] for r in rows),'originalPinsPreserved':1652,'addedPins':18,
                  'transitiveScope':'New POM direct runtime/compile dependencies limited to nine GAVs or existing reviewed POM pins; optional/test/provided/system excluded',
                  'groovyModuleOfficialStatus':404,'pomGradleMetadataMarkers':0}
        raw=(json.dumps(manifest,indent=2)+'\n').encode();create(control/'public-repository-manifest.json',raw)
        create(control/'local87-lint-repository.init.gradle',render(digest(raw),digest(candidate)))
        ready=verify_ready(root)
        result={'status':'LINT_PUBLIC_REPOSITORY_AUTHENTICATED',**ready,'files':18,'bytes':manifest['bytes'],
                'GradleCalls':0,'privateInputsRead':0,'originalCacheChanges':0,'sourcePolicyApplied':False}
    except BaseException as e:
        transport.failed.set();result={'status':'BLOCKED','error':str(e),'GradleCalls':0,'privateInputsRead':0,'originalCacheChanges':0,'sourcePolicyApplied':False}
    result.update({'actualNewHttpRequests':transport.requests,'actualNewResponseBodyBytes':transport.body_bytes,
                   'elapsedSeconds':round(time.monotonic()-transport.started,3),'automaticRetries':0,'bodyLimitBytes':MAX_BYTES,
                   'timeLimitSeconds':MAX_SECONDS,'requestLimit':MAX_REQUESTS,'independentPublisherSignatureVerified':False})
    create(control/'preparation.json',(json.dumps(result,indent=2)+'\n').encode());return result

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--task-root',required=True)
    args=parser.parse_args();result=prepare(args.task_root,Path(__file__).resolve().parents[2]);print(json.dumps(result,indent=2))
    raise SystemExit(0 if result['status']=='LINT_PUBLIC_REPOSITORY_AUTHENTICATED' else 1)
