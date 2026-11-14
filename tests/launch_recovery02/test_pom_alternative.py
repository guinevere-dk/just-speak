"""Exact public evidence regression; no cache, network or executable inputs."""
import copy
import hashlib
import json
from pathlib import Path
import unittest
from unittest.mock import patch

from scripts.launch_recovery02.pom_alternative import (
    amend_reviewed_pom, PomAlternativeError, KEY, PORTAL_SHA256, CENTRAL_SHA256,
)
from scripts.launch_recovery02.strict_policy import (
    validate_strict_policy, StrictPolicyError, PROBE_TASK,
    REQUIRED_PROPERTIES, REQUIRED_TOOL_FLAGS,
)
from scripts.launch_recovery02.maven_policy import identity


class ReviewedPomTests(unittest.TestCase):
    def setUp(self):
        reports = Path(__file__).resolve().parents[2]/'coordination/reports'
        base = reports/'RELEASE-004-LAUNCH-RECOVERY-02-GRAPH3-EVIDENCE'
        # Text checkout normalization only for versioned policy evidence;
        # official payload bytes are reconstructed exactly from JSON strings.
        self.xml = (base/'bootstrap-verification-metadata-graph3.xml').read_bytes().replace(b'\r\n', b'\n')
        self.manifest = (base/'maven-bootstrap-trust-manifest-graph3.json').read_bytes().replace(b'\r\n', b'\n')
        doc = json.loads((reports/'RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/official-pom-bytes.json').read_bytes())
        self.portal = doc['plugin-portal']['utf8'].encode()
        self.central = doc['maven-central']['utf8'].encode()

    def amend(self, **kwargs):
        args = dict(base_xml=self.xml, base_manifest_bytes=self.manifest,
                    portal_bytes=self.portal, central_bytes=self.central)
        args.update(kwargs)
        return amend_reviewed_pom(**args)

    def test_exact_change_all_prior_pins_and_evidence_preserved(self):
        result = self.amend()
        old = json.loads(self.manifest)
        new = result['manifest']
        self.assertEqual((new['artifactCount'], new['checksumCount']), (809, 812))
        self.assertEqual(len(new['reviewedHashAlternatives']), 3)
        self.assertEqual(new['reviewedHashAlternatives'][:2], old['reviewedHashAlternatives'])
        changed = []
        for before, after in zip(old['artifacts'], new['artifacts']):
            self.assertEqual(identity(before), identity(after))
            if before != after:
                changed.append(identity(before))
                restored = copy.deepcopy(after)
                restored['hashes'].pop()
                self.assertEqual(restored, before)
        self.assertEqual(changed, [KEY])
        self.assertTrue(result['validation']['unrelatedXmlBytesUnchanged'])
        self.assertFalse(new['unknownFutureArtifactsAllowed'])
        for field in ('AAB_READY', 'bootstrapClosureVerified', 'releaseGraphCaptured',
                      'independentPublisherSignatureVerified'):
            self.assertIs(new[field], False)

    def test_wrong_base_policy_manifest_and_payloads_are_rejected(self):
        for key, value in (('base_xml', self.xml+b' '), ('base_manifest_bytes', self.manifest+b' '),
                           ('portal_bytes', self.central), ('central_bytes', self.portal),
                           ('central_bytes', self.central.replace(b'1.9.24', b'1.9.25'))):
            with self.subTest(key=key), self.assertRaises(PomAlternativeError):
                self.amend(**{key: value})

    def test_unknown_bytes_or_third_hash_never_become_trusted(self):
        result = self.amend()
        allow = {identity(r): r['sha256s'] for r in result['manifest']['reviewedHashAlternatives']}
        argv = ['--dependency-verification=strict', *REQUIRED_PROPERTIES,
                *REQUIRED_TOOL_FLAGS, PROBE_TASK]
        for xml in (
            result['xml_bytes'].replace(CENTRAL_SHA256.encode(), b'0'*64),
            result['xml_bytes'].replace(PORTAL_SHA256.encode(), b'1'*64),
            result['xml_bytes'].replace(b'</sha256>', b'<also-trust value="'+b'2'*64+b'" /></sha256>', 1),
        ):
            with self.subTest(), self.assertRaises(StrictPolicyError):
                validate_strict_policy(xml, expected_sha256=hashlib.sha256(xml).hexdigest(),
                                       arguments=argv, reviewed_hash_alternatives=allow)

    def test_cannot_reapply_or_change_a_coordinate_or_relax_verification(self):
        result = self.amend()
        for xml in (result['xml_bytes'], self.xml.replace(b'1.9.24', b'1.9.25'),
                    self.xml.replace(b'<verify-metadata>true', b'<verify-metadata>false')):
            with self.subTest(), self.assertRaises(PomAlternativeError):
                self.amend(base_xml=xml)

    def test_alternative_requires_explicit_review_mapping(self):
        result = self.amend()
        argv = ['--dependency-verification=strict', *REQUIRED_PROPERTIES, *REQUIRED_TOOL_FLAGS, PROBE_TASK]
        with self.assertRaises(StrictPolicyError):
            validate_strict_policy(result['xml_bytes'], expected_sha256=result['manifest']['policySha256'], arguments=argv)

    def test_no_file_network_or_process_access(self):
        with patch('builtins.open', side_effect=AssertionError('FILE')), \
             patch('urllib.request.urlopen', side_effect=AssertionError('NETWORK')), \
             patch('subprocess.run', side_effect=AssertionError('PROCESS')):
            self.amend()


if __name__ == '__main__':
    unittest.main()
