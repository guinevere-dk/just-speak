"""Offline AST regression of the ignored draft; no driver/main/native execution.

Run from workspace: python coordination/reports/TASK-028-CMAKE-REGRESSION.py
Requires the existing local PyYAML parser. No installs or network calls.
"""
import ast
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
from types import SimpleNamespace
import yaml

DRAFT = Path('artifacts/task-028-cmake-draft/task028-debug-aab.yml')
raw = DRAFT.read_bytes()
assert hashlib.sha256(raw).hexdigest() == '46bda29d4b78f4ef20c783c3372ea27bec27de22cbae483b315fb833de85bd23'
workflow = yaml.safe_load(raw)
chunks = []
lengths = []
for step in workflow['jobs']['debug-aab']['steps']:
    if 'run' in step:
        tree = ast.parse(step['run'])
        lengths.append(len(step['run']))
        assert step['shell'] == 'python3 {0}' and len(step['run']) < 21000
        for node in tree.body:
            if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'chunk' for t in node.targets):
                chunks.append(ast.literal_eval(node.value))
driver = ast.parse(''.join(chunks))
functions = {n.name: n for n in driver.body if isinstance(n, ast.FunctionDef)}
build = functions['build']
start = next(i for i, n in enumerate(build.body) if isinstance(n, ast.For)
             and ast.unparse(n.target) == '(relative, version)')
end = next(i for i in range(start, len(build.body)) if isinstance(build.body[i], ast.Expr)
           and ast.unparse(build.body[i]) == "event('PUBLIC_TOOLS_VERIFIED')")
fragment = build.body[start:end]
# Execute the exact draft run helper, not an imitation of its exit-code check.
helper_code = compile(ast.Module(body=[functions['run']], type_ignores=[]), '<draft-run-helper>', 'exec')
guard_code = compile(ast.Module(body=fragment, type_ignores=[]), '<draft-cmake-guard>', 'exec')
EXPECTED = b'cmake version 3.22.1-g37088a8\n\nCMake suite maintained and supported by Kitware (kitware.com/cmake).\n'
evidence = json.loads(Path('coordination/reports/TASK-028-R1-CI-VERIFICATION.json').read_text())
observed = next(c for c in evidence['commands'] if c['label'] == 'cmake-version')
assert len(EXPECTED) == 100
assert hashlib.sha256(EXPECTED).hexdigest() == observed['stdoutSha256']
assert observed['exit'] == 0 and observed['stderrSha256'] == hashlib.sha256(b'').hexdigest()

class Stop(Exception):
    pass

def require(ok, code):
    if not ok:
        raise Stop(code)

def exercise(stdout=EXPECTED, stderr=b'', exit_code=0, revision='3.22.1', path_mode='normal',
             missing_metadata=False, preexisting_log=False):
    files, aliases, links = {}, {}, set()

    class MemoryPath(PurePosixPath):
        def exists(self): return str(self) in files
        def is_file(self): return self.exists()
        def is_symlink(self): return str(self) in links
        def resolve(self): return MemoryPath(aliases.get(str(self), str(self)))
        def read_bytes(self): return files[str(self)]
        def read_text(self): return self.read_bytes().decode()
        def stat(self): return SimpleNamespace(st_size=len(self.read_bytes()))
        def open(self, mode):
            assert mode == 'xb' and not self.exists()
            path = self
            class Sink(io.BytesIO):
                def close(self):
                    files[str(path)] = self.getvalue()
                    super().close()
            return Sink()

    sdk, root = MemoryPath('/fixture/sdk'), MemoryPath('/fixture/root')
    for relative, version in [('ndk/27.1.12297006', '27.1.12297006'), ('cmake/3.22.1', revision)]:
        files[str(sdk / relative / 'source.properties')] = ('Pkg.Revision = ' + version + '\n').encode()
        files[str(sdk / relative / 'package.xml')] = b'<synthetic-package/>'
    if missing_metadata:
        del files[str(sdk / 'cmake/3.22.1/package.xml')]
    cmake = sdk / 'cmake/3.22.1/bin/cmake'
    files[str(cmake)] = b'SYNTHETIC_NOT_EXECUTABLE'
    files[str(sdk / 'ndk/27.1.12297006/toolchains/llvm/prebuilt/linux-x86_64/bin/clang')] = b'SYNTHETIC'
    if path_mode == 'outside': aliases[str(cmake)] = '/outside/cmake'
    if path_mode == 'symlink': links.add(str(cmake))
    if path_mode == 'missing': del files[str(cmake)]
    if preexisting_log: files[str(root / 'logs/cmake-version.stdout')] = b'old'
    calls = []
    def popen(argv, **kwargs):
        assert argv == [str(cmake), '--version']
        calls.append(argv)
        kwargs['stdout'].write(stdout)
        kwargs['stderr'].write(stderr)
        return SimpleNamespace(returncode=exit_code, poll=lambda: exit_code)
    report = {'commands': [], 'sdkPackages': []}
    ns = dict(root=root, sdk=sdk, report=report, child_env={'SYNTHETIC': '1'},
              require=require, diskcheck=lambda: None, re=re, subprocess=SimpleNamespace(Popen=popen),
              time=SimpleNamespace(monotonic=lambda: 0),
              filehash=lambda p: hashlib.sha256(p.read_bytes()).hexdigest(),
              digest=lambda b: hashlib.sha256(b).hexdigest())
    exec(helper_code, ns)
    try:
        exec(guard_code, ns)
        return 'PASS', len(calls)
    except Stop as error:
        return str(error), len(calls)

cases = [('known_100_bytes', {}, 'PASS')]
for name, value in [
    ('patch', EXPECTED.replace(b'3.22.1-', b'3.22.2-')),
    ('prefix_trap', EXPECTED.replace(b'3.22.1-', b'3.22.10-')),
    ('minor', EXPECTED.replace(b'3.22.1-', b'3.23.1-')),
    ('other_suffix', EXPECTED.replace(b'g37088a8', b'g37088a9')),
    ('plain_version', EXPECTED.replace(b'-g37088a8', b'')),
    ('extra_output', EXPECTED + b'extra\n'),
    ('missing_final_lf', EXPECTED[:-1]),
    ('crlf', EXPECTED.replace(b'\n', b'\r\n')),
    ('corrupt_byte', EXPECTED.replace(b'Kitware', b'KitwarE')),
    ('invalid_utf8', b'\xff' + EXPECTED), ('empty', b'')]:
    cases.append((name, {'stdout': value}, 'CMAKE_RUNTIME_VERSION_DRIFT'))
cases += [
    ('stderr', {'stderr': b'warning\n'}, 'CMAKE_STDERR_UNEXPECTED'),
    ('exit1', {'exit_code': 1}, 'COMMAND_FAILED_CMAKE_VERSION'),
    ('metadata_patch', {'revision': '3.22.2'}, 'NDK_CMAKE_POSTINSTALL_MISMATCH'),
    ('metadata_prefix', {'revision': '3.22.10'}, 'NDK_CMAKE_POSTINSTALL_MISMATCH'),
    ('missing_metadata', {'missing_metadata': True}, 'SDK_PACKAGE_METADATA_MISSING'),
    ('outside_path', {'path_mode': 'outside'}, 'CMAKE_PATH_DRIFT'),
    ('symlink', {'path_mode': 'symlink'}, 'CMAKE_PATH_DRIFT'),
    ('missing_binary', {'path_mode': 'missing'}, 'CMAKE_BINARY_MISSING'),
    ('retry_log', {'preexisting_log': True}, 'COMMAND_RETRY_FORBIDDEN'),
]
results = []
for name, inputs, expected in cases:
    actual, calls = exercise(**inputs)
    assert actual == expected, (name, actual, expected)
    assert calls <= 1
    results.append({'case': name, 'expected': expected, 'actual': actual, 'mockCommandCalls': calls})
print(json.dumps({'task': 'TASK-028', 'scope': 'OFFLINE_DRAFT_ONLY', 'passed': len(results), 'failed': 0,
                  'positive': 1, 'negative': len(results)-1, 'stdoutBytes': len(EXPECTED),
                  'stdoutSha256': hashlib.sha256(EXPECTED).hexdigest(), 'runLengths': lengths,
                  'nativeProcesses': 0, 'ciDispatches': 0, 'results': results}, indent=2))
