"""Produce two narrowly scoped diagnostic-copy guard edits in memory only.

Inputs must be exact LF Git blob bytes from the frozen runner. This module does
not read/write files, call Git/Gradle, or normalize source. It does not authorize
execution or prove Groovy semantics. The production guards remain unchanged.
"""
from hashlib import sha256
from typing import Mapping


RUNNER_SHA = "b48b187cc959e177dea71d8363c3daacdee7bfad"
APP_SHA = "0e632c59d775e072936044d5dce247ae74fb8cc2"
PROBE_TASK = ":app:veroryPublicClosureProbe"
PROBE_PROPERTY = "veroryPublicClosureProbe"
CANARY_PATH = "android/app/internal-play-canary.gradle"
TRANSFER_PATH = "android/app/transfer-workspace.gradle"

SOURCE_SHA256 = {
    CANARY_PATH: "48d598b2fd2ff5489a56694c4b560d7691552022095e993bcfb46013696f3ac2",
    TRANSFER_PATH: "8197a934ea0dd781367801873495def9227e8a105a265a31b3d6a8dafd2a0016",
}

_CANARY_OLD = b"    def internalTasks = appTasks.any { it.contains('internalplayrelease') }\n"
_CANARY_NEW = b"""    def publicProbe = findProperty('veroryPublicClosureProbe') == 'true' &&
        gradle.startParameter.taskNames == [':app:veroryPublicClosureProbe'] &&
        appTasks == ['verorypublicclosureprobe']
    def internalTasks = appTasks.any { it.contains('internalplayrelease') } || publicProbe
"""

_TRANSFER_OLD = b"""    if(internalWorkspace.get() && (!tasks.any{it.contains('internalplayrelease')} || tasks.any{!it.contains('internalplayrelease')&&(it.contains('debug')||it.contains('release'))} || findProperty('veroryInternalPlayAccountCanary')!='true'))
"""
_TRANSFER_NEW = b"""    def publicProbe = findProperty('veroryPublicClosureProbe') == 'true' &&
        gradle.startParameter.taskNames == [':app:veroryPublicClosureProbe'] &&
        tasks == ['verorypublicclosureprobe']
    if(internalWorkspace.get() && (!(tasks.any{it.contains('internalplayrelease')} || publicProbe) || tasks.any{!it.contains('internalplayrelease')&&(it.contains('debug')||it.contains('release'))} || findProperty('veroryInternalPlayAccountCanary')!='true'))
"""

_EDITS = {
    CANARY_PATH: (_CANARY_OLD, _CANARY_NEW),
    TRANSFER_PATH: (_TRANSFER_OLD, _TRANSFER_NEW),
}


class GuardPatchError(ValueError):
    """A fixed error code; never includes caller data or source contents."""

    def __init__(self, code: str):
        self.code = code
        super().__init__(code)


def patch_guard(path: str, source: bytes) -> bytes:
    """Return one diagnostic guard; reject every source except the pinned blob.

    The caller owns any later staging. A prepatched, CRLF-normalized, duplicated,
    or otherwise changed source is rejected instead of patched heuristically.
    """
    if not isinstance(path, str) or path not in _EDITS:
        raise GuardPatchError("GUARD_PATH_NOT_ALLOWED")
    if type(source) is not bytes:
        raise GuardPatchError("GUARD_BYTES_REQUIRED")
    if not 0 < len(source) <= 16384:
        raise GuardPatchError("GUARD_SOURCE_SIZE")
    if sha256(source).hexdigest() != SOURCE_SHA256[path]:
        raise GuardPatchError("GUARD_SOURCE_DIGEST")
    before, after = _EDITS[path]
    if source.count(before) != 1 or after in source:
        raise GuardPatchError("GUARD_EDIT_NOT_UNIQUE")
    patched = source.replace(before, after, 1)
    # Keep an explicit inverse check even though the input is digest-pinned.
    if patched.count(after) != 1 or patched.replace(after, before, 1) != source:
        raise GuardPatchError("GUARD_PATCH_NOT_REVERSIBLE")
    return patched


def patch_guards(sources: Mapping[str, bytes]) -> dict[str, bytes]:
    """Return exactly the two required edits, or raise without mutating input."""
    if not isinstance(sources, Mapping) or set(sources) != set(_EDITS):
        raise GuardPatchError("GUARD_SOURCE_SET")
    return {path: patch_guard(path, sources[path]) for path in _EDITS}
