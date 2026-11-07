"""Offline source/text checks and Python predicate models, NOT Groovy execution.

The only subprocess reads immutable blobs from the local Git object database.
No Gradle, source edit, download, installation, or CI dispatch occurs here.
"""
import hashlib
from pathlib import Path
import subprocess
import unittest

from scripts.hosted_graph.guard_patch import (
    APP_SHA, CANARY_PATH, GuardPatchError, PROBE_TASK, RUNNER_SHA,
    SOURCE_SHA256, TRANSFER_PATH, patch_guard, patch_guards,
)


ROOT = Path(__file__).resolve().parents[2]
PATHS = (CANARY_PATH, TRANSFER_PATH)


def public_probe_model(enabled, requested, app_tasks):
    """Model only the added boolean predicate; no claim of Gradle evaluation."""
    return (enabled == "true" and requested == [PROBE_TASK]
            and [name.lower() for name in app_tasks] == ["verorypublicclosureprobe"])


def canary_model(app_tasks, *, patched, probe="true", requested=None,
                 canary=True, transfer=True, verification=True, ai=True,
                 billing=True, unsigned=False, candidate=88):
    """Python model of relevant frozen conditions with already-parsed flags."""
    tasks = [name.lower() for name in app_tasks]
    requested = [PROBE_TASK] if requested is None else requested
    internal = any("internalplayrelease" in name for name in tasks)
    if patched:
        internal = internal or public_probe_model(probe, requested, app_tasks)
    other = any("internalplayrelease" not in name and
                ("debug" in name or "release" in name) for name in tasks)
    return not (
        billing and (not verification or not ai or unsigned)
        or ai and (not verification or unsigned)
        or verification and (not canary or not transfer)
        or (canary or verification or ai or billing or unsigned or candidate is not None)
        and (not internal or other)
        or internal and not canary
        or internal and not unsigned and candidate is None
    )


def transfer_model(app_tasks, *, patched, probe="true", requested=None,
                   internal=True, canary="true"):
    """Python model of the internal transfer guard; debug text stays identical."""
    tasks = [name.lower() for name in app_tasks]
    requested = [PROBE_TASK] if requested is None else requested
    has_internal = any("internalplayrelease" in name for name in tasks)
    if patched:
        has_internal = has_internal or public_probe_model(probe, requested, app_tasks)
    other = any("internalplayrelease" not in name and
                ("debug" in name or "release" in name) for name in tasks)
    return not (internal and (not has_internal or other or canary != "true"))


class FrozenGuardStaticTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sources = {
            path: subprocess.check_output(["git", "show", f"{RUNNER_SHA}:{path}"], cwd=ROOT)
            for path in PATHS
        }

    def test_frozen_sources_match_exact_hash_and_app_blobs(self):
        for path, raw in self.sources.items():
            with self.subTest(path=path):
                self.assertEqual(hashlib.sha256(raw).hexdigest(), SOURCE_SHA256[path])
                self.assertNotIn(b"\r", raw)
                self.assertEqual(raw, subprocess.check_output(
                    ["git", "show", f"{APP_SHA}:{path}"], cwd=ROOT))

    def test_patch_does_not_mutate_input_or_working_files(self):
        sources_before = dict(self.sources)
        checkout_before = {path: (ROOT / path).read_bytes() for path in PATHS}
        result = patch_guards(self.sources)
        self.assertEqual(self.sources, sources_before)
        self.assertEqual({path: (ROOT / path).read_bytes() for path in PATHS}, checkout_before)
        self.assertEqual(set(result), set(PATHS))
        for path in PATHS:
            self.assertNotEqual(result[path], self.sources[path])

    def test_only_two_reviewable_reversible_edits(self):
        expected_old = {
            CANARY_PATH: "    def internalTasks = appTasks.any { it.contains('internalplayrelease') }\n",
            TRANSFER_PATH: "    if(internalWorkspace.get() && (!tasks.any{it.contains('internalplayrelease')} || tasks.any{!it.contains('internalplayrelease')&&(it.contains('debug')||it.contains('release'))} || findProperty('veroryInternalPlayAccountCanary')!='true'))\n",
        }
        for path, source in self.sources.items():
            with self.subTest(path=path):
                patched = patch_guard(path, source).decode("utf-8")
                task_variable = "appTasks" if path == CANARY_PATH else "tasks"
                predicate = (
                    "    def publicProbe = findProperty('veroryPublicClosureProbe') == 'true' &&\n"
                    "        gradle.startParameter.taskNames == [':app:veroryPublicClosureProbe'] &&\n"
                    f"        {task_variable} == ['verorypublicclosureprobe']\n"
                )
                self.assertEqual(patched.count(predicate), 1)
                inverse = patched.replace(predicate, "", 1)
                if path == CANARY_PATH:
                    inverse = inverse.replace(
                        "    def internalTasks = appTasks.any { it.contains('internalplayrelease') } || publicProbe\n",
                        expected_old[path], 1)
                else:
                    inverse = inverse.replace(
                        "!(tasks.any{it.contains('internalplayrelease')} || publicProbe)",
                        "!tasks.any{it.contains('internalplayrelease')}", 1)
                self.assertEqual(inverse.encode("utf-8"), source)

    def test_no_new_flags_signing_edits_or_disabled_guards(self):
        for path, source in self.sources.items():
            patched = patch_guard(path, source)
            for marker in (b"veroryInternalPlayUnsignedPreview", b"signingConfig",
                           b"throw new GradleException", b"verifyPlayUploadSigning",
                           b"veroryInternalPlayAccountBilling", b"veroryInternalPlayAccountCanary"):
                with self.subTest(path=path, marker=marker):
                    self.assertEqual(source.count(marker), patched.count(marker))
            self.assertNotIn(b"enabled = false", patched)
            self.assertNotIn(b"setTaskNames", patched)
            self.assertNotIn(b"setExcludedTaskNames", patched)

    def test_changed_duplicate_normalized_and_prepatched_sources_rejected(self):
        for path, source in self.sources.items():
            changes = (source + b"\n", source + source, source.replace(b"\n", b"\r\n"),
                       patch_guard(path, source), source.replace(b"true", b"false", 1))
            for changed in changes:
                with self.subTest(path=path, digest=hashlib.sha256(changed).hexdigest()):
                    with self.assertRaisesRegex(GuardPatchError, "GUARD_SOURCE_DIGEST"):
                        patch_guard(path, changed)

    def test_rejects_wrong_path_type_size_and_source_set(self):
        for path in ("android/app/build.gradle", "../" + CANARY_PATH, None):
            with self.assertRaisesRegex(GuardPatchError, "GUARD_PATH_NOT_ALLOWED"):
                patch_guard(path, self.sources[CANARY_PATH])
        with self.assertRaisesRegex(GuardPatchError, "GUARD_BYTES_REQUIRED"):
            patch_guard(CANARY_PATH, self.sources[CANARY_PATH].decode())
        for raw in (b"", b"x" * 16385):
            with self.assertRaisesRegex(GuardPatchError, "GUARD_SOURCE_SIZE"):
                patch_guard(CANARY_PATH, raw)
        for supplied in ({}, {CANARY_PATH: self.sources[CANARY_PATH]},
                         {**self.sources, "extra": b""}, None):
            with self.assertRaisesRegex(GuardPatchError, "GUARD_SOURCE_SET"):
                patch_guards(supplied)


class GuardPredicateModelTests(unittest.TestCase):
    """These tests are predicate models, not a Gradle/Groovy runtime check."""

    def test_original_two_guards_reject_exact_probe_and_both_edits_allow_model(self):
        tasks = ["veroryPublicClosureProbe"]
        for model in (canary_model, transfer_model):
            self.assertFalse(model(tasks, patched=False))
            self.assertTrue(model(tasks, patched=True))

    def test_exception_requires_exact_property_request_and_single_app_task(self):
        invalid = (
            {"probe": "false"}, {"probe": True}, {"probe": "TRUE"}, {"probe": None},
            {"requested": ["veroryPublicClosureProbe"]},
            {"requested": [":app:veroryPublicClosureProbeAlias"]},
            {"requested": [PROBE_TASK, ":app:help"]}, {"requested": []},
        )
        for model in (canary_model, transfer_model):
            for options in invalid:
                with self.subTest(model=model.__name__, options=options):
                    self.assertFalse(model(["veroryPublicClosureProbe"], patched=True, **options))
            for tasks in ([], ["veroryPublicClosureProbe", "help"],
                          ["veroryPublicClosureProbe", "assembleDebug"],
                          ["veroryPublicClosureProbeAlias"], ["help"]):
                with self.subTest(model=model.__name__, tasks=tasks):
                    self.assertFalse(model(tasks, patched=True))

    def test_signed_release_flags_and_canary_requirements_remain(self):
        tasks = ["veroryPublicClosureProbe"]
        for options in ({"unsigned": True}, {"canary": False}, {"transfer": False},
                        {"verification": False}, {"ai": False}, {"candidate": None}):
            with self.subTest(options=options):
                self.assertFalse(canary_model(tasks, patched=True, **options))
        self.assertFalse(transfer_model(tasks, patched=True, canary="false"))

    def test_nonprobe_original_guard_behavior_is_preserved_in_model(self):
        scenarios = (["bundleInternalPlayRelease"], ["assembleRelease"],
                     ["assembleDebug"], ["help"], [],
                     ["bundleInternalPlayRelease", "assembleDebug"],
                     ["bundleInternalPlayRelease", "help"])
        for model in (canary_model, transfer_model):
            for tasks in scenarios:
                with self.subTest(model=model.__name__, tasks=tasks):
                    self.assertEqual(model(tasks, patched=False, probe="false"),
                                     model(tasks, patched=True, probe="false"))


if __name__ == "__main__":
    unittest.main()
