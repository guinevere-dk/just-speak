"""Source assertions and Python models only; no Gradle/Groovy or CI execution."""
import copy
import hashlib
import json
from pathlib import Path
import re
import unittest

from scripts.aab88_public.graph import (
    APP_SHA, RUNNER_SHA, GraphInspectionError, token, validate_graph_receipt,
)

ROOT = Path(__file__).resolve().parents[2]
SOURCE = (ROOT / "scripts/hosted_graph02/probe.init.gradle").read_text(encoding="utf-8")
TASK = ":app:veroryPublicClosureProbe"


def task_scope_model(requested, flag, tasks):
    return requested == [TASK] and flag == "true" and all(
        root != "application" or path == TASK for root, path in tasks)


def graph_model(*, unresolved=False, external=False):
    """Synthetic schema sample, never real resolution/execution evidence."""
    root = {"kind": "project", "buildTreePath": ":app"}
    lib = {"kind": "module", "group": "example", "module": "library", "version": "1"}
    variant = {"owner": lib, "name": "runtime", "attributes": {"org.gradle.usage": "java-runtime"}, "capabilities": []}
    if external:
        variant["externalVariant"] = copy.deepcopy(variant)
    edge = {"from": root, "requested": {"kind": "module", "value": "example:library:1"},
            "constraint": False, "status": "resolved", "selected": lib, "variant": variant}
    edges = [edge, {**copy.deepcopy(edge), "constraint": True}]
    if unresolved:
        edges.append({"from": root, "requested": {"kind": "module", "value": "example:missing:1"},
                      "constraint": False, "status": "unresolved", "errorCode": "DEPENDENCY_UNRESOLVED",
                      "errorType": "ModuleVersionNotFoundException"})
    return {"schemaVersion": 1, "status": "UNRESOLVED" if unresolved else "GRAPH_PARTIAL" if external else "GRAPH_ONLY_RESOLVED",
            "runnerSha": RUNNER_SHA, "appSha": APP_SHA,
            "configuration": "internalPlayReleaseRuntimeClasspath",
            "requestedAttributes": {"org.gradle.usage": "java-runtime"},
            "componentCount": 2, "edgeCount": len(edges), "unresolvedCount": int(unresolved),
            "components": [root, lib], "edges": edges,
            "artifactResolutionRequested": False, "publicClosurePass": False, "AAB_READY": False}


def validate(graph):
    raw = json.dumps(graph).encode()
    return validate_graph_receipt(raw, expected_sha256=hashlib.sha256(raw).hexdigest())


class ProbeSourceTests(unittest.TestCase):
    def test_frozen_binding_and_exact_configuration(self):
        for expected in (APP_SHA, RUNNER_SHA, TASK, "internalPlayReleaseRuntimeClasspath"):
            self.assertIn(expected, SOURCE)
        self.assertIn("project.rootProject.projectDir.canonicalFile != expectedAndroid", SOURCE)
        self.assertIn("gradle.startParameter.taskNames != [expectedTask]", SOURCE)
        self.assertIn("project.findProperty('veroryPublicClosureProbe') != 'true'", SOURCE)

    def test_real_resolution_api_and_no_artifact_request_or_producer_inputs(self):
        for expected in ("configuration.incoming.resolutionResult", "resolution.allComponents",
                         "resolution.allDependencies", "edge.constraint", "edge.resolvedVariant",
                         "resolution.requestedAttributes", "UnresolvedDependencyResult"):
            self.assertIn(expected, SOURCE)
        executable = re.sub(r"(?m)^import .*\n", "", SOURCE)
        for prohibited in (".getFiles(", ".getArtifacts(", ".files", ".artifacts", ".artifactView",
                           "resolvedConfiguration", "dependsOn", "inputs.files", "finalizedBy",
                           "ProcessBuilder", ".execute(", "println", "printStackTrace", "failure.toString"):
            self.assertNotIn(prohibited, executable)

    def test_entry_marker_is_first_action_and_create_new(self):
        body = SOURCE.split("doLast {", 1)[1]
        first_action = re.sub(r"//[^\n]*", "", body).lstrip()
        self.assertRegex(first_action, r"^try\s*\{\s*writeNewJson\('probe-task-entry.json'")
        self.assertIn("[schemaVersion:1, task:expectedTask, taskExecutionCount:1]", body)
        self.assertLess(body.index("'probe-task-entry.json'"), body.index("configuration.incoming.resolutionResult"))
        self.assertIn("StandardOpenOption.CREATE_NEW", SOURCE)
        self.assertNotIn("StandardOpenOption.TRUNCATE_EXISTING", SOURCE)

    def test_main_build_guard_applies_to_every_project(self):
        self.assertIn("task.project.rootProject.projectDir.canonicalFile == expectedAndroid && task.path != expectedTask", SOURCE)
        self.assertIn("PUBLIC_PROBE_UNEXPECTED_APPLICATION_TASK", SOURCE)

    def test_external_variant_and_unresolved_are_preserved_before_failure(self):
        self.assertIn("result.externalVariant = variant(external.get(), depth + 1)", SOURCE)
        self.assertIn("externalVariantSeen ? 'GRAPH_PARTIAL'", SOURCE)
        self.assertIn("row.errorCode = 'DEPENDENCY_UNRESOLVED'", SOURCE)
        write = SOURCE.index("writeNewJson('runtime-graph.json', result)")
        for statement in ("if (unresolved) throw", "if (externalVariantSeen) throw"):
            self.assertLess(write, SOURCE.index(statement))
        self.assertIn("[schemaVersion:1, errorCode:code]", SOURCE)
        self.assertIn("fixedCodes.contains(failure.message)", SOURCE)
        self.assertNotIn("edge.failure.message", SOURCE)
        self.assertNotIn("throw failure", SOURCE)

    def test_token_grammar_matches_inspector_for_safe_and_unsafe_samples(self):
        alphabet = re.search(r"text ==~ /(.*?)/", SOURCE).group(1)
        denied = re.search(r"text =~ /(.*?)/\)\)", SOURCE).group(1).replace(r"\/", "/")
        for value in ("org.gradle.usage", "java-runtime", "project :react-native", "[1,3)",
                      "C:/Users/test/key", r"C:\Users\test\key", "/home/user", "../key",
                      "https://example.invalid", "password=abc", "secret=abc", "name@host",
                      "line\nbreak", "", "x" * 513):
            with self.subTest(value=value):
                accepted = bool(value and len(value) <= 512 and re.fullmatch(alphabet, value) and not re.search(denied, value))
                try:
                    token(value)
                    inspector = True
                except GraphInspectionError:
                    inspector = False
                self.assertEqual(accepted, inspector)


class ProbeModelTests(unittest.TestCase):
    def test_all_application_task_classes_are_refused(self):
        base = [("application", TASK)]
        self.assertTrue(task_scope_model([TASK], "true", base))
        for other in (":app:bundleInternalPlayRelease", ":app:validateSigningInternalPlayRelease",
                      ":app:externalNativeBuildInternalPlayRelease", ":app:mergeInternalPlayReleaseResources",
                      ":react-native:compileReleaseJavaWithJavac", ":help"):
            self.assertFalse(task_scope_model([TASK], "true", base + [("application", other)]))
        self.assertTrue(task_scope_model([TASK], "true", base + [("included-plugin", ":compileKotlin")]))
        for requested in ([], [TASK, ":help"], ["veroryPublicClosureProbe"]):
            self.assertFalse(task_scope_model(requested, "true", base))
        for flag in (True, None, "TRUE", "false"):
            self.assertFalse(task_scope_model([TASK], flag, base))

    def test_supported_graph_is_inspector_compatible_but_not_execution_proof(self):
        result = validate(graph_model())
        self.assertEqual(result["dependencyEdgeCount"], 1)
        self.assertEqual(result["constraintEdgeCount"], 1)
        self.assertFalse(result["executionProven"])
        self.assertFalse(result["artifactClosureProven"])
        self.assertFalse(result["AAB_READY"])

    def test_partial_graph_is_not_dropped_or_promoted_to_pass(self):
        for options in ({"unresolved": True}, {"external": True}, {"unresolved": True, "external": True}):
            data = graph_model(**options)
            with self.subTest(options=options), self.assertRaises(GraphInspectionError):
                validate(data)
            if options.get("external"):
                self.assertIn("externalVariant", data["edges"][0]["variant"])
            if options.get("unresolved"):
                self.assertEqual(data["edges"][-1]["status"], "unresolved")


if __name__ == "__main__":
    unittest.main()
