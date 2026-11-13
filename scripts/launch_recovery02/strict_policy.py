"""Inert validation of a proposed, pinned strict Gradle graph policy.

This module never reads files, downloads dependencies, or starts Gradle. The
caller must obtain expected_sha256 independently from reviewed trust evidence.
A matching XML digest does not establish that evidence's provenance. Source,
tools, environment, path confinement, the execution ledger and resource limits
remain separate launcher obligations. This helper is not wired to a launcher.
"""
from __future__ import annotations

import hashlib
import hmac
import json
from pathlib import PurePosixPath, PureWindowsPath
import re
import xml.etree.ElementTree as ET
from collections.abc import Mapping


class StrictPolicyError(ValueError):
    """Fixed, non-sensitive error codes only."""


PROBE_TASK = ':app:veroryPublicClosureProbe'
REQUIRED_PROPERTIES = (
    '-PveroryPublicClosureProbe=true',
    '-PveroryInternalPlayAccountCanary=true',
    '-PveroryInternalPlayTransferWorkspace=true',
    '-PveroryInternalPlayAccountVerificationClient=true',
    '-PveroryInternalPlayAccountAiVerification=true',
    '-PveroryInternalPlayAccountBilling=true',
    '-PveroryInternalPlayVersionCode=88',
    '-PreactNativeArchitectures=arm64-v8a',
)
# Gradle 9.3.1 ToolchainBuildOptions forwards these -D values to project
# properties for ProviderBackedToolchainConfiguration. -P aliases still work,
# but DefaultJvmToolchainsConfigurationValidator deprecates them for Gradle 10.
# https://github.com/gradle/gradle/blob/v9.3.1/platforms/core-runtime/launcher/src/main/java/org/gradle/launcher/daemon/toolchain/ToolchainBuildOptions.java
# https://github.com/gradle/gradle/blob/v9.3.1/platforms/jvm/toolchains-jvm/src/main/java/org/gradle/jvm/internal/services/DefaultJvmToolchainsConfigurationValidator.java
REQUIRED_TOOL_FLAGS = (
    '-Dorg.gradle.java.installations.auto-download=false',
    '-Dorg.gradle.java.installations.auto-detect=false',
    '-Pandroid.builder.sdkDownload=false',
)
TOOLCHAIN_PATH_FLAG = '-Dorg.gradle.java.installations.paths'
_SAFE_FLAGS = frozenset((
    '--no-daemon', '--no-configuration-cache', '--no-build-cache',
    '--console=plain', '--max-workers=2',
))
_PATH_FLAGS = frozenset((
    '--project-dir', '--gradle-user-home', '--project-cache-dir', '--init-script',
    '-Duser.home', '-Djava.io.tmpdir', '-Dorg.gradle.java.home',
    TOOLCHAIN_PATH_FLAG,
))
_NS = 'https://schema.gradle.org/dependency-verification'
_XSI = 'http://www.w3.org/2001/XMLSchema-instance'
_SHA256 = re.compile(r'[a-f0-9]{64}\Z')
_COORDINATE = re.compile(r'[A-Za-z0-9_][A-Za-z0-9_.-]{0,255}\Z')
_VERSION = re.compile(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,127}\Z')
_MAX_XML_BYTES = 4 * 1024**2
_MAX_COMPONENTS = 4096
_MAX_ARTIFACTS = 16384


def _fail(code):
    raise StrictPolicyError(code) from None


def _tag(name):
    return '{' + _NS + '}' + name


def _empty_text(element):
    if (element.text and element.text.strip()) or (element.tail and element.tail.strip()):
        _fail('POLICY_XML_TEXT_FORBIDDEN')


def _shape(element, name, attributes):
    if element.tag != _tag(name) or set(element.attrib) != set(attributes):
        _fail('POLICY_XML_SHAPE_INVALID')
    _empty_text(element)


def _coordinate(value, *, version=False):
    pattern = _VERSION if version else _COORDINATE
    if (not isinstance(value, str) or not pattern.fullmatch(value)
            or '..' in value or value.endswith('.')):
        _fail('POLICY_COORDINATE_INVALID')
    if version and ('snapshot' in value.lower()
                    or value.lower() in ('latest', 'latest.release', 'latest.integration', 'release')):
        _fail('POLICY_CHANGING_VERSION_FORBIDDEN')


def _xml_summary(xml_bytes, expected_sha256, reviewed_hash_alternatives=None):
    alternatives = {} if reviewed_hash_alternatives is None else reviewed_hash_alternatives
    if not isinstance(alternatives, Mapping) or len(alternatives) > 32:
        _fail('POLICY_REVIEWED_ALTERNATIVES_INVALID')
    reviewed = {}
    for identity, hashes in alternatives.items():
        if (not isinstance(identity, tuple) or len(identity) != 4 or
                not isinstance(hashes, (list, tuple, set, frozenset)) or len(hashes) != 2 or
                any(not isinstance(value, str) or not _SHA256.fullmatch(value) for value in hashes) or
                len(set(hashes)) != 2):
            _fail('POLICY_REVIEWED_ALTERNATIVES_INVALID')
        for value in identity[:2]:
            _coordinate(value)
        _coordinate(identity[2], version=True)
        _coordinate(identity[3])
        reviewed[identity] = frozenset(hashes)
    consumed_alternatives = set()
    if not isinstance(xml_bytes, bytes) or not xml_bytes:
        _fail('POLICY_XML_REQUIRED')
    if len(xml_bytes) > _MAX_XML_BYTES:
        _fail('POLICY_XML_LIMIT')
    if not isinstance(expected_sha256, str) or not _SHA256.fullmatch(expected_sha256):
        _fail('POLICY_PIN_INVALID')
    digest = hashlib.sha256(xml_bytes).hexdigest()
    if not hmac.compare_digest(digest, expected_sha256):
        _fail('POLICY_DIGEST_MISMATCH')
    try:
        text = xml_bytes.decode('utf-8-sig')
    except UnicodeError:
        _fail('POLICY_XML_ENCODING_INVALID')
    # A deliberately small XML subset. Reject DTD/entity declarations before
    # parsing, including UTF-16 inputs, rather than relying on parser defaults.
    if '\x00' in text or '<!' in text:
        _fail('POLICY_XML_DECLARATION_FORBIDDEN')
    declaration = re.match(r'<\?xml\s+[^?]*\?>', text)
    remaining = text[declaration.end():] if declaration else text
    if '<?' in remaining:
        _fail('POLICY_XML_PROCESSING_INSTRUCTION_FORBIDDEN')
    try:
        root = ET.fromstring(text)
    except (ET.ParseError, ValueError, RecursionError):
        _fail('POLICY_XML_INVALID')
    if root.tag != _tag('verification-metadata'):
        _fail('POLICY_XML_SHAPE_INVALID')
    _empty_text(root)
    schema_attribute = '{' + _XSI + '}schemaLocation'
    if set(root.attrib) - {schema_attribute}:
        _fail('POLICY_XML_SHAPE_INVALID')
    if schema_attribute in root.attrib:
        schema = root.attrib[schema_attribute]
        if not re.fullmatch(
                re.escape(_NS) + r' https://schema\.gradle\.org/dependency-verification/'
                r'dependency-verification-1\.[0-4]\.xsd', schema):
            _fail('POLICY_XML_SCHEMA_INVALID')
    children = list(root)
    if len(children) != 2 or {child.tag for child in children} != {
            _tag('configuration'), _tag('components')}:
        _fail('POLICY_XML_SHAPE_INVALID')
    configuration = next(child for child in children if child.tag == _tag('configuration'))
    _shape(configuration, 'configuration', ())
    settings = {}
    for entry in configuration:
        if entry.tag not in (_tag('verify-metadata'), _tag('verify-signatures')):
            _fail('POLICY_EXEMPTION_FORBIDDEN')
        if entry.tag in settings or entry.attrib or list(entry):
            _fail('POLICY_XML_DUPLICATE_OR_SHAPE')
        if entry.tail and entry.tail.strip():
            _fail('POLICY_XML_TEXT_FORBIDDEN')
        settings[entry.tag] = entry.text or ''
    if settings.get(_tag('verify-metadata')) != 'true':
        _fail('POLICY_METADATA_VERIFICATION_REQUIRED')
    # Exact checksum policy only: no key servers or implicit signature trust.
    if settings.get(_tag('verify-signatures'), 'false') != 'false':
        _fail('POLICY_SIGNATURE_POLICY_UNSUPPORTED')

    components = next(child for child in children if child.tag == _tag('components'))
    _shape(components, 'components', ())
    if not 1 <= len(components) <= _MAX_COMPONENTS:
        _fail('POLICY_COMPONENT_LIMIT')
    seen_components = set()
    artifact_count = 0
    metadata_count = 0
    for component in components:
        _shape(component, 'component', ('group', 'name', 'version'))
        identity = tuple(component.attrib[key] for key in ('group', 'name', 'version'))
        for value in identity[:2]:
            _coordinate(value)
        _coordinate(identity[2], version=True)
        if identity in seen_components:
            _fail('POLICY_COMPONENT_DUPLICATE')
        seen_components.add(identity)
        if not len(component):
            _fail('POLICY_ARTIFACT_REQUIRED')
        seen_artifacts = set()
        for artifact in component:
            artifact_count += 1
            if artifact_count > _MAX_ARTIFACTS:
                _fail('POLICY_ARTIFACT_LIMIT')
            _shape(artifact, 'artifact', ('name',))
            name = artifact.attrib['name']
            _coordinate(name)
            # Windows staging must not contain alternative case spellings.
            if name.casefold() in seen_artifacts:
                _fail('POLICY_ARTIFACT_DUPLICATE')
            seen_artifacts.add(name.casefold())
            checksums = list(artifact)
            if len(checksums) != 1:
                _fail('POLICY_EXACT_SHA256_REQUIRED')
            checksum = checksums[0]
            _shape(checksum, 'sha256', ('value',))
            if not _SHA256.fullmatch(checksum.attrib['value']):
                _fail('POLICY_EXACT_SHA256_REQUIRED')
            artifact_identity = (*identity, name)
            children = list(checksum)
            if artifact_identity in reviewed:
                if len(children) != 1:
                    _fail('POLICY_REVIEWED_ALTERNATIVES_MISMATCH')
                other = children[0]
                _shape(other, 'also-trust', ('value',))
                if list(other) or not _SHA256.fullmatch(other.attrib['value']):
                    _fail('POLICY_REVIEWED_ALTERNATIVES_MISMATCH')
                actual = frozenset((checksum.attrib['value'], other.attrib['value']))
                if actual != reviewed[artifact_identity]:
                    _fail('POLICY_REVIEWED_ALTERNATIVES_MISMATCH')
                consumed_alternatives.add(artifact_identity)
            elif children:
                _fail('POLICY_EXACT_SHA256_REQUIRED')
            metadata_count += int(name.endswith(('.pom', '.module', '.xml')))
    if consumed_alternatives != set(reviewed):
        _fail('POLICY_REVIEWED_ALTERNATIVES_UNUSED')
    return {
        'reviewed_hash_alternative_count': len(consumed_alternatives),
        'policy_sha256': digest,
        'component_count': len(seen_components),
        'artifact_count': artifact_count,
        'metadata_artifact_count': metadata_count,
    }


def _absolute_path_value(value):
    # Lexical validation only; actual confinement/no-link checks belong to the
    # launcher. A value starting with an option cannot be smuggled into argv.
    if any(char in value for char in ',\"<>|?*') or value != value.strip():
        return False
    windows = PureWindowsPath(value)
    if windows.is_absolute() and re.fullmatch(r'[A-Za-z]:', windows.drive):
        return '..' not in windows.parts
    posix = PurePosixPath(value)
    return (posix.is_absolute() and not value.startswith('//')
            and '\\' not in value and '..' not in posix.parts)


def _bound_path_value(key, value):
    if key != TOOLCHAIN_PATH_FLAG:
        return _absolute_path_value(value)
    # Gradle splits this property on literal commas. Bind the entire string,
    # validate each entry independently, and never treat it as one long path.
    entries = value.split(',')
    if not 1 <= len(entries) <= 4 or not all(_absolute_path_value(item) for item in entries):
        return False
    identities = []
    for entry in entries:
        windows = PureWindowsPath(entry)
        identity = str(windows).casefold() if windows.drive else str(PurePosixPath(entry))
        identities.append(identity)
    return len(set(identities)) == len(identities)


def _arguments_digest(arguments, expected_path_arguments):
    if (not isinstance(arguments, (list, tuple)) or not 1 <= len(arguments) <= 128
            or any(not isinstance(value, str) or not value or len(value) > 4096
                   or any(ord(char) < 32 or ord(char) == 127 for char in value)
                   for value in arguments)):
        _fail('POLICY_ARGUMENTS_INVALID')
    if expected_path_arguments is None:
        expected_path_arguments = {}
    if not isinstance(expected_path_arguments, Mapping):
        _fail('POLICY_PATH_BINDING_INVALID')
    for key, value in expected_path_arguments.items():
        if (key not in _PATH_FLAGS or not isinstance(value, str) or not value
                or len(value) > 4096
                or any(ord(char) < 32 or ord(char) == 127 for char in value)
                or not _bound_path_value(key, value)):
            _fail('POLICY_PATH_BINDING_INVALID')
    seen = set()
    properties = set()
    tool_flags = set()
    paths = set()
    strict = False
    task = False
    index = 0
    while index < len(arguments):
        argument = arguments[index]
        if argument in REQUIRED_PROPERTIES:
            key = argument.split('=', 1)[0]
            properties.add(argument)
        elif argument in REQUIRED_TOOL_FLAGS:
            key = argument.split('=', 1)[0]
            tool_flags.add(argument)
        elif argument in _SAFE_FLAGS:
            key = argument.split('=', 1)[0]
        elif argument == '--dependency-verification=strict':
            key = '--dependency-verification'
            strict = True
        elif argument == '--dependency-verification':
            if index + 1 >= len(arguments) or arguments[index + 1] != 'strict':
                _fail('POLICY_STRICT_MODE_REQUIRED')
            index += 1
            key = '--dependency-verification'
            strict = True
        elif argument == PROBE_TASK:
            key = 'task'
            task = True
        else:
            key, separator, value = argument.partition('=')
            if key not in expected_path_arguments:
                _fail('POLICY_ARGUMENT_FORBIDDEN')
            if not separator:
                # System properties use -Dkey=value only, not a second token.
                if key.startswith('-D') or index + 1 >= len(arguments):
                    _fail('POLICY_PATH_BINDING_MISMATCH')
                index += 1
                value = arguments[index]
            if value != expected_path_arguments[key]:
                _fail('POLICY_PATH_BINDING_MISMATCH')
            paths.add(key)
        if key in seen:
            _fail('POLICY_ARGUMENT_DUPLICATE')
        seen.add(key)
        index += 1
    if not strict:
        _fail('POLICY_STRICT_MODE_REQUIRED')
    if not task or properties != set(REQUIRED_PROPERTIES):
        _fail('POLICY_EXACT_GRAPH_REQUEST_REQUIRED')
    if tool_flags != set(REQUIRED_TOOL_FLAGS):
        _fail('POLICY_TOOL_DOWNLOAD_GUARDS_REQUIRED')
    if paths != set(expected_path_arguments):
        _fail('POLICY_PATH_BINDING_MISMATCH')
    encoded = json.dumps(list(arguments), ensure_ascii=True, separators=(',', ':')).encode()
    return hashlib.sha256(encoded).hexdigest()


def validate_strict_policy(xml_bytes, *, expected_sha256, arguments,
                           expected_path_arguments=None, reviewed_hash_alternatives=None):
    """Validate XML and an argv candidate, excluding the executable itself.

    Every optional path flag, including a probe --init-script, must be supplied
    in expected_path_arguments and appear exactly once with that exact value.
    This compares caller-reviewed strings; it does not attest path contents,
    canonical paths, executable bytes, environment, or absence of other caches.
    The three REQUIRED_TOOL_FLAGS always disable JDK auto-detection, JDK
    downloads and SDK downloads. A bound TOOLCHAIN_PATH_FLAG value may contain
    one to four unique absolute JDK paths, comma separated without quoting or
    surrounding whitespace. Each path still needs separate content attestation.
    Unknown options and properties are denied rather than heuristically parsed.
    The accepted XML subset has exact SHA256 entries and no trust exemptions,
    DTDs, entities, comments, processing instructions or signature key policy.
    A two-hash repository-byte alternative is allowed only by an explicit
    reviewed_hash_alternatives {(group, name, version, artifact): {sha1, sha2}}
    mapping, consumed exactly. This mapping's provenance remains caller-owned.
    """
    summary = _xml_summary(xml_bytes, expected_sha256, reviewed_hash_alternatives)
    command_digest = _arguments_digest(arguments, expected_path_arguments)
    return {
        'status': 'POLICY_PREFLIGHT_ONLY',
        **summary,
        'arguments_sha256': command_digest,
        'gradle_invoked': False,
        'source_and_tools_verified': False,
        'release_closure_verified': False,
        'build_allowed': False,
        'AAB_READY': False,
    }
