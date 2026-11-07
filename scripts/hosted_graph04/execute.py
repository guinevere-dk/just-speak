"""One authorized hosted FIRST-OBSERVATION; never a build or trust bootstrap.

This module is inert on import. The CLI runs only on a disposable Windows
GitHub-hosted execution job. Private process output is never printed/uploaded.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import shutil
import stat
import subprocess
import threading
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

from scripts.hosted_graph04.bootstrap import manifest_check
from scripts.hosted_graph04.security import validate_public_output
from scripts.hosted_graph02.timings import StageTimings
from scripts.hosted_graph02.error_observations import observe_failure, classify_failure
from scripts.hosted_graph02.cache_observations import collect_cache_inventory

from scripts.hosted_graph.guard_patch import APP_SHA, RUNNER_SHA, PROBE_TASK, patch_guards
from scripts.aab88_public.graph import (GraphInspectionError, validate_graph_receipt,
                                       identity, token, attrs, capabilities, obj)

GRADLE_URL = "https://services.gradle.org/distributions/gradle-9.3.1-bin.zip"
GRADLE_SHA256 = "b266d5ff6b90eada6dc3b20cb090e3731302e553a27c5d3e4df1f0d76beaff06"
GRADLE_SIZE = 137037885
LOCK_SHA256 = "d9a7cb89994d393af1c22658a085881f1473d3aa5c35416b1813799d106fb9ce"
MAX_OUTPUT = 1024 * 1024
MAX_SECONDS = 20 * 60
DRIVER_MAX_SECONDS = 22 * 60
COORD = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.+-]{0,255}\Z")


DRIVER_ERROR_CODES = frozenset(('COMMAND_PATH', 'EXECUTION_DEADLINE', 'EXPLICIT_PATH_REQUIRED', 'GRADLE_ARCHIVE_LIMIT', 'GRADLE_ARCHIVE_PATH', 'GRADLE_DISTRIBUTION_DIGEST', 'GRADLE_DISTRIBUTION_SIZE', 'GRADLE_REDIRECT', 'GRAPH_BINDING', 'GRAPH_COMPONENTS', 'GRAPH_COMPONENT_REFERENCE', 'GRAPH_COUNTS', 'GRAPH_DUPLICATE_KEY', 'GRAPH_EDGE', 'GRAPH_OUTPUT_LIMIT', 'GRAPH_SELECTOR', 'GRAPH_VARIANT_DEPTH', 'GRAPH_VARIANT_OWNER', 'HOSTED_FIRST_ATTEMPT_REQUIRED', 'HOSTED_NPM_METADATA', 'HOSTED_SDK_PACKAGE_MISSING', 'HOSTED_TOOL_VERSION', 'INIT_DIGEST', 'INPUT_INVENTORY', 'INPUT_PATH', 'NONREGULAR_INPUT', 'NPM_INSTALL_FAILED', 'NPM_LOCK_DIGEST', 'NPM_PUBLIC_LOCK', 'OBSERVATION_COORDINATE', 'OBSERVATION_LIMIT', 'OBSERVATION_LINK', 'SOURCE_BINDING', 'SOURCE_DIGEST', 'SOURCE_LINK', 'SOURCE_MUTATION', 'TASK_ENTRY_INVALID', 'VERIFICATION_COORDINATE', 'VERIFICATION_DIGEST', 'VERIFICATION_KEY_ID', 'VERIFICATION_METADATA_LIMIT', 'VERIFICATION_METADATA_XML', 'WORK_ROOT_LINK'))
GRAPH_INSPECTION_CODES = frozenset(('ADVANCED_MODULE_DEPENDENCY_UNSUPPORTED', 'DUPLICATE_JSON_KEY', 'DUPLICATE_VARIANT', 'EXTERNAL_VARIANT_UNSUPPORTED', 'GRAPH_BINDING', 'GRAPH_BYTES', 'GRAPH_CAPABILITIES', 'GRAPH_COMPONENTS', 'GRAPH_COMPONENT_ID', 'GRAPH_COMPONENT_REFERENCE', 'GRAPH_COUNTS', 'GRAPH_DIGEST', 'GRAPH_EDGE', 'GRAPH_JSON', 'GRAPH_RUNTIME_ATTRIBUTES', 'GRAPH_SELECTOR', 'GRAPH_UNREACHABLE', 'GRAPH_UNRESOLVED', 'GRAPH_VARIANT', 'GRAPH_VARIANT_OWNER', 'MODULE_EDGES', 'MODULE_FILES', 'MODULE_FILE_DIGEST', 'MODULE_FILE_REFERENCE', 'MODULE_FILE_SIZE', 'MODULE_FORMAT', 'MODULE_VARIANTS', 'NONPUBLIC_OR_UNSUPPORTED_TOKEN', 'UNSUPPORTED_ATTRIBUTES', 'UNSUPPORTED_ENDORSEMENT', 'UNSUPPORTED_EXCLUSIONS', 'UNSUPPORTED_SCHEMA', 'UNSUPPORTED_VERSION', 'VARIANT_NOT_FOUND'))


class ExecutionError(ValueError):
    """Only fixed codes enter public receipts."""


def digest_file(path):
    h = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def regular(path):
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400:
        raise ExecutionError("NONREGULAR_INPUT")
    return info.st_size


def relative(name):
    if (not isinstance(name, str) or not name or "\\" in name or ":" in name or
            any(p in ("", ".", "..") for p in name.split("/")) or
            PurePosixPath(name).is_absolute()):
        raise ExecutionError("INPUT_PATH")
    return name


def public_json(path, value):
    validate_public_output(path.name, value)
    with path.open("x", encoding="ascii", newline="\n") as stream:
        json.dump(value, stream, ensure_ascii=True, sort_keys=True, indent=2)
        stream.write("\n")


def child_environment(work, node, java_home, android_sdk, system_root):
    """Construct from zero; never inherit tokens, npm config or injection vars."""
    system_root = Path(system_root)
    env = {
        "SystemRoot": str(system_root), "WINDIR": str(system_root),
        "ComSpec": str(system_root / "System32/cmd.exe"),
        "PATH": os.pathsep.join(map(str, (node.parent, java_home / "bin", system_root / "System32", system_root))),
        "JAVA_HOME": str(java_home), "ANDROID_HOME": str(android_sdk), "ANDROID_SDK_ROOT": str(android_sdk),
        "USERPROFILE": str(work / "home"), "HOME": str(work / "home"),
        "APPDATA": str(work / "home/AppData/Roaming"), "LOCALAPPDATA": str(work / "home/AppData/Local"),
        "ANDROID_USER_HOME": str(work / "home/.android"), "TEMP": str(work / "tmp"), "TMP": str(work / "tmp"),
        "GRADLE_USER_HOME": str(work / "gradle-home"), "VERORY_PUBLIC_PROBE_ROOT": str(work),
        "EXPO_NO_DOTENV": "1", "EXPO_OFFLINE": "1", "EXPO_NO_TELEMETRY": "1",
        "CI": "1", "NPM_CONFIG_CACHE": str(work / "npm-cache"),
        "NPM_CONFIG_USERCONFIG": str(work / "home/empty.npmrc"),
        "NPM_CONFIG_GLOBALCONFIG": str(work / "home/empty-global.npmrc"),
        "NPM_CONFIG_REGISTRY": "https://registry.npmjs.org/", "NPM_CONFIG_FETCH_RETRIES": "0",
    }
    return env


def gradle_command(gradle, work, java_home):
    return [str(gradle), "--project-dir", str(work / "source/android"),
            "--gradle-user-home", str(work / "gradle-home"),
            "--project-cache-dir", str(work / "project-cache"),
            "--init-script", str(work / "probe.init.gradle"),
            "--no-daemon", "--no-configuration-cache", "--no-build-cache", "--console=plain",
            "--max-workers=2", "--write-verification-metadata", "sha256,pgp",
            "-Dorg.gradle.project.android.builder.sdkDownload=false",
            "-Duser.home=" + str(work / "home"), "-Djava.io.tmpdir=" + str(work / "tmp"),
            "-PveroryPublicClosureProbe=true", "-PveroryInternalPlayAccountCanary=true",
            "-PveroryInternalPlayTransferWorkspace=true", "-PveroryInternalPlayAccountVerificationClient=true",
            "-PveroryInternalPlayAccountAiVerification=true", "-PveroryInternalPlayAccountBilling=true",
            "-PveroryInternalPlayVersionCode=88", "-PreactNativeArchitectures=arm64-v8a", PROBE_TASK]


def run_private(command, cwd, env, log, deadline):
    """One invocation, bounded private output and fixed cleanup observations."""
    invocation_start = time.monotonic()
    empty_timing = {"scope": "POPEN_RETURN_TO_EXIT_OBSERVATION",
                    "clock": "MONOTONIC_MS_FROM_INVOCATION_START", "status": "NOT_STARTED",
                    "startedMs": None, "endedMs": None, "elapsedMs": None}
    def not_started(code):
        return {"exitCode": None, "capturedBytes": 0, "observedOutputBytes": 0,
                "code": code, "launched": False, "primaryExitObserved": None,
                "cleanupAttempted": False, "cleanupErrors": [], "outputReaderClosed": True,
                "descendantContainmentProven": False, "processTiming": dict(empty_timing)}
    if invocation_start >= deadline:
        return not_started("EXECUTION_DEADLINE")
    if command[0].lower().endswith((".bat", ".cmd")):
        if any(re.search(r'[&|<>^%!\r\n"]', arg) for arg in command):
            raise ExecutionError("COMMAND_PATH")
        command = subprocess.list2cmdline([env["ComSpec"], "/d", "/s", "/c"]) + ' "' + subprocess.list2cmdline(command) + '"'
    try:
        proc = subprocess.Popen(command, cwd=cwd, env=env, stdin=subprocess.DEVNULL,
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    except OSError:
        return not_started("PROCESS_LAUNCH_FAILED")
    launched_at = time.monotonic()
    total, reader_error = [0], [None]
    limited = threading.Event()
    def reader():
        try:
            with log.open("xb") as stream:
                while True:
                    chunk = proc.stdout.read(16384)
                    if not chunk:
                        return
                    remaining = MAX_OUTPUT - total[0]
                    total[0] += len(chunk)
                    stream.write(chunk[:max(remaining, 0)])
                    if total[0] > MAX_OUTPUT:
                        limited.set()
                        return
        except OSError:
            reader_error[0] = "PROCESS_LOG_IO_FAILED"
            limited.set()
    thread, reader_started, reader_setup_failed = None, False, False
    code, cleanup_attempted, cleanup_errors = None, False, []
    def kill_tree():
        nonlocal cleanup_attempted
        cleanup_attempted = True
        try:
            cleanup = subprocess.run([str(Path(env["SystemRoot"]) / "System32/taskkill.exe"),
                "/PID", str(proc.pid), "/T", "/F"], env=env, stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=15,
                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0), check=False)
            if cleanup.returncode != 0:
                cleanup_errors.append("PROCESS_TREE_CLEANUP_FAILED")
        except subprocess.TimeoutExpired:
            cleanup_errors.append("PROCESS_TREE_CLEANUP_TIMEOUT")
        except (OSError, KeyboardInterrupt, SystemExit):
            cleanup_errors.append("PROCESS_TREE_CLEANUP_FAILED")
    try:
        thread = threading.Thread(target=reader, daemon=True)
        thread.start()
        reader_started = True
    except (KeyboardInterrupt, SystemExit):
        code, reader_setup_failed = "PROCESS_INTERRUPTED", True
    except (OSError, RuntimeError):
        code, reader_setup_failed = "PROCESS_LOG_IO_FAILED", True
    try:
        while code is None and proc.poll() is None:
            if limited.is_set() or time.monotonic() >= deadline:
                code = (reader_error[0] or "PROCESS_OUTPUT_LIMIT") if limited.is_set() else "EXECUTION_DEADLINE"
                break
            time.sleep(0.05)
    except (KeyboardInterrupt, SystemExit):
        code = "PROCESS_INTERRUPTED"
    except OSError:
        code = "PROCESS_SUPERVISION_FAILED"
    if code:
        kill_tree()
        try:
            proc.wait(timeout=5)
        except (subprocess.TimeoutExpired, OSError, KeyboardInterrupt, SystemExit):
            try:
                proc.kill()
                proc.wait(timeout=5)
            except (subprocess.TimeoutExpired, OSError, KeyboardInterrupt, SystemExit):
                cleanup_errors.append("PRIMARY_EXIT_UNCONFIRMED")
    primary_exited = type(proc.returncode) is int
    exit_observed_at = time.monotonic() if primary_exited else None
    try:
        if reader_started:
            thread.join(timeout=5)
    except (KeyboardInterrupt, SystemExit):
        code = code or "PROCESS_INTERRUPTED"
        if not cleanup_attempted:
            kill_tree()
    reader_closed = not reader_setup_failed and (not reader_started or not thread.is_alive())
    if not reader_closed or limited.is_set():
        code = code or reader_error[0] or "PROCESS_OUTPUT_LIMIT"
        if not cleanup_attempted:
            kill_tree()
    result = {"exitCode": proc.returncode if primary_exited else None,
              "capturedBytes": min(total[0], MAX_OUTPUT), "observedOutputBytes": total[0],
              "code": code or "PROCESS_FINISHED", "cleanupAttempted": cleanup_attempted,
              "cleanupErrors": sorted(set(cleanup_errors)), "primaryExitObserved": primary_exited,
              "outputReaderClosed": reader_closed, "descendantContainmentProven": False,
              "launched": True}
    started_ms = int((launched_at - invocation_start) * 1000)
    ended_ms = int((exit_observed_at - invocation_start) * 1000) if exit_observed_at is not None else None
    valid = started_ms >= 0 and (ended_ms is None or ended_ms >= started_ms)
    result["processTiming"] = {"scope": "POPEN_RETURN_TO_EXIT_OBSERVATION",
        "clock": "MONOTONIC_MS_FROM_INVOCATION_START",
        "status": ("EXIT_OBSERVED" if ended_ms is not None else "EXIT_NOT_OBSERVED") if valid else "CLOCK_INVALID",
        "startedMs": started_ms if valid else None, "endedMs": ended_ms if valid else None,
        "elapsedMs": ended_ms - started_ms if valid and ended_ms is not None else None}
    return result


class OfficialRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        validate_download_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def validate_download_url(url):
    parsed = urllib.parse.urlsplit(url)
    if (parsed.scheme != "https" or parsed.username or parsed.password or parsed.port not in (None, 443) or
            parsed.hostname not in {"services.gradle.org", "downloads.gradle.org", "github.com",
                                    "release-assets.githubusercontent.com", "objects.githubusercontent.com"}):
        raise ExecutionError("GRADLE_REDIRECT")


def download_gradle(work, deadline):
    archive = work / "gradle-9.3.1-bin.zip"
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), OfficialRedirect())
    size = 0
    with opener.open(GRADLE_URL, timeout=min(30, max(1, deadline - time.monotonic()))) as response, archive.open("xb") as target:
        validate_download_url(response.url)
        while True:
            if time.monotonic() >= deadline:
                raise ExecutionError("EXECUTION_DEADLINE")
            chunk = response.read(1024 * 1024)
            if not chunk:
                break
            size += len(chunk)
            if size > GRADLE_SIZE:
                raise ExecutionError("GRADLE_DISTRIBUTION_SIZE")
            target.write(chunk)
    if size != GRADLE_SIZE or digest_file(archive) != GRADLE_SHA256:
        raise ExecutionError("GRADLE_DISTRIBUTION_DIGEST")
    with zipfile.ZipFile(archive) as zipped:
        entries = zipped.infolist()
        if len(entries) > 4096 or sum(e.file_size for e in entries) > 512 * 1024 * 1024:
            raise ExecutionError("GRADLE_ARCHIVE_LIMIT")
        for item in entries:
            name = item.filename.rstrip("/")
            relative(name)
            if (not (name.startswith("gradle-9.3.1/") or name == "gradle-9.3.1" and item.is_dir()) or
                    stat.S_ISLNK(item.external_attr >> 16)):
                raise ExecutionError("GRADLE_ARCHIVE_PATH")
        zipped.extractall(work / "tools")
    return work / "tools/gradle-9.3.1/bin/gradle.bat"


def validate_lock(path):
    if digest_file(path) != LOCK_SHA256:
        raise ExecutionError("NPM_LOCK_DIGEST")
    lock = json.loads(path.read_bytes())
    for name, entry in lock["packages"].items():
        if not name:
            continue
        url = urllib.parse.urlsplit(entry.get("resolved", ""))
        if (url.scheme != "https" or url.netloc != "registry.npmjs.org" or url.query or url.fragment or
                not re.fullmatch(r"sha512-[A-Za-z0-9+/]+={0,2}", entry.get("integrity", ""))):
            raise ExecutionError("NPM_PUBLIC_LOCK")


def prepare(payload, work):
    """Verify the prep job inventory before copying any public source."""
    manifest = json.loads((payload / "INPUTS.json").read_bytes())
    if (manifest["schemaVersion"] != 1 or manifest["task"] != "RELEASE-004-HOSTED-GRAPH-04" or
            manifest["appSha"] != APP_SHA or manifest["runnerSha"] != RUNNER_SHA):
        raise ExecutionError("SOURCE_BINDING")
    manifest_check(manifest)
    entries = manifest["files"]
    if not isinstance(entries, list) or not 1 <= len(entries) <= 10000:
        raise ExecutionError("INPUT_INVENTORY")
    seen = set()
    for entry in entries:
        name = relative(entry["path"])
        if name in seen:
            raise ExecutionError("INPUT_INVENTORY")
        seen.add(name)
        source = payload / "source" / name
        if regular(source) != entry["bytes"] or digest_file(source) != entry["sha256"]:
            raise ExecutionError("SOURCE_DIGEST")
        for parent in source.parents:
            if parent == payload:
                break
            if parent.is_symlink() or getattr(parent.lstat(), "st_file_attributes", 0) & 0x400:
                raise ExecutionError("NONREGULAR_INPUT")
    actual = set()
    for path in (payload / "source").rglob("*"):
        if path.is_symlink() or getattr(path.lstat(), "st_file_attributes", 0) & 0x400:
            raise ExecutionError("NONREGULAR_INPUT")
        if path.is_file():
            actual.add(path.relative_to(payload / "source").as_posix())
    if actual != seen:
        raise ExecutionError("INPUT_INVENTORY")
    init = payload / "probe.init.gradle"
    regular(init)
    if digest_file(init) != manifest["probeSha256"]:
        raise ExecutionError("INIT_DIGEST")
    validate_lock(payload / "source/package-lock.json")
    work.mkdir(parents=True, exist_ok=False)
    for folder in ("home/AppData/Roaming", "home/AppData/Local", "home/.android", "tmp", "output", "logs", "gradle-home", "project-cache", "npm-cache"):
        (work / folder).mkdir(parents=True, exist_ok=True)
    for entry in entries:
        target = work / "source" / entry["path"]
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(payload / "source" / entry["path"], target)
    shutil.copyfile(init, work / "probe.init.gradle")
    paths = ("android/app/internal-play-canary.gradle", "android/app/transfer-workspace.gradle")
    originals = {p: (work / "source" / p).read_bytes() for p in paths}
    patched = patch_guards(originals)
    deltas = []
    for name, data in patched.items():
        (work / "source" / name).write_bytes(data)
        deltas.append({"path": name, "beforeSha256": hashlib.sha256(originals[name]).hexdigest(),
                       "afterSha256": hashlib.sha256(data).hexdigest()})
    (work / "home/empty.npmrc").write_bytes(b"")
    (work / "home/empty-global.npmrc").write_bytes(b"")
    return deltas


def observed_artifacts(work):
    """Only the newly created files-2.1 cache; no host or general cache sweep."""
    base = work / "gradle-home/caches/modules-2/files-2.1"
    rows = []
    total = 0
    if base.exists():
        for path in sorted(base.rglob("*")):
            if path.is_dir():
                if path.is_symlink() or getattr(path.lstat(), "st_file_attributes", 0) & 0x400:
                    raise ExecutionError("OBSERVATION_LINK")
                continue
            parts = path.relative_to(base).parts
            if len(parts) != 5 or not all(COORD.fullmatch(p) for p in (parts[0], parts[1], parts[2], parts[4])) or not re.fullmatch(r"[0-9a-f]{40,64}", parts[3]):
                raise ExecutionError("OBSERVATION_COORDINATE")
            size = regular(path)
            total += size
            if len(rows) >= 10000 or total > 2 * 1024**3:
                raise ExecutionError("OBSERVATION_LIMIT")
            rows.append({"group": parts[0], "module": parts[1], "version": parts[2], "name": parts[4],
                         "size": size, "sha256": digest_file(path)})
    return {"schemaVersion": 1, "provenance": "FIRST_OBSERVATION_UNVERIFIED", "trusted": False,
            "artifacts": rows, "totalBytes": total, "AAB_READY": False}


def sanitize_partial_graph(raw):
    """Validate public logical fields without pretending unsupported edges pass.

    Keeps the probe schema and exact selected/unresolved edges. This is an
    output confidentiality check; the existing inspector retains its verdict.
    """
    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ExecutionError("GRAPH_DUPLICATE_KEY")
            result[key] = value
        return result
    if len(raw) > 16 * 1024 * 1024:
        raise ExecutionError("GRAPH_OUTPUT_LIMIT")
    graph = json.loads(raw, object_pairs_hook=pairs)
    fields = ("schemaVersion", "status", "runnerSha", "appSha", "configuration", "requestedAttributes",
              "componentCount", "edgeCount", "unresolvedCount", "components", "edges",
              "artifactResolutionRequested", "publicClosurePass", "AAB_READY")
    obj(graph, fields, fields)
    if (type(graph["schemaVersion"]) is not int or graph["schemaVersion"] != 1 or
            graph["appSha"] != APP_SHA or graph["runnerSha"] != RUNNER_SHA or
            graph["configuration"] != "internalPlayReleaseRuntimeClasspath" or
            graph["status"] not in ("GRAPH_ONLY_RESOLVED", "GRAPH_PARTIAL", "UNRESOLVED") or
            any(graph[k] is not False for k in ("artifactResolutionRequested", "publicClosurePass", "AAB_READY"))):
        raise ExecutionError("GRAPH_BINDING")
    attrs(graph["requestedAttributes"])
    components, edges = graph["components"], graph["edges"]
    if not isinstance(components, list) or not isinstance(edges, list) or not 1 <= len(components) <= 4096 or len(edges) > 16384:
        raise ExecutionError("GRAPH_COUNTS")
    for field, size in (("componentCount", len(components)), ("edgeCount", len(edges))):
        if type(graph[field]) is not int or graph[field] != size:
            raise ExecutionError("GRAPH_COUNTS")
    nodes = [identity(value) for value in components]
    if len(set(nodes)) != len(nodes) or "project::app" not in nodes:
        raise ExecutionError("GRAPH_COMPONENTS")
    external_seen = False
    def variant(value, depth=0):
        nonlocal external_seen
        if depth > 4:
            raise ExecutionError("GRAPH_VARIANT_DEPTH")
        required = ("owner", "name", "attributes", "capabilities")
        obj(value, (*required, "externalVariant"), required)
        identity(value["owner"])
        token(value["name"])
        attrs(value["attributes"])
        capabilities(value["capabilities"])
        if "externalVariant" in value:
            external_seen = True
            variant(value["externalVariant"], depth + 1)
    unresolved = 0
    for edge in edges:
        common = ("from", "requested", "constraint", "status")
        if not isinstance(edge, dict):
            raise ExecutionError("GRAPH_EDGE")
        required = (*common, "selected", "variant") if edge.get("status") == "resolved" else (*common, "errorCode", "errorType")
        obj(edge, required, required)
        if identity(edge["from"]) not in nodes or type(edge["constraint"]) is not bool:
            raise ExecutionError("GRAPH_EDGE")
        obj(edge["requested"], ("kind", "value"), ("kind", "value"))
        if edge["requested"]["kind"] not in ("module", "project"):
            raise ExecutionError("GRAPH_SELECTOR")
        token(edge["requested"]["value"])
        if edge["status"] == "resolved":
            target = identity(edge["selected"])
            if target not in nodes:
                raise ExecutionError("GRAPH_COMPONENT_REFERENCE")
            variant(edge["variant"])
            if identity(edge["variant"]["owner"]) != target:
                raise ExecutionError("GRAPH_VARIANT_OWNER")
        elif edge["status"] == "unresolved" and edge["errorCode"] == "DEPENDENCY_UNRESOLVED":
            token(edge["errorType"])
            unresolved += 1
        else:
            raise ExecutionError("GRAPH_EDGE")
    expected_status = "UNRESOLVED" if unresolved else "GRAPH_PARTIAL" if external_seen else "GRAPH_ONLY_RESOLVED"
    if (type(graph["unresolvedCount"]) is not int or graph["unresolvedCount"] != unresolved or
            graph["status"] != expected_status):
        raise ExecutionError("GRAPH_COUNTS")
    return graph


def verification_observations(path):
    if regular(path) > 16 * 1024 * 1024:
        raise ExecutionError("VERIFICATION_METADATA_LIMIT")
    raw = path.read_bytes()
    if b"<!DOCTYPE" in raw.upper() or b"<!ENTITY" in raw.upper():
        raise ExecutionError("VERIFICATION_METADATA_XML")
    root = ET.fromstring(raw)
    namespace = "{https://schema.gradle.org/dependency-verification}"
    for element in root.iter():
        if element.tag.startswith(namespace):
            element.tag = element.tag[len(namespace):]
    if root.tag != "verification-metadata":
        raise ExecutionError("VERIFICATION_METADATA_XML")
    rows = []
    for component in root.findall("./components/component"):
        coordinate = {key: component.get(key, "") for key in ("group", "name", "version")}
        if not all(COORD.fullmatch(value) for value in coordinate.values()):
            raise ExecutionError("VERIFICATION_COORDINATE")
        for artifact in component.findall("artifact"):
            name = artifact.get("name", "")
            if not COORD.fullmatch(name):
                raise ExecutionError("VERIFICATION_COORDINATE")
            observations = []
            for value in artifact:
                lengths = {"sha256": 64, "sha512": 128, "sha1": 40, "md5": 32}
                if value.tag in lengths:
                    if not re.fullmatch(r"[a-fA-F0-9]{" + str(lengths[value.tag]) + "}", value.get("value", "")):
                        raise ExecutionError("VERIFICATION_DIGEST")
                    observations.append({"kind": value.tag, "value": value.get("value").lower()})
                elif value.tag == "pgp":
                    if not re.fullmatch(r"[a-fA-F0-9]{16,64}", value.get("value", "")):
                        raise ExecutionError("VERIFICATION_KEY_ID")
                    observations.append({"kind": "pgp-key-id-observed", "value": value.get("value").lower()})
            if len(rows) >= 10000 or len(observations) > 64:
                raise ExecutionError("VERIFICATION_METADATA_LIMIT")
            rows.append({"group": coordinate["group"], "module": coordinate["name"], "version": coordinate["version"],
                         "name": name, "observations": observations})
    return {"schemaVersion": 1, "provenance": "FIRST_OBSERVATION_UNVERIFIED", "trusted": False,
            "actualRepositoryOriginProven": False, "artifacts": rows}


COLLECTION_CODES = frozenset((
    "TASK_ENTRY_INVALID", "GRAPH_OUTPUT_LIMIT", "NONREGULAR_INPUT", "ERROR_LOG_REJECTED", "CACHE_WRITER_STOP_UNCONFIRMED",
    "VERIFICATION_METADATA_LIMIT", "VERIFICATION_METADATA_XML", "VERIFICATION_COORDINATE",
    "VERIFICATION_DIGEST", "VERIFICATION_KEY_ID", "VERIFICATION_OBSERVATIONS_REJECTED"))


def collection_error(error):
    if isinstance(error, FileExistsError):
        return "EVIDENCE_ALREADY_EXISTS"
    if isinstance(error, ET.ParseError):
        return "METADATA_XML_INVALID"
    if isinstance(error, json.JSONDecodeError):
        return "EVIDENCE_JSON_INVALID"
    if isinstance(error, OSError):
        return "EVIDENCE_IO_FAILED"
    if isinstance(error, ExecutionError) and str(error) in COLLECTION_CODES:
        return str(error)
    return "COLLECTION_PHASE_FAILED"


def collect_graph(work, output, receipt):
    graph = work / "output/runtime-graph.json"
    receipt["graphStatus"] = "NO_GRAPH_OBSERVED"
    if graph.exists():
        receipt["graphStatus"] = "GRAPH_OBSERVED_NOT_PUBLISHED"
        if regular(graph) > 16 * 1024 * 1024:
            raise ExecutionError("GRAPH_OUTPUT_LIMIT")
        raw = graph.read_bytes()
        digest = hashlib.sha256(raw).hexdigest()
        try:
            receipt["graphInspection"] = validate_graph_receipt(raw, expected_sha256=digest)
            public_json(output / "runtime-graph.json", json.loads(raw))
            receipt["graphStatus"] = "GRAPH_RECEIPT_STRUCTURALLY_VALID"
            receipt["publishedGraphSha256"] = digest_file(output / "runtime-graph.json")
        except GraphInspectionError as error:
            receipt["graphStatus"] = "GRAPH_UNSUPPORTED_OR_UNRESOLVED"
            receipt["graphInspectionCode"] = str(error) if str(error) in GRAPH_INSPECTION_CODES else "GRAPH_REJECTED"
            try:
                partial = sanitize_partial_graph(raw)
                public_json(output / "runtime-graph.json", partial)
                receipt["graphStatus"] = "PARTIAL_GRAPH_SANITIZED_INSPECTOR_REJECTED"
                receipt["publishedGraphSha256"] = digest_file(output / "runtime-graph.json")
            except (ExecutionError, GraphInspectionError, ValueError, TypeError, KeyError, RecursionError):
                receipt["partialGraphCode"] = "PARTIAL_GRAPH_SANITIZATION_REJECTED"
            # Only bounded numeric observations survive an unsupported graph.
            # Do not copy arbitrary graph strings or unvalidated JSON fields.
            try:
                observed = json.loads(raw)
                receipt["graphObservedCounts"] = {key: observed[key] for key, maximum in
                    (("componentCount", 4096), ("edgeCount", 16384), ("unresolvedCount", 16384))
                    if type(observed.get(key)) is int and 0 <= observed[key] <= maximum}
            except (ValueError, TypeError, AttributeError):
                pass


def collect(work, output, receipt, timings=None):
    """Independent observations; never overwrite evidence or echo exceptions."""
    timings = timings or StageTimings()
    receipt["stageTimings"] = timings.as_dict()
    phase_names = ("TASK_ENTRY_COLLECTION", "GRAPH_COLLECTION", "METADATA_COLLECTION", "ERROR_CLASSIFICATION", "CACHE_COLLECTION")
    phases = {name: {"status": "NOT_ENTERED", "errorCode": None} for name in phase_names}
    receipt["collectionObservations"] = {"schemaVersion": 1, "phases": phases}
    receipt["taskExecutionCount"] = 0
    receipt["graphStatus"] = "NO_GRAPH_OBSERVED"

    def run_phase(name, operation):
        row = phases[name]
        try:
            status = timings.run(name, operation)
            row["status"] = status or "COMPLETE"
            if status in ("PARTIAL", "REJECTED"):
                receipt["collectionCode"] = "COLLECTION_INCOMPLETE"
        except (KeyboardInterrupt, SystemExit):
            row.update(status="INTERRUPTED", errorCode="COLLECTION_INTERRUPTED")
            receipt["collectionCode"] = "COLLECTION_INTERRUPTED"
            raise
        except Exception as error:
            row.update(status="FAILED", errorCode=collection_error(error))
            receipt["collectionCode"] = "COLLECTION_INCOMPLETE"

    def task_entry():
        entry = work / "output/probe-task-entry.json"
        if not entry.exists():
            return "NOT_OBSERVED"
        receipt["taskExecutionCount"] = None
        if regular(entry) > 1024:
            raise ExecutionError("TASK_ENTRY_INVALID")
        task = json.loads(entry.read_bytes())
        if task != {"schemaVersion": 1, "task": PROBE_TASK, "taskExecutionCount": 1}:
            raise ExecutionError("TASK_ENTRY_INVALID")
        receipt["taskExecutionCount"] = 1
        return "COMPLETE"

    def graph():
        collect_graph(work, output, receipt)
        if receipt["graphStatus"] == "NO_GRAPH_OBSERVED":
            return "NOT_OBSERVED"
        return "COMPLETE" if receipt["graphStatus"] == "GRAPH_RECEIPT_STRUCTURALLY_VALID" else "PARTIAL"

    def metadata():
        path = work / "source/android/gradle/verification-metadata.xml"
        if not path.exists():
            return "NOT_OBSERVED"
        size = regular(path)
        if size > 16 * 1024 * 1024:
            raise ExecutionError("VERIFICATION_METADATA_LIMIT")
        receipt["verificationMetadata"] = {"size": size, "sha256": digest_file(path),
            "trusted": False, "provenance": "FIRST_OBSERVATION_UNVERIFIED"}
        public_json(output / "verification-observations.json", verification_observations(path))
        return "COMPLETE"

    def errors():
        phase = receipt.get("phase")
        key = "npm" if phase == "INSTALL_LOCKED_PUBLIC_NPM" else "gradle"
        process = receipt.get("processes", {}).get(key)
        observation = observe_failure(work / ("logs/" + key + ".log") if process is not None else None,
                                      phase, process)
        receipt["errorObservations"] = observation
        if receipt.get("status") == "GRADLE_FAILED":
            receipt["failureClassifications"] = observation["inferredSignals"] or ["GRADLE_FAILURE_UNCLASSIFIED"]
        if observation["logStatus"] in ("UNREADABLE", "NONREGULAR", "SIZE_LIMIT"):
            raise ExecutionError("ERROR_LOG_REJECTED")
        return "COMPLETE" if observation["logStatus"] in ("READ", "EMPTY") else "NOT_OBSERVED"

    def cache():
        process_rows = receipt.get("processes", {}).values()
        if any(p.get("primaryExitObserved") is False or p.get("cleanupErrors") or
               p.get("outputReaderClosed") is False for p in process_rows):
            receipt["cacheObservation"] = {"schemaVersion": 1, "status": "NOT_OBSERVED",
                "cacheInventoryComplete": None, "partialCollection": False,
                "errorCode": "CACHE_WRITER_STOP_UNCONFIRMED"}
            raise ExecutionError("CACHE_WRITER_STOP_UNCONFIRMED")
        observed = collect_cache_inventory(work)
        receipt["cacheObservation"] = {key: value for key, value in observed.items() if key != "artifacts"}
        public_json(output / "observed-artifacts.json", observed)
        return observed["status"]

    for name, operation in (("TASK_ENTRY_COLLECTION", task_entry), ("GRAPH_COLLECTION", graph),
                            ("METADATA_COLLECTION", metadata), ("ERROR_CLASSIFICATION", errors),
                            ("CACHE_COLLECTION", cache)):
        run_phase(name, operation)


def source_audit(payload, guard_deltas):
    manifest = json.loads((payload / "INPUTS.json").read_bytes())
    patched = {row["path"]: row["afterSha256"] for row in guard_deltas}
    return {"schemaVersion": 1, "scope": "MANIFEST_ORIGINAL_FILES_ONLY", "generatedFilesExcluded": True,
            "files": [{"path": relative(row["path"]), "inputSha256": row["sha256"],
                       "expectedDiagnosticSha256": patched.get(row["path"], row["sha256"])} for row in manifest["files"]]}


def snapshot_source(audit, work, phase):
    matches = 0
    for row in audit["files"]:
        path = work / "source" / row["path"]
        try:
            regular(path)
            for parent in path.parents:
                if parent == work:
                    break
                if parent.is_symlink() or getattr(parent.lstat(), "st_file_attributes", 0) & 0x400:
                    raise ExecutionError("SOURCE_LINK")
            actual = digest_file(path)
        except (OSError, ExecutionError):
            actual = None
        row[phase + "Sha256"] = actual
        matches += actual == row["expectedDiagnosticSha256"]
    return {"fileCount": len(audit["files"]), "matchingFileCount": matches,
            "matchesExpectedDiagnostic": matches == len(audit["files"])}


def measure_work(work):
    """Logical file sizes inside this fresh work root, never network accounting."""
    result = {"fileCount": 0, "logicalBytes": 0, "npmCacheBytes": 0, "gradleCacheBytes": 0, "gradleHomeBytes": 0,
              "gradleZipActualBytes": 0, "linksSkipped": 0, "complete": True, "networkBytes": None}
    if not work.exists():
        return result
    if work.is_symlink() or getattr(work.lstat(), "st_file_attributes", 0) & 0x400:
        raise ExecutionError("WORK_ROOT_LINK")
    pending = [(work, "", 0)]
    until = time.monotonic() + 30
    while pending:
        parent, category, depth = pending.pop()
        if time.monotonic() > until or result["fileCount"] >= 250000 or depth > 64:
            result["complete"] = False
            break
        with os.scandir(parent) as entries:
            for entry in entries:
                info = entry.stat(follow_symlinks=False)
                if stat.S_ISLNK(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400:
                    result["linksSkipped"] += 1
                    continue
                current_category = entry.name if depth == 0 else category
                if depth == 1 and category == "gradle-home" and entry.name == "caches":
                    current_category = "gradle-cache"
                if stat.S_ISDIR(info.st_mode):
                    pending.append((Path(entry.path), current_category, depth + 1))
                elif stat.S_ISREG(info.st_mode):
                    result["fileCount"] += 1
                    result["logicalBytes"] += info.st_size
                    if current_category == "npm-cache":
                        result["npmCacheBytes"] += info.st_size
                    if current_category == "gradle-cache":
                        result["gradleCacheBytes"] += info.st_size
                    if current_category in ("gradle-home", "gradle-cache"):
                        result["gradleHomeBytes"] += info.st_size
                    if depth == 0 and entry.name == "gradle-9.3.1-bin.zip":
                        result["gradleZipActualBytes"] = info.st_size
    return result


def hosted_identity(environ):
    fields = {"ImageOS": r"[A-Za-z0-9_.-]{1,64}", "ImageVersion": r"[0-9.]{1,64}",
              "RUNNER_OS": r"Windows", "RUNNER_ARCH": r"X64", "GITHUB_RUN_ID": r"[0-9]{1,24}",
              "GITHUB_RUN_ATTEMPT": r"1", "GITHUB_RUN_NUMBER": r"1", "GITHUB_SHA": r"[0-9a-f]{40}"}
    return {name: environ[name] for name, pattern in fields.items()
            if name in environ and re.fullmatch(pattern, environ[name])}


def hosted_package_metadata(node, android_sdk):
    package = node.parent / "node_modules/npm/package.json"
    if regular(package) > 1024 * 1024:
        raise ExecutionError("HOSTED_NPM_METADATA")
    npm = json.loads(package.read_bytes())
    if npm.get("name") != "npm" or not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", npm.get("version", "")):
        raise ExecutionError("HOSTED_NPM_METADATA")
    expected = {"platform36": "platforms/android-36/android.jar", "buildTools36": "build-tools/36.0.0/aapt2.exe",
                "ndk27_1_12297006": "ndk/27.1.12297006/source.properties"}
    sdk = {name: (android_sdk / relative_path).is_file() for name, relative_path in expected.items()}
    return {"npmVersion": npm["version"], "sdkPackagesPresent": sdk, "sdkAutomaticDownloadEnabled": False,
            "ndkRequiredForGraphProven": False}


def prepare_download_and_run(payload, work, output, node, java_home, android_sdk):
    start = time.monotonic()
    deadline = start + MAX_SECONDS
    timings = StageTimings(origin=start)
    audit = None
    receipt = {"schemaVersion": 1, "task": "RELEASE-004-HOSTED-GRAPH-04", "appSha": APP_SHA,
               "runnerSha": RUNNER_SHA, "provenance": "FIRST_OBSERVATION_UNVERIFIED", "trusted": False,
               "gradleLaunchCount": 0, "taskExecutionCount": 0, "AAB_READY": False,
               "publicClosurePass": False, "productionDecision": "PRODUCTION_NO_GO", "processes": {},
               "networkBytesMeasured": False, "egressFirewallEnforced": False, "hostedImageImmutable": False,
               "phase": "HOSTED_PREFLIGHT", "processDeadlineSeconds": MAX_SECONDS,
               "driverDeadlineSeconds": DRIVER_MAX_SECONDS}
    receipt["stageTimings"] = timings.as_dict()
    receipt["observationRevision"] = "HOSTED_GRAPH_04"
    receipt["hostedIdentity"] = hosted_identity(os.environ)
    output.mkdir(parents=True, exist_ok=False)
    try:
        if os.name != "nt" or os.environ.get("GITHUB_ACTIONS") != "true" or os.environ.get("RUNNER_ENVIRONMENT") != "github-hosted" or os.environ.get("GITHUB_RUN_ATTEMPT") != "1" or (
                os.environ.get("GITHUB_RUN_NUMBER") != "1" or os.environ.get("RUNNER_OS") != "Windows" or
                os.environ.get("RUNNER_ARCH") != "X64" or os.environ.get("GITHUB_REPOSITORY") != "guinevere-dk/just-speak" or
                os.environ.get("GITHUB_REF") != "refs/heads/p1-ai-quality-spike" or
                os.environ.get("GITHUB_WORKFLOW_REF") != "guinevere-dk/just-speak/.github/workflows/release004-hosted-graph-04.yml@refs/heads/p1-ai-quality-spike"):
            raise ExecutionError("HOSTED_FIRST_ATTEMPT_REQUIRED")
        for path in (payload, work, output, node, java_home, android_sdk):
            if not path.is_absolute() or re.search(r'[&|<>^%!\r\n"]', str(path)):
                raise ExecutionError("EXPLICIT_PATH_REQUIRED")
        receipt["phase"] = "PREPARE_PUBLIC_SOURCE"
        receipt["guardDeltas"] = prepare(payload, work)
        audit = source_audit(payload, receipt["guardDeltas"])
        receipt["sourceIntegrity"] = {"beforeNpm": snapshot_source(audit, work, "beforeNpm")}
        if not receipt["sourceIntegrity"]["beforeNpm"]["matchesExpectedDiagnostic"]:
            raise ExecutionError("SOURCE_MUTATION")
        env = child_environment(work, node, java_home, android_sdk, os.environ["SystemRoot"])
        receipt["phase"] = "VERIFY_HOSTED_TOOLS"
        for executable, arguments, key in ((node, ["--version"], "node"), (java_home / "bin/java.exe", ["-version"], "java")):
            regular(executable)
            result = run_private([str(executable), *arguments], work, env, work / f"logs/{key}.log", deadline)
            receipt["processes"][key] = result
            text = (work / f"logs/{key}.log").read_text(encoding="utf-8", errors="replace")
            pattern = r"v(22\.[0-9]+\.[0-9]+)\s*\Z" if key == "node" else r'version "(17(?:\.[0-9]+){1,3}(?:\+[0-9]+)?)'
            match = re.search(pattern, text)
            if result["exitCode"] != 0 or result["code"] != "PROCESS_FINISHED" or not match:
                raise ExecutionError("HOSTED_TOOL_VERSION")
            receipt[key + "Version"] = match.group(1)
        receipt.update(hosted_package_metadata(node, android_sdk))
        if not all(receipt["sdkPackagesPresent"][name] for name in ("platform36", "buildTools36")):
            raise ExecutionError("HOSTED_SDK_PACKAGE_MISSING")
        properties = ("org.gradle.java.installations.auto-download=false\norg.gradle.java.installations.auto-detect=false\n"
                      "org.gradle.java.installations.paths=" + java_home.as_posix() + "\n")
        (work / "gradle-home/gradle.properties").write_text(properties, encoding="ascii", newline="\n")
        receipt["phase"] = "DOWNLOAD_PINNED_GRADLE"
        gradle = timings.run("DOWNLOAD_PINNED_GRADLE", lambda: download_gradle(work, deadline))
        receipt["gradleDistribution"] = {"version": "9.3.1", "size": GRADLE_SIZE, "sha256": GRADLE_SHA256}
        npm = node.parent / "node_modules/npm/bin/npm-cli.js"
        regular(npm)
        receipt["phase"] = "INSTALL_LOCKED_PUBLIC_NPM"
        npm_result = timings.run("INSTALL_LOCKED_PUBLIC_NPM", lambda: run_private(
            [str(node), str(npm), "ci", "--ignore-scripts", "--no-audit", "--no-fund"],
            work / "source", env, work / "logs/npm.log", deadline), process=True)
        receipt["processes"]["npm"] = npm_result
        validate_lock(work / "source/package-lock.json")
        receipt["lockAfterNpmSha256"] = LOCK_SHA256
        receipt["sourceIntegrity"]["beforeGradle"] = snapshot_source(audit, work, "beforeGradle")
        if not receipt["sourceIntegrity"]["beforeGradle"]["matchesExpectedDiagnostic"]:
            raise ExecutionError("SOURCE_MUTATION")
        if npm_result["exitCode"] != 0 or npm_result["code"] != "PROCESS_FINISHED":
            raise ExecutionError("NPM_INSTALL_FAILED")
        if time.monotonic() >= deadline:
            raise ExecutionError("EXECUTION_DEADLINE")
        receipt["phase"] = "GRADLE_FIRST_OBSERVATION"
        receipt["gradleInvocationAttemptCount"] = 1
        gradle_result = timings.run("GRADLE_FIRST_OBSERVATION", lambda: run_private(
            gradle_command(gradle, work, java_home), work / "source/android", env,
            work / "logs/gradle.log", deadline), process=True)
        receipt["gradleLaunchCount"] = 0 if gradle_result.get("launched") is False else 1
        receipt["processes"]["gradle"] = gradle_result
        receipt["status"] = "GRADLE_FINISHED" if gradle_result["exitCode"] == 0 and gradle_result["code"] == "PROCESS_FINISHED" else "GRADLE_FAILED"
    except (KeyboardInterrupt, SystemExit):
        receipt["status"] = "INTERRUPTED"
        receipt["code"] = "DRIVER_INTERRUPTED"
    except TimeoutError:
        receipt["status"] = "STOPPED"
        receipt["code"] = "OPERATION_TIMEOUT"
    except ExecutionError as error:
        receipt["status"] = "STOPPED"
        receipt["code"] = str(error) if str(error) in DRIVER_ERROR_CODES else "EXECUTION_FAILED"
    except Exception:
        receipt["status"] = "STOPPED"
        receipt["code"] = "EXECUTION_FAILED"
    try:
        collect(work, output, receipt, timings)
    except (KeyboardInterrupt, SystemExit):
        receipt["collectionCode"] = "COLLECTION_INTERRUPTED"
    except Exception:
        receipt["collectionCode"] = "COLLECTION_REJECTED"
    try:
        if audit is not None:
            receipt["sourceIntegrity"]["afterCollection"] = snapshot_source(audit, work, "afterCollection")
            public_json(output / "source-integrity.json", audit)
        receipt["workMeasurements"] = measure_work(work)
    except Exception:
        receipt["integrityCollectionCode"] = "INTEGRITY_COLLECTION_REJECTED"
    receipt["elapsedSeconds"] = round(time.monotonic() - start, 3)
    receipt["timingValid"] = all(row["status"] not in ("RUNNING", "CLOCK_INVALID") for row in timings.records.values())
    receipt["diagnosticSucceeded"] = (receipt.get("status") == "GRADLE_FINISHED" and receipt["taskExecutionCount"] == 1 and
                                       receipt.get("graphStatus") == "GRAPH_RECEIPT_STRUCTURALLY_VALID" and "collectionCode" not in receipt)
    receipt["diagnosticSucceeded"] = (receipt["diagnosticSucceeded"] and receipt["timingValid"] and "integrityCollectionCode" not in receipt and
                                       receipt.get("sourceIntegrity", {}).get("afterCollection", {}).get("matchesExpectedDiagnostic") is True)
    public_json(output / "execution-receipt.json", receipt)
    return 0 if receipt["diagnosticSucceeded"] else 1


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    for option in ("payload", "work-root", "output", "node", "java-home", "android-sdk"):
        parser.add_argument("--" + option, required=True, type=Path)
    args = parser.parse_args(argv)
    return prepare_download_and_run(args.payload, args.work_root, args.output, args.node, args.java_home, args.android_sdk)


if __name__ == "__main__":
    try:
        result = main()
    except Exception:
        print("PUBLIC_EXECUTION_FAILED")
        result = 1
    raise SystemExit(result)
