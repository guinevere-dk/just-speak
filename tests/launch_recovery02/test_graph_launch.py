"""Synthetic plan/launch-gate tests. No Gradle, Job/native helper, or C:\\b writes."""
import copy
import hashlib
import json
import os
from pathlib import Path, PureWindowsPath
import subprocess
import unittest
from unittest.mock import patch

from scripts.launch_recovery02 import graph_launch as launch

TEST_PHYSICAL_IDS = frozenset((
    '11111111-1111-4111-8111-111111111111',
    '22222222-2222-4222-8222-222222222222',
))


def digest(value):
    return hashlib.sha256(value).hexdigest()


class FakeInputs:
    def __init__(self, files, fingerprints, directories):
        self.files = files
        self.fingerprints = fingerprints
        self.directories = directories
        self.ambient = set()

    def tree(self, root):
        return set(self.files), self.directories

    def read(self, path, max_bytes):
        data = self.files[launch._key(path)]
        if len(data) > max_bytes:
            raise AssertionError('fixture read bound')
        return data

    def digest(self, path, expected_bytes):
        return self.fingerprints[launch._key(path)]

    def exists(self, path):
        return launch._key(path) in self.ambient


def fixture():
    root = 'C:\\b\\synthetic-graph'
    join = lambda suffix: launch._join(root, suffix)
    xml = (b'<verification-metadata xmlns="https://schema.gradle.org/dependency-verification">'
           b'<configuration><verify-metadata>true</verify-metadata></configuration><components>'
           b'<component group="org.example" name="plugin" version="1.0">'
           b'<artifact name="plugin-1.0.jar"><sha256 value="' + b'a' * 64 +
           b'"/></artifact></component></components></verification-metadata>')
    values = {
        'source/android/gradle/verification-metadata.xml': xml,
        'control/playWindowsJob.cs': b'PINNED_JOB_FIXTURE',
        'control/probe.init.gradle': b'PINNED_PROBE_FIXTURE',
        'control/run-graph.ps1': b'FIXTURE_RUNNER',
        'control/original-internal-play-canary.gradle': b'ORIGINAL_CANARY',
        'control/original-transfer-workspace.gradle': b'ORIGINAL_TRANSFER',
        'source/android/app/internal-play-canary.gradle': b'PATCHED_CANARY',
        'source/android/app/transfer-workspace.gradle': b'PATCHED_TRANSFER',
        'tools/jdk21/bin/java.exe': b'PUBLIC_JAVA21',
        'tools/jdk17/bin/java.exe': b'PUBLIC_JAVA17',
        'tools/node/node.exe': b'PUBLIC_NODE',
        'tools/gradle-9.3.1/lib/gradle-gradle-cli-main-9.3.1.jar': b'PUBLIC_CLI',
        'tools/gradle-9.3.1/lib/agents/gradle-instrumentation-agent-9.3.1.jar': b'PUBLIC_AGENT',
        'tools/android-sdk/platforms/android-36/android.jar': b'PUBLIC_SDK',
    }
    files = {launch._key(join(name)): value for name, value in values.items()}
    hashes = {name: digest(value) for name, value in files.items()}
    for name, value in {
        'control/playWindowsJob.cs': launch.JOB_SHA256,
        'control/probe.init.gradle': launch.PROBE_SHA256,
        'control/original-internal-play-canary.gradle': launch.SOURCE_SHA256[launch.CANARY_PATH],
        'control/original-transfer-workspace.gradle': launch.SOURCE_SHA256[launch.TRANSFER_PATH],
    }.items():
        hashes[launch._key(join(name))] = value
    rows = [{'path': join(name), 'sha256': hashes[launch._key(join(name))], 'bytes': len(value)}
            for name, value in values.items()]
    manifest = {
        'schemaVersion': 1, 'approvalId': launch.APPROVAL_ID,
        'appSha': launch.APP_SHA, 'runnerSha': launch.RUNNER_SHA, 'root': root,
        'javaHome': join('tools/jdk21'), 'jdkHomes': [join('tools/jdk17'), join('tools/jdk21')],
        'nodeExe': join('tools/node/node.exe'), 'gradleHome': join('tools/gradle-9.3.1'),
        'androidSdk': join('tools/android-sdk'), 'windowsRoot': 'C:\\Windows',
        'policySha256': digest(xml), 'inputFiles': rows,
        'networkBaseline': {key: 100 for key in TEST_PHYSICAL_IDS},
        'priorHostRxBytes': 200, 'reviewedHashAlternatives': [],
    }
    directories = {launch._key(join(name)) for name in launch.MUTABLE_DIRS}
    directories.add(launch._key(root))
    return manifest, FakeInputs(files, hashes, directories)


class GraphLaunchPlanTests(unittest.TestCase):
    def prepare(self, manifest=None, inputs=None, expected=None, root=None):
        if manifest is None:
            manifest, inputs = fixture()
        raw = json.dumps(manifest).encode()
        def patched(name, data):
            return b'PATCHED_CANARY' if name == launch.CANARY_PATH else b'PATCHED_TRANSFER'
        with patch.object(launch, 'patch_guard', side_effect=patched) as guards, \
             patch('subprocess.Popen', side_effect=AssertionError('NO_CHILD_ALLOWED')):
            plan = launch.prepare_graph_plan(raw, expected_manifest_sha256=expected or digest(raw),
                approved_root=root or manifest['root'], inputs=inputs)
        self.assertEqual(guards.call_count, 2)
        return plan

    def test_valid_inert_plan_binds_direct_official_java_entry_and_clean_environment(self):
        plan = self.prepare()
        self.assertFalse(plan['gradleInvoked'])
        self.assertFalse(plan['AAB_READY'])
        self.assertEqual(plan['javaArguments'][:2], ['-Xmx64m', '-Xms64m'])
        self.assertIn('gradle-instrumentation-agent-9.3.1.jar', plan['javaArguments'][2])
        self.assertEqual(plan['javaArguments'][4], '-jar')
        self.assertTrue(plan['javaArguments'][5].endswith('gradle-gradle-cli-main-9.3.1.jar'))
        self.assertEqual(plan['gradleArguments'][-1], launch.PROBE_TASK)
        self.assertIn('--dependency-verification=strict', plan['gradleArguments'])
        self.assertFalse(any('write-verification' in arg for arg in plan['javaArguments']))
        for forbidden in ('NODE_PATH', 'NODE_OPTIONS', 'JAVA_TOOL_OPTIONS', 'JDK_JAVA_OPTIONS',
                          'GRADLE_OPTS', 'GITHUB_TOKEN', 'PLAY_UPLOAD_KEY'):
            self.assertNotIn(forbidden, plan['environment'])
        self.assertEqual(plan['maximumInvocations'], 1)
        self.assertEqual(plan['hostRxLimitBytes'], 8 * 1024**3)

    def test_manifest_digest_and_approved_root_fail_before_reads(self):
        manifest, inputs = fixture()
        with self.assertRaisesRegex(launch.GraphLaunchError, '^GRAPH_MANIFEST_DIGEST$'):
            self.prepare(manifest, inputs, expected='0' * 64)
        with self.assertRaisesRegex(launch.GraphLaunchError, '^GRAPH_APPROVED_ROOT$'):
            self.prepare(manifest, inputs, root='C:/b/another')

    def test_missing_guard_unlisted_compiled_output_and_input_tamper_rejected(self):
        manifest, inputs = fixture()
        manifest['inputFiles'] = [row for row in manifest['inputFiles']
            if not row['path'].endswith('original-transfer-workspace.gradle')]
        with self.assertRaisesRegex(launch.GraphLaunchError, '^GRAPH_REQUIRED_INPUT_MISSING$'):
            self.prepare(manifest, inputs)
        manifest, inputs = fixture()
        inputs.files[launch._key(launch._join(manifest['root'], 'source/old/compiled.class'))] = b'old'
        with self.assertRaisesRegex(launch.GraphLaunchError, '^GRAPH_UNLISTED_OR_MISSING_INPUT$'):
            self.prepare(manifest, inputs)
        manifest, inputs = fixture()
        inputs.fingerprints[launch._key(manifest['nodeExe'])] = '0' * 64
        with self.assertRaisesRegex(launch.GraphLaunchError, '^GRAPH_INPUT_DIGEST$'):
            self.prepare(manifest, inputs)

    def test_dual_guard_bytes_cannot_be_substituted_even_with_new_inventory_hash(self):
        manifest, inputs = fixture()
        path = launch._key(launch._join(manifest['root'], 'source/android/app/transfer-workspace.gradle'))
        inputs.files[path] = b'UNPATCHED_TRANSFER'
        with self.assertRaisesRegex(launch.GraphLaunchError, '^GRAPH_DUAL_GUARD_PATCH$'):
            self.prepare(manifest, inputs)

    def test_ambient_node_lookup_rejected_without_reading_contents(self):
        for fallback in ('C:/b/node_modules', 'C:/node_modules'):
            manifest, inputs = fixture()
            inputs.ambient.add(launch._key(fallback))
            with self.subTest(fallback=fallback), self.assertRaisesRegex(
                    launch.GraphLaunchError, '^GRAPH_AMBIENT_NODE_MODULES$'):
                self.prepare(manifest, inputs)

    def test_network_budget_unknown_adapter_and_prior_charge_must_match(self):
        for mutation in ('budget', 'adapter', 'charge', 'empty', 'uppercase', 'too_many'):
            manifest, inputs = fixture()
            if mutation == 'budget':
                manifest['networkBaseline'] = {key: 4 * 1024**3 for key in TEST_PHYSICAL_IDS}
                manifest['priorHostRxBytes'] = 8 * 1024**3
            elif mutation == 'adapter':
                manifest['networkBaseline']['unknown'] = 0
            elif mutation == 'empty':
                manifest['networkBaseline'] = {}
                manifest['priorHostRxBytes'] = 0
            elif mutation == 'uppercase':
                manifest['networkBaseline'] = {'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'.upper(): 200}
            elif mutation == 'too_many':
                manifest['networkBaseline'] = {
                    f'{number:08x}-1111-4111-8111-111111111111': 0 for number in range(17)}
                manifest['priorHostRxBytes'] = 0
            else:
                manifest['priorHostRxBytes'] = 0
            with self.subTest(mutation=mutation), self.assertRaisesRegex(
                    launch.GraphLaunchError, '^GRAPH_NETWORK_BASELINE$'):
                self.prepare(manifest, inputs)

    def test_shared_tool_root_private_inputs_and_prefilled_cache_rejected(self):
        manifest, inputs = fixture()
        manifest['javaHome'] = 'C:/Program Files/SharedJava'
        with self.assertRaisesRegex(launch.GraphLaunchError, '^GRAPH_TOOL_OUTSIDE_ROOT$'):
            self.prepare(manifest, inputs)
        for name, code in (('source/upload.p12', 'GRAPH_PROTECTED_INPUT_FORBIDDEN'),
                           ('gradle-home/caches/compiled.class', 'GRAPH_MUTABLE_INPUT_FORBIDDEN')):
            manifest, inputs = fixture()
            manifest['inputFiles'].append({'path': launch._join(manifest['root'], name),
                                            'sha256': 'a' * 64, 'bytes': 1})
            with self.subTest(name=name), self.assertRaisesRegex(launch.GraphLaunchError, '^' + code + '$'):
                self.prepare(manifest, inputs)


@unittest.skipUnless(os.name == 'nt', 'PowerShell AST/function test is Windows-specific')
class PowerShellFakeGateTests(unittest.TestCase):
    def test_actual_gate_function_calls_fake_child_once_and_preserves_failed_attempt(self):
        script_path = Path(__file__).resolve().parents[2] / 'scripts/launch_recovery02/run-graph.ps1'
        harness = r"""
$ErrorActionPreference='Stop'
$tokens=$null; $errors=$null
$ast=[Management.Automation.Language.Parser]::ParseFile($args[0],[ref]$tokens,[ref]$errors)
if ($errors.Count) { throw 'SCRIPT_SYNTAX_ERROR' }
$names=@('Start-GraphOnce','Get-GraphReceive')
foreach ($name in $names) {
  $definition=$ast.FindAll({param($node) $node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq $name},$false)
  if (@($definition).Count -ne 1) { throw 'FUNCTION_NOT_UNIQUE' }
  . ([scriptblock]::Create($definition[0].Extent.Text))
}
$script:markers=@{}
$script:calls=0
function Write-GraphNewJson($Path,$Value) {
  if ($script:markers.ContainsKey($Path)) { throw 'SIMULATED_CREATE_NEW_COLLISION' }
  $script:markers[$Path]=$Value
}
$fake={ $script:calls++; return [pscustomobject]@{ExitCode=0;ActiveProcessesAfterStop=0} }
$result=Start-GraphOnce 'synthetic-marker' @{invocation=1} $fake
if ($script:calls -ne 1 -or $result.ActiveProcessesAfterStop -ne 0) { throw 'FIRST_CALL_FAILED' }
$blocked=$false
try { [void](Start-GraphOnce 'synthetic-marker' @{invocation=1} $fake) } catch { $blocked=$true }
if (!$blocked -or $script:calls -ne 1) { throw 'REPLAY_NOT_BLOCKED' }
$failed={ $script:calls++; throw 'FAKE_START_FAILURE' }
try { [void](Start-GraphOnce 'failed-marker' @{invocation=1} $failed) } catch {}
if (!$script:markers.ContainsKey('failed-marker') -or $script:calls -ne 2) { throw 'FAILURE_MARKER_LOST' }
try { [void](Start-GraphOnce 'failed-marker' @{invocation=1} $fake) } catch {}
if ($script:calls -ne 2) { throw 'FAILED_ATTEMPT_RETRIED' }
$first='11111111-1111-4111-8111-111111111111'
$second='22222222-2222-4222-8222-222222222222'
$graphPhysicalIds=@($first,$second)
$baseline=[pscustomobject]@{$first=100L;$second=200L}
$received=Get-GraphReceive $baseline @{$first=125L;$second=210L} 300L
if ($received -ne 335) { throw 'COUNTER_ACCOUNTING' }
$reset=$false
try { [void](Get-GraphReceive $baseline @{$first=99L;$second=210L} 300L) } catch { $reset=$true }
if (!$reset) { throw 'COUNTER_RESET_NOT_BLOCKED' }
'FAKE_GATE_AND_COUNTERS_OK'
"""
        # The AST-selected functions never load the Job C# or execute the script body.
        import base64
        command = "& { " + harness + " } " + "'" + str(script_path).replace("'", "''") + "'"
        encoded = base64.b64encode(command.encode('utf-16le')).decode()
        powershell = Path(os.environ['SystemRoot']) / 'System32/WindowsPowerShell/v1.0/powershell.exe'
        result = subprocess.run([str(powershell), '-NoProfile', '-NonInteractive',
                                 '-EncodedCommand', encoded], capture_output=True, text=True, timeout=30)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn('FAKE_GATE_AND_COUNTERS_OK', result.stdout)


if __name__ == '__main__':
    unittest.main()
