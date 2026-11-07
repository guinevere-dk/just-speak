"""Bounded, inert error observations; log syntax is not proof of root cause.

Only fixed schema keys, codes and explicitly known public module IDs leave this
module. Legacy regular expressions remain *inferred* signals for compatibility.
An observed error kind does not confirm autolinking failure or causality.
"""
from pathlib import Path
import re
import stat


MAX_LOG_BYTES = 1024 * 1024
PHASES = frozenset({
    "HOSTED_PREFLIGHT", "PREPARE_PUBLIC_SOURCE", "VERIFY_HOSTED_TOOLS",
    "DOWNLOAD_PINNED_GRADLE", "INSTALL_LOCKED_PUBLIC_NPM",
    "GRADLE_FIRST_OBSERVATION", "ERROR_CLASSIFICATION", "CACHE_COLLECTION",
})
PROCESS_STATUSES = frozenset({
    "PROCESS_FINISHED", "EXECUTION_DEADLINE", "PROCESS_OUTPUT_LIMIT",
    "PROCESS_NOT_STARTED", "PROCESS_START_FAILED", "PROCESS_LAUNCH_FAILED",
    "PROCESS_INTERRUPTED", "PROCESS_LOG_IO_FAILED", "PROCESS_SUPERVISION_FAILED",
})
# Exact require.resolve targets in android/settings.gradle, and their packages.
# No names are learned from logs, local environment, paths or package metadata.
PUBLIC_MODULE_IDS = frozenset({
    "expo", "expo/package.json", "expo-modules-autolinking",
    "expo-modules-autolinking/package.json", "react-native",
    "react-native/package.json", "@react-native/gradle-plugin",
    "@react-native/gradle-plugin/package.json",
})
LEGACY_PATTERNS = (
    ("SDK_LOCATION_MISSING", r"SDK location not found|ANDROID_HOME.*not set"),
    ("JDK_TOOLCHAIN_UNAVAILABLE", r"Cannot find a Java installation|No matching toolchains|toolchain.*download.*disabled"),
    ("PUBLIC_DEPENDENCY_UNRESOLVED", r"Could not resolve|Could not find .*:[^\s]+:[^\s]+|DEPENDENCY_UNRESOLVED"),
    ("DIAGNOSTIC_SCOPE_REJECTED", r"PUBLIC_PROBE_UNEXPECTED_APPLICATION_TASK|PUBLIC_PROBE_TASK_SCOPE"),
    ("FROZEN_SOURCE_GUARD_REJECTED", r"TRANSFER_WORKSPACE_REQUIRES_|INTERNAL_PLAY_.*REQUIRES|VERIFICATION_CLIENT_REQUIRES_"),
    ("GROOVY_SCRIPT_COMPILATION_FAILED", r"MultipleCompilationErrorsException|Could not compile (?:settings|build|initialization) (?:file|script)|startup failed:"),
    ("GRADLE_PLUGIN_UNAVAILABLE", r"UnknownPluginException|Plugin \[id:.*\] was not found"),
    ("NODE_AUTOLINKING_FAILED", r"Cannot find module|ERR_MODULE_NOT_FOUND|autolink[^\r\n]{0,180}(?:failed|error)|expo-modules-autolinking[^\r\n]{0,180}exit"),
    ("GRADLE_MEMORY_FAILURE", r"OutOfMemoryError|Java heap space"),
)
# Anchored, case-sensitive diagnostic forms. General phrases stay inferred only.
ERROR_PATTERNS = (
    ("NODE_MODULE_NOT_FOUND", r"^\s*(?:> )?Error(?: \[ERR_MODULE_NOT_FOUND\])?: Cannot find (?:module|package) ['\"][^'\"\r\n]{1,512}['\"](?:\s|$)"),
    ("GROOVY_COMPILATION_ERROR", r"^\s*(?:> |Caused by: )?org\.codehaus\.groovy\.control\.MultipleCompilationErrorsException(?::|$)"),
    ("GRADLE_UNKNOWN_PLUGIN", r"^\s*(?:> |Caused by: )?org\.gradle\.api\.plugins\.UnknownPluginException(?::|$)"),
    ("JAVA_OUT_OF_MEMORY", r"^\s*(?:> |Caused by: |Exception in thread \"[^\"\r\n]{1,80}\" )?java\.lang\.OutOfMemoryError(?::|$)"),
    ("ANDROID_SDK_LOCATION_MISSING", r"^\s*(?:> )?SDK location not found\.(?:\s|$)"),
)
ERROR_KINDS = frozenset(code for code, _ in ERROR_PATTERNS)
LOG_STATUSES = frozenset({"READ", "EMPTY", "MISSING", "NOT_PROVIDED", "UNREADABLE", "NONREGULAR", "SIZE_LIMIT"})
_MODULE_ERROR = re.compile(ERROR_PATTERNS[0][1], re.MULTILINE)
_MODULE_NAME = re.compile(r"Cannot find (?:module|package) (['\"])([^'\"\r\n]{1,512})\1(?:\s|$)")


def _read_log(log):
    if log is None:
        return "NOT_PROVIDED", ""
    try:
        path = Path(log)
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or getattr(info, "st_file_attributes", 0) & 0x400:
            return "NONREGULAR", ""
        if info.st_size > MAX_LOG_BYTES:
            return "SIZE_LIMIT", ""
        with path.open("rb") as stream:
            raw = stream.read(MAX_LOG_BYTES + 1)
        if len(raw) > MAX_LOG_BYTES:
            return "SIZE_LIMIT", ""
        return ("READ" if raw else "EMPTY"), raw.decode("utf-8", errors="replace")
    except FileNotFoundError:
        return "MISSING", ""
    except (OSError, ValueError, TypeError):
        return "UNREADABLE", ""


def _process(result):
    if result is None:
        return "NOT_OBSERVED", None, True
    if type(result) is not dict:
        return "UNKNOWN", None, False
    code, exit_code = result.get("code"), result.get("exitCode")
    code_valid = type(code) is str and code in PROCESS_STATUSES
    # Include unsigned Windows DWORD exit statuses, exclude bool and coercions.
    exit_valid = exit_code is None or type(exit_code) is int and -(2 ** 31) <= exit_code <= 2 ** 32 - 1
    valid = code_valid and exit_valid
    if code == "PROCESS_FINISHED" and exit_code is None:
        valid = False
    if code in ("PROCESS_NOT_STARTED", "PROCESS_START_FAILED", "PROCESS_LAUNCH_FAILED") and exit_code is not None:
        valid = False
    return (code if valid else "UNKNOWN"), (exit_code if exit_valid else None), valid


def observe_failure(log, phase, process_result):
    """Observe one supplied private log, without exporting matched text.

    phase is an allowlisted phase or UNKNOWN. process_result accepts the driver's
    code/exitCode fields; all other fields are ignored. None means not observed,
    not success. Missing/empty/oversize/unreadable logs keep errorKinds empty and
    observationStatus UNKNOWN. Arrays are deduplicated and bounded by fixed sets.
    """
    log_status, content = _read_log(log)
    process_status, exit_code, valid = _process(process_result)
    kinds = [code for code, pattern in ERROR_PATTERNS if re.search(pattern, content, re.MULTILINE)]
    modules = set()
    for match in _MODULE_ERROR.finditer(content):
        name_match = _MODULE_NAME.search(match.group())
        if name_match and name_match.group(2) in PUBLIC_MODULE_IDS:
            modules.add(name_match.group(2))
    return {
        "schemaVersion": 1,
        "phase": phase if type(phase) is str and phase in PHASES else "UNKNOWN",
        "processStatus": process_status,
        "exitCode": exit_code,
        "processResultValid": valid,
        "logStatus": log_status,
        "observationStatus": "OBSERVED_ERROR_KINDS" if kinds else "UNKNOWN",
        "errorKinds": kinds,
        "moduleIds": sorted(modules),
        "inferredSignals": [code for code, pattern in LEGACY_PATTERNS if re.search(pattern, content, re.I)],
    }


def classify_failure(log):
    """Legacy compatibility categories; every returned category is inferred."""
    return observe_failure(log, "UNKNOWN", None)["inferredSignals"] or ["GRADLE_FAILURE_UNCLASSIFIED"]
