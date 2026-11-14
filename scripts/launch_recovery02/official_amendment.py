"""Finite A3 policy amendment from independently reviewed capture bytes.

Pure transformation: no filesystem, network, process, resolver or trust discovery.
The caller must review the HTTPS capture and static necessity before pinning its
receipt. A self-generated digest alone cannot authenticate a remote publisher.
"""
from __future__ import annotations

import copy
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from collections.abc import Mapping

from scripts.launch_recovery02.maven_policy import CENTRAL, GOOGLE, NS, identity
from scripts.launch_recovery02.strict_policy import (
    PROBE_TASK, REQUIRED_PROPERTIES, REQUIRED_TOOL_FLAGS, validate_strict_policy,
)

BASE_POLICY_SHA256 = '4ee2bd7c194b4c41414ed0e2d63306592a8f5da0db0ebc78ce0587e4072799ea'
BASE_MANIFEST_SHA256 = 'b879ee01365dfb4d269a8dc7c166616a0ed38e5461c844b61cb2d795e904f33a'
APPROVAL_SHA = '28279263e32d17ce7203ca1343cce781757fadac'
MAX_ADDITIONS = 32
MAX_BODY_BYTES = 128 * 1024**2
MAX_TOTAL_BYTES = 256 * 1024**2
SHA = re.compile(r'[a-f0-9]{64}\Z')


class OfficialAmendmentError(ValueError):
    pass


def require(ok, code):
    if not ok:
        raise OfficialAmendmentError(code)


def _sha(raw):
    return hashlib.sha256(raw).hexdigest()


def _pin(raw, pin, maximum):
    require(isinstance(raw, bytes) and 0 < len(raw) <= maximum, 'OFFICIAL_INPUT_SIZE')
    require(isinstance(pin, str) and SHA.fullmatch(pin) and _sha(raw) == pin,
            'OFFICIAL_INPUT_PIN')


def _json(raw):
    def unique(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result, 'OFFICIAL_JSON_DUPLICATE')
            result[key] = value
        return result
    try:
        result = json.loads(raw, object_pairs_hook=unique)
    except (UnicodeError, json.JSONDecodeError):
        raise OfficialAmendmentError('OFFICIAL_JSON_INVALID') from None
    require(isinstance(result, dict), 'OFFICIAL_JSON_INVALID')
    return result


def _capture(capture, body, url, *, optional=False):
    require(isinstance(capture, dict) and capture.get('url') == url,
            'OFFICIAL_CAPTURE_URL')
    if capture.get('status') == 404 and optional:
        require(set(capture) == {'url', 'status'} and body is None,
                'OFFICIAL_CAPTURE_ABSENCE')
        return False
    require(set(capture) == {'url', 'status', 'bytes', 'sha256'}
            and type(capture['status']) is int and capture['status'] == 200
            and type(capture['bytes']) is int and isinstance(body, bytes)
            and capture['bytes'] == len(body) and _sha(body) == capture['sha256'],
            'OFFICIAL_CAPTURE_BYTES')
    return True


def _xml_pins(xml):
    result = {}
    root = ET.fromstring(xml)
    for component in root.find('{'+NS+'}components'):
        for artifact in component:
            key = (component.get('group'), component.get('name'),
                   component.get('version'), artifact.get('name'))
            result[key] = tuple(x.get('value') for x in artifact.iter()
                                if x.tag in ('{'+NS+'}sha256', '{'+NS+'}also-trust'))
    return result


def amend_official_artifacts(base_xml, base_manifest_bytes, *, provenance_bytes,
                            expected_provenance_sha256, artifacts):
    """Add <=32 exact missing files; never replace an existing policy entry.

    ``artifacts`` maps (group,module,version,filename) to bytes dictionaries with
    keys official, cache, sha1, sha256, asc. Optional sidecars use None only with
    recorded HTTP404. At least one matching publisher checksum is required.
    Detached signatures are preserved as observations, never marked verified.
    """
    _pin(base_xml, BASE_POLICY_SHA256, 4*1024**2)
    _pin(base_manifest_bytes, BASE_MANIFEST_SHA256, 4*1024**2)
    _pin(provenance_bytes, expected_provenance_sha256, 4*1024**2)
    base, proof = _json(base_manifest_bytes), _json(provenance_bytes)
    require(proof.get('schemaVersion') == 1 and type(proof.get('schemaVersion')) is int
            and proof.get('status') == 'OFFICIAL_INPUTS_CAPTURED'
            and proof.get('independentPublisherSignatureVerified') is False,
            'OFFICIAL_PROVENANCE_STATUS')
    rows = proof.get('records')
    require(isinstance(rows, list) and 1 <= len(rows) <= MAX_ADDITIONS
            and isinstance(artifacts, Mapping) and len(artifacts) == len(rows),
            'OFFICIAL_ADDITION_LIMIT')
    alternatives = {identity(r): r['sha256s'] for r in base['reviewedHashAlternatives']}
    argv = ['--dependency-verification=strict', *REQUIRED_PROPERTIES,
            *REQUIRED_TOOL_FLAGS, PROBE_TASK]
    before = validate_strict_policy(base_xml, expected_sha256=BASE_POLICY_SHA256,
                                   arguments=argv, reviewed_hash_alternatives=alternatives)
    old_pins = _xml_pins(base_xml)
    require((before['component_count'], before['artifact_count'], base['checksumCount'],
             before['reviewed_hash_alternative_count']) == (317, 809, 812, 3)
            and base.get('policySha256') == BASE_POLICY_SHA256
            and base.get('unknownFutureArtifactsAllowed') is False
            and {identity(r): tuple(h['sha256'] for h in r['hashes'])
                 for r in base['artifacts']} == old_pins,
            'OFFICIAL_BASE_CONTRACT')
    additions, seen, total = [], set(), 0
    for row in rows:
        require(isinstance(row, dict), 'OFFICIAL_RECORD_INVALID')
        key = identity(row)
        require(key not in seen and key not in old_pins, 'OFFICIAL_EXISTING_OR_DUPLICATE')
        require(key in artifacts and re.fullmatch(re.escape(key[1]+'-'+key[2])+r'(?:-[A-Za-z0-9_.-]+)?\.(?:jar|pom|module)', key[3])
                and not any('snapshot' in x.lower() for x in key[:3]),
                'OFFICIAL_ARTIFACT_IDENTITY')
        seen.add(key)
        payload = artifacts[key]
        require(isinstance(payload, dict) and set(payload) == {'official', 'cache', 'sha1', 'sha256', 'asc'},
                'OFFICIAL_PAYLOAD_SCHEMA')
        body, cached = payload['official'], payload['cache']
        require(isinstance(body, bytes) and 0 < len(body) <= MAX_BODY_BYTES,
                'OFFICIAL_BODY_SIZE')
        if cached is None:
            require(row.get('cacheObserved') is False and row.get('cacheSha256') is None
                    and row.get('cacheMatchesOfficial') is None,
                    'OFFICIAL_ABSENT_CACHE_CLAIM')
        else:
            require(isinstance(cached, bytes) and body == cached
                    and row.get('cacheObserved', True) is True,
                    'OFFICIAL_CACHE_MISMATCH')
        total += len(body)
        require(total <= MAX_TOTAL_BYTES, 'OFFICIAL_TOTAL_BYTES')
        digest = _sha(body)
        relative = '/'+key[0].replace('.', '/')+'/'+key[1]+'/'+key[2]+'/'+key[3]
        repository = next((base_url for base_url in (CENTRAL, GOOGLE)
                           if row.get('officialUrl') == base_url+relative), None)
        require(repository is not None and repository in base.get('declaredRepositories', {}),
                'OFFICIAL_IDENTITY_OR_BYTES')
        url = repository+relative
        require(row.get('actualBytes') == len(body)
                and type(row.get('actualBytes')) is int and row.get('actualSha256') == digest
                and (cached is None or row.get('cacheSha256') == digest
                     and row.get('cacheMatchesOfficial') is True),
                'OFFICIAL_IDENTITY_OR_BYTES')
        purpose = row.get('selectionEvidence')
        require(isinstance(purpose, list) and 1 <= len(purpose) <= 32
                and all(isinstance(s, str) and 0 < len(s) <= 1024
                        and not re.search(r'[\x00-\x1f]|(?i:[a-z]:[\\/])|\\', s)
                        for s in purpose), 'OFFICIAL_NECESSITY_EVIDENCE')
        _capture(row.get('capture'), body, url)
        sidecars = row.get('sidecars')
        require(isinstance(sidecars, dict) and set(sidecars) == {'sha1', 'sha256', 'asc'},
                'OFFICIAL_SIDECARS_REQUIRED')
        checksums = {}
        signature_observed = False
        for name in ('sha1', 'sha256', 'asc'):
            sidecar = payload[name]
            require(sidecar is None or isinstance(sidecar, bytes) and 0 < len(sidecar) <= 64*1024,
                    'OFFICIAL_SIDECAR_SIZE')
            present = _capture(sidecars[name], sidecar, url+'.'+name, optional=True)
            if not present:
                continue
            if name == 'asc':
                require(b'-----BEGIN PGP SIGNATURE-----' in sidecar
                        and b'-----END PGP SIGNATURE-----' in sidecar,
                        'OFFICIAL_SIGNATURE_FORMAT')
                signature_observed = True
                continue
            try:
                text = sidecar.decode('ascii').strip().lower()
            except UnicodeError:
                raise OfficialAmendmentError('OFFICIAL_CHECKSUM_ENCODING') from None
            length = 40 if name == 'sha1' else 64
            require(re.fullmatch('[a-f0-9]{'+str(length)+'}', text)
                    and text == hashlib.new(name, body).hexdigest(),
                    'OFFICIAL_CHECKSUM_MISMATCH')
            checksums[name] = text
        require(checksums, 'OFFICIAL_CHECKSUM_REQUIRED')
        additions.append((key, {'sha256': digest, 'bytes': len(body), 'officialUrl': url,
            'repository': repository, 'evidenceTier': 'REVIEWED_OFFICIAL_HTTPS_AND_PUBLISHED_CHECKSUM',
            'evidenceFile': 'official-input-provenance-a3.json', 'publishedChecksums': checksums,
            'signatureObserved': signature_observed, 'independentSignatureVerified': False,
            'cacheObserved': cached is not None,
            'selectionEvidence': copy.deepcopy(purpose)}))
    require(seen == set(artifacts), 'OFFICIAL_UNREVIEWED_PAYLOAD')
    manifest = copy.deepcopy(base)
    root = ET.fromstring(base_xml)
    components = root.find('{'+NS+'}components')
    component_map = {(c.get('group'), c.get('name'), c.get('version')): c for c in components}
    expected_pins = dict(old_pins)
    for key, record in sorted(additions):
        component = component_map.get(key[:3])
        if component is None:
            component = ET.SubElement(components, '{'+NS+'}component',
                                      dict(zip(('group', 'name', 'version'), key[:3])))
            component_map[key[:3]] = component
        artifact = ET.SubElement(component, '{'+NS+'}artifact', {'name': key[3]})
        ET.SubElement(artifact, '{'+NS+'}sha256', {'value': record['sha256']})
        expected_pins[key] = (record['sha256'],)
        manifest['artifacts'].append({**dict(zip(('group', 'module', 'version', 'name'), key)),
                                     'hashes': [record], 'currentCacheStatus': 'MATCH' if record['cacheObserved'] else 'NOT_OBSERVED_OFFICIAL_BYTES_VERIFIED'})
    ET.register_namespace('', NS)
    ET.indent(root, space='  ')
    xml = ET.tostring(root, encoding='utf-8', xml_declaration=True)+b'\n'
    require(_xml_pins(xml) == expected_pins, 'OFFICIAL_PIN_PRESERVATION')
    digest = _sha(xml)
    validation = validate_strict_policy(xml, expected_sha256=digest,
                                       arguments=argv, reviewed_hash_alternatives=alternatives)
    manifest['artifacts'].sort(key=identity)
    manifest.update(policySha256=digest, artifactCount=809+len(additions), checksumCount=812+len(additions),
        status='FINITE_OFFICIAL_A3_CANDIDATE',
        predecessor={'policySha256': BASE_POLICY_SHA256, 'manifestSha256': BASE_MANIFEST_SHA256},
        strictValidation=validation,
        amendmentEvidence={'approvalGitSha': APPROVAL_SHA, 'provenanceSha256': expected_provenance_sha256,
                           'addedArtifacts': len(additions), 'removedOrReplacedChecksums': 0,
                           'independentPublisherSignatureVerified': False},
        GradleCalls=0, bootstrapClosureVerified=False, releaseGraphCaptured=False, AAB_READY=False)
    # Old cache metrics describe old observations only, not the new total.
    manifest['metricsScope'] = 'Predecessor metrics retained; added-artifact comparisons are in amendment records.'
    summary = {'oldChecksums': 812, 'addedArtifacts': len(additions), 'checksums': 812+len(additions),
               'artifactCount': 809+len(additions), 'componentCount': validation['component_count'],
               'reviewedAlternatives': 3, 'existingPinsPreserved': True, 'removedOrReplacedChecksums': 0,
               'officialBodiesCompared': len(additions), 'independentPublisherSignatureVerified': False,
               'GradleCalls': 0, 'AAB_READY': False}
    return {'xml_bytes': xml, 'manifest': manifest, 'summary': summary}
