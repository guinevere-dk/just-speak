"""Synthetic private logs only; no subprocess, network, or external cache."""
import importlib
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from scripts.hosted_graph02 import error_observations as errors


class ErrorObservationContracts(unittest.TestCase):
    def observe(self, content, phase="GRADLE_FIRST_OBSERVATION", process=None):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            log = Path(tmp) / "private.log"
            log.write_bytes(content if isinstance(content, bytes) else content.encode())
            return errors.observe_failure(log, phase, process)

    def test_import_is_inert(self):
        with patch.object(Path, "open", side_effect=AssertionError("Unexpected read")), \
                patch.object(Path, "lstat", side_effect=AssertionError("Unexpected stat")):
            importlib.reload(errors)

    def test_schema_is_fixed(self):
        value = self.observe("", process={"code": "PROCESS_FINISHED", "exitCode": 0, "PRIVATE": "SECRET"})
        self.assertEqual(set(value), {"schemaVersion", "phase", "processStatus", "exitCode",
            "processResultValid", "logStatus", "observationStatus", "errorKinds", "moduleIds", "inferredSignals"})
        self.assertEqual(value["observationStatus"], "UNKNOWN")
        self.assertEqual(value["logStatus"], "EMPTY")
        self.assertNotIn("PRIVATE", json.dumps(value))

    def test_allowlisted_module_error_is_observed_without_causal_autolinking_claim(self):
        value = self.observe("Error: Cannot find module 'expo-modules-autolinking/package.json'\nRequire stack:\nC:\\private\\SECRET")
        self.assertEqual(value["errorKinds"], ["NODE_MODULE_NOT_FOUND"])
        self.assertEqual(value["moduleIds"], ["expo-modules-autolinking/package.json"])
        self.assertEqual(value["inferredSignals"], ["NODE_AUTOLINKING_FAILED"])
        self.assertNotIn("SECRET", json.dumps(value))

    def test_es_module_form_and_package_json_are_allowlisted(self):
        for name in sorted(errors.PUBLIC_MODULE_IDS):
            with self.subTest(name=name):
                value = self.observe(f"Error [ERR_MODULE_NOT_FOUND]: Cannot find package '{name}' imported from C:/PRIVATE/token")
                self.assertEqual(value["moduleIds"], [name])
                self.assertEqual(value["errorKinds"], ["NODE_MODULE_NOT_FOUND"])

    def test_arbitrary_names_paths_credentials_and_module_lookalikes_never_escape(self):
        for name in ("PRIVATE", "C:\\PRIVATE\\expo", "/PRIVATE/expo", "https://user:SECRET@host/expo",
                     "expo/SECRET", "expo-modules-autolinking-SECRET", "@PRIVATE/gradle-plugin",
                     "expo/package.json?token=SECRET", "EXPO", "expo\x00SECRET"):
            with self.subTest(name=name):
                value = self.observe(f"Error: Cannot find module '{name}'\nTOKEN=SECRET")
                self.assertEqual(value["moduleIds"], [])
                self.assertNotIn("PRIVATE", json.dumps(value))
                self.assertNotIn("SECRET", json.dumps(value))

    def test_public_module_mention_outside_error_does_not_attribute_module(self):
        value = self.observe("expo-modules-autolinking/package.json\nError: Cannot find module 'PRIVATE'")
        self.assertEqual(value["moduleIds"], [])

    def test_broad_regex_false_positives_stay_inferred(self):
        for content in ("autolinking succeeded; 0 errors", "expo-modules-autolinking exit code 0",
                        "Documentation: Cannot find module 'expo'", "The literal ERR_MODULE_NOT_FOUND is handled",
                        "Documentation: Error: Cannot find module 'expo'", "Not Error: Cannot find module 'expo'",
                        "\"Error: Cannot find module 'expo'\"", "No Error: Cannot find module 'expo'",
                        "No Java heap space issues", "Example UnknownPluginException", "Could not resolve an example"):
            with self.subTest(content=content):
                value = self.observe(content)
                self.assertEqual(value["errorKinds"], [])
                self.assertEqual(value["moduleIds"], [])
                self.assertEqual(value["observationStatus"], "UNKNOWN")
                self.assertTrue(value["inferredSignals"])

    def test_overlapping_errors_are_independent_and_deduplicated(self):
        value = self.observe(("Error: Cannot find module 'expo'\n"
            "Caused by: org.codehaus.groovy.control.MultipleCompilationErrorsException: startup failed:\n"
            "org.gradle.api.plugins.UnknownPluginException: PRIVATE\n"
            "java.lang.OutOfMemoryError: Java heap space PRIVATE\n") * 3)
        self.assertEqual(set(value["errorKinds"]), {"NODE_MODULE_NOT_FOUND", "GROOVY_COMPILATION_ERROR", "GRADLE_UNKNOWN_PLUGIN", "JAVA_OUT_OF_MEMORY"})
        self.assertEqual(value["moduleIds"], ["expo"])
        self.assertEqual(len(value["inferredSignals"]), 4)

    def test_anchored_sdk_error_kind(self):
        self.assertEqual(self.observe("> SDK location not found. C:/PRIVATE")["errorKinds"], ["ANDROID_SDK_LOCATION_MISSING"])

    def test_unknown_missing_not_provided_and_unreadable_are_explicit(self):
        self.assertEqual(self.observe("PRIVATE unknown failure")["observationStatus"], "UNKNOWN")
        self.assertEqual(errors.observe_failure(None, "GRADLE_FIRST_OBSERVATION", None)["logStatus"], "NOT_PROVIDED")
        with patch.object(Path, "lstat", side_effect=FileNotFoundError("PRIVATE")):
            self.assertEqual(errors.observe_failure(Path("synthetic.log"), None, None)["logStatus"], "MISSING")
        with patch.object(Path, "open", side_effect=PermissionError("SECRET")):
            result = errors.observe_failure(Path(__file__), None, None)
        self.assertEqual(result["logStatus"], "UNREADABLE")
        self.assertNotIn("SECRET", json.dumps(result))

    def test_nonregular_and_reparse_log_is_rejected_before_read(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            self.assertEqual(errors.observe_failure(Path(tmp), None, None)["logStatus"], "NONREGULAR")
        info = type("Info", (), {"st_mode": 0o100644, "st_file_attributes": 0x400})()
        with patch.object(Path, "lstat", return_value=info), patch.object(Path, "open") as read:
            result = errors.observe_failure(Path("synthetic.log"), None, None)
        self.assertEqual(result["logStatus"], "NONREGULAR")
        read.assert_not_called()

    def test_oversize_and_growing_log_are_bounded_and_not_classified(self):
        value = self.observe(b"Error: Cannot find module 'expo'\n" + b"x" * errors.MAX_LOG_BYTES)
        self.assertEqual(value["logStatus"], "SIZE_LIMIT")
        self.assertEqual(value["errorKinds"], [])
        stream = io.BytesIO(b"x" * (errors.MAX_LOG_BYTES + 2))
        with patch.object(Path, "open", return_value=stream):
            value = errors.observe_failure(Path(__file__), None, None)
        self.assertEqual(value["logStatus"], "SIZE_LIMIT")

    def test_exact_size_and_invalid_utf8_are_handled(self):
        value = self.observe(b"\xff" * errors.MAX_LOG_BYTES)
        self.assertEqual(value["logStatus"], "READ")
        self.assertEqual(value["observationStatus"], "UNKNOWN")

    def test_process_status_and_exit_are_validated_without_coercion(self):
        for result in ({"code": "PRIVATE", "exitCode": "SECRET"}, {"code": [], "exitCode": True},
                       {"code": "PROCESS_FINISHED", "exitCode": None}, {"code": "PROCESS_FINISHED", "exitCode": 2 ** 32},
                       {"code": "PROCESS_NOT_STARTED", "exitCode": 0}, "SECRET"):
            with self.subTest(result=result):
                value = self.observe("", phase="C:/PRIVATE", process=result)
                self.assertEqual(value["phase"], "UNKNOWN")
                self.assertEqual(value["processStatus"], "UNKNOWN")
                self.assertFalse(value["processResultValid"])
                self.assertNotIn("PRIVATE", json.dumps(value))
                self.assertNotIn("SECRET", json.dumps(value))
        for code in (-2 ** 31, -1, 0, 1, 2 ** 32 - 1):
            self.assertEqual(self.observe("", process={"code": "PROCESS_FINISHED", "exitCode": code})["exitCode"], code)

    def test_early_failure_timeout_not_entered_and_output_limit(self):
        for status, exit_code in (("PROCESS_START_FAILED", None), ("EXECUTION_DEADLINE", -1),
                                  ("PROCESS_NOT_STARTED", None), ("PROCESS_OUTPUT_LIMIT", -1)):
            value = errors.observe_failure(None, "INSTALL_LOCKED_PUBLIC_NPM", {"code": status, "exitCode": exit_code})
            self.assertEqual(value["processStatus"], status)
            self.assertEqual(value["exitCode"], exit_code)
            self.assertTrue(value["processResultValid"])
            self.assertEqual(value["observationStatus"], "UNKNOWN")

    def test_process_launch_failed_has_no_exit_or_inferred_cause(self):
        value = errors.observe_failure(None, "GRADLE_FIRST_OBSERVATION", {
            "code": "PROCESS_LAUNCH_FAILED", "exitCode": None, "launched": False,
            "processTiming": None, "privateException": "C:/PRIVATE/SECRET"})
        self.assertEqual(value["processStatus"], "PROCESS_LAUNCH_FAILED")
        self.assertTrue(value["processResultValid"])
        self.assertIsNone(value["exitCode"])
        self.assertEqual(value["inferredSignals"], [])
        self.assertEqual(value["errorKinds"], [])
        self.assertNotIn("SECRET", json.dumps(value))
        invalid = self.observe("", process={"code": "PROCESS_LAUNCH_FAILED", "exitCode": 1})
        self.assertFalse(invalid["processResultValid"])
        self.assertEqual(invalid["processStatus"], "UNKNOWN")

    def test_process_interruption_log_io_and_supervision_status_vectors(self):
        for status in ("PROCESS_INTERRUPTED", "PROCESS_LOG_IO_FAILED", "PROCESS_SUPERVISION_FAILED"):
            for exit_code in (None, -1, 0, 1):
                with self.subTest(status=status, exit_code=exit_code):
                    value = errors.observe_failure(None, "GRADLE_FIRST_OBSERVATION", {
                        "code": status, "exitCode": exit_code})
                    self.assertEqual(value["processStatus"], status)
                    self.assertEqual(value["exitCode"], exit_code)
                    self.assertTrue(value["processResultValid"])
                    self.assertEqual(value["errorKinds"], [])

    def test_legacy_wrapper_preserves_categories_and_unknown(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent) as tmp:
            log = Path(tmp) / "private.log"
            for content, expected in (("PRIVATE SDK location not found", "SDK_LOCATION_MISSING"),
                ("PRIVATE MultipleCompilationErrorsException", "GROOVY_SCRIPT_COMPILATION_FAILED"),
                ("PRIVATE org.gradle.api.plugins.UnknownPluginException", "GRADLE_PLUGIN_UNAVAILABLE"),
                ("PRIVATE Error: Cannot find module 'PRIVATE'", "NODE_AUTOLINKING_FAILED"),
                ("PRIVATE", "GRADLE_FAILURE_UNCLASSIFIED")):
                log.write_text(content)
                self.assertEqual(errors.classify_failure(log), [expected])


if __name__ == "__main__":
    unittest.main()
