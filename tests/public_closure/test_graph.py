import copy
import hashlib
import json
import unittest

from scripts.aab88_public.graph import (APP_SHA, RUNNER_SHA, GraphInspectionError,
                                       inspect_module, validate_graph_receipt)


def module_fixture():
    return {"formatVersion": "1.1", "component": {"group": "example", "module": "lib", "version": "1"},
            "variants": [
                {"name": "debugRuntime", "attributes": {"buildType": "debug"},
                 "dependencies": [{"group": "example", "module": "debug-only", "version": {"requires": "1"}}]},
                {"name": "releaseRuntime", "attributes": {"buildType": "release"},
                 "dependencies": [{"group": "example", "module": "runtime", "version": {"requires": "2"}}],
                 "dependencyConstraints": [{"group": "example", "module": "unused", "version": {"strictly": "3"}}],
                 "files": [{"name": "lib-1.aar", "url": "lib-1.aar"}]}]}


def module_id(name):
    return {"kind": "module", "group": "example", "module": name, "version": "1"}


def graph_fixture():
    root = {"kind": "project", "buildTreePath": ":app"}
    lib = module_id("lib")
    bom = module_id("bom")
    def edge(target, constraint=False):
        return {"from": root, "requested": {"kind": "module", "value": "example:" + target["module"] + ":1"},
                "constraint": constraint, "status": "resolved", "selected": target,
                "variant": {"owner": target, "name": "releaseRuntime", "attributes": {"org.gradle.usage": "java-runtime"}, "capabilities": []}}
    return {"schemaVersion": 1, "status": "GRAPH_ONLY_RESOLVED", "runnerSha": RUNNER_SHA, "appSha": APP_SHA,
            "configuration": "internalPlayReleaseRuntimeClasspath", "requestedAttributes": {"org.gradle.usage": "java-runtime"},
            "componentCount": 3, "edgeCount": 3, "unresolvedCount": 0,
            "components": [root, lib, bom], "edges": [edge(lib), edge(bom), edge(lib, True)],
            "artifactResolutionRequested": False, "publicClosurePass": False, "AAB_READY": False}


def validate(data):
    raw = json.dumps(data).encode()
    return validate_graph_receipt(raw, expected_sha256=hashlib.sha256(raw).hexdigest())


class ModuleTests(unittest.TestCase):
    def test_reproduce_legacy_union_then_selected_variant_only(self):
        data = module_fixture()
        legacy = {dep["module"] for v in data["variants"] for dep in v.get("dependencies", [])}
        self.assertEqual(legacy, {"debug-only", "runtime"})
        result = inspect_module(data, selected_variant="releaseRuntime")
        self.assertEqual([d["module"] for d in result["dependencies"]], ["runtime"])
        self.assertEqual([d["module"] for d in result["constraints"]], ["unused"])
        self.assertFalse(result["actualSelectionProven"])
        self.assertFalse(result["AAB_READY"])

    def test_no_variant_selection_is_not_guessed(self):
        result = inspect_module(module_fixture())
        self.assertEqual(result["status"], "NEEDS_GRADLE_SELECTION")
        self.assertNotIn("dependencies", result)

    def test_pom_only_platform_does_not_require_jar(self):
        data = module_fixture()
        data["variants"][1].pop("files")
        data["variants"][1]["dependencies"] = []
        result = inspect_module(data, selected_variant="releaseRuntime")
        self.assertEqual(result["files"], [])
        self.assertEqual(result["dependencies"], [])
        self.assertEqual(len(result["constraints"]), 1)

    def test_unknown_variant_rejected(self):
        with self.assertRaisesRegex(GraphInspectionError, "VARIANT_NOT_FOUND"):
            inspect_module(module_fixture(), selected_variant="made-up")

    def test_available_at_not_silently_omitted(self):
        data = module_fixture()
        data["variants"][1]["available-at"] = {"url": "../other.module"}
        with self.assertRaisesRegex(GraphInspectionError, "EXTERNAL_VARIANT_UNSUPPORTED"):
            inspect_module(data, selected_variant="releaseRuntime")

    def test_duplicate_variants_rejected(self):
        data = module_fixture()
        data["variants"].append(copy.deepcopy(data["variants"][1]))
        with self.assertRaisesRegex(GraphInspectionError, "DUPLICATE_VARIANT"):
            inspect_module(data, selected_variant="releaseRuntime")

    def test_unresolved_rich_version_is_preserved_not_resolved(self):
        data = module_fixture()
        data["variants"][1]["dependencies"][0]["version"] = {"requires": "[1,3)", "rejects": ["2"]}
        result = inspect_module(data, selected_variant="releaseRuntime")
        self.assertEqual(result["dependencies"][0]["version"], {"requires": "[1,3)", "rejects": ["2"]})
        self.assertFalse(result["actualSelectionProven"])

    def test_selected_module_fields_cannot_leak_unvalidated_objects(self):
        for mutate in [lambda v: v["dependencies"][0].update(reason={"url": "https://user:secret@example.invalid"}),
                       lambda v: v["dependencies"][0].update(endorseStrictVersions="not-bool"),
                       lambda v: v["dependencies"][0].update(excludes=42),
                       lambda v: v.update(capabilities="unsupported-format"),
                       lambda v: v["files"][0].update(size=-12),
                       lambda v: v["files"][0].update(sha256={"arbitrary": "text"})]:
            with self.subTest(mutate=mutate), self.assertRaises(GraphInspectionError):
                data = module_fixture(); mutate(data["variants"][1])
                inspect_module(data, selected_variant="releaseRuntime")

    def test_published_typed_attributes_are_not_probe_string_attributes(self):
        data = module_fixture()
        data["variants"][1]["attributes"].update({"org.gradle.jvm.version": 17, "example.boolean": True})
        self.assertEqual(inspect_module(data, selected_variant="releaseRuntime")["attributes"]["org.gradle.jvm.version"], 17)
        graph = graph_fixture(); graph["requestedAttributes"]["org.gradle.jvm.version"] = 17
        with self.assertRaises(GraphInspectionError): validate(graph)


class ReceiptTests(unittest.TestCase):
    def test_constraints_are_not_artifact_edges_and_graph_is_not_readiness(self):
        result = validate(graph_fixture())
        self.assertEqual(result["dependencyEdgeCount"], 2)
        self.assertEqual(result["constraintEdgeCount"], 1)
        self.assertEqual(result["status"], "GRAPH_RECEIPT_STRUCTURALLY_VALID")
        self.assertFalse(result["executionProven"])
        self.assertFalse(result["artifactClosureProven"])
        self.assertFalse(result["AAB_READY"])

    def test_wrong_digest_rejected(self):
        with self.assertRaisesRegex(GraphInspectionError, "GRAPH_DIGEST"):
            validate_graph_receipt(json.dumps(graph_fixture()).encode(), expected_sha256="0" * 64)

    def test_source_configuration_and_flags_are_bound(self):
        for field, value in [("appSha", "0" * 40), ("runnerSha", "0" * 40), ("configuration", "debugRuntimeClasspath"),
                             ("artifactResolutionRequested", True), ("publicClosurePass", True), ("AAB_READY", True)]:
            with self.subTest(field=field), self.assertRaises(GraphInspectionError):
                data = graph_fixture(); data[field] = value; validate(data)

    def test_unresolved_edge_is_failure_not_partial_pass(self):
        data = graph_fixture(); data["status"] = "UNRESOLVED"; data["unresolvedCount"] = 1
        with self.assertRaisesRegex(GraphInspectionError, "GRAPH_UNRESOLVED"):
            validate(data)

    def test_missing_selected_component_fails(self):
        data = graph_fixture(); data["edges"][0]["selected"] = module_id("missing")
        with self.assertRaisesRegex(GraphInspectionError, "GRAPH_COMPONENT_REFERENCE"):
            validate(data)

    def test_variant_owner_mismatch_fails(self):
        data = graph_fixture(); data["edges"][0]["variant"]["owner"] = module_id("bom")
        with self.assertRaisesRegex(GraphInspectionError, "GRAPH_VARIANT_OWNER"):
            validate(data)

    def test_constraint_only_component_is_not_proof_of_required_install(self):
        data = graph_fixture(); data["edges"][1]["constraint"] = True
        with self.assertRaisesRegex(GraphInspectionError, "GRAPH_UNREACHABLE"):
            validate(data)

    def test_incorrect_counts_duplicate_nodes_and_external_variant_fail(self):
        for mutate in [lambda g: g.update(edgeCount=100),
                       lambda g: g["components"].__setitem__(1, g["components"][0]),
                       lambda g: g["edges"][0]["variant"].update(externalVariant={})]:
            with self.subTest(mutate=mutate), self.assertRaises(GraphInspectionError):
                data = graph_fixture(); mutate(data); validate(data)

    def test_missing_graph_cannot_pass(self):
        with self.assertRaises(GraphInspectionError):
            validate({})

    def test_paths_and_unsupported_extra_fields_cannot_enter_public_receipt(self):
        for mutate in [lambda g: g["requestedAttributes"].update(secret="C:/Users/person/token"),
                       lambda g: g.update(rawLog="private output"),
                       lambda g: g["edges"][0].update(rawMessage="private output")]:
            with self.subTest(mutate=mutate), self.assertRaises(GraphInspectionError):
                data = graph_fixture(); mutate(data); validate(data)


if __name__ == "__main__":
    unittest.main()
