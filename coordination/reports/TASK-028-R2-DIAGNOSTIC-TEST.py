"""Offline synthetic security tests only. Prints fixed case IDs, never log input.

Run: python -B coordination/reports/TASK-028-R2-DIAGNOSTIC-TEST.py
No Gradle, source application, workflow driver, subprocess, network or new tool.
The Linux reader is modeled by memory callbacks, not implemented or OS-tested.
"""
import ast
import hashlib
import json
from pathlib import Path
import random
from unittest.mock import patch

BASE = Path(__file__).parent
prototype = BASE / 'TASK-028-R2-DIAGNOSTIC-PROTOTYPE.py'
source = prototype.read_text(encoding='utf-8')
tree = ast.parse(source)
assert {n.names[0].name for n in tree.body if isinstance(n, ast.Import)} == {'json', 're', 'unicodedata'}
assert not any(isinstance(n, ast.ImportFrom) for n in ast.walk(tree))
assert not any(isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id in
               {'open', 'exec', 'eval', 'print', 'compile', '__import__'} for n in ast.walk(tree))
policy = {}
exec(compile(source, '<review-only-diagnostic-policy>', 'exec'), policy)
summarize, encode, capture = (policy[n] for n in ('summarize', 'encode_summary', 'capture'))
results = []
max_output = 0
HEADER = 'FAILURE: Build failed with an exception.\n\n* What went wrong:\n'


def output(stdout=b'', stderr=b'', exit_code=1):
    global max_output
    raw = capture(lambda limit: (stdout, stderr), exit_code)
    assert type(raw) is bytes and len(raw) <= 8192 and raw.endswith(b'\n')
    value = json.loads(raw)
    assert policy['valid_summary'](value) and value['rootCause'] == 'UNCONFIRMED'
    max_output = max(max_output, len(raw))
    return raw, value


def case(name, check):
    # Failures expose only the fixed case ID, never assertion payloads or inputs.
    try:
        check()
    except BaseException:
        results.append({'case': name, 'result': 'FAIL'})
    else:
        results.append({'case': name, 'result': 'PASS'})


def classified(line, field, expected, stdout=False):
    log = (HEADER + line + '\n').encode()
    _, value = output(log if stdout else b'', b'' if stdout else log)
    assert value['status'] == 'DIAGNOSTIC_AVAILABLE'
    assert value[field] == expected


def rejected(raw, reason, stdout=False):
    _, value = output(raw if stdout else b'', b'' if stdout else raw)
    assert value['status'] == 'DIAGNOSTIC_UNAVAILABLE' and value['reason'] == reason


case('dependency_resolution', lambda: classified('> Could not resolve example.public:library:1.0.', 'causes', ['DEPENDENCY_RESOLUTION']))
case('dependency_not_found', lambda: classified('> Could not find example.public:library:1.0.', 'causes', ['DEPENDENCY_NOT_FOUND']))
case('exact_public_coordinate', lambda: classified('> Could not resolve com.android.tools.build:bundletool:1.18.1.', 'dependency', 'BUNDLETOOL_1_18_1'))
case('unreviewed_coordinate_withheld', lambda: classified('> Could not resolve example.public:library:1.0.', 'dependency', 'UNKNOWN'))
case('dsl_compilation', lambda: classified('> Script compilation errors:', 'causes', ['SCRIPT_COMPILATION']))
case('known_task', lambda: classified("Execution failed for task ':app:bundleDebug'.", 'task', 'APP_BUNDLE_DEBUG'))
case('unknown_task_withheld', lambda: classified("Execution failed for task ':privateCanary'.", 'task', 'UNKNOWN'))
case('plugin_resolution', lambda: classified("> Plugin [id: 'synthetic.plugin'] was not found.", 'causes', ['PLUGIN_RESOLUTION']))
case('network_timeout', lambda: classified('> Read timed out', 'causes', ['NETWORK_TIMEOUT']))
case('tls_failure', lambda: classified('> Remote host terminated the handshake', 'causes', ['TLS_FAILURE']))
case('known_exception_message_not_exported', lambda: classified('Caused by: org.gradle.api.GradleScriptException: synthetic detail', 'exception', 'GRADLE_SCRIPT_EXCEPTION'))
case('unknown_exception', lambda: rejected((HEADER + 'Caused by: private.CanaryError: value\n').encode(), 'NO_APPROVED_SIGNAL'))
for guard in sorted(policy['GUARDS']):
    case('guard_' + guard.removeprefix('TASK028_').lower(), lambda g=guard: classified('> ' + g, 'guard', g))
case('stdout_failure_block', lambda: classified('> Script compilation errors:', 'causes', ['SCRIPT_COMPILATION'], True))
case('no_failure_context', lambda: rejected(b'> Read timed out\n', 'NO_APPROVED_SIGNAL'))
case('context_ends_before_advice', lambda: rejected((HEADER + '* Try:\n> Read timed out\n').encode(), 'NO_APPROVED_SIGNAL'))
case('stream_context_not_joined', lambda: output(HEADER.encode(), b'> Read timed out\n')[1]['status'] == 'DIAGNOSTIC_UNAVAILABLE' or (_ for _ in ()).throw(AssertionError()))
case('empty_pair', lambda: rejected(b'', 'NO_APPROVED_SIGNAL'))
case('crlf_supported', lambda: classified('> Read timed out\r', 'causes', ['NETWORK_TIMEOUT']))

# All values below are newly generated synthetic canaries, never real secrets.
canary = 'SYNTHETIC_PRIVATE_CANARY_78B3'
hazards = {
    'pat': 'github_' + 'pat_' + 'X' * 40,
    'token': 'gh' + 'p_' + 'Y' * 40,
    'authorization': 'Authorization: Bearer ' + canary,
    'environment': 'PRIVATE_VALUE=' + canary,
    'url_userinfo': 'https://' + canary + ':test@example.invalid/repo',
    'url_query': 'https://example.invalid/repo?value=' + canary,
    'url_fragment': 'https://example.invalid/repo#' + canary,
    'url_encoded': 'https://example.invalid/%53%59%4e?value=' + canary,
    'unix_home': '/home/' + canary + '/keyfile',
    'windows_home': 'C:' + chr(92) + 'Users' + chr(92) + canary + chr(92) + 'file',
    'unc_path': chr(92) * 2 + canary + chr(92) + 'share',
    'email': canary + '@example.invalid',
    'pem': '-----BEGIN ' + 'PRIVATE KEY-----\n' + canary + '\n-----END PRIVATE KEY-----',
    'split_key': 'Authorization:\nBearer\n' + canary,
    'firebase': 'Firebase api_key: ' + canary,
    'json_dump': '{"password":"' + canary + '"}',
    'free_text': canary,
    'workflow_command': '::error::' + canary,
    'numeric_private_value': '123456789012345678901234567890',
    'unrecognized_encoded_value': 'U1lOVEhFVElDX1BSSVZBVEU=',
}


def no_leak(secret):
    safe = HEADER + '> Script compilation errors:\n'
    raw, value = output(stderr=(safe + secret + '\n').encode())
    assert value['causes'] == ['SCRIPT_COMPILATION']
    assert secret.encode() not in raw and canary.encode() not in raw
    # A risky line cannot be exported even when framed as a plausible error.
    raw, _ = output(stderr=(HEADER + '> Could not resolve ' + secret + '.\n').encode())
    assert secret.encode() not in raw and canary.encode() not in raw


for name, secret in hazards.items():
    case('non_disclosure_' + name, lambda s=secret: no_leak(s))
for name, bad in {
    'invalid_utf8': b'\xff', 'overlong_utf8': b'\xc0\xaf', 'surrogate_utf8': b'\xed\xa0\x80',
}.items():
    case(name, lambda b=bad: rejected(HEADER.encode() + b, 'ENCODING_REJECTED'))
for name, bad in {
    'ansi': '\x1b[31m', 'osc': '\x1b]8;;https://example.invalid\x07', 'nul': '\0',
    'bare_cr': '\r', 'bidi': '\u202e', 'zero_width': '\u200b', 'bom': '\ufeff', 'del': '\x7f',
}.items():
    case('control_' + name, lambda b=bad: rejected((HEADER + b + canary).encode(), 'CONTROL_REJECTED'))
case('input_over_limit', lambda: rejected(b'x' * (policy['MAX_STREAM_BYTES'] + 1), 'INPUT_LIMIT'))
case('line_over_limit', lambda: rejected(b'x' * (policy['MAX_LINE_CHARS'] + 1), 'LINE_LIMIT'))
case('lines_over_limit', lambda: rejected(b'\n' * policy['MAX_LINES'], 'LINE_LIMIT'))
case('non_bytes_input', lambda: rejected('synthetic', 'INPUT_REJECTED'))
def mixed_streams():
    _, value = output((HEADER + '> Read timed out\n').encode(), b'\xff')
    assert value['status'] == 'DIAGNOSTIC_UNAVAILABLE' and value['causes'] == []
    assert value['reason'] == 'ENCODING_REJECTED'


case('mixed_stream_invalidates_all', mixed_streams)


def bad_exit(value):
    calls = []
    raw = capture(lambda limit: calls.append(limit), value)
    assert not calls and json.loads(raw)['reason'] == 'NOT_NONZERO_EXIT'


for label, val in [('success', 0), ('boolean', True), ('text', '1'), ('huge', 99999)]:
    case('exit_' + label, lambda v=val: bad_exit(v))


def reader_refusal():
    def reader(limit):
        assert limit == 256 * 1024
        raise OSError(canary)
    raw = capture(reader, 1)
    assert json.loads(raw)['reason'] == 'READ_ERROR' and canary.encode() not in raw


# One contract test, not multiple claims of link/race protection. The real FD
# adapter and actual missing/link/FIFO/identity/stability/hash tests are pending.
case('reader_refusal_contract_only', reader_refusal)
case('reader_shape_rejected', lambda: json.loads(capture(lambda limit: [b'', b''], 1))['reason'] == 'INPUT_REJECTED' or (_ for _ in ()).throw(AssertionError()))


def broken_classifier():
    def broken(*args):
        raise RuntimeError(canary)
    with patch.dict(policy, {'_summarize': broken}):
        raw = capture(lambda limit: (b'', b''), 1)
    assert json.loads(raw)['reason'] == 'CLASSIFIER_ERROR' and canary.encode() not in raw


case('classifier_exception_no_repr', broken_classifier)
known = summarize(b'', (HEADER + '> Script compilation errors:\n').encode(), 1)


def bad_dto(mutate):
    obj = json.loads(json.dumps(known))
    mutate(obj)
    assert encode(obj) == policy['FALLBACK']


for name, mutate in {
    'extra_key': lambda d: d.update(raw=canary),
    'unknown_value': lambda d: d.update(exception=canary),
    'too_many_causes': lambda d: d.update(causes=['SCRIPT_COMPILATION'] * 5),
    'duplicate_causes': lambda d: d.update(causes=['SCRIPT_COMPILATION'] * 2),
    'invalid_cause_type': lambda d: d.update(causes=[{}]),
    'status_incoherent': lambda d: d.update(status='DIAGNOSTIC_UNAVAILABLE'),
    'root_cause_claim': lambda d: d.update(rootCause='CONFIRMED'),
    'oversize_field': lambda d: d.update(task=canary * 8192),
}.items():
    case('dto_' + name, lambda m=mutate: bad_dto(m))


def serializer_failure(mode):
    safe_json = json.dumps(known)
    if mode == 'raise':
        def fake(*args, **kwargs): raise RuntimeError(canary)
    elif mode == 'duplicate':
        fake = lambda *a, **k: '{"reason":"' + canary + '",' + safe_json[1:]
    elif mode == 'oversize':
        fake = lambda *a, **k: ' ' * 8193 + safe_json
    else:
        fake = lambda *a, **k: '{"raw":"' + canary + '"}'
    with patch.object(policy['json'], 'dumps', fake):
        raw = encode(known)
    assert raw == policy['FALLBACK'] and canary.encode() not in raw


for mode in ['raise', 'duplicate', 'oversize', 'injection']:
    case('serializer_' + mode, lambda m=mode: serializer_failure(m))


def secret_substitution_property():
    rng = random.Random(28)
    baseline = output(stderr=(HEADER + '> Script compilation errors:\nPRIVATE_VALUE=baseline\n').encode())[0]
    for _ in range(256):
        value = ''.join(rng.choice('abcdefghijklmnopqrstuvwxyz0123456789') for _ in range(64))
        raw = output(stderr=(HEADER + '> Script compilation errors:\nPRIVATE_VALUE=' + value + '\n').encode())[0]
        assert raw == baseline and value.encode() not in raw


case('secret_substitution_256_pairs', secret_substitution_property)


def failure_preserved():
    # Draft catch/annotate/rethrow contract with a fake run, never real Gradle.
    report = {'status': 'BUILD_STARTED', 'counts': {'gradleBundleDebugInvocations': 0}}
    original = RuntimeError('COMMAND_FAILED_GRADLE_BUNDLE_DEBUG')
    def fake_run():
        report['counts']['gradleBundleDebugInvocations'] += 1
        raise original
    try:
        try:
            fake_run()
        except RuntimeError:
            raw = capture(lambda limit: (_ for _ in ()).throw(OSError(canary)), 1)
            report['gradleDiagnostic'] = json.loads(raw)
            raise
    except RuntimeError as caught:
        assert caught is original
        report.update(status='BUILD_FAILED', stopCode='COMMAND_FAILED_GRADLE_BUNDLE_DEBUG')
    assert report['gradleDiagnostic']['status'] == 'DIAGNOSTIC_UNAVAILABLE'
    assert report['status'] == 'BUILD_FAILED' and report['stopCode'] == 'COMMAND_FAILED_GRADLE_BUNDLE_DEBUG'
    assert report['counts']['gradleBundleDebugInvocations'] == 1


case('modeled_failure_propagation_contract', failure_preserved)


def maximal_closed_dto():
    value = dict(known, task='APP_BUNDLE_DEBUG', exception='GRADLE_SCRIPT_EXCEPTION',
                 causes=sorted(policy['CAUSES'])[:4], guard='TASK028_EXISTING_CLASSPATH_UNAVAILABLE',
                 dependency='BUNDLETOOL_1_18_1')
    raw = encode(value)
    assert json.loads(raw) == value and len(raw) < 8192
    global max_output
    max_output = max(max_output, len(raw))


case('full_catalog_dto_bound', maximal_closed_dto)


def ambiguous_context():
    rejected((HEADER + '> Read timed out\n> Remote host terminated the handshake\n'
              '> Script compilation errors:\n> Could not find x:y:1.\n'
              '> Could not resolve x:y:1.\n').encode(), 'AMBIGUOUS_SIGNALS')


case('ambiguous_signal_set', ambiguous_context)


def hostile_object():
    class Hostile:
        def __str__(self): raise AssertionError('MUST_NOT_STRINGIFY')
        def __repr__(self): raise AssertionError('MUST_NOT_REPR')
    _, value = output(stderr=Hostile())
    assert value['reason'] == 'INPUT_REJECTED'
    assert encode(dict(known, exception=Hostile())) == policy['FALLBACK']


case('hostile_object_never_formatted', hostile_object)
summary = {'task': 'TASK-028', 'scope': 'OFFLINE_SYNTHETIC_DIAGNOSTIC_POLICY_ONLY',
           'prototypeSha256Lf': hashlib.sha256(source.replace('\r\n', '\n').encode()).hexdigest(),
           'passed': sum(r['result'] == 'PASS' for r in results),
           'failed': sum(r['result'] == 'FAIL' for r in results),
           'maxObservedOutputBytes': max_output, 'outputLimitBytes': 8192,
           'secretSubstitutionPairs': 256, 'linuxFdAdapterImplemented': False,
           'actualFilesystemBoundaryTests': 0, 'actualWorkflowIntegrationTests': 0, 'actualWorkflowExecutions': 0,
           'gradleBuilds': 0, 'dependencyDownloads': 0, 'results': results}
print(json.dumps(summary, indent=2))
raise SystemExit(1 if summary['failed'] else 0)
