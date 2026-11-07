"""Synthetic fresh-cache fixtures only; no external cache or process execution."""
import hashlib
import json
import os
from pathlib import Path
import stat
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from scripts.hosted_graph02 import cache_observations as cache


class CacheObservations(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(dir=Path(__file__).resolve().parent)
        self.addCleanup(self.tmp.cleanup)
        self.work = Path(self.tmp.name)
        self.base = self.work / cache.CACHE_PATH

    def artifact(self, group="a.example", name="plugin.jar", data=b"synthetic", digest=None):
        path = self.base / group / "plugin" / "1.0" / (digest or "a" * 40) / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return path

    def codes(self, result):
        return [error["errorCode"] for error in result["errors"]]

    def assert_partial(self, result, code):
        self.assertEqual(result["status"], "PARTIAL")
        self.assertTrue(result["partialCollection"])
        self.assertFalse(result["cacheInventoryComplete"])
        self.assertEqual(len(result["artifacts"]), 1)
        self.assertIn(code, self.codes(result))
        self.assertNotIn(str(self.work), json.dumps(result))
        self.assertNotIn("PRIVATE", json.dumps(result))

    def test_complete_safe_schema_and_deterministic_order(self):
        self.artifact(group="z.example")
        self.artifact()
        result = cache.collect_cache_inventory(self.work)
        self.assertEqual(result["status"], "COMPLETE")
        self.assertTrue(result["cacheInventoryComplete"])
        self.assertFalse(result["trusted"])
        self.assertFalse(result["publicClosurePass"])
        self.assertFalse(result["AAB_READY"])
        self.assertEqual(result["provenance"], "FIRST_OBSERVATION_UNVERIFIED")
        self.assertEqual([row["group"] for row in result["artifacts"]], ["a.example", "z.example"])
        self.assertEqual(result["artifacts"][0]["sha256"], hashlib.sha256(b"synthetic").hexdigest())
        self.assertEqual(result["totalBytes"], 18)
        self.assertEqual(result["observedBytesRead"], 18)
        self.assertEqual(result["processedFileCount"], 2)
        self.assertEqual(set(result), {"schemaVersion", "provenance", "trusted", "artifacts", "totalBytes",
            "AAB_READY", "publicClosurePass", "status", "cacheRootObserved", "cacheInventoryComplete",
            "partialCollection", "processedFileCount", "rejectedEntryCount", "visitedEntryCount",
            "observedBytesRead", "errors"})

    def test_missing_root_is_unobserved_not_complete_empty_cache(self):
        for work in (self.work, self.work / "missing"):
            result = cache.collect_cache_inventory(work)
            self.assertEqual(result["status"], "NOT_OBSERVED")
            self.assertIsNone(result["cacheInventoryComplete"])
            self.assertIsNone(result["totalBytes"])
            self.assertFalse(result["cacheRootObserved"])

    def test_existing_empty_root_is_complete(self):
        self.base.mkdir(parents=True)
        result = cache.collect_cache_inventory(self.work)
        self.assertTrue(result["cacheInventoryComplete"])
        self.assertEqual(result["totalBytes"], 0)

    def test_good_rows_survive_invalid_name_without_private_string(self):
        self.artifact()
        self.artifact(group="z.example", name="PRIVATE=credential.jar")
        result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_ARTIFACT_NAME")
        self.assertEqual(result["processedFileCount"], 2)
        self.assertEqual(result["rejectedEntryCount"], 1)

    def test_wrong_depth(self):
        self.artifact()
        (self.base / "z.PRIVATE").write_bytes(b"PRIVATE")
        self.assert_partial(cache.collect_cache_inventory(self.work), "CACHE_PATH_DEPTH")

    def test_deep_directory_never_descended(self):
        self.artifact()
        directory = self.base / "z.example/plugin/1.0" / ("a" * 40) / "extra/PRIVATE"
        directory.mkdir(parents=True)
        self.assert_partial(cache.collect_cache_inventory(self.work), "CACHE_PATH_DEPTH")

    def test_wrong_hash_and_coordinate(self):
        self.artifact()
        self.artifact(group="z.example", digest="a" * 41)
        self.artifact(group="zz.PRIVATE=token")
        result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_HASH_DIRECTORY")
        self.assertIn("CACHE_COORDINATE", self.codes(result))

    def test_file_count_limit_preserves_prior_record(self):
        self.artifact()
        self.artifact(group="z.example")
        result = cache.collect_cache_inventory(self.work, max_files=1)
        self.assert_partial(result, "CACHE_FILE_COUNT_LIMIT")
        self.assertEqual(result["observedBytesRead"], 9)

    def test_byte_limit_preserves_prior_record_and_bounds_reads(self):
        self.artifact()
        self.artifact(group="z.example")
        result = cache.collect_cache_inventory(self.work, max_bytes=9)
        self.assert_partial(result, "CACHE_BYTE_LIMIT")
        self.assertEqual(result["observedBytesRead"], 9)
        self.assertEqual(result["totalBytes"], 9)

    def test_entry_limit_bounds_scan(self):
        self.artifact()
        result = cache.collect_cache_inventory(self.work, max_entries=2)
        self.assertFalse(result["cacheInventoryComplete"])
        self.assertEqual(result["visitedEntryCount"], 2)
        self.assertIn("CACHE_ENTRY_COUNT_LIMIT", self.codes(result))

    def test_timeout_is_fixed_incomplete(self):
        self.artifact()
        result = cache.collect_cache_inventory(self.work, max_seconds=0)
        self.assertFalse(result["cacheInventoryComplete"])
        self.assertIn("CACHE_TIME_LIMIT", self.codes(result))

    def test_bad_limits_and_relative_work_are_safe(self):
        for limits in ({"max_files": -1}, {"max_bytes": True}, {"max_seconds": float("nan")}):
            self.assertIn("CACHE_INVALID_LIMIT", self.codes(cache.collect_cache_inventory(self.work, **limits)))
        self.assertIn("CACHE_WORK_PATH", self.codes(cache.collect_cache_inventory(Path("PRIVATE/../cache"))))

    def test_open_read_failure_keeps_good_record(self):
        self.artifact()
        bad = self.artifact(group="z.example")
        original = os.open
        def fail(path, *args, **kwargs):
            if Path(path) == bad:
                raise PermissionError("PRIVATE")
            return original(path, *args, **kwargs)
        with patch.object(cache.os, "open", side_effect=fail):
            result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_READ_FAILED")

    def test_hash_failure_keeps_good_record(self):
        self.artifact()
        self.artifact(group="z.example")
        original = hashlib.sha256
        calls = 0
        def fail():
            nonlocal calls
            calls += 1
            if calls == 2:
                raise RuntimeError("PRIVATE")
            return original()
        with patch.object(cache.hashlib, "sha256", side_effect=fail):
            result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_HASH_FAILED")

    def test_interrupted_entry_keeps_good_record(self):
        self.artifact()
        bad = self.artifact(group="z.example")
        original = Path.lstat
        def fail(path, *args, **kwargs):
            if path == bad:
                raise FileNotFoundError("PRIVATE")
            return original(path, *args, **kwargs)
        with patch.object(Path, "lstat", new=fail):
            result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_ENTRY_INTERRUPTED")

    def test_traversal_failure_keeps_good_record(self):
        self.artifact()
        bad = self.artifact(group="z.example").parent
        original = os.scandir
        def fail(path):
            if Path(path) == bad:
                raise PermissionError("PRIVATE")
            return original(path)
        with patch.object(cache.os, "scandir", side_effect=fail):
            result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_TRAVERSAL_FAILED")

    def test_interrupted_scan_retains_already_yielded_good_entry(self):
        artifact = self.artifact()
        original = os.scandir
        class InterruptedScan:
            def __enter__(self):
                return self
            def __exit__(self, *args):
                return False
            def __iter__(self):
                yield SimpleNamespace(name=artifact.name)
                raise OSError("PRIVATE")
        def fail(path):
            return InterruptedScan() if Path(path) == artifact.parent else original(path)
        with patch.object(cache.os, "scandir", side_effect=fail):
            result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_TRAVERSAL_FAILED")

    def test_stream_read_failure_keeps_prior_artifact(self):
        self.artifact()
        self.artifact(group="z.example")
        original = os.fdopen
        calls = 0
        class FailedRead:
            def __init__(self, stream):
                self.stream = stream
            def __enter__(self):
                return self
            def __exit__(self, *args):
                self.stream.close()
            def fileno(self):
                return self.stream.fileno()
            def read(self, size):
                raise OSError("PRIVATE")
        def fail(*args, **kwargs):
            nonlocal calls
            calls += 1
            stream = original(*args, **kwargs)
            return FailedRead(stream) if calls == 2 else stream
        with patch.object(cache.os, "fdopen", side_effect=fail):
            result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_READ_FAILED")

    def test_file_mutation_during_read_rejects_row(self):
        self.artifact()
        bad = self.artifact(group="z.example")
        original = os.fstat
        calls = 0
        def changed(fd):
            nonlocal calls
            calls += 1
            if calls == 4:
                bad.write_bytes(b"PRIVATE mutation")
            return original(fd)
        with patch.object(cache.os, "fstat", side_effect=changed):
            result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_ENTRY_CHANGED")

    def test_unexpected_late_exception_preserves_good_record(self):
        self.artifact()
        bad = self.artifact(group="z.example")
        original = Path.lstat
        def fail(path, *args, **kwargs):
            if path == bad:
                raise RuntimeError("PRIVATE")
            return original(path, *args, **kwargs)
        with patch.object(Path, "lstat", new=fail):
            result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_COLLECTION_FAILED")

    def test_mocked_reparse_ancestor_is_not_traversed(self):
        self.artifact()
        target = self.work / "gradle-home"
        original = Path.lstat
        def linked(path, *args, **kwargs):
            if path == target:
                return SimpleNamespace(st_mode=stat.S_IFDIR, st_file_attributes=0x400)
            return original(path, *args, **kwargs)
        with patch.object(Path, "lstat", new=linked), patch.object(cache.os, "scandir") as scan:
            result = cache.collect_cache_inventory(self.work)
        scan.assert_not_called()
        self.assertIn("CACHE_LINK", self.codes(result))
        self.assertFalse(result["cacheInventoryComplete"])

    def test_real_hardlink_is_rejected_without_read(self):
        self.artifact()
        target = self.work / "PRIVATE"
        target.write_bytes(b"PRIVATE")
        linked = self.base / "z.example/plugin/1.0" / ("a" * 40) / "plugin.jar"
        linked.parent.mkdir(parents=True)
        try:
            os.link(target, linked)
        except OSError:
            self.skipTest("Platform does not grant creation of hard links")
        self.assert_partial(cache.collect_cache_inventory(self.work), "CACHE_LINK")

    def test_mocked_hardlink_is_rejected_before_read(self):
        self.artifact()
        bad = self.artifact(group="z.example")
        original = Path.lstat
        def linked(path, *args, **kwargs):
            if path == bad:
                return SimpleNamespace(st_mode=stat.S_IFREG, st_file_attributes=0, st_nlink=2)
            return original(path, *args, **kwargs)
        with patch.object(Path, "lstat", new=linked):
            result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_LINK")
        self.assertEqual(result["observedBytesRead"], 9)

    def test_real_symbolic_link_is_rejected_when_platform_permits(self):
        self.artifact()
        target = self.work / "PRIVATE"
        target.mkdir()
        try:
            (self.base / "z.example").symlink_to(target, target_is_directory=True)
        except OSError:
            self.skipTest("Platform does not grant creation of symbolic links")
        self.assert_partial(cache.collect_cache_inventory(self.work), "CACHE_LINK")

    def test_error_aggregation_has_only_fixed_fields(self):
        self.artifact(name="PRIVATE=one.jar")
        self.artifact(name="PRIVATE=two.jar")
        result = cache.collect_cache_inventory(self.work)
        self.assertEqual(result["errors"], [{"errorCode": "CACHE_ARTIFACT_NAME", "stage": "PATH_VALIDATION", "count": 2}])
        self.assertNotIn("PRIVATE", json.dumps(result))

    def test_valid_shaped_credentials_are_not_published_in_any_coordinate_field(self):
        self.artifact()
        markers = ("ghp_" + "A" * 40, "github_pat_" + "B" * 40,
                   "sk-" + "C" * 40, "token-PRIVATE", "password_PRIVATE",
                   "secret.PRIVATE", "api_key-PRIVATE", "AKIA" + "D" * 16)
        # Every string passes the public character syntax, so this specifically
        # covers credential screening rather than malformed-path rejection.
        for index, marker in enumerate(markers):
            self.assertIsNotNone(cache.COORD.fullmatch(marker))
            for field in range(4):
                values = ["z.example", "plugin", "1.0", "plugin.jar"]
                values[field] = marker
                path = self.base / values[0] / values[1] / values[2] / (f"{index:040x}") / values[3]
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(b"PRIVATE")
        result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_PUBLIC_TOKEN_REJECTED")
        encoded = json.dumps(result)
        for marker in markers:
            self.assertNotIn(marker, encoded)
        self.assertEqual(result["observedBytesRead"], 9)

    def test_embedded_credential_marker_in_filename_is_not_echoed(self):
        self.artifact()
        marker = "plugin-ghp_" + "A" * 40 + ".jar"
        self.artifact(group="z.example", name=marker)
        result = cache.collect_cache_inventory(self.work)
        self.assert_partial(result, "CACHE_PUBLIC_TOKEN_REJECTED")
        self.assertNotIn(marker, json.dumps(result))


if __name__ == "__main__":
    unittest.main()
