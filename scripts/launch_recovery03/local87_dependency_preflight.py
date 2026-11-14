"""Read-only exact-coordinate availability checks, never a dependency resolver.

The caller supplies the complete graph for the SAME Gradle configuration after
parent/property/dependency-management review. Different cached versions do not
satisfy an exact coordinate. Cache file presence does not prove Gradle metadata
availability. A checked local Maven layout can supply explicit metadata proof.
"""
from __future__ import annotations
import hashlib,re
from pathlib import Path
import xml.etree.ElementTree as ET
from scripts.launch_recovery03 import verification as v

PART=re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.-]*\Z')
NS={'m':'http://maven.apache.org/POM/4.0.0'}

def sha(raw):return hashlib.sha256(raw).hexdigest()

def assess_gav(gav,pins,files,local_maven_files=None):
    """Pure check over actual bytes keyed by filename for one exact GAV.

`files` values are lists of bytes, supporting reviewed repository variants.
`local_maven_files` are actual bytes read from one explicit Maven GAV directory.
No supplied pin, descriptor filename, or other version substitutes for bytes.
"""
    gav=tuple(gav)
    if (len(gav)!=3 or not all(isinstance(x,str) and PART.fullmatch(x) and '..' not in x for x in gav)
            or gav[2].lower() in ('latest','release','latest.release','latest.integration') or gav[2].lower().endswith('-snapshot')):
        raise ValueError('EXACT_GAV_REQUIRED')
    _,module,version=gav;pom_name=module+'-'+version+'.pom';jar_name=module+'-'+version+'.jar'
    pom_bytes=files.get(pom_name,[]);packaging=None;pom_error=None;module_marker=False
    if pom_bytes:
        try:
            kinds={ET.fromstring(raw).findtext('m:packaging',default='jar',namespaces=NS).strip() for raw in pom_bytes}
            if len(kinds)!=1:raise ValueError('POM_PACKAGING_VARIANTS')
            packaging=kinds.pop()
            module_marker=any(b'do_not_remove: published-with-gradle-metadata' in raw for raw in pom_bytes)
        except (ET.ParseError,ValueError) as error:pom_error=type(error).__name__
    required=[pom_name] if packaging=='pom' else [pom_name,jar_name]
    artifacts=[]
    for name in required:
        expected=pins.get((*gav,name),());observed=sorted({sha(raw) for raw in files.get(name,[])})
        artifacts.append({'name':name,'policyStatus':'PIN_PRESENT' if expected else 'PIN_ABSENT',
                          'fileStatus':'MISSING' if not observed else ('VERIFIED' if set(observed).intersection(expected) else 'PRESENT_UNVERIFIED'),
                          'observedSha256':observed})
    artifacts_ok=all(row['fileStatus']=='VERIFIED' and row['policyStatus']=='PIN_PRESENT' for row in artifacts)
    metadata='CACHE_RESOLUTION_UNPROVEN'
    if not pom_bytes:metadata='POM_FILE_MISSING'
    elif pom_error:metadata='POM_PARSE_OR_PACKAGING_UNPROVEN'
    elif packaging not in ('jar','pom'):metadata='UNSUPPORTED_PACKAGING_REQUIRES_REVIEW'
    elif module_marker:metadata='GRADLE_MODULE_METADATA_REQUIRES_REVIEW'
    elif local_maven_files is not None:
        metadata='LOCAL_MAVEN_FILES_UNVERIFIED'
        if all(name in local_maven_files and sha(local_maven_files[name]) in pins.get((*gav,name),()) for name in required):
            metadata='LOCAL_MAVEN_POM_LAYOUT_VERIFIED'
    return {'gav':list(gav),'packaging':packaging,'requiredArtifacts':artifacts,'artifactsVerified':artifacts_ok,
            'metadataStatus':metadata,'ready':artifacts_ok and metadata=='LOCAL_MAVEN_POM_LAYOUT_VERIFIED'}

def preflight(required_gavs,pins,observations,local_maven_observations=None,*,closure_complete=False):
    """Pure finite-list check; unknown inherited/transitive edges keep it blocked."""
    required=[tuple(gav) for gav in required_gavs]
    if not required or len(required)>512 or len(set(required))!=len(required):raise ValueError('EXACT_GRAPH_REQUIRED')
    local_maven_observations=local_maven_observations or {}
    rows=[assess_gav(gav,pins,observations.get(gav,{}),local_maven_observations.get(gav)) for gav in required]
    ready=closure_complete is True and all(row['ready'] for row in rows)
    return {'status':'EXACT_INPUT_SET_READY' if ready else 'EXACT_INPUT_SET_NOT_READY','ready':ready,
            'scope':'STATIC_SUPPLIED_GAV_AVAILABILITY_ONLY','actualGradleSelectionVerified':False,'AAB_READY':False,
            'closureComplete':closure_complete is True,'requiredGavs':len(rows),'results':rows,
            'policyMissing':[{'gav':r['gav'],'name':a['name']} for r in rows for a in r['requiredArtifacts'] if a['policyStatus']=='PIN_ABSENT'],
            'fileMissing':[{'gav':r['gav'],'name':a['name']} for r in rows for a in r['requiredArtifacts'] if a['fileStatus']=='MISSING'],
            'metadataUnproven':[r['gav'] for r in rows if r['metadataStatus']!='LOCAL_MAVEN_POM_LAYOUT_VERIFIED'],
            'GradleCalls':0,'networkRequests':0,'filesystemWrites':0}

def inspect(required_gavs,policy,cache_roots=(),maven_roots=(),*,closure_complete=False):
    """Read only the supplied coordinates; do not interpret binary cache metadata."""
    required_gavs=list(required_gavs);observations={};maven={}
    def read_file(path,boundary):
        for parent in path.parents:
            v._plain(parent,True)
            if parent==boundary:break
        st=v._plain(path);return v._stable_bytes(path,st.st_size)
    for supplied in required_gavs:
        gav=tuple(supplied);assess_gav(gav,{},{});g,a,version=gav
        observations[gav]={};names=[a+'-'+version+'.'+ext for ext in ('pom','jar','module')]
        for supplied_root in cache_roots:
            root=Path(supplied_root)
            for name in names:
                for path in root.joinpath(*gav).glob('*/'+name):
                    observations[gav].setdefault(name,[]).append(read_file(path,root))
        for supplied_root in maven_roots:
            root=Path(supplied_root);folder=root.joinpath(*g.split('.'),a,version);local={}
            for name in names:
                path=folder/name
                if path.exists():
                    raw=read_file(path,root);local[name]=raw;observations[gav].setdefault(name,[]).append(raw)
            if local:
                # A single repository must provide the POM and artifact together.
                if gav not in maven or assess_gav(gav,v._pins(policy),observations[gav],local)['ready']:maven[gav]=local
    return preflight(required_gavs,v._pins(policy),observations,maven,closure_complete=closure_complete)
