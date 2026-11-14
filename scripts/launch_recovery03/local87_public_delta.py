"""Authenticate a finite public Maven delta; append pins, never invoke Gradle."""
from __future__ import annotations
import argparse, base64, hashlib, json, re, time
from pathlib import Path
import xml.etree.ElementTree as ET
from scripts.launch_recovery03 import verification as v
from scripts.launch_recovery03 import official_cache_prefetch as net
from scripts.launch_recovery03.local87_transform_repository import read, create, digest, require

CENTRAL='https://repo.maven.apache.org/maven2/'

def relative(key):
    require(isinstance(key,(list,tuple)) and len(key)==4,'DELTA_KEY')
    require(all(isinstance(x,str) and re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_.-]*',x) and '..' not in x for x in key),'DELTA_KEY_SYNTAX')
    g,a,ver,name=key
    require(name.startswith(a+'-'+ver+'.') and name.rsplit('.',1)[-1] in ('pom','jar','module'),'DELTA_ARTIFACT_NAME')
    return '/'.join((g.replace('.','/'),a,ver,name))

def append_policy(base,rows):
    before=v._pins(base);root=ET.fromstring(base);components=root.find('{'+v.NS+'}components')
    indexed={(c.get('group'),c.get('name'),c.get('version')):c for c in components}
    additions={}
    for row in rows:
        key=tuple(row['key']);relative(key)
        require(re.fullmatch('[a-f0-9]{64}',row['sha256']) is not None,'DELTA_HASH')
        if key in before:
            require(row['sha256'] in before[key],'DELTA_EXISTING_PIN_MISMATCH');continue
        require(key not in additions,'DELTA_DUPLICATE')
        component=indexed.get(key[:3])
        if component is None:
            component=ET.SubElement(components,'{'+v.NS+'}component',dict(zip(('group','name','version'),key[:3])));indexed[key[:3]]=component
        artifact=ET.SubElement(component,'{'+v.NS+'}artifact',{'name':key[3]})
        ET.SubElement(artifact,'{'+v.NS+'}sha256',{'value':row['sha256']});additions[key]=(row['sha256'],)
    ET.register_namespace('',v.NS);ET.indent(root,space='  ')
    result=ET.tostring(root,encoding='utf-8',xml_declaration=True)+b'\n'
    require(v._pins(result)==before|additions,'DELTA_PIN_PRESERVATION')
    # Configuration and trusted/ignored artifact rules must be structurally unchanged.
    old=ET.fromstring(base)
    for tree in (old,root):tree.remove(tree.find('{'+v.NS+'}components'))
    def semantic(node):return node.tag,sorted(node.attrib.items()),(node.text or '').strip(),[semantic(x) for x in node]
    require(semantic(old)==semantic(root),'DELTA_CONFIGURATION_CHANGE')
    return result

def prepare(root,package,keys,reuse_dirs):
    root=Path(root).resolve(strict=True);control=root/'control'/package
    require(re.fullmatch(r'local87-public-r[6-9][0-9]*|local87-public-r[1-9][0-9]+',package) is not None,'DELTA_PACKAGE_NAME')
    require(not control.exists(),'DELTA_OUTPUT_EXISTS')
    for p in reversed((root,*root.parents)):v._plain(p,True)
    v._plain(root/'control',True)
    require(len(keys)>0 and len(keys)<=80 and len({tuple(k) for k in keys})==len(keys),'DELTA_PLAN_BOUND')
    for k in keys:relative(k)
    base=read(root/'source/android/gradle/verification-metadata.xml');pins=v._pins(base)
    control.mkdir();proof=control/'official-proof';proof.mkdir();transport=net.PublicTransport(proof)
    net.MAX_BYTES=128*1024**2;net.MAX_SECONDS=600;net.MAX_REQUESTS=320
    reused={}
    for directory in reuse_dirs:
        for line in read(Path(directory)/'http-observations.jsonl').splitlines():
            row=json.loads(line);url=row.pop('requestedUrl')
            require(url.startswith(CENTRAL),'DELTA_REUSE_ORIGIN')
            if row['status']==200 and 'bodyBase64' in row:
                raw=base64.b64decode(row['bodyBase64'],validate=True)
                require(len(raw)==row['bytes'] and digest(raw)==row['sha256'] and hashlib.sha1(raw).hexdigest()==row['sha1'],'DELTA_REUSE_DIGEST')
            require(url not in reused,'DELTA_REUSE_DUPLICATE');reused[url]=row
    def fetch(url,maximum):
        if url in transport.proofs:return transport.proofs[url]
        if url in reused:
            row=reused[url];require(row['status'] in (200,404) and not row['redirects'] and row['url']==url,'DELTA_REUSE_RESPONSE')
            require(row['bytes']<=maximum,'DELTA_REUSE_SIZE_LIMIT')
            transport.record(url,{**row,'reusedPriorObservation':True});return row
        return transport.fetch(url,maximum)
    rows=[]
    try:
        for key in keys:
            rel=relative(key);url=CENTRAL+rel;body=fetch(url,32*1024**2)
            require(body['status']==200,'DELTA_OFFICIAL_FILE_ABSENT:'+rel)
            raw=base64.b64decode(body['bodyBase64'],validate=True);require(len(raw)==body['bytes'] and digest(raw)==body['sha256'] and hashlib.sha1(raw).hexdigest()==body['sha1'],'DELTA_BODY_DIGEST')
            checks={}
            for kind in ('sha256','sha1'):
                side=fetch(url+'.'+kind,1024)
                if side['status']==404:continue
                val=v._parse_published_checksum(base64.b64decode(side['bodyBase64']),kind,key[3])
                require(val==body[kind],'DELTA_OFFICIAL_CHECKSUM_MISMATCH:'+rel);checks[kind]=val
            require(bool(checks),'DELTA_NO_PUBLISHED_CHECKSUM')
            require(tuple(key) not in pins or body['sha256'] in pins[tuple(key)],'DELTA_EXISTING_PIN_MISMATCH')
            create(control/'public-maven'/rel,raw)
            row={'key':key,'relativePath':rel,'bytes':len(raw),'sha256':digest(raw),'sha1':hashlib.sha1(raw).hexdigest()};rows.append(row)
            with (proof/'artifact-observations.jsonl').open('a',encoding='utf-8') as f:
                f.write(json.dumps({'key':key,'bytes':len(raw),'sha256':row['sha256'],'officialUrl':url,'publishedChecksums':checks,'independentPublisherSignatureVerified':False})+'\n')
        candidate=append_policy(base,rows)
        create(control/'base-verification-metadata.xml',base);create(control/'verification-metadata.xml',candidate)
        manifest={'schema':1,'status':'OFFICIAL_PUBLIC_FILES_AUTHENTICATED','basePolicySha256':digest(base),'policySha256':digest(candidate),'files':rows,'officialProofSha256':digest(read(proof/'artifact-observations.jsonl'))}
        create(control/'public-repository-manifest.json',(json.dumps(manifest,indent=2)+'\n').encode())
        result={'status':'OFFICIAL_PUBLIC_FILES_AUTHENTICATED','files':len(rows),'bytes':sum(r['bytes'] for r in rows),'basePolicySha256':digest(base),'policySha256':digest(candidate),'addedPins':len(v._pins(candidate))-len(pins),'GradleCalls':0,'privateInputsRead':0,'originalCacheChanges':0,'sourcePolicyApplied':False}
    except BaseException as e:
        result={'status':'BLOCKED','error':str(e),'GradleCalls':0,'privateInputsRead':0,'originalCacheChanges':0,'sourcePolicyApplied':False}
    result.update({'newHttpRequests':transport.requests,'newResponseBodyBytes':transport.body_bytes,'reusedObservations':sum(1 for r in transport.proofs.values() if r.get('reusedPriorObservation')),'elapsedSeconds':round(time.monotonic()-transport.started,3),'automaticRetries':0})
    create(control/'preparation.json',(json.dumps(result,indent=2)+'\n').encode());return result

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--root',required=True);p.add_argument('--package',required=True);p.add_argument('--plan',required=True);p.add_argument('--reuse-proof',action='append',default=[])
    args=p.parse_args();result=prepare(args.root,args.package,json.loads(read(Path(args.plan)))['keys'],args.reuse_proof)
    print(json.dumps(result,indent=2));raise SystemExit(0 if result['status']=='OFFICIAL_PUBLIC_FILES_AUTHENTICATED' else 1)
