"""Offline R2 reconstruction and regression; never executes the assembled driver.

Uses the preserved pinned R1 YAML and the literal patch in the reviewed report.
Creates new evidence with exclusive writes. Requires existing local PyYAML only.
"""
import ast
import contextlib
import difflib
import hashlib
import io
import json
from pathlib import Path
import re
import yaml


def sha(data):
    return hashlib.sha256(data).hexdigest()


def chunks(text):
    result, lengths = [], []
    workflow = yaml.safe_load(text)
    for step in workflow['jobs']['debug-aab']['steps']:
        if 'run' not in step:
            continue
        tree = ast.parse(step['run'])
        assert step['shell'] == 'python3 {0}' and len(step['run']) < 21000
        lengths.append(len(step['run']))
        for node in tree.body:
            if isinstance(node, ast.Assign) and any(isinstance(t, ast.Name) and t.id == 'chunk' for t in node.targets):
                result.append(ast.literal_eval(node.value).encode())
    assert len(result) == 3 and len(lengths) == 5
    ast.parse(b''.join(result))
    return result, lengths


folder = Path('artifacts/task-028-ci-r2')
assert not folder.exists(), 'R2_EVIDENCE_ALREADY_EXISTS_NO_OVERWRITE'
base = Path('artifacts/task-028-ci-rework-r1/task028-debug-aab.yml').read_bytes()
assert sha(base) == 'd950726b6c493b53d7564baa4913eaa8f08b116612f940d77bb43b3a7e6c2714'
report = Path('coordination/reports/TASK-028-CMAKE-DRAFT.md').read_text(encoding='utf-8')
patch = report.split('```diff\n', 1)[1].split('```', 1)[0]
assert sha(patch.encode()) == '97b3de080ae2ffa08dda0612e71adf1161254010333a5ec5e78d8e662700f503'
original, out, cursor = base.decode().splitlines(True), [], 0
lines = patch.splitlines(True)
i = 2
while i < len(lines):
    match = re.fullmatch(r'@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@\n', lines[i])
    assert match, lines[i]
    old_count = int(match[2] or 1)
    start = int(match[1]) if old_count == 0 else int(match[1]) - 1
    assert start >= cursor
    out.extend(original[cursor:start])
    i += 1
    removed, added = [], []
    while i < len(lines) and not lines[i].startswith('@@'):
        line = lines[i]
        assert line[0] in '-+'
        (removed if line[0] == '-' else added).append(line[1:])
        i += 1
    assert len(removed) == old_count and original[start:start + old_count] == removed
    assert len(added) == int(match[4] or 1)
    out.extend(added)
    cursor = start + old_count
out.extend(original[cursor:])
draft = ''.join(out)
assert sha(draft.encode()) == '46bda29d4b78f4ef20c783c3372ea27bec27de22cbae483b315fb833de85bd23'
assert Path('artifacts/task-028-cmake-draft/task028-debug-aab.yml').read_bytes() == draft.encode()
billing_raw = Path('coordination/reports/TASK-028-R2-PREFLIGHT.json').read_bytes()
billing = json.loads(billing_raw)
replacements = {
    'github.run_attempt == 1 && github.run_number == 1': 'github.run_attempt == 1 && github.run_number == 2',
    "os.environ.get('GITHUB_RUN_NUMBER') == '1'": "os.environ.get('GITHUB_RUN_NUMBER') == '2'",
    '622b2856174ac8aba400bd4df51dc0cb88c5c9ad4880ccfa09241e1d194daa60': sha(billing_raw),
    '2026-11-02T12:23:15Z': billing['checkedUtc'],
    'bbe6075cb5134ac173442c5f17fcd02e749ccae5': billing['reviewedBaseSha'],
}
candidate = draft
for old, new in replacements.items():
    assert candidate.count(old) == 1 and old != new
    candidate = candidate.replace(old, new)
old_chunks, _ = chunks(draft)
new_chunks, lengths = chunks(candidate)
hash_changes = {}
for count, occurrences in [(1, 1), (2, 1), (3, 3)]:
    old_hash, new_hash = sha(b''.join(old_chunks[:count])), sha(b''.join(new_chunks[:count]))
    assert candidate.count(old_hash) == occurrences and old_hash != new_hash
    candidate = candidate.replace(old_hash, new_hash)
    hash_changes[old_hash] = new_hash
# Reverse every approved R2 binding to prove no other modification beyond reviewed CMake draft.
reverse = candidate
for old, new in {**replacements, **hash_changes}.items():
    reverse = reverse.replace(new, old)
assert reverse == draft
new_chunks, lengths = chunks(candidate)
workflow = yaml.safe_load(candidate)
assert workflow[True] == {'workflow_dispatch': None}  # PyYAML YAML 1.1 'on'
assert workflow['permissions'] == {'contents': 'read'}
assert list(workflow['jobs']) == ['debug-aab']
job = workflow['jobs']['debug-aab']
assert job['runs-on'] == 'ubuntu-24.04' and job['timeout-minutes'] == 60
assert 'matrix' not in job and 'environment' not in job
assert 'github.run_attempt == 1 && github.run_number == 2' in job['if']
assert job['env']['TASK028_REVIEWED_BASE_SHA'] == 'f09490205aeaff90438b8f08040acb50096432f7'
assert job['env']['TASK028_BILLING_EVIDENCE_SHA256'] == sha(billing_raw)
uses = [s for s in job['steps'] if 'uses' in s]
assert len(uses) == 1 and uses[0]['uses'] == 'actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9'
assert uses[0]['with']['retention-days'] == 1
assert not re.search(r'\$\{\{\s*(?:secrets|vars)\.', candidate)
assert not re.search(r'(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|AKIA[0-9A-Z]{16}|-----BEGIN .*PRIVATE KEY-----|[A-Z]:\\Users\\)', candidate)
driver = b''.join(new_chunks)
tree = ast.parse(driver)
prepare = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'prepare')
checks = [n for n in ast.walk(prepare) if isinstance(n, ast.Compare) and 'GITHUB_RUN_NUMBER' in ast.unparse(n)]
assert len(checks) == 1
expression = compile(ast.Expression(body=checks[0]), '<run-number-gate>', 'eval')
from types import SimpleNamespace
for number, expected in [('1', False), ('2', True), ('3', False), ('02', False), ('', False)]:
    assert eval(expression, {'os': SimpleNamespace(environ={'GITHUB_RUN_NUMBER': number})}) is expected
manifest_raw = Path('artifacts/task-028-ci-implementation/TASK-028-CI-INPUTS.json').read_bytes()
assert sha(manifest_raw) == '4c694d2697d437e0e7b93a00d1cab0823578280824bdf4a6ed48749f3de4fceb'
folder.mkdir()
with (folder / 'reviewed-cmake.yml').open('xb') as target:
    target.write(draft.encode())
with (folder / 'task028-debug-aab.yml').open('xb') as target:
    target.write(candidate.encode())
delta = ''.join(difflib.unified_diff(base.decode().splitlines(True), candidate.splitlines(True),
    fromfile='a/.github/workflows/task028-debug-aab.yml', tofile='b/.github/workflows/task028-debug-aab.yml', n=3))
with (folder / 'r2.patch').open('x', encoding='utf-8', newline='\n') as target:
    target.write(delta)
# Execute unchanged 21 case definitions against the exact final R2 YAML: only input path/hash adapt.
test = Path('coordination/reports/TASK-028-CMAKE-REGRESSION.py').read_text(encoding='utf-8')
test = test.replace('artifacts/task-028-cmake-draft/task028-debug-aab.yml', str(folder / 'task028-debug-aab.yml').replace('\\', '/'))
test = test.replace('46bda29d4b78f4ef20c783c3372ea27bec27de22cbae483b315fb833de85bd23', sha(candidate.encode()))
stdout = io.StringIO()
with contextlib.redirect_stdout(stdout):
    exec(compile(test, '<exact-r2-21-case-regression>', 'exec'), {})
regression = json.loads(stdout.getvalue())
result = {
    'task': 'TASK-028', 'phase': 'R2_STATIC',
    'baseSha256': sha(base), 'reviewedCmakeSha256': sha(draft.encode()),
    'billingEvidenceSha256': sha(billing_raw), 'workflowSha256': sha(candidate.encode()),
    'workflowBytes': len(candidate.encode()),
    'workflowGitBlobSha1': hashlib.sha1(b'blob ' + str(len(candidate.encode())).encode() + b'\0' + candidate.encode()).hexdigest(),
    'driverSha256': sha(driver), 'driverBytes': len(driver),
    'prefixSha256': [sha(b''.join(new_chunks[:n])) for n in (1, 2)],
    'patchSha256': sha(delta.encode()), 'runStepLengths': lengths,
    'yamlAndFivePythonStepsAndDriverAst': 'PASS', 'allowedDiffOnly': 'PASS',
    'runNumberGateCases': 5, 'runNumberGateFailures': 0,
    'immutableInputs': 'PASS', 'credentialAndPersonalPathPatternScan': 'NO_MATCH',
    'regression': regression, 'nativeOrDriverExecutions': 0,
    'networkEgressEnforcement': 'NOT_IMPLEMENTED',
}
with Path('coordination/reports/TASK-028-R2-VALIDATION.json').open('x', encoding='utf-8', newline='\n') as target:
    target.write(json.dumps(result, indent=2) + '\n')
print(json.dumps(result, indent=2))
