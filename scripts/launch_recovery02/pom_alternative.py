"""Apply the one POM alternative authorized on 2026-11-14, without I/O.

This is intentionally not a generic trust importer. Exact reviewed baseline and
public payload pins prevent cache observations or arbitrary caller hashes from
granting trust. The result is a new candidate, never an execution authorization.
"""
from __future__ import annotations

import copy
import hashlib
import json
import xml.etree.ElementTree as ET

from scripts.launch_recovery02.maven_policy import CENTRAL, PORTAL, NS, identity
from scripts.launch_recovery02.strict_policy import (
    PROBE_TASK, REQUIRED_PROPERTIES, REQUIRED_TOOL_FLAGS, validate_strict_policy,
)

BASE_POLICY_SHA256 = '68853dac3da641ec3cd3419379c4638bbf93c7bab32fd8d74a14b4019e1f6036'
BASE_MANIFEST_SHA256 = '857b771cd977a8e48ef84d9891deaf3b9d07ecb912a0df363fb809ae19ae5fd6'
PORTAL_SHA256 = 'e15425b74ed3c48d6aee0f21deef4c4399e96d5e25677bf155954d3816116482'
CENTRAL_SHA256 = 'b24f5df79d10a8df52b0c7fc2766ec4907ab8c3cefe2b95082c95f3f870a0327'
KEY = ('org.jetbrains.kotlin.plugin.serialization',
       'org.jetbrains.kotlin.plugin.serialization.gradle.plugin', '1.9.24',
       'org.jetbrains.kotlin.plugin.serialization.gradle.plugin-1.9.24.pom')
APPROVAL_ID = 'RELEASE-004-LAUNCH-RECOVERY-02-POM-A2-20261114'
APPROVAL_COMMIT = '7fcfe6005d6571d35efb542df5e26cdb2d98afba'
EVIDENCE = 'RELEASE-004-LAUNCH-RECOVERY-02-POM-REVIEW-EVIDENCE/official-pom-bytes.json'


class PomAlternativeError(ValueError):
    pass


def _require(ok, code):
    if not ok:
        raise PomAlternativeError(code)


def _pin(raw, pin, maximum):
    _require(isinstance(raw, bytes) and 0 < len(raw) <= maximum,
             'POM_INPUT_BYTES_INVALID')
    _require(hashlib.sha256(raw).hexdigest() == pin, 'POM_REVIEWED_INPUT_MISMATCH')


def _pins(xml):
    out = {}
    root = ET.fromstring(xml)
    for component in root.find('{'+NS+'}components'):
        for artifact in component:
            key = (component.get('group'), component.get('name'),
                   component.get('version'), artifact.get('name'))
            checksum = artifact[0]
            out[key] = (checksum.get('value'), *(x.get('value') for x in checksum))
    return out


def amend_reviewed_pom(base_xml, base_manifest_bytes, portal_bytes, central_bytes):
    """Return new XML/manifest; retain every old pin and add one exact SHA256.

    Payload pins refer to previously captured official bytes reviewed by the
    user, not independently authenticated publisher signatures. No release
    graph, plugin safety, or AAB-readiness claim follows from this transformation.
    """
    for raw, pin, maximum in (
            (base_xml, BASE_POLICY_SHA256, 1024**2),
            (base_manifest_bytes, BASE_MANIFEST_SHA256, 2*1024**2),
            (portal_bytes, PORTAL_SHA256, 707),
            (central_bytes, CENTRAL_SHA256, 1509)):
        _pin(raw, pin, maximum)
    base = json.loads(base_manifest_bytes)
    alternatives = {identity(r): r['sha256s'] for r in base['reviewedHashAlternatives']}
    args = ['--dependency-verification=strict', *REQUIRED_PROPERTIES,
            *REQUIRED_TOOL_FLAGS, PROBE_TASK]
    before = validate_strict_policy(base_xml, expected_sha256=BASE_POLICY_SHA256,
                                   arguments=args, reviewed_hash_alternatives=alternatives)
    _require((before['component_count'], before['artifact_count'],
              before['reviewed_hash_alternative_count'], base['checksumCount'])
             == (317, 809, 2, 811), 'POM_BASE_COUNTS_INVALID')
    old_pins = _pins(base_xml)
    _require(old_pins[KEY] == (PORTAL_SHA256,), 'POM_BASE_PRIMARY_INVALID')
    manifest_pins = {identity(r): tuple(x['sha256'] for x in r['hashes'])
                     for r in base['artifacts']}
    _require(manifest_pins == old_pins, 'POM_BASE_MANIFEST_MISMATCH')

    # Replace only this exact checksum element; all other XML bytes survive.
    old = ('<sha256 value="'+PORTAL_SHA256+'" />').encode()
    new = ('<sha256 value="'+PORTAL_SHA256+'">\n'
           '          <also-trust value="'+CENTRAL_SHA256+'" />\n'
           '        </sha256>').encode()
    _require(base_xml.count(old) == 1, 'POM_BASE_ELEMENT_INVALID')
    xml = base_xml.replace(old, new, 1)
    _require(xml.replace(new, old, 1) == base_xml, 'POM_UNRELATED_BYTES_CHANGED')
    after_pins = _pins(xml)
    expected = dict(old_pins)
    expected[KEY] = (PORTAL_SHA256, CENTRAL_SHA256)
    _require(after_pins == expected, 'POM_UNRELATED_PINS_CHANGED')

    manifest = copy.deepcopy(base)
    target = next(r for r in manifest['artifacts'] if identity(r) == KEY)
    relative = '/'.join((KEY[0].replace('.', '/'), KEY[1], KEY[2], KEY[3]))
    target['hashes'].append({
        'sha256': CENTRAL_SHA256, 'bytes': len(central_bytes),
        'officialUrl': CENTRAL+'/'+relative, 'repository': CENTRAL,
        'evidenceTier': 'USER_REVIEWED_OFFICIAL_POM_ALTERNATIVE',
        'evidenceFile': EVIDENCE, 'independentSignatureVerified': False,
        'publishedSha1': hashlib.sha1(central_bytes).hexdigest(),
    })
    manifest['reviewedHashAlternatives'].append({
        **dict(zip(('group', 'module', 'version', 'name'), KEY)),
        'sha256s': sorted((PORTAL_SHA256, CENTRAL_SHA256)),
        'decision': 'USER_AUTHORIZED_EXACT_POM_ALTERNATIVE',
        'repositories': [PORTAL, CENTRAL],
        'sourceDeclarations': {r: copy.deepcopy(base['declaredRepositories'][r])
                               for r in (PORTAL, CENTRAL)},
        'approvalId': APPROVAL_ID, 'approvalCommit': APPROVAL_COMMIT,
    })
    alternatives[KEY] = [PORTAL_SHA256, CENTRAL_SHA256]
    sha = hashlib.sha256(xml).hexdigest()
    validation = validate_strict_policy(xml, expected_sha256=sha, arguments=args,
                                       reviewed_hash_alternatives=alternatives)
    manifest.update(
        policySha256=sha, checksumCount=812,
        status='EXACT_REVIEWED_POM_ALTERNATIVE_CANDIDATE',
        predecessor={'policySha256': BASE_POLICY_SHA256,
                     'manifestSha256': BASE_MANIFEST_SHA256},
        strictValidation=validation,
        amendmentEvidence={'approvalId': APPROVAL_ID, 'approvalCommit': APPROVAL_COMMIT,
                           'evidenceFile': EVIDENCE, 'addedChecksums': 1,
                           'removedOrReplacedChecksums': 0,
                           'independentPublisherSignatureVerified': False,
                           'actualTransportOriginIndependentlyVerified': False},
        GradleCalls=0, AAB_READY=False, releaseGraphCaptured=False,
        bootstrapClosureVerified=False)
    return {'xml_bytes': xml, 'manifest': manifest, 'validation': {
        'componentCount': 317, 'artifactCount': 809, 'oldChecksumCount': 811,
        'checksumCount': 812, 'reviewedAlternativeCount': 3,
        'removedOrReplacedChecksums': 0, 'unrelatedXmlBytesUnchanged': True,
        'GradleCalls': 0, 'AAB_READY': False,
    }}
