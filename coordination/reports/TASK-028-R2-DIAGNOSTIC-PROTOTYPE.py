"""REVIEW ONLY: pure, offline diagnostic policy prototype; no workflow integration.

No filesystem, process, environment, network, or dependency access. A future Linux
FD adapter MUST validate a stable, bounded pair before invoking capture(). The
reader tests use memory stubs; they do not verify actual Linux FD/race behavior.
No arbitrary source substring, hash, length, path, URL, or exception is exported.
"""
import json
import re
import unicodedata

MAX_STREAM_BYTES = 256 * 1024
MAX_LINE_CHARS = 4096
MAX_LINES = 4096
MAX_OUTPUT_BYTES = 8 * 1024
SCHEMA = 'TASK028_GRADLE_DIAGNOSTIC_V1'
REASONS = frozenset({
    'CLASSIFIED_SIGNALS_ONLY', 'NO_APPROVED_SIGNAL', 'NOT_NONZERO_EXIT',
    'INPUT_REJECTED', 'INPUT_LIMIT', 'ENCODING_REJECTED', 'CONTROL_REJECTED',
    'LINE_LIMIT', 'READ_ERROR', 'CLASSIFIER_ERROR', 'OUTPUT_REJECTED',
    'AMBIGUOUS_SIGNALS', 'NOT_CAPTURED',
})
TASKS = frozenset({'UNKNOWN', 'APP_BUNDLE_DEBUG'})
EXCEPTIONS = {
    'org.gradle.api.GradleException': 'GRADLE_EXCEPTION',
    'org.gradle.api.GradleScriptException': 'GRADLE_SCRIPT_EXCEPTION',
    'org.gradle.api.plugins.UnknownPluginException': 'UNKNOWN_PLUGIN_EXCEPTION',
    'org.gradle.internal.resource.transport.http.HttpRequestException': 'HTTP_REQUEST_EXCEPTION',
}
GUARDS = frozenset({
    'TASK028_UNKNOWN_REPOSITORY', 'TASK028_LOCAL_REPOSITORY_REJECTED',
    'TASK028_REPOSITORY_REJECTED', 'TASK028_SINGLE_DEBUG_REQUEST_REQUIRED',
    'TASK028_TASK_GRAPH_REJECTED', 'TASK028_FLAGS_REJECTED',
    'TASK028_EXISTING_CLASSPATH_UNAVAILABLE', 'TASK028_BUNDLETOOL_VERSION_UNAVAILABLE',
    'TASK028_RUNTIME_ARTIFACT_REJECTED',
})
CAUSES = frozenset({
    'DEPENDENCY_RESOLUTION', 'DEPENDENCY_NOT_FOUND', 'SCRIPT_COMPILATION',
    'TASK_EXECUTION', 'PLUGIN_RESOLUTION', 'NETWORK_TIMEOUT', 'TLS_FAILURE',
    'GUARD_REJECTION',
})
EXCEPTION_VALUES = frozenset({'UNKNOWN', *EXCEPTIONS.values()})
DEPENDENCIES = frozenset({'UNKNOWN', 'BUNDLETOOL_1_18_1'})
KEYS = frozenset({'schema', 'status', 'rootCause', 'reason', 'task', 'exception',
                  'causes', 'guard', 'dependency'})
# Defense in depth: discard entire risky lines, never emit a redacted raw line.
# This is not a comprehensive secret detector; closed output vocabulary is primary.
RISKY_LINE = re.compile(
    r'(?:token|secret|password|credential|authorization|bearer|private[ _-]?key|'
    r'api[ _-]?key|firebase|BEGIN |END |github_pat_|gh[pousr]_|AKIA|'
    r'[A-Za-z_][A-Za-z0-9_]*\s*=|[/\\@?&#%])', re.IGNORECASE)


def unavailable(reason):
    if type(reason) is not str or reason not in REASONS or reason == 'CLASSIFIED_SIGNALS_ONLY':
        reason = 'OUTPUT_REJECTED'
    return {'schema': SCHEMA, 'status': 'DIAGNOSTIC_UNAVAILABLE',
            'rootCause': 'UNCONFIRMED', 'reason': reason, 'task': 'UNKNOWN',
            'exception': 'UNKNOWN', 'causes': [], 'guard': 'UNKNOWN', 'dependency': 'UNKNOWN'}


# Literal fallback: exception/serializer text cannot enter this byte string.
FALLBACK = (b'{"schema":"TASK028_GRADLE_DIAGNOSTIC_V1",'
            b'"status":"DIAGNOSTIC_UNAVAILABLE","rootCause":"UNCONFIRMED",'
            b'"reason":"OUTPUT_REJECTED","task":"UNKNOWN","exception":"UNKNOWN",'
            b'"causes":[],"guard":"UNKNOWN","dependency":"UNKNOWN"}\n')


def valid_summary(value):
    if type(value) is not dict or set(value) != KEYS:
        return False
    if any(type(value[k]) is not str for k in KEYS - {'causes'}):
        return False
    if value['schema'] != SCHEMA or value['rootCause'] != 'UNCONFIRMED':
        return False
    if value['status'] not in {'DIAGNOSTIC_AVAILABLE', 'DIAGNOSTIC_UNAVAILABLE'}:
        return False
    if value['reason'] not in REASONS or value['task'] not in TASKS:
        return False
    if value['exception'] not in EXCEPTION_VALUES or value['guard'] not in GUARDS | {'UNKNOWN'}:
        return False
    if value['dependency'] not in DEPENDENCIES:
        return False
    causes = value['causes']
    if type(causes) is not list or len(causes) > 4 or any(type(c) is not str or c not in CAUSES for c in causes):
        return False
    if causes != sorted(set(causes)):
        return False
    has_signal = bool(causes) or any(value[k] != 'UNKNOWN' for k in ('task', 'exception', 'guard', 'dependency'))
    if value['status'] == 'DIAGNOSTIC_AVAILABLE':
        return has_signal and value['reason'] == 'CLASSIFIED_SIGNALS_ONLY'
    return not has_signal and value['reason'] != 'CLASSIFIED_SIGNALS_ONLY'


def encode_summary(value):
    try:
        if not valid_summary(value):
            return FALLBACK
        # A second, closed-token renderer detects serializer corruption, duplicate
        # keys or extra bytes that a permissive JSON decoder might otherwise hide.
        canonical = '{' + ','.join('"' + key + '":' + (
            '[' + ','.join('"' + c + '"' for c in value[key]) + ']'
            if key == 'causes' else '"' + value[key] + '"') for key in sorted(KEYS)) + '}\n'
        data = (json.dumps(value, ensure_ascii=True, sort_keys=True, separators=(',', ':')) + '\n').encode('ascii')
        # Independently gate the entire serialized payload; no partial truncation.
        if len(data) > MAX_OUTPUT_BYTES or data != canonical.encode('ascii') or not valid_summary(json.loads(data)):
            return FALLBACK
        if json.loads(data) != value:
            return FALLBACK
        return data
    except BaseException:
        return FALLBACK


def _summarize(stdout, stderr, exit_code):
    if type(exit_code) is not int or not -255 <= exit_code <= 255 or exit_code == 0:
        return unavailable('NOT_NONZERO_EXIT')
    if type(stdout) is not bytes or type(stderr) is not bytes:
        return unavailable('INPUT_REJECTED')
    if max(len(stdout), len(stderr)) > MAX_STREAM_BYTES:
        return unavailable('INPUT_LIMIT')
    streams = []
    for raw in (stdout, stderr):
        try:
            text = raw.decode('utf-8', errors='strict')
        except UnicodeDecodeError:
            return unavailable('ENCODING_REJECTED')
        text = text.replace('\r\n', '\n')
        if any(unicodedata.category(c).startswith('C') and c not in '\n\t' for c in text):
            return unavailable('CONTROL_REJECTED')
        lines = text.split('\n')
        if len(lines) > MAX_LINES or any(len(line) > MAX_LINE_CHARS for line in lines):
            return unavailable('LINE_LIMIT')
        streams.append(lines)
    result = unavailable('NO_APPROVED_SIGNAL')
    tasks, exceptions, guards, dependencies, causes = set(), set(), set(), set(), set()
    for lines in streams:
        # Never concatenate fragments across stdout/stderr or unrelated blocks.
        active = False
        for raw_line in lines:
            line = raw_line.strip()
            if line in {'FAILURE: Build failed with an exception.', '* What went wrong:'}:
                active = True
                continue
            if line.startswith('* ') or line.startswith('BUILD FAILED') or line.startswith('> Task '):
                active = False
                continue
            if not active or not line or RISKY_LINE.search(line):
                continue
            # Capture values are never copied; only catalog constants are selected.
            if re.fullmatch(r"(?:> )?Execution failed for task '[^']{1,160}'\.", line):
                causes.add('TASK_EXECUTION')
                if line.removeprefix('> ') == "Execution failed for task ':app:bundleDebug'.":
                    tasks.add('APP_BUNDLE_DEBUG')
            if re.fullmatch(r'> Could not resolve [^\s]{1,160}\.', line):
                causes.add('DEPENDENCY_RESOLUTION')
            if re.fullmatch(r'> Could not find [^\s]{1,160}\.', line):
                causes.add('DEPENDENCY_NOT_FOUND')
            if line == '> Script compilation errors:':
                causes.add('SCRIPT_COMPILATION')
            if re.fullmatch(r"> Plugin \[id: '[^']{1,160}'\] was not found\.", line):
                causes.add('PLUGIN_RESOLUTION')
            if line in {'> Read timed out', '> Connect timed out'}:
                causes.add('NETWORK_TIMEOUT')
            if line == '> Remote host terminated the handshake':
                causes.add('TLS_FAILURE')
            for name, code in EXCEPTIONS.items():
                if re.fullmatch(r'(?:Caused by: )?' + re.escape(name) + r'(?::.{0,512})?', line):
                    exceptions.add(code)
            guard_line = line.removeprefix('> ')
            if guard_line in GUARDS:
                guards.add(guard_line)
                causes.add('GUARD_REJECTION')
            if line in {'> Could not resolve com.android.tools.build:bundletool:1.18.1.',
                        '> Could not find com.android.tools.build:bundletool:1.18.1.'}:
                dependencies.add('BUNDLETOOL_1_18_1')
    if len(causes) > 4 or any(len(s) > 1 for s in (tasks, exceptions, guards, dependencies)):
        return unavailable('AMBIGUOUS_SIGNALS')
    if not any((tasks, exceptions, guards, dependencies, causes)):
        return result
    result.update(status='DIAGNOSTIC_AVAILABLE', reason='CLASSIFIED_SIGNALS_ONLY',
                  task=next(iter(tasks), 'UNKNOWN'), exception=next(iter(exceptions), 'UNKNOWN'),
                  guard=next(iter(guards), 'UNKNOWN'), dependency=next(iter(dependencies), 'UNKNOWN'),
                  causes=sorted(causes))
    return result


def summarize(stdout, stderr, exit_code):
    try:
        value = _summarize(stdout, stderr, exit_code)
        return value if valid_summary(value) else unavailable('OUTPUT_REJECTED')
    except BaseException:
        return unavailable('CLASSIFIER_ERROR')


def capture(read_verified_pair, exit_code):
    """Memory-injected reader contract ONLY; does not implement Linux FD safety."""
    if type(exit_code) is not int or not -255 <= exit_code <= 255 or exit_code == 0:
        return encode_summary(unavailable('NOT_NONZERO_EXIT'))
    try:
        pair = read_verified_pair(MAX_STREAM_BYTES)
        if type(pair) is not tuple or len(pair) != 2:
            return encode_summary(unavailable('INPUT_REJECTED'))
    except BaseException:
        return encode_summary(unavailable('READ_ERROR'))
    return encode_summary(summarize(pair[0], pair[1], exit_code))
