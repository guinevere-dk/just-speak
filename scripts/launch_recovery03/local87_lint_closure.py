"""Finite declared lint dependency inventory. Never run Gradle or choose winners.

Every distinct requested version is retained, including versions Gradle may
later evict. Parents and imported BOMs are metadata inputs. This does not claim
the actual selected Gradle graph or resolve variants, version ranges or profiles.
"""
from __future__ import annotations
import argparse,hashlib,json,re
from pathlib import Path
import xml.etree.ElementTree as ET
from scripts.launch_recovery03 import verification as verification

ROOT_GAV=('com.android.tools.lint','lint-gradle','31.12.0')
NS={'m':'http://maven.apache.org/POM/4.0.0'}
PLACEHOLDER=re.compile(r'\$\{([^}]+)\}')
PART=re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.-]*\Z')

def digest(raw):return hashlib.sha256(raw).hexdigest()

def exact(gav):
    if len(gav)!=3 or not all(PART.fullmatch(x or '') and '..' not in x for x in gav):raise ValueError('UNRESOLVED_OR_NONEXACT_GAV:'+':'.join(gav))
    if gav[2].lower() in ('latest','release','latest.release','latest.integration') or gav[2].lower().endswith('-snapshot'):raise ValueError('DYNAMIC_GAV:'+':'.join(gav))
    return tuple(gav)

def interpolate(value,properties):
    value=value or ''
    for _ in range(32):
        if not PLACEHOLDER.search(value):return value
        changed=PLACEHOLDER.sub(lambda match:properties.get(match[1],match[0]),value)
        if changed==value:break
        value=changed
    raise ValueError('UNRESOLVED_PROPERTY:'+value)

def field(element,name,default=''):
    return element.findtext('m:'+name,default=default,namespaces=NS).strip()

def dependency(element):
    row={name:field(element,name) for name in ('groupId','artifactId','version','scope','type','classifier','optional')}
    row['exclusions']=[(field(e,'groupId'),field(e,'artifactId')) for e in element.findall('m:exclusions/m:exclusion',NS)]
    return row

def identity(row,properties):
    return tuple(interpolate(row.get(k,''),properties) for k in ('groupId','artifactId'))+(interpolate(row.get('type') or 'jar',properties),interpolate(row.get('classifier',''),properties))

class DeclaredClosure:
    def __init__(self,load_pom,inactive_profiles=()):
        self.load_pom=load_pom;self.models={};self.loading=set();self.metadata=set();self.issues=[]
        self.inactive_profiles=set(inactive_profiles);self.profile_reviews=[]

    def model(self,gav):
        gav=exact(gav)
        if gav in self.models:return self.models[gav]
        if gav in self.loading:raise ValueError('PARENT_OR_BOM_CYCLE:'+':'.join(gav))
        if len(self.models)+len(self.loading)>=512:raise ValueError('MODEL_LIMIT')
        self.loading.add(gav)
        try:
            raw=self.load_pom(gav);root=ET.fromstring(raw)
            local_props={e.tag.rsplit('}',1)[-1]:(e.text or '').strip() for e in root.findall('m:properties/*',NS)}
            aliases={'project.groupId':gav[0],'pom.groupId':gav[0],'project.artifactId':gav[1],'pom.artifactId':gav[1],'project.version':gav[2],'pom.version':gav[2]}
            parent_node=root.find('m:parent',NS);parent=None
            if parent_node is not None:
                parent_gav=exact(tuple(interpolate(field(parent_node,k),local_props|aliases) for k in ('groupId','artifactId','version')))
                parent=self.model(parent_gav);self.metadata.add(parent_gav)
                aliases.update({'project.parent.'+name:value for name,value in zip(('groupId','artifactId','version'),parent_gav)})
                aliases.update({'parent.'+name:value for name,value in zip(('groupId','artifactId','version'),parent_gav)})
            props=(parent['propertiesRaw'] if parent else {})|local_props|aliases
            packaging=interpolate(field(root,'packaging','jar'),props)
            actual=tuple(interpolate(field(root,k,gav[i]),props) for i,k in enumerate(('groupId','artifactId','version')))
            if actual!=gav:raise ValueError('POM_COORDINATE_MISMATCH:'+':'.join(gav))
            # Conditional dependency changes need explicit target-environment review.
            for profile in root.findall('m:profiles/m:profile',NS):
                if profile.find('m:dependencies',NS) is not None or profile.find('m:dependencyManagement',NS) is not None:
                    profile_id=field(profile,'id')
                    profile_deps=[dependency(d) for d in profile.findall('m:dependencies/m:dependency',NS)]
                    if profile.find('m:dependencyManagement',NS) is None and all(d['scope'] in ('test','provided','system') or d['optional']=='true' for d in profile_deps):
                        self.profile_reviews.append({'gav':list(gav),'profile':profile_id,'status':'NO_RUNTIME_DEPENDENCIES'})
                    elif (gav,profile_id) in self.inactive_profiles:
                        self.profile_reviews.append({'gav':list(gav),'profile':profile_id,'status':'EXPLICITLY_REVIEWED_INACTIVE'})
                    else:self.issues.append({'gav':list(gav),'code':'DEPENDENCY_PROFILE_REQUIRES_REVIEW','profile':profile_id})
            raw_management=list(parent['managementDefinitions']) if parent else []
            raw_management.extend(dependency(d) for d in root.findall('m:dependencyManagement/m:dependencies/m:dependency',NS))
            managed={};imported=set()
            for entry in raw_management:
                key=identity(entry,props)
                if interpolate(entry.get('scope',''),props)=='import' and key[2]=='pom':
                    bom_gav=exact((key[0],key[1],interpolate(entry['version'],props)));bom=self.model(bom_gav);self.metadata.add(bom_gav)
                    for bom_key,bom_value in bom['managed'].items():
                        if bom_key not in imported:managed[bom_key]=bom_value;imported.add(bom_key)
                else:
                    managed[key]={k:interpolate(value,props) if k!='exclusions' else [(interpolate(g,props),interpolate(a,props)) for g,a in value] for k,value in entry.items()}
            # Explicit dependency management wins over imported values.
            for entry in raw_management:
                if interpolate(entry.get('scope',''),props)!='import':
                    managed[identity(entry,props)]={k:interpolate(value,props) if k!='exclusions' else [(interpolate(g,props),interpolate(a,props)) for g,a in value] for k,value in entry.items()}
            definitions=list(parent['dependencyDefinitions']) if parent else []
            definitions.extend(dependency(d) for d in root.findall('m:dependencies/m:dependency',NS))
            merged={identity(entry,props):entry for entry in definitions};deps=[]
            for key,entry in merged.items():
                defaults=managed.get(key,{})
                row={name:interpolate(entry.get(name) or defaults.get(name) or ('compile' if name=='scope' else ('jar' if name=='type' else '')),props)
                     for name in ('groupId','artifactId','version','scope','type','classifier','optional')}
                row['exclusions']=[(interpolate(g,props),interpolate(a,props)) for g,a in (entry['exclusions'] or defaults.get('exclusions',[]))]
                # Test/provided/optional dependencies do not enter the runtime graph.
                if row['scope'] in ('test','provided','system') or row['optional']=='true':continue
                if row['scope'] not in ('compile','runtime'):raise ValueError('UNSUPPORTED_DEPENDENCY_SCOPE:'+row['scope'])
                row['gav']=exact((row['groupId'],row['artifactId'],row['version']))
                if row['type'] not in ('jar','pom') or row['classifier']:raise ValueError('CLASSIFIED_OR_NONJAR_DEPENDENCY_REQUIRES_REVIEW')
                deps.append(row)
            model={'gav':gav,'packaging':packaging,'propertiesRaw':props,'managementDefinitions':raw_management,
                   'managed':managed,'dependencyDefinitions':definitions,'dependencies':deps,'pomSha256':digest(raw),
                   'gradleMetadataMarker':b'do_not_remove: published-with-gradle-metadata' in raw}
            self.models[gav]=model;return model
        finally:self.loading.remove(gav)

    def walk(self,root_gav=ROOT_GAV):
        queue=[(exact(root_gav),frozenset())];seen=set();runtime=set();edges=[];failures=[]
        while queue:
            gav,excluded=queue.pop(0);state=(gav,excluded)
            if state in seen:continue
            seen.add(state);runtime.add(gav)
            if len(seen)>1024:raise ValueError('DECLARED_GRAPH_LIMIT')
            try:model=self.model(gav)
            except (ValueError,FileNotFoundError,ET.ParseError) as error:
                failures.append({'gav':list(gav),'code':str(error)});continue
            for dep in model['dependencies']:
                target=dep['gav']
                if any(g in ('*',target[0]) and a in ('*',target[1]) for g,a in excluded):continue
                edges.append({'from':list(gav),'to':list(target),'scope':dep['scope'],'exclusions':[list(x) for x in dep['exclusions']]})
                queue.append((target,excluded|frozenset(dep['exclusions'])))
        return {'status':'DECLARED_POM_GRAPH_COMPLETE' if not failures and not self.issues else 'DECLARED_POM_GRAPH_INCOMPLETE',
                'rootGav':list(root_gav),'runtimeGavs':[list(g) for g in sorted(runtime)],
                'metadataOnlyGavs':[list(g) for g in sorted(set(self.models)-runtime)],'edges':edges,'failures':failures,'issues':self.issues,
                'profileReviews':self.profile_reviews,
                'actualGradleSelectedGraphVerified':False,'versionEvictionApplied':False,'GradleCalls':0,'networkRequests':0}

class PublicCacheSource:
    """Read exact public cache files, prefer the applied policy's existing bytes."""
    def __init__(self,cache_roots,policy,extra_poms=None,extra_files=None,maven_roots=()):
        self.cache_roots=cache_roots;self.pins=verification._pins(policy);self.used={};self.extra_poms=extra_poms or {};self.extra_files=extra_files or {};self.maven_roots=maven_roots

    def candidates(self,gav,name):
        rows=[]
        extra=self.extra_files.get((*gav,name))
        if extra:
            raw=extra['raw'];rows.append({'key':list((*gav,name)),**{k:extra[k] for k in ('sourceAlias','relativePath')},
                'bytes':len(raw),'sha256':digest(raw),'sha1':hashlib.sha1(raw).hexdigest(),'raw':raw})
        for alias,root in self.cache_roots:
            root=Path(root)
            for path in root.joinpath(*gav).glob('*/'+name):
                for folder in (root,root/gav[0],root/gav[0]/gav[1],root.joinpath(*gav),path.parent):verification._plain(folder,True)
                st=verification._plain(path);raw=verification._stable_bytes(path,st.st_size)
                rows.append({'key':list((*gav,name)),'sourceAlias':alias,'relativePath':path.relative_to(root).as_posix(),'bytes':len(raw),'sha256':digest(raw),'sha1':hashlib.sha1(raw).hexdigest(),'raw':raw})
        for alias,root in self.maven_roots:
            root=Path(root);path=root.joinpath(*gav[0].split('.'),gav[1],gav[2],name)
            if path.exists():
                for folder in path.parents:
                    verification._plain(folder,True)
                    if folder==root:break
                st=verification._plain(path);raw=verification._stable_bytes(path,st.st_size)
                rows.append({'key':list((*gav,name)),'sourceAlias':alias,'relativePath':path.relative_to(root).as_posix(),'bytes':len(raw),'sha256':digest(raw),'sha1':hashlib.sha1(raw).hexdigest(),'raw':raw})
        rows.sort(key=lambda r:(r['sha256'] not in self.pins.get((*gav,name),()),not r['sourceAlias'].startswith('TASK_'),r['sourceAlias'],r['sha256']))
        return rows

    def __call__(self,gav):
        name=gav[1]+'-'+gav[2]+'.pom';rows=self.candidates(gav,name)
        if not rows:
            if gav in self.extra_poms:return self.extra_poms[gav]
            raise FileNotFoundError('POM_ABSENT:'+':'.join(gav))
        self.used[gav]=rows[0];return rows[0]['raw']

    def inventory(self,graph,models):
        runtime={tuple(g) for g in graph['runtimeGavs']};wanted=runtime|set(models);files=[];missing=[]
        for gav in sorted(wanted):
            model=models.get(gav);extensions=['pom']
            if gav in runtime and (model is None or model['packaging']!='pom'):extensions.append('jar')
            if (model and model['gradleMetadataMarker']) or self.candidates(gav,gav[1]+'-'+gav[2]+'.module'):extensions.append('module')
            for ext in extensions:
                name=gav[1]+'-'+gav[2]+'.'+ext;key=(*gav,name);rows=self.candidates(gav,name)
                url=('https://dl.google.com/dl/android/maven2/' if gav[0].startswith('com.android.') else 'https://repo.maven.apache.org/maven2/')+gav[0].replace('.','/')+'/'+gav[1]+'/'+gav[2]+'/'+name
                if not rows:missing.append({'key':list(key),'officialUrl':url});continue
                row={k:value for k,value in rows[0].items() if k!='raw'}
                row.update({'policyPinned':row['sha256'] in self.pins.get(key,()),'officialUrl':url,
                            'availableInTaskCache':any(r['sourceAlias']=='TASK_PUBLIC_GRADLE_CACHE' and r['sha256']==row['sha256'] for r in rows),
                            'availableInTaskRepository':any(r['sourceAlias'].startswith('TASK_') and r['sourceAlias']!='TASK_PUBLIC_GRADLE_CACHE' and r['sha256']==row['sha256'] for r in rows)})
                files.append(row)
        return {'files':files,'missingFiles':missing,'fileCount':len(files),'bytes':sum(r['bytes'] for r in files),
                'notYetPolicyPinned':sum(not r['policyPinned'] for r in files),'originalCacheChanges':0,'filesystemWrites':0}

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--task-root',required=True)
    args=parser.parse_args();task=Path(args.task_root)
    source=PublicCacheSource([('TASK_PUBLIC_GRADLE_CACHE',task/'home/.gradle/caches/modules-2/files-2.1'),
                              ('ORIGINAL_PUBLIC_GRADLE_CACHE',Path.home()/'.gradle/caches/modules-2/files-2.1')],
                             (task/'source/android/gradle/verification-metadata.xml').read_bytes(),
                             maven_roots=[('TASK_LINT_PUBLIC_MAVEN',task/'control/local87-lint/public-maven')])
    closure=DeclaredClosure(source);graph=closure.walk();print(json.dumps({**graph,**source.inventory(graph,closure.models)},indent=2))
