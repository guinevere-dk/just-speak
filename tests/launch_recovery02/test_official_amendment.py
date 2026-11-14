"""Synthetic official-capture contract tests; no network or executable input."""
import copy
import hashlib
import json
from pathlib import Path
import unittest
from unittest.mock import patch

from scripts.launch_recovery02.official_amendment import (
    amend_official_artifacts, OfficialAmendmentError, BASE_MANIFEST_SHA256,
)
from scripts.launch_recovery02.pom_alternative import amend_reviewed_pom
from scripts.launch_recovery02.maven_policy import identity, CENTRAL, GOOGLE


class OfficialAmendmentTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        reports = Path(__file__).resolve().parents[2]/'coordination/reports'
        base = reports/'RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE'
        xml = (base/'bootstrap-verification-metadata-graph3.xml').read_bytes().replace(b'\r\n', b'\n')
        manifest = (base/'maven-bootstrap-trust-manifest-graph3.json').read_bytes().replace(b'\r\n', b'\n')
        poms = json.loads((reports/'RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/official-pom-bytes.json').read_bytes())
        a2 = amend_reviewed_pom(xml, manifest, poms['plugin-portal']['utf8'].encode(), poms['maven-central']['utf8'].encode())
        cls.base_xml = a2['xml_bytes']
        cls.base_manifest = (json.dumps(a2['manifest'], indent=2, sort_keys=True)+'\n').encode()
        assert hashlib.sha256(cls.base_manifest).hexdigest() == BASE_MANIFEST_SHA256

    def setUp(self):
        self.records = []
        self.artifacts = {}
        for module, suffix in (('compiler', 'jar'), ('compiler', 'pom'), ('parent', 'pom')):
            key = ('org.example', module, '1.0', module+'-1.0.'+suffix)
            body = ('synthetic independently captured public '+key[3]).encode()
            sha = hashlib.sha256(body).hexdigest()
            url = CENTRAL+'/org/example/'+module+'/1.0/'+key[3]
            payload = {'official':body, 'cache':body,
                       'sha1':hashlib.sha1(body).hexdigest().encode(),
                       'sha256':hashlib.sha256(body).hexdigest().encode(),
                       'asc':b'-----BEGIN PGP SIGNATURE-----\nsynthetic\n-----END PGP SIGNATURE-----'}
            def capture(b, url):
                return {'url':url, 'status':200, 'bytes':len(b), 'sha256':hashlib.sha256(b).hexdigest()}
            self.artifacts[key] = payload
            self.records.append({**dict(zip(('group','module','version','name'),key)),
                'officialUrl':url, 'actualBytes':len(body), 'actualSha256':sha,
                'cacheSha256':sha, 'cacheMatchesOfficial':True,
                'selectionEvidence':['Synthetic pinned source requires this exact compile dependency'],
                'capture':capture(body,url),
                'sidecars':{name:capture(payload[name],url+'.'+name) for name in ('sha1','sha256','asc')}})

    def run_amend(self, **options):
        proof = {'schemaVersion':1, 'status':'OFFICIAL_INPUTS_CAPTURED', 'records':self.records,
                 'independentPublisherSignatureVerified':False}
        raw = json.dumps(proof,sort_keys=True).encode()
        kwargs = {'provenance_bytes':raw, 'expected_provenance_sha256':hashlib.sha256(raw).hexdigest(),
                  'artifacts':self.artifacts}
        kwargs.update(options)
        return amend_official_artifacts(self.base_xml,self.base_manifest,**kwargs)

    def test_preserves_all_old_pins_alternatives_and_source_objects(self):
        original = copy.deepcopy(self.records)
        result = self.run_amend()
        old = json.loads(self.base_manifest)
        new = result['manifest']
        self.assertEqual(new['artifactCount'],812)
        self.assertEqual(new['checksumCount'],815)
        self.assertEqual(result['summary']['componentCount'],319)
        self.assertEqual(new['reviewedHashAlternatives'],old['reviewedHashAlternatives'])
        table={identity(r):r for r in new['artifacts']}
        for row in old['artifacts']:
            self.assertEqual(table[identity(row)],row)
        self.assertEqual(self.records,original)
        self.assertFalse(new['AAB_READY']);self.assertFalse(new['releaseGraphCaptured'])
        self.assertFalse(new['bootstrapClosureVerified']);self.assertFalse(new['unknownFutureArtifactsAllowed'])
        for row in new['artifacts']:
            if identity(row) in self.artifacts:
                self.assertTrue(row['hashes'][0]['signatureObserved'])
                self.assertFalse(row['hashes'][0]['independentSignatureVerified'])

    def test_receipt_pin_not_self_inferred(self):
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_INPUT_PIN'):
            self.run_amend(expected_provenance_sha256='0'*64)

    def test_wrong_base_rejected(self):
        old=self.base_xml
        self.base_xml=old+b' '
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_INPUT_PIN'):self.run_amend()

    def test_official_cache_disagreement_rejected(self):
        self.artifacts[next(iter(self.artifacts))]['cache']=b'not official'
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_CACHE_MISMATCH'):self.run_amend()

    def test_false_match_claim_not_sufficient(self):
        self.records[0]['actualSha256']='0'*64
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_IDENTITY_OR_BYTES'):self.run_amend()

    def test_no_cache_requires_explicit_absence_and_official_proof_still_required(self):
        key=next(iter(self.artifacts));self.artifacts[key]['cache']=None
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_ABSENT_CACHE_CLAIM'):self.run_amend()
        self.records[0].update(cacheObserved=False,cacheSha256=None,cacheMatchesOfficial=None)
        result=self.run_amend()
        added=next(r for r in result['manifest']['artifacts'] if identity(r)==key)
        self.assertEqual(added['currentCacheStatus'],'NOT_OBSERVED_OFFICIAL_BYTES_VERIFIED')
        self.assertFalse(added['hashes'][0]['cacheObserved'])
        self.records[0]['capture']['sha256']='0'*64
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_CAPTURE_BYTES'):self.run_amend()

    def test_wrong_origin_or_artifact_url_rejected(self):
        self.records[0]['officialUrl']='https://example.invalid/a.jar'
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_IDENTITY_OR_BYTES'):self.run_amend()

    def test_exact_google_origin_with_sha1_and_missing_signature_supported(self):
        row=self.records[0];key=identity(row)
        row['officialUrl']=row['officialUrl'].replace(CENTRAL,GOOGLE)
        row['capture']['url']=row['officialUrl']
        row['sidecars']['sha1']['url']=row['officialUrl']+'.sha1'
        for name in ('sha256','asc'):
            row['sidecars'][name]={'url':row['officialUrl']+'.'+name,'status':404}
            self.artifacts[key][name]=None
        result=self.run_amend()
        added=next(r for r in result['manifest']['artifacts'] if identity(r)==key)
        self.assertEqual(added['hashes'][0]['repository'],GOOGLE)
        self.assertFalse(added['hashes'][0]['signatureObserved'])
        self.assertFalse(added['hashes'][0]['independentSignatureVerified'])
        self.assertEqual(set(added['hashes'][0]['publishedChecksums']),{'sha1'})

    def test_google_alias_or_lookalike_origin_not_sufficient(self):
        original=self.records[0]['officialUrl']
        for origin in ('https://maven.google.com','https://dl.google.com.evil.invalid/dl/android/maven2'):
            with self.subTest(origin=origin):
                self.records[0]['officialUrl']=original.replace(CENTRAL,origin)
                with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_IDENTITY_OR_BYTES'):self.run_amend()

    def test_sidecar_corruption_even_when_capture_updated_rejected(self):
        key=next(iter(self.artifacts));bad=b'0'*64
        self.artifacts[key]['sha256']=bad
        self.records[0]['sidecars']['sha256'].update(bytes=len(bad),sha256=hashlib.sha256(bad).hexdigest())
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_CHECKSUM_MISMATCH'):self.run_amend()

    def test_absent_optional_sidecar_requires_http404(self):
        key=next(iter(self.artifacts));self.artifacts[key]['asc']=None
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_CAPTURE_BYTES'):self.run_amend()
        self.records[0]['sidecars']['asc']={'url':self.records[0]['officialUrl']+'.asc','status':404}
        self.run_amend()

    def test_missing_all_published_checksums_rejected(self):
        key=next(iter(self.artifacts))
        for name in ('sha1','sha256'):
            self.artifacts[key][name]=None
            self.records[0]['sidecars'][name]={'url':self.records[0]['officialUrl']+'.'+name,'status':404}
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_CHECKSUM_REQUIRED'):self.run_amend()

    def test_duplicate_and_unreviewed_payload_rejected(self):
        self.records[1]=copy.deepcopy(self.records[0])
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_EXISTING_OR_DUPLICATE'):self.run_amend()

    def test_static_necessity_and_private_paths_rejected(self):
        for value in ([], ['C:/Users/private/secret'], ['unsafe\nentry']):
            with self.subTest(value=value):
                self.records[0]['selectionEvidence']=value
                with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_NECESSITY_EVIDENCE'):self.run_amend()

    def test_optional_signature_is_not_automatically_verified(self):
        self.records[0]['sidecars']['asc']['status']=201
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_CAPTURE_BYTES'):self.run_amend()

    def test_bounded_inventory_rejected(self):
        with self.assertRaisesRegex(OfficialAmendmentError,'OFFICIAL_ADDITION_LIMIT'):
            self.run_amend(artifacts={})

    def test_pure_transform_has_no_file_network_or_process_access(self):
        with patch('builtins.open',side_effect=AssertionError('FILE')), \
             patch('urllib.request.urlopen',side_effect=AssertionError('NETWORK')), \
             patch('subprocess.run',side_effect=AssertionError('PROCESS')):
            self.run_amend()


if __name__=='__main__':unittest.main()
