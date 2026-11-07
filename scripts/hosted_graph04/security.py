"""Fail-closed public evidence boundary, independent of collector success.

Only the five explicit upload documents are accepted. Fixed object fields are
checked recursively; logical graph attributes remain validated by the graph
inspector. Recognizable credentials and host paths are rejected, not redacted.
This does not claim that arbitrary alphanumeric data can be proven nonsecret.
"""
import math
import json
import os
from pathlib import Path
import re
import stat

from scripts.hosted_graph02.cache_observations import CREDENTIAL_MARKER
from scripts.hosted_graph02.error_observations import (
    ERROR_KINDS, LEGACY_PATTERNS, LOG_STATUSES, PHASES, PROCESS_STATUSES, PUBLIC_MODULE_IDS)
from scripts.hosted_graph02.timings import STAGES


class PublicOutputError(ValueError):
    def __init__(self):
        super().__init__('PUBLIC_OUTPUT_REJECTED')


def require(ok):
    if not ok:
        raise PublicOutputError()


def choice(*values):
    return lambda value: type(value) in (str, bool, int) and any(
        type(value) is type(item) and value == item for item in values)


def nullable(spec):
    return lambda value: value is None or spec(value)


def matches(pattern):
    return lambda value: type(value) is str and re.fullmatch(pattern, value) is not None


COUNT = lambda value: type(value) is int and 0 <= value <= 2**53 - 1
BOOLEAN = lambda value: type(value) is bool
HASH = matches('[a-f0-9]{64}')
SHA1 = matches('[a-f0-9]{40}')
VERSION = matches(r'[0-9]+(?:\.[0-9]+){1,3}(?:\+[0-9]+)?')
COORD = matches(r'[A-Za-z0-9_][A-Za-z0-9_.+-]{0,255}')
TIMING_STATUS = choice('NOT_ENTERED', 'RUNNING', 'COMPLETED', 'FAILED', 'TIMED_OUT',
                       'INTERRUPTED', 'CLOCK_INVALID', 'NOT_STARTED', 'EXIT_OBSERVED', 'EXIT_NOT_OBSERVED')
CACHE_CODES = frozenset('CACHE_ARTIFACT_NAME CACHE_BYTE_LIMIT CACHE_COLLECTION_FAILED CACHE_COORDINATE '
    'CACHE_ENTRY_CHANGED CACHE_ENTRY_COUNT_LIMIT CACHE_ENTRY_INTERRUPTED CACHE_ENTRY_READ_FAILED '
    'CACHE_FILE_COUNT_LIMIT CACHE_HASH_DIRECTORY CACHE_HASH_FAILED CACHE_INVALID_LIMIT CACHE_LINK '
    'CACHE_PATH_DEPTH CACHE_PATH_TYPE CACHE_PUBLIC_TOKEN_REJECTED CACHE_READ_FAILED CACHE_ROOT_READ_FAILED '
    'CACHE_TIME_LIMIT CACHE_TRAVERSAL_FAILED CACHE_WORK_PATH CACHE_WRITER_STOP_UNCONFIRMED'.split())
EXTRA_CODES = frozenset('DRIVER_INTERRUPTED OPERATION_TIMEOUT EXECUTION_FAILED COLLECTION_INCOMPLETE '
    'COLLECTION_INTERRUPTED COLLECTION_REJECTED COLLECTION_PHASE_FAILED EVIDENCE_ALREADY_EXISTS '
    'METADATA_XML_INVALID EVIDENCE_JSON_INVALID EVIDENCE_IO_FAILED INTEGRITY_COLLECTION_REJECTED '
    'PARTIAL_GRAPH_SANITIZATION_REJECTED GRAPH_REJECTED PROCESS_TREE_CLEANUP_FAILED '
    'PROCESS_TREE_CLEANUP_TIMEOUT PROCESS_TREE_CLEANUP_ERROR PROCESS_KILL_FAILED '
    'PROCESS_WAIT_TIMEOUT PROCESS_WAIT_FAILED PROCESS_READER_SETUP_FAILED PRIMARY_EXIT_UNCONFIRMED '
    'PUBLIC_OUTPUT_REJECTED'.split())


def fixed_code(value):
    # Called after execute has imported; avoids a module initialization cycle.
    from scripts.hosted_graph04 import execute
    allowed = (execute.DRIVER_ERROR_CODES | execute.GRAPH_INSPECTION_CODES |
               execute.COLLECTION_CODES | CACHE_CODES | EXTRA_CODES | PROCESS_STATUSES)
    return type(value) is str and value in allowed


def check(value, spec, depth=0):
    require(depth <= 32)
    if callable(spec):
        require(spec(value))
    elif type(spec) is dict:
        require(type(value) is dict and not set(value) - set(spec))
        for key, item in value.items():
            check(item, spec[key], depth + 1)
    elif type(spec) is list:
        require(type(value) is list and len(value) <= 16384)
        for item in value:
            check(item, spec[0], depth + 1)
    else:
        raise PublicOutputError()


def scan(value, depth=0):
    require(depth <= 32)
    if type(value) is str:
        require(len(value) <= 1024 and value.isascii())
        require(not CREDENTIAL_MARKER.search(value))
        require(not re.search(r'(?i)https?://|file:|[A-Z]:[\\/]|\\\\|^/(?:Users|home)/|'
                              r'-----BEGIN .*PRIVATE KEY|AIza[0-9A-Za-z_-]{30,}|'
                              r'(?:password|secret|token|api[_-]?key)\s*=', value))
    elif type(value) is dict:
        require(len(value) <= 500)
        for key, item in value.items():
            require(type(key) is str)
            scan(key, depth + 1)
            scan(item, depth + 1)
    elif type(value) is list:
        require(len(value) <= 16384)
        for item in value:
            scan(item, depth + 1)
    elif type(value) in (int, float):
        require(math.isfinite(value) and abs(value) <= 2**53 - 1)
    else:
        require(value is None or type(value) is bool)


TIME = {'status': TIMING_STATUS, 'startedMs': nullable(COUNT), 'endedMs': nullable(COUNT),
        'elapsedMs': nullable(COUNT)}
PROCESS = {'exitCode': nullable(lambda v: type(v) is int and -(2**31) <= v <= 2**32-1),
    'capturedBytes': COUNT, 'observedOutputBytes': COUNT, 'code': fixed_code,
    'launched': BOOLEAN, 'primaryExitObserved': nullable(BOOLEAN), 'cleanupAttempted': BOOLEAN,
    'cleanupErrors': [fixed_code], 'outputReaderClosed': BOOLEAN, 'descendantContainmentProven': choice(False),
    'processTiming': {**TIME, 'scope': choice('POPEN_RETURN_TO_EXIT_OBSERVATION'),
                      'clock': choice('MONOTONIC_MS_FROM_INVOCATION_START')}}
ARTIFACT = {'group': COORD, 'module': COORD, 'version': COORD, 'name': COORD,
            'size': COUNT, 'sha256': HASH}
CACHE = {'schemaVersion': choice(1), 'provenance': choice('FIRST_OBSERVATION_UNVERIFIED'),
    'trusted': choice(False), 'artifacts': [ARTIFACT], 'totalBytes': nullable(COUNT),
    'AAB_READY': choice(False), 'publicClosurePass': choice(False),
    'status': choice('NOT_OBSERVED', 'COMPLETE', 'PARTIAL', 'REJECTED'),
    'cacheRootObserved': nullable(BOOLEAN), 'cacheInventoryComplete': nullable(BOOLEAN),
    'partialCollection': BOOLEAN, 'processedFileCount': COUNT, 'rejectedEntryCount': COUNT,
    'visitedEntryCount': COUNT, 'observedBytesRead': COUNT, 'errorCode': fixed_code,
    'errors': [{'errorCode': fixed_code, 'stage': choice('PATH_VALIDATION', 'LIMIT', 'PREFLIGHT',
        'HASH', 'READ', 'TRAVERSAL', 'COLLECTION'), 'count': COUNT}]}
SNAPSHOT = {'fileCount': COUNT, 'matchingFileCount': COUNT, 'matchesExpectedDiagnostic': BOOLEAN}
PHASE_ROW = {'status': choice('NOT_ENTERED', 'COMPLETE', 'PARTIAL', 'REJECTED', 'NOT_OBSERVED',
                            'INTERRUPTED', 'FAILED'), 'errorCode': nullable(fixed_code)}
ERROR = {'schemaVersion': choice(1), 'phase': choice(*PHASES, 'UNKNOWN'),
    'processStatus': choice(*PROCESS_STATUSES, 'NOT_OBSERVED', 'UNKNOWN'),
    'exitCode': PROCESS['exitCode'], 'processResultValid': BOOLEAN, 'logStatus': choice(*LOG_STATUSES),
    'observationStatus': choice('OBSERVED_ERROR_KINDS', 'UNKNOWN'), 'errorKinds': [choice(*ERROR_KINDS)],
    'moduleIds': [choice(*PUBLIC_MODULE_IDS)], 'inferredSignals': [choice(*(x[0] for x in LEGACY_PATTERNS))]}
RECEIPT = {'schemaVersion': choice(1), 'task': choice('RELEASE-004-HOSTED-GRAPH-04'),
    'appSha': choice('0e632c59d775e072936044d5dce247ae74fb8cc2'),
    'runnerSha': choice('b48b187cc959e177dea71d8363c3daacdee7bfad'),
    'provenance': choice('FIRST_OBSERVATION_UNVERIFIED'), 'trusted': choice(False),
    'gradleLaunchCount': choice(0, 1), 'gradleInvocationAttemptCount': choice(1),
    'taskExecutionCount': nullable(choice(0, 1)), 'AAB_READY': choice(False), 'publicClosurePass': choice(False),
    'productionDecision': choice('PRODUCTION_NO_GO'), 'processes': {k: PROCESS for k in ('node', 'java', 'npm', 'gradle')},
    'networkBytesMeasured': choice(False), 'egressFirewallEnforced': choice(False), 'hostedImageImmutable': choice(False),
    'phase': choice(*PHASES), 'processDeadlineSeconds': choice(1200), 'driverDeadlineSeconds': choice(1320),
    'stageTimings': {'schemaVersion': choice(1), 'clock': choice('MONOTONIC_RELATIVE_MS'),
        'scope': choice('SUPERVISED_STAGE_INTERVALS'), 'stages': {k: TIME for k in STAGES}},
    'observationRevision': choice('HOSTED_GRAPH_04'),
    'hostedIdentity': {'ImageOS': matches(r'[A-Za-z0-9_.-]{1,64}'), 'ImageVersion': matches(r'[0-9.]{1,64}'),
        'RUNNER_OS': choice('Windows'), 'RUNNER_ARCH': choice('X64'), 'GITHUB_RUN_ID': matches(r'[0-9]{1,24}'),
        'GITHUB_RUN_ATTEMPT': choice('1'), 'GITHUB_RUN_NUMBER': choice('1'), 'GITHUB_SHA': SHA1},
    'guardDeltas': [{'path': choice('android/app/internal-play-canary.gradle', 'android/app/transfer-workspace.gradle'),
        'beforeSha256': HASH, 'afterSha256': HASH}],
    'sourceIntegrity': {k: SNAPSHOT for k in ('beforeNpm', 'beforeGradle', 'afterCollection')},
    'nodeVersion': VERSION, 'javaVersion': VERSION, 'npmVersion': VERSION,
    'sdkPackagesPresent': {k: BOOLEAN for k in ('platform36', 'buildTools36', 'ndk27_1_12297006')},
    'sdkAutomaticDownloadEnabled': choice(False), 'ndkRequiredForGraphProven': choice(False),
    'gradleDistribution': {'version': choice('9.3.1'), 'size': choice(137037885),
        'sha256': choice('b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06')},
    'lockAfterNpmSha256': HASH, 'status': choice('GRADLE_FINISHED', 'GRADLE_FAILED', 'INTERRUPTED', 'STOPPED'),
    'code': fixed_code, 'collectionCode': fixed_code, 'integrityCollectionCode': fixed_code,
    'collectionObservations': {'schemaVersion': choice(1), 'phases': {k: PHASE_ROW for k in (
        'TASK_ENTRY_COLLECTION', 'GRAPH_COLLECTION', 'METADATA_COLLECTION', 'ERROR_CLASSIFICATION', 'CACHE_COLLECTION')}},
    'graphStatus': choice('NO_GRAPH_OBSERVED', 'GRAPH_OBSERVED_NOT_PUBLISHED', 'GRAPH_RECEIPT_STRUCTURALLY_VALID',
        'GRAPH_UNSUPPORTED_OR_UNRESOLVED', 'PARTIAL_GRAPH_SANITIZED_INSPECTOR_REJECTED'),
    'graphInspection': {'status': choice('GRAPH_RECEIPT_STRUCTURALLY_VALID'), 'sha256': HASH, 'componentCount': COUNT,
        'dependencyEdgeCount': COUNT, 'constraintEdgeCount': COUNT, 'executionProven': choice(False),
        'artifactClosureProven': choice(False), 'AAB_READY': choice(False)},
    'publishedGraphSha256': HASH, 'graphInspectionCode': fixed_code, 'partialGraphCode': fixed_code,
    'graphObservedCounts': {k: COUNT for k in ('componentCount', 'edgeCount', 'unresolvedCount')},
    'verificationMetadata': {'size': COUNT, 'sha256': HASH, 'trusted': choice(False),
        'provenance': choice('FIRST_OBSERVATION_UNVERIFIED')}, 'errorObservations': ERROR,
    'failureClassifications': [choice(*(x[0] for x in LEGACY_PATTERNS), 'GRADLE_FAILURE_UNCLASSIFIED')],
    'cacheObservation': {k: v for k, v in CACHE.items() if k != 'artifacts'},
    'workMeasurements': {**{k: COUNT for k in ('fileCount', 'logicalBytes', 'npmCacheBytes', 'gradleCacheBytes',
        'gradleHomeBytes', 'gradleZipActualBytes', 'linksSkipped')}, 'complete': BOOLEAN, 'networkBytes': lambda v: v is None},
    'elapsedSeconds': lambda v: type(v) in (int, float) and math.isfinite(v) and 0 <= v <= 1800,
    'timingValid': BOOLEAN, 'diagnosticSucceeded': BOOLEAN}


def public_source_path(value):
    from scripts.hosted_graph04.prepare import source_allowed
    try:
        source_allowed(value)
        return True
    except (ValueError, TypeError):
        return False


def validate_public_output(name, value):
    """Raise a fixed error before opening a public file; never echo input."""
    scan(value)
    require(type(value) is dict and type(value.get('schemaVersion')) is int and value['schemaVersion'] == 1)
    if name == 'runtime-graph.json':
        from scripts.hosted_graph04.execute import sanitize_partial_graph
        import json
        try:
            sanitize_partial_graph(json.dumps(value, allow_nan=False).encode('ascii'))
        except Exception:
            raise PublicOutputError() from None
    elif name == 'execution-receipt.json':
        check(value, RECEIPT)
        require(all(k in value for k in ('task', 'appSha', 'runnerSha', 'AAB_READY', 'productionDecision',
            'trusted', 'provenance', 'publicClosurePass', 'stageTimings', 'processes')))
    elif name == 'observed-artifacts.json':
        check(value, CACHE)
        require(all(k in value for k in ('artifacts', 'trusted', 'provenance', 'status', 'totalBytes')))
    elif name == 'verification-observations.json':
        check(value, {'schemaVersion': choice(1), 'provenance': choice('FIRST_OBSERVATION_UNVERIFIED'),
            'trusted': choice(False), 'actualRepositoryOriginProven': choice(False),
            'artifacts': [{k: ARTIFACT[k] for k in ('group', 'module', 'version', 'name')} | {
                'observations': [{'kind': choice('sha256', 'sha512', 'sha1', 'md5', 'pgp-key-id-observed'),
                                  'value': matches('[a-f0-9]{16,128}') }]}]})
        require(all(k in value for k in ('artifacts', 'trusted', 'provenance', 'actualRepositoryOriginProven')))
    elif name == 'source-integrity.json':
        check(value, {'schemaVersion': choice(1), 'scope': choice('MANIFEST_ORIGINAL_FILES_ONLY'),
            'generatedFilesExcluded': choice(True), 'files': [{'path': public_source_path,
                'inputSha256': HASH, 'expectedDiagnosticSha256': HASH, 'beforeNpmSha256': nullable(HASH),
                'beforeGradleSha256': nullable(HASH), 'afterCollectionSha256': nullable(HASH)}]})
        require(all(k in value for k in ('scope', 'generatedFilesExcluded', 'files')))
    else:
        raise PublicOutputError()


PUBLIC_FILES = {'execution-receipt.json': 1024 * 1024,
                'observed-artifacts.json': 16 * 1024 * 1024,
                'verification-observations.json': 16 * 1024 * 1024,
                'source-integrity.json': 1024 * 1024,
                'runtime-graph.json': 16 * 1024 * 1024}


def _checked_path(path, *, directory=False):
    require(path.is_absolute() and '..' not in path.parts)
    for current in (*reversed(path.parents), path):
        info = current.lstat()
        require(not stat.S_ISLNK(info.st_mode) and not getattr(info, 'st_file_attributes', 0) & 0x400)
        require(stat.S_ISDIR(info.st_mode) if current != path or directory else
                stat.S_ISREG(info.st_mode) and info.st_nlink == 1)
    return info


def _identity(info):
    return info.st_dev, info.st_ino, info.st_size, info.st_mtime_ns


def _unique(pairs):
    value = {}
    for key, item in pairs:
        require(key not in value)
        value[key] = item
    return value


def export_checked_evidence(source, destination):
    """Revalidate after the driver; copy only canonical safe JSON to a fresh dir.

    Never upload the driver's public directory directly: a plugin could have
    precreated an explicit upload filename before the collector's create-new
    write. Invalid originals stay untouched. This checks stable file identities,
    but does not claim containment of detached hostile descendants or eliminate
    concurrent directory-replacement races without OS sandbox enforcement.
    """
    source, destination = Path(source), Path(destination)
    require(source != destination and not destination.exists())
    _checked_path(destination.parent, directory=True)
    result = {'schemaVersion': 1, 'status': 'COMPLETE', 'acceptedFiles': [],
              'rejectedFiles': [], 'missingFiles': []}
    checked = {}
    try:
        _checked_path(source, directory=True)
    except FileNotFoundError:
        result.update(status='NOT_OBSERVED', missingFiles=list(PUBLIC_FILES))
        return result
    for name, limit in PUBLIC_FILES.items():
        path = source / name
        try:
            before = _checked_path(path)
            require(before.st_size <= limit)
            flags = os.O_RDONLY | getattr(os, 'O_BINARY', 0) | getattr(os, 'O_NOFOLLOW', 0)
            with os.fdopen(os.open(path, flags), 'rb') as stream:
                opened = os.fstat(stream.fileno())
                require(_identity(opened) == _identity(before) and opened.st_nlink == 1)
                raw = stream.read(limit + 1)
                require(len(raw) == before.st_size and len(raw) <= limit)
                require(_identity(os.fstat(stream.fileno())) == _identity(before))
            require(_identity(_checked_path(path)) == _identity(before))
            value = json.loads(raw, object_pairs_hook=_unique,
                parse_constant=lambda _: (_ for _ in ()).throw(PublicOutputError()))
            validate_public_output(name, value)
            checked[name] = (json.dumps(value, ensure_ascii=True, allow_nan=False,
                            sort_keys=True, indent=2) + '\n').encode('ascii')
            require(len(checked[name]) <= limit)
        except FileNotFoundError:
            result['missingFiles'].append(name)
        except (ValueError, OSError, TypeError, KeyError, RecursionError):
            checked.pop(name, None)
            result['rejectedFiles'].append(name)
    # Validate every candidate first; no raw bytes are ever staged for upload.
    _checked_path(destination.parent, directory=True)
    destination.mkdir(exist_ok=False)
    for name, raw in checked.items():
        _checked_path(destination, directory=True)
        with (destination / name).open('xb') as stream:
            stream.write(raw)
        result['acceptedFiles'].append(name)
    if result['rejectedFiles']:
        result['status'] = 'PARTIAL' if checked else 'REJECTED'
    elif result['missingFiles']:
        result['status'] = 'PARTIAL' if checked else 'NOT_OBSERVED'
    return result
