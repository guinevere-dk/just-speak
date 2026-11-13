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




class MavenPolicyAmendmentTests(unittest.TestCase):
    def setUp(self):
        from scripts.launch_recovery02.maven_policy import amend_policy_with_official_jar
        self.amend=amend_policy_with_official_jar
        docs,commit,history_sha=fixture()
        blobs={k:json.dumps(v,sort_keys=True).encode() for k,v in docs.items()}
        self.base=build_maven_policy(blobs,expected_evidence_sha256={k:hashlib.sha256(v).hexdigest() for k,v in blobs.items()},
            declared_repositories={u:[{'path':'android/settings.gradle','sha256':'f'*64}] for u in (CENTRAL,PORTAL)},
            expected_historical_commit=commit,expected_historical_sha256=history_sha)
        self.payload=b'public synthetic JAR bytes; never executed'
        self.digest=hashlib.sha256(self.payload).hexdigest()
        self.artifact={'group':'org.example','module':'d','version':'1.0.0','name':'d-1.0.0.jar',
                       'sha256':self.digest,'bytes':len(self.payload)}
        self.url=CENTRAL+'/org/example/d/1.0.0/d-1.0.0.jar'
        self.proof={**{k:self.artifact[k] for k in ('group','module','version','name')},
            'status':'OFFICIAL_HTTPS_BYTES_MATCH_NO_STRONG_SIDECAR',
            'officialUrl':self.url,'actualSha256':self.digest,'actualBytes':len(self.payload),
            'independentPublisherSignatureVerified':False,'historicalJarObservationAvailable':False,
            'officialSha1Capture':{'url':self.url+'.sha1','status':'OFFICIAL_HTTPS_OBSERVED',
                'bytes':40,'sha256':hashlib.sha256(hashlib.sha1(self.payload).hexdigest().encode()).hexdigest()},
            'requests':[{'url':self.url,'status':'OFFICIAL_HTTPS_OBSERVED','sha256':self.digest,'bytes':len(self.payload)}]}

    def run_amend(self,**changes):
        manifest=json.dumps(self.base['manifest'],sort_keys=True).encode()
        proof=json.dumps(self.proof,sort_keys=True).encode()
        args={'expected_policy_sha256':hashlib.sha256(self.base['xml_bytes']).hexdigest(),
            'expected_manifest_sha256':hashlib.sha256(manifest).hexdigest(),
            'provenance_bytes':proof,'expected_provenance_sha256':hashlib.sha256(proof).hexdigest(),
            'official_jar_bytes':self.payload,'official_sha1_bytes':hashlib.sha1(self.payload).hexdigest().encode(),
            'current_cache_bytes':self.payload,'reviewed_artifact':self.artifact}
        args.update(changes)
        return self.amend(self.base['xml_bytes'],manifest,**args)

    def test_adds_exactly_one_pin_preserves_original_and_strict_unknown_denial(self):
        original=copy.deepcopy(self.base);result=self.run_amend();m=result['manifest']
        self.assertEqual(self.base,original)
        self.assertNotIn(b'ns0:',result['xml_bytes'])
        self.assertEqual(m['artifactCount'],5);self.assertEqual(m['checksumCount'],6)
        self.assertEqual(m['metrics']['currentCacheMatchArtifacts'],3)
        self.assertEqual(m['predecessor']['policySha256'],original['manifest']['policySha256'])
        self.assertEqual(m['strictValidation']['reviewed_hash_alternative_count'],1)
        self.assertFalse(m['AAB_READY']);self.assertFalse(m['bootstrapClosureVerified'])
        self.assertFalse(m['unknownFutureArtifactsAllowed'])
        self.assertFalse(m['amendmentEvidence']['strongPublishedChecksumAvailable'])
        new=next(r for r in m['artifacts'] if r['name']=='d-1.0.0.jar')
        self.assertEqual(new['hashes'][0]['evidenceTier'],'OFFICIAL_HTTPS_BYTES_CACHE_MATCH_SAME_ORIGIN_SHA1')
        self.assertFalse(new['hashes'][0]['historicalObservationAvailable'])
        self.assertFalse(new['hashes'][0]['independentSignatureVerified'])

    def test_official_body_mismatch_rejected(self):
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_ARTIFACT_MISMATCH'):
            self.run_amend(official_jar_bytes=b'cache alone cannot grant trust')

    def test_cache_mismatch_rejected(self):
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_ARTIFACT_MISMATCH'):
            self.run_amend(current_cache_bytes=b'changed cache')

    def test_wrong_official_origin_rejected(self):
        self.proof['officialUrl']='https://untrusted.invalid/d.jar'
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_PROVENANCE_INVALID'):self.run_amend()

    def test_no_successful_origin_capture_rejected(self):
        self.proof['requests'][0]['status']='HTTP_404'
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_CAPTURE_INVALID'):self.run_amend()

    def test_checksum_mismatch_rejected(self):
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_SHA1_MISMATCH'):
            self.run_amend(official_sha1_bytes=b'0'*40)

    def test_base_and_proof_pins_required(self):
        for key in ('expected_policy_sha256','expected_manifest_sha256','expected_provenance_sha256'):
            with self.subTest(key=key),self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_PIN_MISMATCH'):
                self.run_amend(**{key:'0'*64})

    def test_cannot_replace_existing_pin(self):
        self.base['manifest']['artifacts'].append({**self.artifact,'hashes':[]})
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_EXISTING_ARTIFACT'):self.run_amend()

    def test_independent_signature_claim_not_inferred(self):
        self.proof['independentPublisherSignatureVerified']=True
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_PROVENANCE_INVALID'):self.run_amend()

    def test_exact_filename_no_alias_promotion(self):
        self.artifact['name']='d-metadata-1.0.0.jar'
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_IDENTITY_INVALID'):self.run_amend()

    def test_undeclared_repository_rejected(self):
        del self.base['manifest']['declaredRepositories'][CENTRAL]
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_BASE_INVALID'):self.run_amend()

    def test_pure_transform_does_not_read_or_execute(self):
        with patch('builtins.open',side_effect=AssertionError('NO_FILE')), \
             patch('urllib.request.urlopen',side_effect=AssertionError('NO_NETWORK')), \
             patch('subprocess.run',side_effect=AssertionError('NO_PROCESS')):
            self.run_amend()

    def test_missing_official_sha1_capture_rejected(self):
        del self.proof['officialSha1Capture']
        with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_SHA1_CAPTURE_INVALID'):
            self.run_amend()

    def test_forged_official_sha1_capture_rejected(self):
        original=copy.deepcopy(self.proof['officialSha1Capture'])
        for key,value in (('url',self.url+'.sha512'),('status','HTTP_404'),
                          ('bytes',41),('sha256','0'*64)):
            with self.subTest(field=key):
                self.proof['officialSha1Capture']=dict(original,**{key:value})
                with self.assertRaisesRegex(MavenPolicyError,'MAVEN_AMENDMENT_SHA1_CAPTURE_INVALID'):
                    self.run_amend()


if __name__=='__main__':unittest.main()
