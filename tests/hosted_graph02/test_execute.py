"""Synthetic contracts only: never downloads or starts Java/Gradle/npm."""
import hashlib
import io
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from scripts.hosted_graph02 import execute as driver


class ExecutionContracts(unittest.TestCase):
    def test_environment_does_not_inherit_credentials_or_injection(self):
        root = Path("C:/probe")
        with patch.dict(os.environ, {"GITHUB_TOKEN": "PRIVATE", "JAVA_TOOL_OPTIONS": "PRIVATE",
                                     "NODE_OPTIONS": "PRIVATE", "PLAY_PASSWORD": "PRIVATE"}):
            env = driver.child_environment(root, Path("C:/tools/node.exe"), Path("C:/jdk"), Path("C:/sdk"), "C:/Windows")
        self.assertNotIn("PRIVATE", json.dumps(env))
        self.assertNotIn("GITHUB_TOKEN", env)
        self.assertNotIn("JAVA_TOOL_OPTIONS", env)
        self.assertEqual(env["EXPO_NO_DOTENV"], "1")
        self.assertEqual(env["NPM_CONFIG_FETCH_RETRIES"], "0")
        self.assertEqual(env["HOME"], str(root / "home"))

    def test_gradle_argument_vector_is_one_exact_task(self):
        command = driver.gradle_command(Path("C:/gradle/bin/gradle.bat"), Path("C:/probe"), Path("C:/jdk"))
        self.assertEqual([x for x in command if x.startswith(":")], [driver.PROBE_TASK])
        self.assertEqual(command[-1], driver.PROBE_TASK)
        self.assertIn("-PveroryInternalPlayVersionCode=88", command)
        self.assertIn("-PreactNativeArchitectures=arm64-v8a", command)
        self.assertEqual(command.count("--write-verification-metadata"), 1)
        self.assertEqual(command[command.index("--write-verification-metadata") + 1], "sha256,pgp")
        self.assertNotIn("--version", command)
        self.assertNotIn("--dependency-verification=strict", command)
        self.assertIn("-Dorg.gradle.project.android.builder.sdkDownload=false", command)
        self.assertNotIn("-PveroryInternalPlayUnsignedPreview=true", command)
        for suffix in ("AccountCanary", "TransferWorkspace", "AccountVerificationClient", "AccountAiVerification", "AccountBilling"):
            self.assertIn("-PveroryInternalPlay" + suffix + "=true", command)

    def test_download_redirect_rejects_nonofficial_and_credentials(self):
        for url in ("http://services.gradle.org/a", "https://evil.invalid/a", "https://user@github.com/a", "https://github.com:444/a"):
            with self.subTest(url=url), self.assertRaises(driver.ExecutionError):
                driver.validate_download_url(url)
        driver.validate_download_url("https://release-assets.githubusercontent.com/public?signature=public")

    def test_relative_paths_reject_escape(self):
        for name in ("../x", "a/../b", "/x", "C:/x", "a\\x", "a//x"):
            with self.subTest(name=name), self.assertRaises(driver.ExecutionError):
                driver.relative(name)

    def test_only_new_public_cache_coordinates_are_collected(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            work = Path(tmp)
            artifact = work / "gradle-home/caches/modules-2/files-2.1/org.example/plugin/1.0" / ("a" * 40) / "plugin-1.0.jar"
            artifact.parent.mkdir(parents=True)
            artifact.write_bytes(b"synthetic")
            result = driver.observed_artifacts(work)
            self.assertFalse(result["trusted"])
            self.assertEqual(result["provenance"], "FIRST_OBSERVATION_UNVERIFIED")
            self.assertEqual(result["artifacts"][0]["sha256"], hashlib.sha256(b"synthetic").hexdigest())
            self.assertNotIn(tmp, json.dumps(result))
            artifact.rename(artifact.parent / "private=url.jar")
            with self.assertRaises(driver.ExecutionError):
                driver.observed_artifacts(work)

    def test_unsupported_graph_never_publishes_private_strings(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            root = Path(tmp)
            (root / "work/output").mkdir(parents=True)
            (root / "public").mkdir()
            (root / "work/output/runtime-graph.json").write_text(json.dumps({"secret": "PRIVATE", "componentCount": 2}))
            receipt = {}
            driver.collect(root / "work", root / "public", receipt)
            self.assertEqual(receipt["graphStatus"], "GRAPH_UNSUPPORTED_OR_UNRESOLVED")
            self.assertEqual(receipt["graphObservedCounts"], {"componentCount": 2})
            self.assertNotIn("PRIVATE", json.dumps(receipt))
            self.assertFalse((root / "public/runtime-graph.json").exists())

    def test_partial_graph_preserves_unresolved_edge_but_never_passes_inspector(self):
        graph = {"schemaVersion": 1, "status": "UNRESOLVED", "runnerSha": driver.RUNNER_SHA,
                 "appSha": driver.APP_SHA, "configuration": "internalPlayReleaseRuntimeClasspath",
                 "requestedAttributes": {"org.gradle.usage": "java-runtime"}, "componentCount": 1,
                 "edgeCount": 1, "unresolvedCount": 1, "components": [{"kind": "project", "buildTreePath": ":app"}],
                 "edges": [{"from": {"kind": "project", "buildTreePath": ":app"},
                            "requested": {"kind": "module", "value": "org.example:missing:1.0"}, "constraint": False,
                            "status": "unresolved", "errorCode": "DEPENDENCY_UNRESOLVED", "errorType": "ModuleVersionNotFoundException"}],
                 "artifactResolutionRequested": False, "publicClosurePass": False, "AAB_READY": False}
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            root = Path(tmp)
            (root / "work/output").mkdir(parents=True)
            (root / "public").mkdir()
            driver.public_json(root / "work/output/runtime-graph.json", graph)
            receipt = {}
            driver.collect(root / "work", root / "public", receipt)
            self.assertEqual(receipt["graphStatus"], "PARTIAL_GRAPH_SANITIZED_INSPECTOR_REJECTED")
            self.assertEqual(receipt["graphInspectionCode"], "GRAPH_UNRESOLVED")
            self.assertEqual(json.loads((root / "public/runtime-graph.json").read_bytes()), graph)
        graph["edges"][0]["errorType"] = "C:\\private\\key.json"
        with self.assertRaises(driver.GraphInspectionError):
            driver.sanitize_partial_graph(json.dumps(graph).encode())

    def test_metadata_exports_coordinates_hashes_without_origin_strings(self):
        xml = ('<verification-metadata xmlns="https://schema.gradle.org/dependency-verification"><components>'
               '<component group="org.example" name="plugin" version="1.0"><artifact name="plugin.jar">'
               '<sha256 value="' + 'a' * 64 + '" origin="PRIVATE"/>'
               '</artifact></component></components></verification-metadata>')
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            path = Path(tmp) / "metadata.xml"
            path.write_text(xml)
            result = driver.verification_observations(path)
        self.assertNotIn("PRIVATE", json.dumps(result))
        self.assertEqual(result["artifacts"][0]["observations"], [{"kind": "sha256", "value": "a" * 64}])
        self.assertFalse(result["trusted"])

    def test_external_variant_requires_graph_partial_status(self):
        component = {"kind": "project", "buildTreePath": ":app"}
        variant = {"owner": component, "name": "runtimeElements", "attributes": {}, "capabilities": []}
        graph = {"schemaVersion": 1, "status": "GRAPH_PARTIAL", "runnerSha": driver.RUNNER_SHA,
                 "appSha": driver.APP_SHA, "configuration": "internalPlayReleaseRuntimeClasspath",
                 "requestedAttributes": {"org.gradle.usage": "java-runtime"}, "componentCount": 1,
                 "edgeCount": 1, "unresolvedCount": 0, "components": [component],
                 "edges": [{"from": component, "requested": {"kind": "project", "value": ":app"}, "constraint": False,
                            "status": "resolved", "selected": component,
                            "variant": {**variant, "externalVariant": variant}}],
                 "artifactResolutionRequested": False, "publicClosurePass": False, "AAB_READY": False}
        self.assertEqual(driver.sanitize_partial_graph(json.dumps(graph).encode()), graph)
        graph["status"] = "GRAPH_ONLY_RESOLVED"
        with self.assertRaises(driver.ExecutionError):
            driver.sanitize_partial_graph(json.dumps(graph).encode())
        graph["status"] = "GRAPH_PARTIAL"
        del graph["edges"][0]["variant"]["externalVariant"]
        with self.assertRaises(driver.ExecutionError):
            driver.sanitize_partial_graph(json.dumps(graph).encode())

    def test_source_hash_snapshots_detect_original_file_mutation_only(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            root = Path(tmp)
            (root / "source").mkdir()
            path = root / "source/original.txt"
            path.write_bytes(b"original")
            audit = {"files": [{"path": "original.txt", "expectedDiagnosticSha256": driver.digest_file(path)}]}
            self.assertTrue(driver.snapshot_source(audit, root, "beforeGradle")["matchesExpectedDiagnostic"])
            (root / "source/generated.xml").write_text("generated")
            self.assertTrue(driver.snapshot_source(audit, root, "afterCollection")["matchesExpectedDiagnostic"])
            path.write_bytes(b"mutated")
            self.assertFalse(driver.snapshot_source(audit, root, "afterCollection")["matchesExpectedDiagnostic"])
            self.assertNotEqual(audit["files"][0]["beforeGradleSha256"], audit["files"][0]["afterCollectionSha256"])

    def test_measurements_are_local_logical_bytes_and_host_fields_are_allowlisted(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            root = Path(tmp)
            for folder in ("npm-cache", "gradle-home"):
                (root / folder).mkdir()
                (root / folder / "public.bin").write_bytes(b"abcd")
            (root / "gradle-9.3.1-bin.zip").write_bytes(b"zip")
            result = driver.measure_work(root)
        self.assertEqual(result["fileCount"], 3)
        self.assertEqual(result["logicalBytes"], 11)
        self.assertEqual(result["npmCacheBytes"], 4)
        self.assertEqual(result["gradleZipActualBytes"], 3)
        self.assertIsNone(result["networkBytes"])
        identity = driver.hosted_identity({"GITHUB_SHA": "a" * 40, "ImageVersion": "20261101.1",
                                           "GITHUB_TOKEN": "PRIVATE", "RUNNER_OS": "Windows", "RUNNER_ARCH": "X64",
                                           "GITHUB_RUN_ID": "PRIVATE"})
        self.assertNotIn("PRIVATE", json.dumps(identity))
        self.assertEqual(identity["RUNNER_ARCH"], "X64")

    def test_npm_metadata_version_and_sdk_presence_do_not_require_ndk(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            root = Path(tmp)
            package = root / "node_modules/npm/package.json"
            package.parent.mkdir(parents=True)
            package.write_text('{"name":"npm","version":"10.9.2"}')
            result = driver.hosted_package_metadata(root / "node.exe", root / "sdk")
        self.assertEqual(result["npmVersion"], "10.9.2")
        self.assertFalse(result["sdkPackagesPresent"]["platform36"])
        self.assertFalse(result["sdkPackagesPresent"]["ndk27_1_12297006"])
        self.assertFalse(result["sdkAutomaticDownloadEnabled"])

    def test_failure_classification_does_not_export_context(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            path = Path(tmp) / "private.log"
            path.write_text("PRIVATE path and token; SDK location not found in PRIVATE")
            self.assertEqual(driver.classify_failure(path), ["SDK_LOCATION_MISSING"])

    def test_groovy_plugin_and_node_classifications_use_only_fixed_codes(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            path = Path(tmp) / "private.log"
            for text, expected in (("PRIVATE MultipleCompilationErrorsException", "GROOVY_SCRIPT_COMPILATION_FAILED"),
                                   ("PRIVATE org.gradle.api.plugins.UnknownPluginException", "GRADLE_PLUGIN_UNAVAILABLE"),
                                   ("PRIVATE Error: Cannot find module 'PRIVATE'", "NODE_AUTOLINKING_FAILED")):
                with self.subTest(expected=expected):
                    path.write_text(text)
                    self.assertEqual(driver.classify_failure(path), [expected])

    def test_private_process_output_limit_kills_tree_and_keeps_log_bounded(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            root = Path(tmp)
            proc = Mock(pid=123, stdout=io.BytesIO(b"x" * (driver.MAX_OUTPUT + 100)), returncode=-1)
            proc.poll.return_value = None
            with patch.object(driver.subprocess, "Popen", return_value=proc), \
                    patch.object(driver.subprocess, "run") as kill:
                result = driver.run_private(["C:/tools/node.exe"], root, {"SystemRoot": "C:/Windows"},
                                            root / "private.log", driver.time.monotonic() + 10)
            self.assertEqual(result["code"], "PROCESS_OUTPUT_LIMIT")
            self.assertEqual((root / "private.log").stat().st_size, driver.MAX_OUTPUT)
            self.assertEqual(kill.call_args.args[0][-2:], ["/T", "/F"])
            self.assertEqual(kill.call_args.kwargs["stdout"], driver.subprocess.DEVNULL)

    def test_private_process_deadline_kills_tree_without_retry(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            root = Path(tmp)
            proc = Mock(pid=456, stdout=io.BytesIO(b""), returncode=-1)
            proc.poll.return_value = None
            with patch.object(driver.subprocess, "Popen", return_value=proc) as launch, \
                    patch.object(driver.subprocess, "run") as kill, \
                    patch.object(driver.time, "monotonic", side_effect=[0, 0, 2, 2]):
                result = driver.run_private(["C:/tools/node.exe"], root, {"SystemRoot": "C:/Windows"}, root / "private.log", 1)
            self.assertEqual(result["code"], "EXECUTION_DEADLINE")
            self.assertEqual(launch.call_count, 1)
            self.assertEqual(kill.call_count, 1)

    def _synthetic_run(self, root, *, gradle_exit=0, node_version="v22.14.0", attempt="1"):
        work, output = root / "work", root / "public"
        calls = []
        def prepare(payload, work):
            for name in ("logs", "gradle-home", "source/android", "output"):
                (work / name).mkdir(parents=True, exist_ok=True)
            return []
        def run(command, cwd, env, log, deadline):
            calls.append(command)
            if log.name == "node.log":
                log.write_text(node_version + "\n")
            elif log.name == "java.log":
                log.write_text('openjdk version "17.0.17" 2025-10-21\n')
            elif log.name == "gradle.log":
                if gradle_exit == 0:
                    driver.public_json(work / "output/probe-task-entry.json", {"schemaVersion": 1, "task": driver.PROBE_TASK, "taskExecutionCount": 1})
                    graph = {"schemaVersion": 1, "status": "GRAPH_ONLY_RESOLVED", "runnerSha": driver.RUNNER_SHA,
                             "appSha": driver.APP_SHA, "configuration": "internalPlayReleaseRuntimeClasspath",
                             "requestedAttributes": {"org.gradle.usage": "java-runtime"}, "componentCount": 1,
                             "edgeCount": 0, "unresolvedCount": 0, "components": [{"kind": "project", "buildTreePath": ":app"}],
                             "edges": [], "artifactResolutionRequested": False, "publicClosurePass": False, "AAB_READY": False}
                    driver.public_json(work / "output/runtime-graph.json", graph)
                log.write_text("PRIVATE RAW LOG")
            else:
                log.write_text("PRIVATE NPM LOG")
            return {"exitCode": gradle_exit if log.name == "gradle.log" else 0, "capturedBytes": 10,
                    "observedOutputBytes": 10, "code": "PROCESS_FINISHED"}
        with patch.dict(os.environ, {"GITHUB_ACTIONS": "true", "RUNNER_ENVIRONMENT": "github-hosted",
                                     "GITHUB_RUN_ATTEMPT": attempt, "SystemRoot": "C:/Windows"}), \
                patch.object(driver, "prepare", side_effect=prepare), \
                patch.object(driver, "source_audit", return_value={"files": []}), \
                patch.object(driver, "validate_lock"), \
                patch.object(driver, "hosted_package_metadata", return_value={"npmVersion": "10.9.2",
                    "sdkPackagesPresent": {"platform36": True, "buildTools36": True, "ndk27_1_12297006": False}}), \
                patch.object(driver, "regular", return_value=1), \
                patch.object(driver, "download_gradle", return_value=root / "gradle.bat") as download, \
                patch.object(driver, "run_private", side_effect=run):
            result = driver.prepare_download_and_run(root / "payload", work, output, root / "node.exe", root / "jdk", root / "sdk")
        receipt = json.loads((output / "execution-receipt.json").read_bytes())
        self.assertNotIn("PRIVATE", "".join(path.read_text() for path in output.iterdir()))
        return result, receipt, calls, download.call_count

    @unittest.skipUnless(os.name == "nt", "hosted Windows orchestration contract")
    def test_one_gradle_process_and_one_observed_task(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            code, receipt, calls, downloads = self._synthetic_run(Path(tmp))
        self.assertEqual(code, 0)
        self.assertEqual(receipt["gradleLaunchCount"], 1)
        self.assertEqual(receipt["taskExecutionCount"], 1)
        self.assertEqual(sum(driver.PROBE_TASK in cmd for cmd in calls), 1)
        self.assertEqual(downloads, 1)
        self.assertFalse(receipt["trusted"])
        self.assertFalse(receipt["AAB_READY"])

    @unittest.skipUnless(os.name == "nt", "hosted Windows orchestration contract")
    def test_configuration_failure_is_not_claimed_as_task_execution(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            code, receipt, calls, downloads = self._synthetic_run(Path(tmp), gradle_exit=1)
        self.assertEqual(code, 1)
        self.assertEqual(receipt["gradleLaunchCount"], 1)
        self.assertEqual(receipt["taskExecutionCount"], 0)
        self.assertEqual(receipt["graphStatus"], "NO_GRAPH_OBSERVED")
        self.assertEqual(sum(driver.PROBE_TASK in cmd for cmd in calls), 1)

    @unittest.skipUnless(os.name == "nt", "hosted Windows orchestration contract")
    def test_node_wrong_version_stops_before_download_or_gradle(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            code, receipt, calls, downloads = self._synthetic_run(Path(tmp), node_version="v24.0.0")
        self.assertEqual(receipt["code"], "HOSTED_TOOL_VERSION")
        self.assertEqual(receipt["gradleLaunchCount"], 0)
        self.assertEqual(downloads, 0)

    @unittest.skipUnless(os.name == "nt", "hosted Windows orchestration contract")
    def test_workflow_retry_stops_without_process(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            code, receipt, calls, downloads = self._synthetic_run(Path(tmp), attempt="2")
        self.assertEqual(receipt["code"], "HOSTED_FIRST_ATTEMPT_REQUIRED")
        self.assertEqual(calls, [])
        self.assertEqual(downloads, 0)


if __name__ == "__main__":
    unittest.main()
