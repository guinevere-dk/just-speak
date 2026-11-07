"""Closed public interface, separate from the historical HG04 five documents."""
import hashlib
import json
from scripts.hosted_graph05.bindings import PUBLIC_SCRIPTS
from .root_binding import bind_public_root
from .parser import observe_bound_failure

OUTPUT_PATH = 'hg06/first-failure-observation.json'
KEYS = frozenset(('schemaVersion', 'phase', 'failureCategory', 'publicScriptRef',
    'publicLine', 'recognizedPublicModule', 'evidenceLevel', 'ambiguous'))
PHASES = frozenset('UNKNOWN SETTINGS_EVALUATION PLUGIN_RESOLUTION SCRIPT_COMPILATION CONFIGURATION DEPENDENCY_RESOLUTION TASK_ENTRY'.split())
CATEGORIES = frozenset('UNKNOWN EVALUATION_FAILED PLUGIN_NOT_FOUND SCRIPT_COMPILE_FAILED DEPENDENCY_UNRESOLVED NODE_MODULE_NOT_FOUND PROBE_EXECUTION_FAILED'.split())
MODULES = frozenset(('expo', 'expo/package.json', 'react-native', 'react-native/package.json',
    'expo-modules-autolinking', 'expo-modules-autolinking/package.json',
    '@react-native/gradle-plugin', '@react-native/gradle-plugin/package.json'))


class OutputError(ValueError):
    def __init__(self):
        super().__init__('PUBLIC_OUTPUT_REJECTED')


def _require(ok):
    if not ok:
        raise OutputError()


def validate(value):
    """Independent eight-field validator; never quote invalid input."""
    try:
        _require(type(value) is dict and set(value) == KEYS)
        _require(type(value['schemaVersion']) is int and value['schemaVersion'] == 1)
        _require(type(value['ambiguous']) is bool)
        for k, choices in [('phase', PHASES), ('failureCategory', CATEGORIES),
                           ('evidenceLevel', {'UNKNOWN', 'OBSERVED_SYNTAX_UNTRUSTED'})]:
            _require(type(value[k]) is str and value[k] in choices)
        script, line, module = (value[k] for k in ('publicScriptRef', 'publicLine', 'recognizedPublicModule'))
        _require(script is None or type(script) is str and script in PUBLIC_SCRIPTS)
        _require(line is None or type(line) is int and script is not None and 1 <= line <= PUBLIC_SCRIPTS[script]['lines'])
        _require(module is None or type(module) is str and module in MODULES)
        if value['ambiguous'] or value['evidenceLevel'] == 'UNKNOWN':
            _require(value['phase'] == value['failureCategory'] == value['evidenceLevel'] == 'UNKNOWN')
            _require(script is None and line is None and module is None)
        else:
            _require(value['failureCategory'] != 'UNKNOWN')
    except Exception:
        raise OutputError() from None


def encode_candidate(value):
    validate(value)
    return (json.dumps(value, sort_keys=True, separators=(',', ':'), ensure_ascii=True)+'\n').encode('ascii')


def _unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise OutputError()
        result[key] = value
    return result


def revalidate(raw):
    try:
        if type(raw) is not bytes or not 0 < len(raw) <= 2048:
            raise OutputError()
        value = json.loads(raw, object_pairs_hook=_unique,
            parse_constant=lambda _: (_ for _ in ()).throw(OutputError()))
        validate(value)
        if encode_candidate(value) != raw:
            raise OutputError()
        return value
    except Exception:
        raise OutputError() from None


def candidate(raw, trusted_root, *, collector_finished, reader_closed,
              expected_input_sha256, output_path=OUTPUT_PATH, expected_output_sha256=None):
    """No file write/stdout; caller may publish returned bytes after revalidation.

    Status is control-only and never implies graph/task/build success. This is
    not an execution runner, a log reader, or a CI dispatch API.
    """
    try:
        if collector_finished is not True or reader_closed is not True:
            return 'PRIVATE_COLLECTION_INCOMPLETE', None
        if type(raw) is not bytes or not 0 < len(raw) <= 1024*1024:
            return 'PRIVATE_INPUT_REJECTED', None
        if hashlib.sha256(raw).hexdigest() != expected_input_sha256 or output_path != OUTPUT_PATH:
            return 'PUBLIC_BINDING_REJECTED', None
        binding = bind_public_root(trusted_root)
        value = observe_bound_failure(raw, binding)
        public = encode_candidate(value)
        revalidate(public)
        if expected_output_sha256 is not None and hashlib.sha256(public).hexdigest() != expected_output_sha256:
            return 'PUBLIC_BINDING_REJECTED', None
        return 'OBSERVATION_ONLY_NO_GRAPH', public
    except Exception:
        # Deliberately no logger/print/traceback or exception interpolation.
        return 'PUBLIC_OUTPUT_REJECTED', None
