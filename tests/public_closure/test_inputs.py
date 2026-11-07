"""Offline reproductions for explicit public input and npm archive attestation."""
import base64
import hashlib
import io
import json
import os
from pathlib import Path
import stat
import tarfile
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from scripts.aab88_public.inputs import InputValidationError, attest_npm_archive, plan_public_inputs, read_public_file


def archive(entries=None, manifest=None):
    result = io.BytesIO()
    with tarfile.open(fileobj=result, mode="w:gz") as tar:
        data = json.dumps(manifest or {"name": "example-public", "version": "1.2.3"}).encode()
        item = tarfile.TarInfo("package/package.json")
        item.size = len(data)
        tar.addfile(item, io.BytesIO(data))
        for name, content, kind in entries or []:
            item = tarfile.TarInfo(name)
            item.type = kind
            if kind == tarfile.REGTYPE:
                item.size = len(content)
                tar.addfile(item, io.BytesIO(content))
            else:
                item.linkname = "package/package.json"
                tar.addfile(item)
    return result.getvalue()


def attest(data, **overrides):
    args = dict(resolved_url="https://registry.npmjs.org/example-public/-/example-public-1.2.3.tgz",
                integrity="sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode(),
                package_name="example-public", version="1.2.3")
    args.update(overrides)
    return attest_npm_archive(data, **args)


class PublicInputTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="aab88-public-input-test-", dir=Path(__file__).parent)
        def cleanup():
            target = Path(self.temp.name).resolve()
            if target.parent != Path(__file__).parent.resolve() or not target.name.startswith('aab88-public-input-test-'):
                raise AssertionError('Unsafe synthetic test cleanup')
            self.temp.cleanup()
        self.addCleanup(cleanup)
        self.root = Path(self.temp.name)
        (self.root / "archive.tgz").write_bytes(b"synthetic-public-archive")

    def test_multiple_explicit_locations_form_plan_without_copying(self):
        second = self.root / "second"
        second.mkdir()
        (second / "cache.jar").write_bytes(b"synthetic-public-jar")
        plan = plan_public_inputs({"npm": self.root, "gradle": second}, [
            {"root": "npm", "source": "archive.tgz", "destination": "npm/archive.tgz"},
            {"root": "gradle", "source": "cache.jar", "destination": "gradle/cache.jar"},
        ])
        self.assertEqual(plan["status"], "PLAN_ONLY")
        self.assertEqual(len(plan["files"]), 2)
        self.assertEqual(plan["files"][0]["sha256"], hashlib.sha256(b"synthetic-public-archive").hexdigest())
        self.assertFalse((self.root / "npm").exists())

    def test_no_directory_scan(self):
        with patch("os.scandir", side_effect=AssertionError("scan forbidden")), patch.object(Path, "rglob", side_effect=AssertionError("scan forbidden")):
            self.assertEqual(read_public_file(self.root, "archive.tgz"), b"synthetic-public-archive")

    def test_inventory_requires_explicit_approved_root(self):
        with self.assertRaises(InputValidationError):
            plan_public_inputs({"public": self.root}, [{"root": "other", "source": "archive.tgz", "destination": "archive.tgz"}])

    def test_traversal_url_private_and_platform_alias_paths_rejected_before_read(self):
        for path in ["../archive.tgz", "/archive.tgz", "C:/archive.tgz", "dir\\archive.tgz", "a//b.jar", "a/./b.jar", "a/../b.jar",
                     "https://user:password@host/file", ".env", ".npmrc", "credentials.json", "google-services.json", "keys/signing.jks",
                     "recording.m4a", "local.sqlite", "a:stream", "CON.jar", "archive.tgz.", "archive.tgz ", "a\x00b"]:
            with self.subTest(path=path), self.assertRaises(InputValidationError):
                read_public_file(self.root, path)

    def test_destination_collision_and_ancestor_collision_rejected(self):
        for first, second in [("x/a.tgz", "X/A.tgz"), ("x", "x/a.tgz"), ("x/a.tgz", "x")]:
            with self.subTest(destinations=(first, second)), self.assertRaises(InputValidationError):
                plan_public_inputs({"p": self.root}, [
                    {"root": "p", "source": "archive.tgz", "destination": first},
                    {"root": "p", "source": "archive.tgz", "destination": second},
                ])

    def test_inventory_digest_mismatch_and_size_bound(self):
        with self.assertRaises(InputValidationError):
            plan_public_inputs({"p": self.root}, [{"root": "p", "source": "archive.tgz", "destination": "a.tgz", "sha256": "0" * 64}])
        with self.assertRaises(InputValidationError):
            read_public_file(self.root, "archive.tgz", max_bytes=2)

    def test_approved_private_root_is_rejected_before_file_open(self):
        with patch('os.open', side_effect=AssertionError('Private root must not be opened')), self.assertRaises(InputValidationError):
            read_public_file(self.root / '.aws', 'config.json')

    def test_hardlink_and_reparse_metadata_rejected(self):
        # Reparse rejection is deterministic on every test OS, without creating a real junction.
        fake = type("FileStat", (), {"st_file_attributes": 0x400})()
        with patch("os.lstat", return_value=fake), self.assertRaises(InputValidationError):
            read_public_file(self.root, "archive.tgz")
        original_lstat = os.lstat
        def hardlinked(path):
            if Path(path) == self.root / "archive.tgz":
                return SimpleNamespace(st_file_attributes=0, st_mode=stat.S_IFREG, st_nlink=2)
            return original_lstat(path)
        with patch('os.lstat', side_effect=hardlinked), patch('os.open', side_effect=AssertionError('Must reject before reading')), self.assertRaises(InputValidationError):
            read_public_file(self.root, "archive.tgz")


class NpmAttestationTests(unittest.TestCase):
    def test_valid_archive_identity_hash_and_no_extraction_or_lifecycle(self):
        data = archive([("package/index.js", b"synthetic", tarfile.REGTYPE)],
                       {"name": "example-public", "version": "1.2.3", "scripts": {"postinstall": "never run"}})
        with patch.object(tarfile.TarFile, "extractall", side_effect=AssertionError("extraction forbidden")), patch("subprocess.run", side_effect=AssertionError("execution forbidden")):
            result = attest(data)
        self.assertEqual(result["status"], "ARCHIVE_ATTESTED_ONLY")
        self.assertEqual(result["package_name"], "example-public")
        self.assertEqual(result["sha256"], hashlib.sha256(data).hexdigest())
        self.assertEqual(result["members"], 2)

    def test_scoped_package_and_explicit_alias(self):
        data = archive(manifest={"name": "@public/pkg", "version": "1.2.3"})
        result = attest(data, package_name="@public/pkg", resolved_url="https://registry.npmjs.org/@public/pkg/-/pkg-1.2.3.tgz",
                        install_name="local-alias", alias="npm:@public/pkg@1.2.3")
        self.assertEqual(result["install_name"], "local-alias")
        for alias in [None, "npm:wrong@1.2.3", "npm:@public/pkg@2.0.0"]:
            with self.subTest(alias=alias), self.assertRaises(InputValidationError):
                attest(data, package_name="@public/pkg", resolved_url="https://registry.npmjs.org/@public/pkg/-/pkg-1.2.3.tgz", install_name="local-alias", alias=alias)

    def test_integrity_and_registry_binding(self):
        data = archive()
        for integrity in ["", "sha1-abc", "sha512-" + "A" * 88, "sha512-%%%", "sha512-a sha512-b"]:
            with self.subTest(integrity=integrity), self.assertRaises(InputValidationError):
                attest(data, integrity=integrity)
        for url in ["http://registry.npmjs.org/example-public/-/example-public-1.2.3.tgz", "https://user:pass@registry.npmjs.org/a",
                    "https://registry.npmjs.org.evil/a", "https://registry.npmjs.org:443/a", "https://registry.npmjs.org/example-public/-/example-public-1.2.3.tgz?token=secret",
                    "https://registry.npmjs.org/a/../example-public/-/example-public-1.2.3.tgz", "https://registry.npmjs.org/%2e%2e/a"]:
            with self.subTest(url=url), self.assertRaises(InputValidationError):
                attest(data, resolved_url=url)

    def test_manifest_name_version_and_duplicate_manifest(self):
        for manifest in [{"name": "wrong", "version": "1.2.3"}, {"name": "example-public", "version": "2.0.0"}]:
            with self.subTest(manifest=manifest), self.assertRaises(InputValidationError):
                attest(archive(manifest=manifest))
        with self.assertRaises(InputValidationError):
            attest(archive([("package/package.json", b"{}", tarfile.REGTYPE)]))

    def test_tar_traversal_links_devices_casecollisions_and_private_files(self):
        cases = [[(name, b"x", tarfile.REGTYPE)] for name in ["../evil", "/absolute", "package/../evil", "package/a\\b", "other/index.js", "package/.env", "package/key.pem", "package/CON", "package/index.js:stream"]]
        cases += [[("package/link", b"", kind)] for kind in [tarfile.SYMTYPE, tarfile.LNKTYPE, tarfile.CHRTYPE, tarfile.FIFOTYPE]]
        cases += [[("package/File.js", b"x", tarfile.REGTYPE), ("package/file.js", b"y", tarfile.REGTYPE)],
                  [("package/node", b"x", tarfile.REGTYPE), ("package/node/child.js", b"x", tarfile.REGTYPE)]]
        for entries in cases:
            with self.subTest(entries=entries), self.assertRaises(InputValidationError):
                attest(archive(entries))

    def test_archive_resource_bounds_and_bad_payload(self):
        data = archive([("package/huge.txt", b"a" * 5000, tarfile.REGTYPE)])
        for bounds in [{"max_archive_bytes": 10}, {"max_unpacked_bytes": 1024}, {"max_members": 1}]:
            with self.subTest(bounds=bounds), self.assertRaises(InputValidationError):
                attest(data, **bounds)
        with self.assertRaises(InputValidationError):
            attest(b"not a gzip tar")

    def test_hidden_payload_after_tar_terminator_is_rejected(self):
        import gzip
        data = gzip.compress(gzip.decompress(archive()) + b'hidden unreviewed payload')
        with self.assertRaises(InputValidationError):
            attest(data)


if __name__ == "__main__":
    unittest.main()
