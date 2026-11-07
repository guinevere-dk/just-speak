"""Synthetic full-driver evidence contracts; no network or child execution."""
import ast
import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts.hosted_graph04 import execute as driver, security
from scripts.hosted_graph02.timings import STAGES

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
XML = ('<verification-metadata><components><component group="org.example" name="plugin" version="1">'
       '<artifact name="plugin.jar"><sha256 value="' + 'a' * 64 + '"/></artifact>'
       '</component></components></verification-metadata>')


def graph(unresolved=False):
    value = dict(schemaVersion=1, status='GRAPH_ONLY_RESOLVED', runnerSha=driver.RUNNER_SHA,
        appSha=driver.APP_SHA, configuration='internalPlayReleaseRuntimeClasspath',
        requestedAttributes={'org.gradle.usage': 'java-runtime'}, componentCount=1,
        edgeCount=0, unresolvedCount=0, components=[{'kind': 'project', 'buildTreePath': ':app'}],
        edges=[], artifactResolutionRequested=False, publicClosurePass=False, AAB_READY=False)
    if unresolved:
        value.update(status='UNRESOLVED', edgeCount=1, unresolvedCount=1,
            edges=[{'from': value['components'][0], 'requested': {'kind': 'module', 'value': 'org.example:missing:1'},
                'constraint': False, 'status': 'unresolved', 'errorCode': 'DEPENDENCY_UNRESOLVED',
                'errorType': 'ModuleVersionNotFoundException'}])
    return value


@unittest.skipUnless(os.name == 'nt', 'Windows hosted orchestrator; subprocesses are mocked')
class DriverEvidenceIntegration(unittest.TestCase):
    def run_synthetic(self, root, outcome='success'):
        work, output, payload = root/'work', root/'public', root/'payload'
        old = json.loads((ROOT/'coordination/reports/RELEASE-004-HOSTED-GRAPH-02-EVIDENCE/source-integrity.json').read_bytes())
        names = [row['path'] for row in old['files']]
        self.assertEqual(len(names), 344)
        self.assertIn('src/features/home/resolveSpeakingEntry.ts', names)
        raw = b'// synthetic public input only\n'
        sha = hashlib.sha256(raw).hexdigest()
        payload.mkdir()
        (payload/'INPUTS.json').write_text(json.dumps({'files': [{'path': name, 'sha256': sha} for name in names]}))
        node, java, sdk = root/'node.exe', root/'jdk', root/'sdk'
        node.write_bytes(b'synthetic')
        (java/'bin').mkdir(parents=True)
        (java/'bin/java.exe').write_bytes(b'synthetic')
        npm = root/'node_modules/npm/bin/npm-cli.js'
        npm.parent.mkdir(parents=True)
        npm.write_bytes(b'synthetic')
        calls = []

        def prepare(_payload, _work):
            for folder in ('logs', 'gradle-home', 'source/android/gradle', 'output'):
                (work/folder).mkdir(parents=True, exist_ok=True)
            for name in names:
                p = work/'source'/name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(raw)
            return []

        def process(command, cwd, env, log, deadline):
            calls.append(log.stem)
            self.assertFalse(set(env) & {'GITHUB_TOKEN', 'ACTIONS_RUNTIME_TOKEN', 'GITHUB_RUN_ID', 'NODE_OPTIONS'})
            text = 'PRIVATE SYNTHETIC RAW LOG'
            if log.stem == 'node':
                text = 'v24.0.0' if outcome == 'tool_failure' else 'v22.14.0'
            elif log.stem == 'java':
                text = 'openjdk version "17.0.17"'
            elif log.stem == 'gradle':
                if outcome in ('success', 'unresolved', 'invalid_metadata'):
                    (work/'output/probe-task-entry.json').write_text(json.dumps({
                        'schemaVersion': 1, 'task': driver.PROBE_TASK, 'taskExecutionCount': 1}))
                    (work/'output/runtime-graph.json').write_text(json.dumps(graph(outcome == 'unresolved')))
                (work/'source/android/gradle/verification-metadata.xml').write_text(
                    '<PRIVATE' if outcome == 'invalid_metadata' else XML)
                artifact = work/'gradle-home/caches/modules-2/files-2.1/org.example/plugin/1'/('a'*40)/'plugin.jar'
                artifact.parent.mkdir(parents=True)
                artifact.write_bytes(b'synthetic artifact')
            log.write_text(text)
            failed = log.stem == 'gradle' and outcome in ('configuration_failure', 'timeout', 'unresolved')
            timeout = log.stem == 'gradle' and outcome == 'timeout'
            return {'exitCode': None if timeout else 1 if failed else 0,
                'capturedBytes': len(text), 'observedOutputBytes': len(text),
                'code': 'EXECUTION_DEADLINE' if timeout else 'PROCESS_FINISHED',
                'launched': True, 'primaryExitObserved': not timeout, 'cleanupAttempted': timeout,
                'cleanupErrors': ['PRIMARY_EXIT_UNCONFIRMED'] if timeout else [],
                'outputReaderClosed': not timeout, 'descendantContainmentProven': False,
                'processTiming': {'scope': 'POPEN_RETURN_TO_EXIT_OBSERVATION',
                    'clock': 'MONOTONIC_MS_FROM_INVOCATION_START',
                    'status': 'EXIT_NOT_OBSERVED' if timeout else 'EXIT_OBSERVED',
                    'startedMs': 0, 'endedMs': None if timeout else 1, 'elapsedMs': None if timeout else 1}}

        env = {'GITHUB_ACTIONS': 'true', 'RUNNER_ENVIRONMENT': 'github-hosted',
            'GITHUB_RUN_ATTEMPT': '1', 'GITHUB_RUN_NUMBER': '1', 'SystemRoot': 'C:/Windows',
            'RUNNER_OS': 'Windows', 'RUNNER_ARCH': 'X64', 'GITHUB_REPOSITORY': 'guinevere-dk/just-speak',
            'GITHUB_REF': 'refs/heads/p1-ai-quality-spike',
            'GITHUB_WORKFLOW_REF': 'guinevere-dk/just-speak/.github/workflows/release004-hosted-graph-04.yml@refs/heads/p1-ai-quality-spike'}
        with patch.dict(os.environ, env), patch.object(driver, 'prepare', side_effect=prepare), \
                patch.object(driver, 'validate_lock'), patch.object(driver, 'hosted_package_metadata', return_value={
                    'npmVersion': '10.9.2', 'sdkPackagesPresent': {'platform36': True, 'buildTools36': True, 'ndk27_1_12297006': False}}), \
                patch.object(driver, 'download_gradle', return_value=root/'gradle.bat') as download, \
                patch.object(driver, 'run_private', side_effect=process), \
                patch.object(driver.subprocess, 'Popen', side_effect=AssertionError('REAL_CHILD_FORBIDDEN')) as child, \
                patch.object(driver.urllib.request, 'build_opener', side_effect=AssertionError('REAL_NETWORK_FORBIDDEN')) as network:
            result = driver.prepare_download_and_run(payload, work, output, node, java, sdk)
        child.assert_not_called()
        network.assert_not_called()
        documents = {p.name: json.loads(p.read_bytes()) for p in output.iterdir()}
        for name, value in documents.items():
            security.validate_public_output(name, value)
        self.assertNotIn('PRIVATE', json.dumps(documents))
        self.assertNotIn(str(root), json.dumps(documents))
        audit = documents['source-integrity.json']
        self.assertEqual(len(audit['files']), 344)
        self.assertEqual({r['path'] for r in audit['files']}, set(names))
        self.assertTrue(documents['execution-receipt.json']['sourceIntegrity']['afterCollection']['matchesExpectedDiagnostic'])
        if hasattr(security, 'export_checked_evidence'):
            exported = security.export_checked_evidence(output, root/'published')
            self.assertEqual(exported['rejectedFiles'], [])
            self.assertEqual(set(exported['acceptedFiles']), set(documents))
        return result, documents, calls, download.call_count

    def test_success_publishes_all_five_sanitized_documents(self):
        with tempfile.TemporaryDirectory(dir=HERE) as tmp:
            result, docs, calls, downloads = self.run_synthetic(Path(tmp).resolve())
        self.assertEqual(result, 0)
        self.assertEqual(len(docs), 5)
        self.assertEqual(calls, ['node', 'java', 'npm', 'gradle'])
        self.assertEqual(downloads, 1)
        receipt = docs['execution-receipt.json']
        self.assertTrue(receipt['diagnosticSucceeded'])
        self.assertFalse(receipt['AAB_READY'])
        self.assertFalse(receipt['trusted'])
        self.assertEqual(receipt['taskExecutionCount'], 1)
        for stage in STAGES:
            self.assertEqual(receipt['stageTimings']['stages'][stage]['status'], 'COMPLETED')

    def test_failures_retain_safe_receipt_without_false_success(self):
        for outcome in ('configuration_failure', 'timeout', 'unresolved', 'invalid_metadata', 'tool_failure'):
            with self.subTest(outcome=outcome), tempfile.TemporaryDirectory(dir=HERE) as tmp:
                result, docs, calls, downloads = self.run_synthetic(Path(tmp).resolve(), outcome)
                receipt = docs['execution-receipt.json']
                self.assertEqual(result, 1)
                self.assertFalse(receipt['diagnosticSucceeded'])
                self.assertFalse(receipt['AAB_READY'])
                if outcome == 'tool_failure':
                    self.assertEqual(downloads, 0)
                    self.assertEqual(calls, ['node'])
                    self.assertEqual(receipt['gradleLaunchCount'], 0)
                if outcome == 'timeout':
                    self.assertEqual(receipt['cacheObservation']['errorCode'], 'CACHE_WRITER_STOP_UNCONFIRMED')
                    self.assertEqual(receipt['processes']['gradle']['cleanupErrors'], ['PRIMARY_EXIT_UNCONFIRMED'])
                if outcome == 'unresolved':
                    self.assertEqual(docs['runtime-graph.json']['unresolvedCount'], 1)
                    self.assertEqual(receipt['graphStatus'], 'PARTIAL_GRAPH_SANITIZED_INSPECTOR_REJECTED')
                if outcome == 'invalid_metadata':
                    self.assertEqual(receipt['collectionObservations']['phases']['METADATA_COLLECTION']['errorCode'], 'METADATA_XML_INVALID')


class FixedCodeCompatibility(unittest.TestCase):
    def test_every_emitted_cleanup_error_is_accepted(self):
        tree = ast.parse(Path(driver.__file__).read_text())
        codes = {n.args[0].value for n in ast.walk(tree) if isinstance(n, ast.Call)
            and isinstance(n.func, ast.Attribute) and n.func.attr == 'append'
            and isinstance(n.func.value, ast.Name) and n.func.value.id == 'cleanup_errors'
            and n.args and isinstance(n.args[0], ast.Constant)}
        self.assertIn('PRIMARY_EXIT_UNCONFIRMED', codes)
        for code in codes | driver.DRIVER_ERROR_CODES | driver.COLLECTION_CODES:
            with self.subTest(code=code):
                self.assertTrue(security.fixed_code(code))


if __name__ == '__main__':
    unittest.main()
