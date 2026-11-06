"""Inspect published variants and the *existing* public probe receipt schema.

No resolver, subprocess, network or file access. A structurally valid receipt is
not proof of execution, authentic provenance, artifact closure, or build safety.
"""
import copy
import hashlib
import json
import re

APP_SHA = "0e632c59d775e072936044d5dce247ae74fb8cc2"
RUNNER_SHA = "b48b187cc959e177dea71d8363c3daacdee7bfad"
CONFIGURATION = "internalPlayReleaseRuntimeClasspath"


class GraphInspectionError(ValueError):
    def __init__(self, code):
        self.code = code
        super().__init__(code)


def fail(code):
    raise GraphInspectionError(code)


def token(value):
    if (not isinstance(value, str) or not value or len(value) > 512 or
            not re.fullmatch(r"[A-Za-z0-9_.:;,+(){}\[\] =*<>!-]+", value) or
            re.search(r"(?i)(?:https?|file):|[A-Z]:[\\/]|secret=|password=", value)):
        fail("NONPUBLIC_OR_UNSUPPORTED_TOKEN")
    return value


def obj(value, allowed, required=()):
    if not isinstance(value, dict) or set(value) - set(allowed) or set(required) - set(value):
        fail("UNSUPPORTED_SCHEMA")


def attrs(value, *, published=False):
    if not isinstance(value, dict) or len(value) > 64:
        fail("UNSUPPORTED_ATTRIBUTES")
    return {token(k): v if published and type(v) in (int, bool) else token(v) for k, v in value.items()}


def capabilities(value):
    if not isinstance(value, list) or len(value) > 256:
        fail("GRAPH_CAPABILITIES")
    for capability in value:
        obj(capability, ("group", "name", "version"), ("group", "name", "version"))
        for item in capability.values(): token(item)
    return copy.deepcopy(value)


def identity(value):
    if not isinstance(value, dict):
        fail("GRAPH_COMPONENT_ID")
    if value.get("kind") == "module":
        obj(value, ("kind", "group", "module", "version"), ("group", "module", "version"))
        parts = [value[k] for k in ("group", "module", "version")]
        if not all(isinstance(p, str) and re.fullmatch(r"[A-Za-z0-9_.-]+", p) for p in parts):
            fail("GRAPH_COMPONENT_ID")
        return "module:" + ":".join(parts)
    if value.get("kind") == "project":
        obj(value, ("kind", "buildTreePath"), ("buildTreePath",))
        if not isinstance(value["buildTreePath"], str) or not re.fullmatch(r":[A-Za-z0-9_.:-]*", value["buildTreePath"]):
            fail("GRAPH_COMPONENT_ID")
        return "project:" + value["buildTreePath"]
    fail("GRAPH_COMPONENT_ID")


def module_dependency(dep):
    # Preserve requested rich versions and exclusions. They are not selected versions.
    obj(dep, ("group", "module", "version", "excludes", "attributes", "requestedCapabilities",
              "endorseStrictVersions", "reason", "thirdPartyCompatibility"), ("group", "module"))
    token(dep["group"]); token(dep["module"])
    if "version" in dep:
        obj(dep["version"], ("requires", "strictly", "prefers", "rejects", "rejectAll"))
        for key, value in dep["version"].items():
            if key == "rejectAll":
                if type(value) is not bool: fail("UNSUPPORTED_VERSION")
            elif key == "rejects":
                if not isinstance(value, list): fail("UNSUPPORTED_VERSION")
                for v in value: token(v)
            else: token(value)
    exclusions = dep.get("excludes", [])
    if not isinstance(exclusions, list) or len(exclusions) > 4096:
        fail("UNSUPPORTED_EXCLUSIONS")
    for exclusion in exclusions:
        obj(exclusion, ("group", "module"), ("group", "module"))
        token(exclusion["group"]); token(exclusion["module"])
    if "attributes" in dep: attrs(dep["attributes"], published=True)
    if "reason" in dep: token(dep["reason"])
    if "endorseStrictVersions" in dep and type(dep["endorseStrictVersions"]) is not bool:
        fail("UNSUPPORTED_ENDORSEMENT")
    # Advanced metadata is deliberately not resolved by this inspector.
    if any(k in dep for k in ("requestedCapabilities", "thirdPartyCompatibility")):
        fail("ADVANCED_MODULE_DEPENDENCY_UNSUPPORTED")
    return copy.deepcopy(dep)


def inspect_module(module, *, selected_variant=None):
    obj(module, ("formatVersion", "component", "createdBy", "variants"), ("formatVersion", "component", "variants"))
    if module["formatVersion"] != "1.1": fail("MODULE_FORMAT")
    component = module["component"]
    obj(component, ("group", "module", "version", "attributes"), ("group", "module", "version"))
    coordinate = identity({"kind": "module", **{k: component[k] for k in ("group", "module", "version")}})
    if "attributes" in component: attrs(component["attributes"], published=True)
    variants = module["variants"]
    if not isinstance(variants, list) or not variants or len(variants) > 256: fail("MODULE_VARIANTS")
    names = []
    for v in variants:
        if not isinstance(v, dict): fail("MODULE_VARIANTS")
        name = token(v.get("name"))
        if name in names: fail("DUPLICATE_VARIANT")
        names.append(name)
    result = {"status": "NEEDS_GRADLE_SELECTION", "coordinate": coordinate,
              "variantNames": names, "actualSelectionProven": False, "AAB_READY": False}
    if selected_variant is None:
        return result
    if selected_variant not in names: fail("VARIANT_NOT_FOUND")
    variant = variants[names.index(selected_variant)]
    if "available-at" in variant: fail("EXTERNAL_VARIANT_UNSUPPORTED")
    obj(variant, ("name", "attributes", "dependencies", "dependencyConstraints", "files", "capabilities"), ("name", "attributes"))
    dependencies, constraints = variant.get("dependencies", []), variant.get("dependencyConstraints", [])
    if (not isinstance(dependencies, list) or not isinstance(constraints, list) or
            len(dependencies) + len(constraints) > 16384): fail("MODULE_EDGES")
    files = variant.get("files", [])
    if not isinstance(files, list) or len(files) > 10000: fail("MODULE_FILES")
    for file in files:
        obj(file, ("name", "url", "size", "sha512", "sha256", "sha1", "md5"), ("name", "url"))
        # No artifact fetch. References must be same-directory logical basenames.
        for field in ("name", "url"):
            if not isinstance(file[field], str) or not re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*", file[field]):
                fail("MODULE_FILE_REFERENCE")
        if "size" in file and (type(file["size"]) is not int or not 0 <= file["size"] <= 1024**3):
            fail("MODULE_FILE_SIZE")
        for algorithm, length in (("md5", 32), ("sha1", 40), ("sha256", 64), ("sha512", 128)):
            if algorithm in file and (not isinstance(file[algorithm], str) or not re.fullmatch("[A-Fa-f0-9]{" + str(length) + "}", file[algorithm])):
                fail("MODULE_FILE_DIGEST")
    result.update(status="STATIC_SELECTED_METADATA", selectedVariant=selected_variant,
                  attributes=attrs(variant["attributes"], published=True),
                  dependencies=[module_dependency(d) for d in dependencies],
                  constraints=[module_dependency(d) for d in constraints], files=copy.deepcopy(files),
                  capabilities=capabilities(variant.get("capabilities", [])))
    return result


def validate_graph_receipt(raw, *, expected_sha256):
    """Validate the proposed probe's exact schema, not its execution provenance.

    expected_sha256 must come from independently reviewed evidence. A matching
    hash still cannot make synthetic JSON into a real Gradle observation.
    """
    if not isinstance(raw, bytes) or len(raw) > 16 * 1024 * 1024:
        fail("GRAPH_BYTES")
    if not isinstance(expected_sha256, str) or hashlib.sha256(raw).hexdigest() != expected_sha256:
        fail("GRAPH_DIGEST")
    def unique_pairs(pairs):
        value = {}
        for key, item in pairs:
            if key in value: fail("DUPLICATE_JSON_KEY")
            value[key] = item
        return value
    try:
        graph = json.loads(raw, object_pairs_hook=unique_pairs)
    except (ValueError, UnicodeError, RecursionError):
        fail("GRAPH_JSON")
    fields = ("schemaVersion", "status", "runnerSha", "appSha", "configuration", "requestedAttributes",
              "componentCount", "edgeCount", "unresolvedCount", "components", "edges",
              "artifactResolutionRequested", "publicClosurePass", "AAB_READY")
    obj(graph, fields, fields)
    if (type(graph["schemaVersion"]) is not int or graph["schemaVersion"] != 1 or
            graph["appSha"] != APP_SHA or graph["runnerSha"] != RUNNER_SHA or
            graph["configuration"] != CONFIGURATION or
            any(graph[k] is not False for k in ("artifactResolutionRequested", "publicClosurePass", "AAB_READY"))):
        fail("GRAPH_BINDING")
    if graph["status"] != "GRAPH_ONLY_RESOLVED" or type(graph["unresolvedCount"]) is not int or graph["unresolvedCount"] != 0:
        fail("GRAPH_UNRESOLVED")
    if attrs(graph["requestedAttributes"]).get("org.gradle.usage") != "java-runtime": fail("GRAPH_RUNTIME_ATTRIBUTES")
    components, edges = graph["components"], graph["edges"]
    if not isinstance(components, list) or not isinstance(edges, list): fail("GRAPH_COUNTS")
    if not 1 <= len(components) <= 4096 or len(edges) > 16384: fail("GRAPH_COUNTS")
    if (type(graph["componentCount"]) is not int or graph["componentCount"] != len(components) or
            type(graph["edgeCount"]) is not int or graph["edgeCount"] != len(edges)):
        fail("GRAPH_COUNTS")
    keys = [identity(c) for c in components]
    if len(set(keys)) != len(keys) or "project::app" not in keys: fail("GRAPH_COMPONENTS")
    nodes, required, constraints = set(keys), [], 0
    for edge in edges:
        obj(edge, ("from", "requested", "constraint", "status", "selected", "variant"),
            ("from", "requested", "constraint", "status", "selected", "variant"))
        if edge["status"] != "resolved" or type(edge["constraint"]) is not bool: fail("GRAPH_EDGE")
        source, target = identity(edge["from"]), identity(edge["selected"])
        if source not in nodes or target not in nodes: fail("GRAPH_COMPONENT_REFERENCE")
        obj(edge["requested"], ("kind", "value"), ("kind", "value"))
        if edge["requested"]["kind"] not in ("module", "project"): fail("GRAPH_SELECTOR")
        token(edge["requested"]["value"])
        variant = edge["variant"]
        if not isinstance(variant, dict): fail("GRAPH_VARIANT")
        if "externalVariant" in variant: fail("EXTERNAL_VARIANT_UNSUPPORTED")
        obj(variant, ("owner", "name", "attributes", "capabilities"), ("owner", "name", "attributes", "capabilities"))
        if identity(variant["owner"]) != target: fail("GRAPH_VARIANT_OWNER")
        token(variant["name"]); attrs(variant["attributes"])
        capabilities(variant["capabilities"])
        if edge["constraint"]: constraints += 1
        else: required.append((source, target))
    # Constraints never introduce a mandatory component by themselves.
    reached = {"project::app"}
    while True:
        following = reached | {target for source, target in required if source in reached}
        if following == reached: break
        reached = following
    if reached != nodes: fail("GRAPH_UNREACHABLE")
    return {"status": "GRAPH_RECEIPT_STRUCTURALLY_VALID", "sha256": expected_sha256,
            "componentCount": len(nodes), "dependencyEdgeCount": len(required), "constraintEdgeCount": constraints,
            "executionProven": False, "artifactClosureProven": False, "AAB_READY": False}
