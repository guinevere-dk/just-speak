"""Synthetic pinned-evidence tests; no downloads or artifact execution."""
import copy
import hashlib
import json
import unittest
from unittest.mock import patch
from scripts.launch_recovery02.maven_policy import (
    build_maven_policy, MavenPolicyError, EVIDENCE_NAMES, CENTRAL, PORTAL,
)


def row(module,name=None,sha='a',size=5):
    return {'group':'org.example','module':module,'version':'1.0.0',
            'name':name or module+'-1.0.0.jar','sha256':sha*64,'size':size}


def fixture():
    history={'artifacts':[row('a'),row('b',sha='b',size=6),
                         row('c','c-metadata-1.0.0.jar',sha='c',size=7),
                         row('d','d-1.0.0.pom',sha='d',size=8)],'trusted':False}
    history['artifacts'].append(row('a','a-1.0.0.jar.asc',sha='f',size=10))
    history_raw=json.dumps(history,sort_keys=True).encode()
    history_sha=hashlib.sha256(history_raw).hexdigest();commit='1'*40
    binding={'commit':commit,'sha256':history_sha,'trustedByItself':False}
    identities=[{k:r[k] for k in ('group','module','version','name')} for r in history['artifacts'] if not r['name'].endswith('.asc')]
    audit_rows=copy.deepcopy(identities)
    audit_rows[0].update(officialEvidence={'kind':'OFFICIAL_SIDECAR_SHA256','sha256':'a'*64,
                                         'url':CENTRAL+'/org/example/a/1.0.0/a-1.0.0.jar.sha256'},
                         cacheFiles=[{'sha256':'a'*64,'size_bytes':5,'matchesOfficialEvidence':True}])
    audit_rows[3].update(officialEvidence={'kind':'OFFICIAL_HTTPS_BYTES','sha256':'d'*64,
                                         'url':PORTAL+'/org/example/d/1.0.0/d-1.0.0.pom'},
                         cacheFiles=[{'sha256':'d'*64,'size_bytes':8,'matchesOfficialEvidence':True},
                                     {'sha256':'e'*64,'size_bytes':9,'matchesOfficialEvidence':False}])
    audit={'discoverySourceSha256':history_sha,'discoveryTrusted':False,'records':audit_rows,'requests':[]}
    payload={'historicalEvidence':binding,'records':[{**identities[1],
             'status':'OFFICIAL_HTTPS_BYTES_CORROBORATED','actualSha256':'b'*64,'historicalSha256':'b'*64,
             'actualBytes':6,'officialUrl':CENTRAL+'/org/example/b/1.0.0/b-1.0.0.jar',
             'payloadRelativePath':'maven-bootstrap-payloads/'+'b'*64+'.jar','cacheFiles':[]}]}
    aliases={'historicalEvidence':binding,'records':[{**identities[2],
             'status':'OFFICIAL_MODULE_DIGEST_CORROBORATED','sha256':'c'*64,'historicalSha256':'c'*64,
             'size_bytes':7,'publishedArtifactName':'c-metadata-1.0.0.jar','publishedArtifactRelativeUrl':'c-1.0.0.jar',
             'officialMetadataUrl':CENTRAL+'/org/example/c/1.0.0/c-1.0.0.module',
             'artifactUrl':CENTRAL+'/org/example/c/1.0.0/c-1.0.0.jar','cacheFiles':[]}]}
    alternatives={'records':[{'coordinate':'org.example:d:1.0.0','status':'OFFICIAL_HTTPS_BYTES_MATCH',
                   'matchesPreviouslyDifferingCacheBytes':True,'sha256':'e'*64,'alternateCacheSha256':'e'*64,
                   'officialUrl':CENTRAL+'/org/example/d/1.0.0/d-1.0.0.pom','bytes':9}]}
    return dict(zip(EVIDENCE_NAMES,[history,audit,payload,aliases,alternatives])),commit,history_sha


class MavenPolicyTests(unittest.TestCase):
    def setUp(self):
        self.docs,self.commit,self.history_sha=fixture()
        self.repos={url:[{'path':'android/settings.gradle','sha256':'f'*64}] for url in (CENTRAL,PORTAL)}

    def build(self,docs=None,**options):
        docs=self.docs if docs is None else docs
        blobs={key:json.dumps(value,sort_keys=True).encode() for key,value in docs.items()}
        pins={key:hashlib.sha256(raw).hexdigest() for key,raw in blobs.items()}
        defaults={'expected_evidence_sha256':pins,'declared_repositories':self.repos,
                  'expected_historical_commit':self.commit,'expected_historical_sha256':self.history_sha}
        defaults.update(options)
        return build_maven_policy(blobs,**defaults)

    def test_all_tiers_emit_strict_pins_without_closure_claim(self):
        result=self.build();m=result['manifest']
        self.assertEqual(m['artifactCount'],4);self.assertEqual(m['checksumCount'],5)
        self.assertEqual(m['metrics'],{'currentCacheMatchArtifacts':2,'currentCacheMismatchArtifacts':0,
                                     'stagingComparisonPendingArtifacts':2,'untrustedKnownArtifacts':0})
        self.assertEqual(m['strictValidation']['reviewed_hash_alternative_count'],1)
        self.assertIn(b'<also-trust value="'+b'e'*64+b'"',result['xml_bytes'])
        self.assertFalse(m['bootstrapClosureVerified']);self.assertFalse(m['AAB_READY'])
        self.assertFalse(m['independentPublisherSignatureVerified'])
        self.assertFalse(m['unknownFutureArtifactsAllowed'])
        self.assertEqual(m['policySha256'],hashlib.sha256(result['xml_bytes']).hexdigest())

    def test_evidence_digest_mismatch_rejected(self):
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_EVIDENCE_DIGEST_MISMATCH$'):
            self.build(expected_evidence_sha256={key:'0'*64 for key in EVIDENCE_NAMES})

    def test_historical_discovery_is_not_itself_trusted(self):
        self.docs[EVIDENCE_NAMES[1]]['discoveryTrusted']=True
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_HISTORY_BINDING_INVALID$'):self.build()

    def test_historical_commit_mismatch_rejected(self):
        self.docs[EVIDENCE_NAMES[2]]['historicalEvidence']['commit']='2'*40
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_HISTORY_BINDING_INVALID$'):self.build()

    def test_missing_known_pin_cannot_be_silently_omitted(self):
        self.docs[EVIDENCE_NAMES[2]]['records']=[]
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_KNOWN_ARTIFACT_UNPINNED$'):self.build()

    def test_changed_historical_payload_rejected(self):
        self.docs[EVIDENCE_NAMES[2]]['records'][0]['actualSha256']='9'*64
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_HISTORICAL_MISMATCH$'):self.build()

    def test_failed_payload_cannot_be_promoted(self):
        self.docs[EVIDENCE_NAMES[2]]['records'][0]['status']='HISTORICAL_MISMATCH_STOP'
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_PAYLOAD_NOT_CORROBORATED$'):self.build()

    def test_artifact_alias_name_and_url_are_bound(self):
        self.docs[EVIDENCE_NAMES[3]]['records'][0]['publishedArtifactRelativeUrl']='../private.jar'
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_ALIAS_BINDING_INVALID$'):self.build()

    def test_alternative_requires_two_declared_distinct_official_origins(self):
        self.docs[EVIDENCE_NAMES[4]]['records'][0]['officialUrl']=PORTAL+'/org/example/d/1.0.0/d-1.0.0.pom'
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_ALTERNATIVE_ORIGIN_INVALID$'):self.build()

    def test_unverified_alternative_cannot_be_promoted(self):
        self.docs[EVIDENCE_NAMES[4]]['records'][0]['matchesPreviouslyDifferingCacheBytes']=False
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_ALTERNATIVE_NOT_CORROBORATED$'):self.build()

    def test_unknown_remote_origin_is_rejected(self):
        self.docs[EVIDENCE_NAMES[1]]['records'][0]['officialEvidence']['url']='https://untrusted.invalid/file.jar'
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_ORIGIN_INVALID$'):self.build()

    def test_explicit_undeclared_repository_is_rejected(self):
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_UNDECLARED_REPOSITORY$'):
            self.build(declared_repositories={CENTRAL:self.repos[CENTRAL]})

    def test_duplicate_identity_rejected(self):
        self.docs[EVIDENCE_NAMES[1]]['records'].append(self.docs[EVIDENCE_NAMES[1]]['records'][0])
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_INVENTORY_DUPLICATE$'):self.build()

    def test_private_absolute_payload_and_source_paths_rejected(self):
        self.docs[EVIDENCE_NAMES[2]]['records'][0]['payloadRelativePath']='C:/private/user.jar'
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_PAYLOAD_PATH_INVALID$'):self.build()
        self.docs,_,_=fixture();self.repos[CENTRAL][0]['path']='C:/private/settings.gradle'
        with self.assertRaisesRegex(MavenPolicyError,'^MAVEN_SOURCE_DECLARATION_INVALID$'):self.build()

    def test_current_cache_mismatch_remains_visible(self):
        self.docs[EVIDENCE_NAMES[1]]['records'][0]['cacheFiles'].append({'sha256':'9'*64,'size_bytes':5})
        result=self.build()
        self.assertEqual(result['manifest']['metrics']['currentCacheMismatchArtifacts'],1)
        self.assertFalse(result['manifest']['AAB_READY'])

    def test_pure_generation_has_no_file_network_or_process_access(self):
        with patch('builtins.open',side_effect=AssertionError('NO_FILE')), \
             patch('urllib.request.urlopen',side_effect=AssertionError('NO_NETWORK')), \
             patch('subprocess.run',side_effect=AssertionError('NO_PROCESS')):
            self.build()

if __name__=='__main__':unittest.main()
