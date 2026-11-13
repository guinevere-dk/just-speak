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

    def test_windows_batch_lstat_fstat_permission_difference_is_not_mutation(self):
        target = self.root / 'gradlew.bat'
        target.write_bytes(b'public batch fixture')
        real_lstat, real_fstat = os.lstat, os.fstat
        def changed_mode(info, mode):
            return SimpleNamespace(st_dev=info.st_dev, st_ino=info.st_ino,
                                   st_mode=mode, st_size=info.st_size,
                                   st_mtime_ns=info.st_mtime_ns, st_nlink=info.st_nlink,
                                   st_file_attributes=getattr(info, 'st_file_attributes', 0))
        def path_stat(path):
            info = real_lstat(path)
            return changed_mode(info, stat.S_IFREG | 0o777) if Path(path) == target else info
        def handle_stat(fd):
            return changed_mode(real_fstat(fd), stat.S_IFREG | 0o666)
        with patch('os.lstat', side_effect=path_stat), patch('os.fstat', side_effect=handle_stat):
            self.assertEqual(read_public_file(self.root, 'gradlew.bat'), b'public batch fixture')

    def test_descriptor_type_change_is_rejected(self):
        real_fstat = os.fstat
        def type_changed(fd):
            info = real_fstat(fd)
            return SimpleNamespace(st_dev=info.st_dev, st_ino=info.st_ino,
                                   st_mode=stat.S_IFDIR | 0o666, st_size=info.st_size,
                                   st_mtime_ns=info.st_mtime_ns, st_nlink=info.st_nlink)
        with patch('os.fstat', side_effect=type_changed), self.assertRaisesRegex(InputValidationError, '^INPUT_CHANGED$'):
            read_public_file(self.root, 'archive.tgz')

    def test_permission_changes_within_same_stat_api_remain_rejected(self):
        real_fstat = os.fstat
        calls = 0
        def handle_changed(fd):
            nonlocal calls
            calls += 1
            info = real_fstat(fd)
            return SimpleNamespace(st_dev=info.st_dev, st_ino=info.st_ino,
                                   st_mode=stat.S_IFREG | (0o666 if calls == 1 else 0o444),
                                   st_size=info.st_size, st_mtime_ns=info.st_mtime_ns,
                                   st_nlink=info.st_nlink)
        with patch('os.fstat', side_effect=handle_changed), self.assertRaisesRegex(InputValidationError, '^INPUT_CHANGED$'):
            read_public_file(self.root, 'archive.tgz')
        real_lstat = os.lstat
        target = self.root / 'archive.tgz'
        calls = 0
        def path_changed(path):
            nonlocal calls
            info = real_lstat(path)
            if Path(path) != target:
                return info
            calls += 1
            return SimpleNamespace(st_dev=info.st_dev, st_ino=info.st_ino,
                                   st_mode=stat.S_IFREG | (0o666 if calls == 1 else 0o444),
                                   st_size=info.st_size, st_mtime_ns=info.st_mtime_ns,
                                   st_nlink=info.st_nlink, st_file_attributes=0)
        with patch('os.lstat', side_effect=path_changed), self.assertRaisesRegex(InputValidationError, '^INPUT_CHANGED$'):
            read_public_file(self.root, 'archive.tgz')

    def test_descriptor_hardlink_change_remains_rejected(self):
        real_fstat = os.fstat
        def hardlinked(fd):
            info = real_fstat(fd)
            return SimpleNamespace(st_dev=info.st_dev, st_ino=info.st_ino,
                                   st_mode=info.st_mode, st_size=info.st_size,
                                   st_mtime_ns=info.st_mtime_ns, st_nlink=2)
        with patch('os.fstat', side_effect=hardlinked), self.assertRaisesRegex(InputValidationError, '^INPUT_CHANGED$'):
            read_public_file(self.root, 'archive.tgz')

    def test_exact_expo_sqlite_namespace_read_is_explicit_and_leaf_safe(self):
        base = 'local-maven-repo/host/exp/exponent/expo.modules.sqlite'
        relative = base + '/57.0.3/expo.modules.sqlite-57.0.3.pom'
        target = self.root / relative
        target.parent.mkdir(parents=True)
        target.write_bytes(b'public pom fixture')
        with self.assertRaisesRegex(InputValidationError, '^PRIVATE_INPUT_FORBIDDEN$'):
            read_public_file(self.root, relative)
        self.assertEqual(read_public_file(self.root, relative, allow_expo_sqlite_namespace=True),
                         b'public pom fixture')
        for bad in [base, base + '/user.sqlite', base + '/.env.production',
                    'local-maven-repo/host/other/exponent/expo.modules.sqlite/1/a.pom',
                    'x.sqlite/a.pom', base + '/key.p12', base + '/../../../user.db']:
            with self.subTest(bad=bad), self.assertRaises(InputValidationError):
                read_public_file(self.root, bad, allow_expo_sqlite_namespace=True)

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
    def test_expo_sqlite_archive_namespace_requires_explicit_identity_bound_context(self):
        directory = 'package/local-maven-repo/host/exp/exponent/expo.modules.sqlite'
        entries = [(directory, b'', tarfile.DIRTYPE),
                   (directory + '/57.0.3/expo.modules.sqlite-57.0.3.pom', b'public pom', tarfile.REGTYPE)]
        data = archive(entries, manifest={'name': 'expo-sqlite', 'version': '1.2.3'})
        options = dict(package_name='expo-sqlite',
                       resolved_url='https://registry.npmjs.org/expo-sqlite/-/expo-sqlite-1.2.3.tgz')
        with self.assertRaisesRegex(InputValidationError, '^PRIVATE_INPUT_FORBIDDEN$'):
            attest(data, **options)
        result = attest(data, **options, allow_expo_sqlite_namespace=True)
        self.assertEqual(result['status'], 'ARCHIVE_ATTESTED_ONLY')
        wrong = archive(entries, manifest={'name': 'impostor', 'version': '1.2.3'})
        with self.assertRaisesRegex(InputValidationError, '^PACKAGE_IDENTITY_MISMATCH$'):
            attest(wrong, **options, allow_expo_sqlite_namespace=True)
        with self.assertRaisesRegex(InputValidationError, '^PUBLIC_PACKAGE_CONTEXT_INVALID$'):
            attest(archive(), allow_expo_sqlite_namespace=True)

    def test_expo_sqlite_context_keeps_private_leaf_and_other_namespace_guards(self):
        prefix = 'package/local-maven-repo/host/exp/exponent/expo.modules.sqlite'
        options = dict(package_name='expo-sqlite', allow_expo_sqlite_namespace=True,
                       resolved_url='https://registry.npmjs.org/expo-sqlite/-/expo-sqlite-1.2.3.tgz')
        bad_names = [prefix, prefix + '/user.sqlite', prefix + '/.env.production',
                     prefix + '/upload.p12', 'package/x.sqlite/a.pom',
                     'package/local-maven-repo/host/wrong/exponent/expo.modules.sqlite/a.pom',
                     prefix + '/../escape', prefix + '/key.dpapi']
        for name in bad_names:
            data = archive([(name, b'x', tarfile.REGTYPE)],
                           manifest={'name': 'expo-sqlite', 'version': '1.2.3'})
            with self.subTest(name=name), self.assertRaises(InputValidationError):
                attest(data, **options)
        for kind in [tarfile.SYMTYPE, tarfile.LNKTYPE]:
            data = archive([(prefix, b'', kind)], manifest={'name': 'expo-sqlite', 'version': '1.2.3'})
            with self.subTest(kind=kind), self.assertRaisesRegex(InputValidationError, '^ARCHIVE_MEMBER_TYPE_FORBIDDEN$'):
                attest(data, **options)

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
