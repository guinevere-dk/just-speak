"""Pure generation of a finite Gradle trust candidate from digest-pinned evidence.

No file reads, network, subprocesses, Gradle invocation or staging. The caller
reviews evidence origins and source repository declarations before pinning their
bytes. Official HTTPS corroboration is not an independent publisher signature;
this policy does not prove an actual bootstrap or release selection closure.
"""
from __future__ import annotations
import hashlib
import json
import re
import urllib.parse
import xml.etree.ElementTree as ET
from collections.abc import Mapping
from scripts.launch_recovery02.strict_policy import validate_strict_policy, PROBE_TASK, REQUIRED_PROPERTIES, REQUIRED_TOOL_FLAGS

HISTORICAL_COMMIT = 'acd70a0aba83af50a2f62bc4729af0c915447e4d'
HISTORICAL_SHA256 = 'e1f6ab807ea9acab841c710d87fea9d292e4215f9114c6e926c8a4cdf010d529'
EVIDENCE_NAMES = ('hg04-observed-artifacts.json', 'maven-bootstrap-audit.json',
                  'maven-bootstrap-payload-corroboration.json', 'maven-bootstrap-alias-pins.json',
                  'maven-bootstrap-origin-alternatives.json')
CENTRAL = 'https://repo.maven.apache.org/maven2'
GOOGLE = 'https://dl.google.com/dl/android/maven2'
PORTAL = 'https://plugins.gradle.org/m2'
REPOSITORIES = frozenset((CENTRAL, GOOGLE, PORTAL))
SHA = re.compile(r'[a-f0-9]{64}\Z')
COORD = re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.-]{0,255}\Z')
NS = 'https://schema.gradle.org/dependency-verification'

class MavenPolicyError(ValueError):
    pass

def fail(code):
    raise MavenPolicyError(code) from None

def identity(row):
    try: key=tuple(row[k] for k in ('group','module','version','name'))
    except (KeyError,TypeError):fail('MAVEN_IDENTITY_INVALID')
    if any(not isinstance(x,str) or not COORD.fullmatch(x) or '..' in x for x in key):fail('MAVEN_IDENTITY_INVALID')
    if not key[3].endswith(('.jar','.pom','.module')):fail('MAVEN_ARTIFACT_TYPE_INVALID')
    return key

def digest(value):
    if not isinstance(value,str) or not SHA.fullmatch(value):fail('MAVEN_DIGEST_INVALID')
    return value

def public_url(value):
    if not isinstance(value,str):fail('MAVEN_ORIGIN_INVALID')
    try:
        u=urllib.parse.urlsplit(value)
        port=u.port
    except ValueError:
        fail('MAVEN_ORIGIN_INVALID')
    if (u.scheme!='https' or u.username or u.password or port is not None or u.query or u.fragment
            or '%' in u.path or '..' in u.path.split('/')):fail('MAVEN_ORIGIN_INVALID')
    for base in REPOSITORIES:
        if value.startswith(base+'/'):return base
    if u.hostname=='plugins-artifacts.gradle.org' and u.path.startswith('/'):
        return PORTAL
    fail('MAVEN_ORIGIN_INVALID')

def read_evidence(blobs,pins):
    if not isinstance(blobs,Mapping) or not isinstance(pins,Mapping) or set(blobs)!=set(EVIDENCE_NAMES) or set(pins)!=set(blobs):fail('MAVEN_EVIDENCE_SET_INVALID')
    def unique(pairs):
        out={}
        for k,v in pairs:
            if k in out:fail('MAVEN_JSON_DUPLICATE')
            out[k]=v
        return out
    out={}
    for name,raw in blobs.items():
        if not isinstance(raw,bytes) or not 1<=len(raw)<=8*1024**2:fail('MAVEN_EVIDENCE_SIZE_INVALID')
        if hashlib.sha256(raw).hexdigest()!=digest(pins[name]):fail('MAVEN_EVIDENCE_DIGEST_MISMATCH')
        try: value=json.loads(raw,object_pairs_hook=unique)
        except (UnicodeError,ValueError) as error:
            if isinstance(error,MavenPolicyError):raise
            fail('MAVEN_JSON_INVALID')
        if not isinstance(value,dict):fail('MAVEN_EVIDENCE_SCHEMA_INVALID')
        out[name]=value
    return out

def build_maven_policy(evidence_bytes, *, expected_evidence_sha256, declared_repositories,
                       expected_historical_commit=HISTORICAL_COMMIT,
                       expected_historical_sha256=HISTORICAL_SHA256):
    """Return {xml_bytes, manifest}; external digests/declared sources are reviewed inputs.

    declared_repositories maps each permitted official base URL to finite source
    evidence rows {path: public relative source path, sha256: reviewed source SHA}.
    All known artifact records must receive evidence. Unknown future artifacts
    remain denied by strict Gradle verification; no runtime completeness follows.
    """
    evidence=read_evidence(evidence_bytes,expected_evidence_sha256)
    if not isinstance(expected_historical_commit,str) or not re.fullmatch('[a-f0-9]{40}',expected_historical_commit):fail('MAVEN_HISTORY_PIN_INVALID')
    digest(expected_historical_sha256)
    if expected_evidence_sha256[EVIDENCE_NAMES[0]]!=expected_historical_sha256:fail('MAVEN_HISTORY_DIGEST_MISMATCH')
    if not isinstance(declared_repositories,Mapping) or not declared_repositories or set(declared_repositories)-REPOSITORIES:fail('MAVEN_DECLARED_REPOSITORIES_INVALID')
    for base,sources in declared_repositories.items():
        if not isinstance(sources,list) or not 1<=len(sources)<=16:fail('MAVEN_SOURCE_DECLARATION_INVALID')
        for source in sources:
            if (not isinstance(source,dict) or set(source)!={'path','sha256'} or
                not isinstance(source['path'],str) or not re.fullmatch('[A-Za-z0-9_./@+-]{1,512}',source['path']) or
                source['path'].startswith('/') or any(p in ('','.', '..') for p in source['path'].split('/'))):
                fail('MAVEN_SOURCE_DECLARATION_INVALID')
            digest(source['sha256'])
    historical={identity(r):r for r in evidence[EVIDENCE_NAMES[0]].get('artifacts',[])
                if isinstance(r,dict) and isinstance(r.get('name'),str) and r['name'].endswith(('.jar','.pom','.module'))}
    if not historical:fail('MAVEN_HISTORY_EMPTY')
    audit=evidence[EVIDENCE_NAMES[1]]
    if audit.get('discoverySourceSha256')!=expected_historical_sha256 or audit.get('discoveryTrusted') is not False:fail('MAVEN_HISTORY_BINDING_INVALID')
    rows=audit.get('records')
    if not isinstance(rows,list) or not 1<=len(rows)<=16384:fail('MAVEN_INVENTORY_INVALID')
    table={};cache={};requests=audit.get('requests',[])
    for row in rows:
        key=identity(row)
        if key in table:fail('MAVEN_INVENTORY_DUPLICATE')
        table[key]={'group':key[0],'module':key[1],'version':key[2],'name':key[3],'hashes':[]}
        cache[key]=list(row.get('cacheFiles',[]))
    def add(key,sha,size,url,tier,record_source,**extra):
        if key not in table:fail('MAVEN_UNREVIEWED_ARTIFACT')
        digest(sha);base=public_url(url)
        if base not in declared_repositories:fail('MAVEN_UNDECLARED_REPOSITORY')
        if type(size) is not int or size<0:fail('MAVEN_SIZE_UNCONFIRMED')
        existing=table[key]['hashes']
        if existing and existing[0]['sha256']!=sha:fail('MAVEN_CONFLICTING_PRIMARY_PIN')
        if not existing:
            existing.append({'sha256':sha,'bytes':size,'officialUrl':url,'repository':base,
                             'evidenceTier':tier,'evidenceFile':record_source,
                             'independentSignatureVerified':False,**extra})
    for row in rows:
        proof=row.get('officialEvidence')
        if proof is None:continue
        key=identity(row)
        if proof.get('kind') not in ('OFFICIAL_MODULE_DIGEST','OFFICIAL_HTTPS_BYTES','OFFICIAL_SIDECAR_SHA256'):fail('MAVEN_EVIDENCE_TIER_INVALID')
        sha=digest(proof.get('sha256'));size=proof.get('size');size_source='OFFICIAL_METADATA'
        if type(size) is not int:
            match=next((x for x in row.get('cacheFiles',[]) if x.get('sha256')==sha and x.get('matchesOfficialEvidence') is True),None)
            if match:size=match['size_bytes'];size_source='CORROBORATED_CACHE_BYTES'
        if type(size) is not int and proof['kind']=='OFFICIAL_HTTPS_BYTES':
            req=next((x for x in requests if proof['url'] in (x.get('url'),x.get('finalUrl')) and type(x.get('bytes')) is int),None)
            if req:size=req['bytes'];size_source='OFFICIAL_RESPONSE_BYTES'
        if type(size) is not int and key in historical and historical[key].get('sha256')==sha:
            size=historical[key]['size'];size_source='HISTORICAL_LENGTH_CORROBORATED_DIGEST'
        add(key,sha,size,proof['url'],proof['kind'],EVIDENCE_NAMES[1],sizeSource=size_source)
    payload=evidence[EVIDENCE_NAMES[2]];aliases=evidence[EVIDENCE_NAMES[3]]
    for document in (payload,aliases):
        history=document.get('historicalEvidence',{})
        if history.get('commit')!=expected_historical_commit or history.get('sha256')!=expected_historical_sha256 or history.get('trustedByItself') is not False:fail('MAVEN_HISTORY_BINDING_INVALID')
    for row in payload.get('records',[]):
        if row.get('status')=='OFFICIAL_BYTES_UNAVAILABLE':continue
        if row.get('status')!='OFFICIAL_HTTPS_BYTES_CORROBORATED':fail('MAVEN_PAYLOAD_NOT_CORROBORATED')
        key=identity(row);prior=historical.get(key)
        if not prior or row.get('actualSha256')!=prior.get('sha256') or row.get('historicalSha256')!=prior.get('sha256') or row.get('actualBytes')!=prior.get('size'):fail('MAVEN_HISTORICAL_MISMATCH')
        relative=row.get('payloadRelativePath')
        if not isinstance(relative,str) or not re.fullmatch(r'maven-bootstrap-(?:payloads|metadata)/[a-f0-9]{64}\.(?:jar|pom|module|public-metadata)',relative):fail('MAVEN_PAYLOAD_PATH_INVALID')
        add(key,row['actualSha256'],row['actualBytes'],row['officialUrl'],row['status'],EVIDENCE_NAMES[2],payloadRelativePath=relative)
        cache[key]=list(row.get('cacheFiles',[]))
    for row in aliases.get('records',[]):
        key=identity(row);prior=historical.get(key)
        if (row.get('status')!='OFFICIAL_MODULE_DIGEST_CORROBORATED' or not prior or
            row.get('sha256')!=prior.get('sha256') or row.get('historicalSha256')!=prior.get('sha256') or row.get('size_bytes')!=prior.get('size') or
            row.get('publishedArtifactName')!=key[3] or not isinstance(row.get('publishedArtifactRelativeUrl'),str) or
            not COORD.fullmatch(row['publishedArtifactRelativeUrl']) or '..' in row['publishedArtifactRelativeUrl'] or
            row.get('artifactUrl')!=row.get('officialMetadataUrl','').rsplit('/',1)[0]+'/'+row['publishedArtifactRelativeUrl']):fail('MAVEN_ALIAS_BINDING_INVALID')
        public_url(row['artifactUrl'])
        add(key,row['sha256'],row['size_bytes'],row['officialMetadataUrl'],row['status'],EVIDENCE_NAMES[3],
            artifactUrl=row['artifactUrl'],publishedArtifactName=key[3],publishedArtifactRelativeUrl=row['publishedArtifactRelativeUrl'])
        cache[key]=list(row.get('cacheFiles',[]))
    if any(not row['hashes'] for row in table.values()):fail('MAVEN_KNOWN_ARTIFACT_UNPINNED')
    decisions=[];allowlist={}
    for row in evidence[EVIDENCE_NAMES[4]].get('records',[]):
        if row.get('status')!='OFFICIAL_HTTPS_BYTES_MATCH' or row.get('matchesPreviouslyDifferingCacheBytes') is not True or row.get('sha256')!=row.get('alternateCacheSha256'):fail('MAVEN_ALTERNATIVE_NOT_CORROBORATED')
        parts=row.get('coordinate','').split(':')
        if len(parts)!=3:fail('MAVEN_ALTERNATIVE_IDENTITY_INVALID')
        key=(*parts,parts[1]+'-'+parts[2]+'.pom')
        if key not in table or len(table[key]['hashes'])!=1:fail('MAVEN_ALTERNATIVE_IDENTITY_INVALID')
        primary=table[key]['hashes'][0];sha=digest(row.get('sha256'));base=public_url(row.get('officialUrl'))
        if base not in declared_repositories or base==primary['repository'] or sha==primary['sha256']:fail('MAVEN_ALTERNATIVE_ORIGIN_INVALID')
        if type(row.get('bytes')) is not int or row['bytes']<0:fail('MAVEN_SIZE_UNCONFIRMED')
        table[key]['hashes'].append({'sha256':sha,'bytes':row['bytes'],'officialUrl':row['officialUrl'],'repository':base,
                                    'evidenceTier':'OFFICIAL_HTTPS_BYTES_MATCH','evidenceFile':EVIDENCE_NAMES[4],'independentSignatureVerified':False})
        hashes=sorted((primary['sha256'],sha));allowlist[key]=hashes
        decisions.append({'group':key[0],'module':key[1],'version':key[2],'name':key[3],'sha256s':hashes,
                          'decision':'BOTH_CORROBORATED_OFFICIAL_ORIGINS_DECLARED',
                          'repositories':[primary['repository'],base],
                          'sourceDeclarations':{r:declared_repositories[r] for r in (primary['repository'],base)}})
    ET.register_namespace('',NS)
    root=ET.Element('{'+NS+'}verification-metadata')
    config=ET.SubElement(root,'{'+NS+'}configuration')
    ET.SubElement(config,'{'+NS+'}verify-metadata').text='true'
    ET.SubElement(config,'{'+NS+'}verify-signatures').text='false'
    components=ET.SubElement(root,'{'+NS+'}components');current=None;component=None
    for key,row in sorted(table.items()):
        if key[:3]!=current:
            current=key[:3];component=ET.SubElement(components,'{'+NS+'}component',{'group':key[0],'name':key[1],'version':key[2]})
        artifact=ET.SubElement(component,'{'+NS+'}artifact',{'name':key[3]})
        checksum=ET.SubElement(artifact,'{'+NS+'}sha256',{'value':row['hashes'][0]['sha256']})
        if len(row['hashes'])==2:ET.SubElement(checksum,'{'+NS+'}also-trust',{'value':row['hashes'][1]['sha256']})
    ET.indent(root,space='  ')
    xml_bytes=ET.tostring(root,encoding='utf-8',xml_declaration=True)+b'\n'
    xml_sha=hashlib.sha256(xml_bytes).hexdigest()
    args=['--dependency-verification=strict',*REQUIRED_PROPERTIES,*REQUIRED_TOOL_FLAGS,PROBE_TASK]
    validation=validate_strict_policy(xml_bytes,expected_sha256=xml_sha,arguments=args,reviewed_hash_alternatives=allowlist)
    matched=0;mismatched=0
    for key,row in table.items():
        hashes={x['sha256'] for x in row['hashes']};observations=cache[key]
        known_match=any(x.get('sha256') in hashes for x in observations)
        known_mismatch=any(x.get('sha256') not in hashes for x in observations)
        matched+=int(known_match);mismatched+=int(known_mismatch)
        row['currentCacheStatus']='MISMATCH' if known_mismatch else 'MATCH' if known_match else 'STAGING_COMPARISON_PENDING'
    manifest={'schemaVersion':1,'status':'FINITE_REVIEWED_POLICY_CANDIDATE','policySha256':xml_sha,
              'historicalEvidence':{'commit':expected_historical_commit,'sha256':expected_historical_sha256,'trustedByItself':False},
              'evidenceSha256':dict(expected_evidence_sha256),'declaredRepositories':dict(declared_repositories),
              'artifacts':list(v for k,v in sorted(table.items())),'artifactCount':len(table),
              'checksumCount':sum(len(r['hashes']) for r in table.values()),'reviewedHashAlternatives':decisions,
              'metrics':{'currentCacheMatchArtifacts':matched,'currentCacheMismatchArtifacts':mismatched,
                         'stagingComparisonPendingArtifacts':len(table)-matched,'untrustedKnownArtifacts':0},
              'strictValidation':validation,'unknownFutureArtifactsAllowed':False,'sourceDeclarationContentsVerifiedByGenerator':False,
              'bootstrapClosureVerified':False,'releaseGraphCaptured':False,'independentPublisherSignatureVerified':False,
              'GradleCalls':0,'AAB_READY':False}
    return {'xml_bytes':xml_bytes,'manifest':manifest}


def amend_policy_with_official_jar(base_xml, base_manifest_bytes, *,
        expected_policy_sha256, expected_manifest_sha256,
        provenance_bytes, expected_provenance_sha256,
        official_jar_bytes, official_sha1_bytes, current_cache_bytes, reviewed_artifact):
    """Add exactly one explicitly reviewed official-origin JAR to a NEW candidate.

    This is a pure bytes transformer. The caller pins immutable prior policy and
    capture receipt after reviewing transport/origin evidence. A Maven Central
    SHA1 corroborates the official body, not an independent publisher signature.
    Cache bytes alone are never sufficient. No existing pin is replaced; unknown
    future components remain denied. This does not authorize another execution.
    """
    import copy
    for raw, pin in ((base_xml, expected_policy_sha256),
                     (base_manifest_bytes, expected_manifest_sha256),
                     (provenance_bytes, expected_provenance_sha256)):
        if not isinstance(raw, bytes) or not 1 <= len(raw) <= 8*1024**2:
            fail('MAVEN_AMENDMENT_BYTES_INVALID')
        if hashlib.sha256(raw).hexdigest() != digest(pin):
            fail('MAVEN_AMENDMENT_PIN_MISMATCH')
    def unique(pairs):
        out = {}
        for key, value in pairs:
            if key in out: fail('MAVEN_JSON_DUPLICATE')
            out[key] = value
        return out
    try:
        base = json.loads(base_manifest_bytes, object_pairs_hook=unique)
        proof = json.loads(provenance_bytes, object_pairs_hook=unique)
    except (ValueError, UnicodeError) as error:
        if isinstance(error, MavenPolicyError): raise
        fail('MAVEN_JSON_INVALID')
    if not isinstance(base, dict) or not isinstance(proof, dict):
        fail('MAVEN_AMENDMENT_SCHEMA_INVALID')
    key = identity(reviewed_artifact)
    if (set(reviewed_artifact) != {'group','module','version','name','sha256','bytes'} or
            key[3] != key[1] + '-' + key[2] + '.jar'):
        fail('MAVEN_AMENDMENT_IDENTITY_INVALID')
    expected = digest(reviewed_artifact['sha256'])
    size = reviewed_artifact['bytes']
    if type(size) is not int or not 1 <= size <= 128*1024**2:
        fail('MAVEN_AMENDMENT_SIZE_INVALID')
    for body in (official_jar_bytes, current_cache_bytes):
        if not isinstance(body, bytes) or len(body) != size or hashlib.sha256(body).hexdigest() != expected:
            fail('MAVEN_AMENDMENT_ARTIFACT_MISMATCH')
    if not isinstance(official_sha1_bytes, bytes) or len(official_sha1_bytes) > 64:
        fail('MAVEN_AMENDMENT_SHA1_INVALID')
    try: sha1 = official_sha1_bytes.decode('ascii').strip().lower()
    except UnicodeError: fail('MAVEN_AMENDMENT_SHA1_INVALID')
    if not re.fullmatch('[a-f0-9]{40}', sha1) or hashlib.sha1(official_jar_bytes).hexdigest() != sha1:
        fail('MAVEN_AMENDMENT_SHA1_MISMATCH')
    url = CENTRAL + '/' + key[0].replace('.', '/') + '/' + key[1] + '/' + key[2] + '/' + key[3]
    if (identity(proof) != key or proof.get('officialUrl') != url or
            proof.get('actualSha256') != expected or proof.get('actualBytes') != size or
            proof.get('status') != 'OFFICIAL_HTTPS_BYTES_MATCH_NO_STRONG_SIDECAR' or
            proof.get('independentPublisherSignatureVerified') is not False or
            proof.get('historicalJarObservationAvailable') is not False):
        fail('MAVEN_AMENDMENT_PROVENANCE_INVALID')
    sha1_capture = proof.get('officialSha1Capture')
    if (not isinstance(sha1_capture, dict) or
            set(sha1_capture) != {'url','status','bytes','sha256'} or
            sha1_capture.get('url') != url + '.sha1' or
            sha1_capture.get('status') != 'OFFICIAL_HTTPS_OBSERVED' or
            sha1_capture.get('bytes') != len(official_sha1_bytes) or
            sha1_capture.get('sha256') != hashlib.sha256(official_sha1_bytes).hexdigest()):
        fail('MAVEN_AMENDMENT_SHA1_CAPTURE_INVALID')
    captures = [r for r in proof.get('requests',[]) if r.get('url') == url]
    if (len(captures) != 1 or captures[0].get('status') != 'OFFICIAL_HTTPS_OBSERVED' or
            captures[0].get('sha256') != expected or captures[0].get('bytes') != size):
        fail('MAVEN_AMENDMENT_CAPTURE_INVALID')
    if (base.get('policySha256') != expected_policy_sha256 or
            CENTRAL not in base.get('declaredRepositories',{}) or
            base.get('unknownFutureArtifactsAllowed') is not False or
            base.get('bootstrapClosureVerified') is not False or base.get('AAB_READY') is not False):
        fail('MAVEN_AMENDMENT_BASE_INVALID')
    alternatives = {identity(r): set(r['sha256s']) for r in base.get('reviewedHashAlternatives',[])}
    argv = ['--dependency-verification=strict', *REQUIRED_PROPERTIES, *REQUIRED_TOOL_FLAGS, PROBE_TASK]
    validate_strict_policy(base_xml, expected_sha256=expected_policy_sha256,
                           arguments=argv, reviewed_hash_alternatives=alternatives)
    manifest = copy.deepcopy(base)
    rows = manifest['artifacts']
    if any(identity(r) == key for r in rows): fail('MAVEN_AMENDMENT_EXISTING_ARTIFACT')
    root = ET.fromstring(base_xml)
    components = root.find('{'+NS+'}components')
    candidates = [c for c in components if (c.get('group'),c.get('name'),c.get('version')) == key[:3]]
    if len(candidates) != 1: fail('MAVEN_AMENDMENT_EXISTING_COMPONENT_REQUIRED')
    artifact = ET.SubElement(candidates[0],'{'+NS+'}artifact',{'name':key[3]})
    ET.SubElement(artifact,'{'+NS+'}sha256',{'value':expected})
    ET.register_namespace('', NS)
    ET.indent(root,space='  ')
    xml = ET.tostring(root,encoding='utf-8',xml_declaration=True)+b'\n'
    policy_sha = hashlib.sha256(xml).hexdigest()
    rows.append({**{k:reviewed_artifact[k] for k in ('group','module','version','name')},
        'hashes':[{'sha256':expected,'bytes':size,'officialUrl':url,'repository':CENTRAL,
            'evidenceTier':'OFFICIAL_HTTPS_BYTES_CACHE_MATCH_SAME_ORIGIN_SHA1',
            'evidenceFile':'maven-post-graph-missing-artifact-reviewed-v3.json',
            'independentSignatureVerified':False,'historicalObservationAvailable':False,
            'publishedSha1':sha1}], 'currentCacheStatus':'MATCH'})
    rows.sort(key=identity)
    manifest['artifactCount'] += 1
    manifest['checksumCount'] += 1
    manifest['metrics']['currentCacheMatchArtifacts'] += 1
    manifest.update(policySha256=policy_sha, status='FINITE_REVIEWED_POST_FAILURE_CANDIDATE',
        predecessor={'policySha256':expected_policy_sha256,'manifestSha256':expected_manifest_sha256},
        amendmentEvidence={'sha256':expected_provenance_sha256,'knownMissingArtifactsAdded':1,
            'historicalJarObservationAvailable':False,'strongPublishedChecksumAvailable':False,
            'independentPublisherSignatureVerified':False,'futureUnknownArtifactsPossible':True},
        GradleCalls=0, AAB_READY=False, bootstrapClosureVerified=False, releaseGraphCaptured=False)
    manifest['strictValidation'] = validate_strict_policy(xml,expected_sha256=policy_sha,
        arguments=argv,reviewed_hash_alternatives=alternatives)
    return {'xml_bytes':xml,'manifest':manifest}
