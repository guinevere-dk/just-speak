"""Offline published-byte versus installed-tree security regression tests."""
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

from scripts.aab88_public.inputs import InputValidationError
from scripts.launch_recovery02.npm_tree import attest_installed_npm


def make_archive(entries=None, package_name='public-fixture'):
    stream = io.BytesIO()
    manifest = json.dumps({'name': package_name, 'version': '1.2.3',
                           'scripts': {'postinstall': 'must-never-execute'}}).encode()
    members = [('package/package.json', manifest, tarfile.REGTYPE)]
    members += entries if entries is not None else [('package/index.js', b'public-source', tarfile.REGTYPE)]
    with tarfile.open(fileobj=stream, mode='w:gz') as archive:
        for name, data, kind in members:
            member = tarfile.TarInfo(name)
            member.type = kind
            if kind == tarfile.REGTYPE:
                member.size = len(data)
                archive.addfile(member, io.BytesIO(data))
            else:
                member.linkname = 'package/package.json'
                archive.addfile(member)
    data = stream.getvalue()
    lock = {'version': '1.2.3',
            'resolved': f'https://registry.npmjs.org/{package_name}/-/{package_name}-1.2.3.tgz',
            'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()}
    return data, lock, manifest


class InstalledNpmTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix='npm-tree-fixture-', dir=Path(__file__).parent)
        def cleanup():
            target = Path(self.temp.name).resolve()
            if target.parent != Path(__file__).parent.resolve() or not target.name.startswith('npm-tree-fixture-'):
                raise RuntimeError('SYNTHETIC_CLEANUP_BOUNDARY')
            self.temp.cleanup()
        self.addCleanup(cleanup)
        self.root = Path(self.temp.name)
        self.archive, self.lock, manifest = make_archive()
        (self.root / 'package.json').write_bytes(manifest)
        (self.root / 'index.js').write_bytes(b'public-source')

    def attest(self, **options):
        args = {'archive': self.archive, 'lock_entry': self.lock,
                'package_name': 'public-fixture', 'package_root': self.root}
        args.update(options)
        return attest_installed_npm(**args)

    def test_matches_all_published_bytes_without_claiming_readiness(self):
        result = self.attest()
        self.assertEqual(result['status'], 'PUBLIC_MEMBERS_MATCH_ONLY')
        self.assertEqual(result['published_file_count'], 2)
        self.assertEqual(result['unattested_extra_count'], 0)
        self.assertFalse(result['executable_tree_verified'])
        self.assertFalse(result['release_closure_verified'])
        self.assertFalse(result['AAB_READY'])
        self.assertNotIn(str(self.root), json.dumps(result))
        self.assertEqual(result['published_files'][0]['sha256'], hashlib.sha256(b'public-source').hexdigest())

    def test_extra_compiled_outputs_are_metadata_only_and_unattested(self):
        extra = self.root / 'build' / 'libs' / 'plugin.jar'
        extra.parent.mkdir(parents=True)
        extra.write_bytes(b'not-trusted-compiled-output')
        original_open = os.open
        def limited_open(path, *args, **kwargs):
            if Path(path) == extra:
                raise AssertionError('EXTRA_CONTENT_MUST_NOT_BE_READ')
            return original_open(path, *args, **kwargs)
        with patch('os.open', side_effect=limited_open):
            result = self.attest()
        self.assertEqual(result['unattested_extras'], [{'path_sha256': hashlib.sha256(b'build/libs/plugin.jar').hexdigest(),
                         'size_bytes': len(b'not-trusted-compiled-output'), 'status': 'UNATTESTED'}])
        self.assertNotIn('sha256', result['unattested_extras'][0])

    def test_unattested_private_like_filenames_are_not_published(self):
        names = ['password.txt', 'private-user-alice.token', 'token-SYNTHETIC_SECRETVALUE.txt']
        for name in names:
            (self.root / name).write_bytes(b'synthetic-only')
        result = self.attest()
        encoded = json.dumps(result)
        self.assertEqual(result['unattested_extra_count'], 3)
        self.assertEqual(result['unattested_extra_bytes'], 3 * len(b'synthetic-only'))
        for name in names:
            self.assertNotIn(name, encoded)
        self.assertEqual(set(result['unattested_extras'][0]), {'path_sha256', 'size_bytes', 'status'})

    def test_deadline_expiry_and_invalid_deadlines(self):
        with patch('scripts.launch_recovery02.npm_tree.time.monotonic', side_effect=[0, 0, 121]), \
                self.assertRaisesRegex(InputValidationError, '^TREE_TIME_LIMIT$'):
            self.attest()
        for value in [0, -1, True, float('nan'), float('inf')]:
            with self.subTest(value=value), self.assertRaisesRegex(InputValidationError, '^TREE_LIMIT_INVALID$'):
                self.attest(max_seconds=value)

    def test_expo_sqlite_public_namespace_matches_without_allowing_leaf_databases(self):
        namespace = 'local-maven-repo/host/exp/exponent/expo.modules.sqlite'
        relative = namespace + '/57.0.3/expo.modules.sqlite-57.0.3.module'
        archive, lock, manifest = make_archive([('package/' + namespace, b'', tarfile.DIRTYPE),
                                               ('package/' + relative, b'public module', tarfile.REGTYPE)],
                                              package_name='expo-sqlite')
        (self.root / 'package.json').write_bytes(manifest)
        target = self.root / relative
        target.parent.mkdir(parents=True)
        target.write_bytes(b'public module')
        result = self.attest(archive=archive, lock_entry=lock, package_name='expo-sqlite')
        self.assertEqual(result['published_file_count'], 2)
        self.assertEqual(result['status'], 'PUBLIC_MEMBERS_MATCH_ONLY')
        # Existing index.js is an untrusted extra, not a new trusted member.
        self.assertEqual(result['unattested_extra_count'], 1)
        (target.parent / 'user.sqlite').write_bytes(b'synthetic database placeholder')
        with self.assertRaisesRegex(InputValidationError, '^PRIVATE_INPUT_FORBIDDEN$'):
            self.attest(archive=archive, lock_entry=lock, package_name='expo-sqlite')

    def test_changed_published_file_is_rejected(self):
        (self.root / 'index.js').write_bytes(b'altered-bytes')
        with self.assertRaisesRegex(InputValidationError, '^INSTALLED_MEMBER_MISMATCH$'):
            self.attest()

    def test_changed_manifest_is_rejected(self):
        (self.root / 'package.json').write_bytes(b'{}')
        with self.assertRaisesRegex(InputValidationError, '^INSTALLED_MEMBER_MISMATCH$'):
            self.attest()

    def test_missing_member_is_rejected(self):
        (self.root / 'index.js').unlink()
        with self.assertRaisesRegex(InputValidationError, '^INSTALLED_MEMBER_MISSING$'):
            self.attest()

    def test_missing_root_has_no_path_in_error(self):
        with self.assertRaises(InputValidationError) as caught:
            self.attest(package_root=self.root / 'missing')
        self.assertEqual(str(caught.exception), 'PUBLIC_INPUT_UNREADABLE')

    def test_sri_checked_before_installed_tree_access(self):
        with patch('os.scandir', side_effect=AssertionError('NO_TREE_ACCESS')), self.assertRaisesRegex(InputValidationError, '^NPM_INTEGRITY_MISMATCH$'):
            self.attest(archive=self.archive + b'changed')

    def test_malicious_archive_paths_rejected_before_tree_access(self):
        for name in ['../escape', '/absolute', 'package/a/../b', 'package/file:stream', 'package/.env', 'package/key.p12', 'package/CON.js']:
            archive, lock, _ = make_archive([(name, b'x', tarfile.REGTYPE)])
            with self.subTest(name=name), patch('os.scandir', side_effect=AssertionError('NO_TREE_ACCESS')), self.assertRaises(InputValidationError):
                self.attest(archive=archive, lock_entry=lock)

    def test_archive_links_and_devices_rejected(self):
        for kind in [tarfile.SYMTYPE, tarfile.LNKTYPE, tarfile.FIFOTYPE, tarfile.CHRTYPE]:
            archive, lock, _ = make_archive([('package/link', b'', kind)])
            with self.subTest(kind=kind), self.assertRaises(InputValidationError):
                self.attest(archive=archive, lock_entry=lock)

    def test_archive_case_collision_rejected(self):
        archive, lock, _ = make_archive([('package/A.js', b'a', tarfile.REGTYPE), ('package/a.js', b'b', tarfile.REGTYPE)])
        with self.assertRaisesRegex(InputValidationError, '^INPUT_PATH_COLLISION$'):
            self.attest(archive=archive, lock_entry=lock)

    def test_installed_hardlink_is_rejected_without_opening_extra(self):
        os.link(self.root / 'index.js', self.root / 'linked.js')
        with self.assertRaisesRegex(InputValidationError, '^REGULAR_SINGLE_LINK_REQUIRED$'):
            self.attest()

    def test_reparse_metadata_is_rejected_before_following(self):
        real_lstat = os.lstat
        extra = self.root / 'external'
        extra.mkdir()
        def reparse(path):
            if Path(path) == extra:
                return SimpleNamespace(st_file_attributes=0x400, st_mode=stat.S_IFDIR)
            return real_lstat(path)
        with patch('os.lstat', side_effect=reparse), self.assertRaisesRegex(InputValidationError, '^LINK_INPUT_FORBIDDEN$'):
            self.attest()

    def test_private_extra_is_not_opened_or_published(self):
        extra = self.root / '.env'
        extra.write_bytes(b'SYNTHETIC_SECRET_NO_REAL_CREDENTIAL')
        with self.assertRaisesRegex(InputValidationError, '^PRIVATE_INPUT_FORBIDDEN$') as caught:
            self.attest()
        self.assertNotIn('SYNTHETIC', str(caught.exception))
        self.assertNotIn(str(self.root), str(caught.exception))

    def test_tree_entry_and_byte_limits(self):
        for limit in [{'max_tree_entries': 1}, {'max_tree_bytes': 1}]:
            with self.subTest(limit=limit), self.assertRaises(InputValidationError):
                self.attest(**limit)

    def test_invalid_limits_and_lock_entries(self):
        for options in [{'max_tree_entries': True}, {'max_tree_bytes': 0}, {'max_members': 0},
                        {'lock_entry': {}}, {'lock_entry': {**self.lock, 'link': True}},
                        {'lock_entry': {**self.lock, 'resolved': 'https://private.invalid/source'}}]:
            with self.subTest(options=options), self.assertRaises(InputValidationError):
                self.attest(**options)

    def test_no_extraction_execution_network_or_mutation(self):
        before = {p.name: p.read_bytes() for p in self.root.iterdir()}
        with patch.object(tarfile.TarFile, 'extractall', side_effect=AssertionError('NO_EXTRACT')), \
             patch('subprocess.run', side_effect=AssertionError('NO_EXECUTE')), \
             patch('urllib.request.urlopen', side_effect=AssertionError('NO_NETWORK')), \
             patch.object(Path, 'write_bytes', side_effect=AssertionError('NO_WRITE')):
            self.attest()
        self.assertEqual(before, {p.name: p.read_bytes() for p in self.root.iterdir()})

    def test_zero_byte_published_file(self):
        archive, lock, _ = make_archive([('package/index.js', b'', tarfile.REGTYPE)])
        (self.root / 'index.js').write_bytes(b'')
        result = self.attest(archive=archive, lock_entry=lock)
        self.assertEqual(result['published_files'][0]['size_bytes'], 0)

    def test_wrong_package_or_version_is_rejected(self):
        for options in [{'package_name': 'other-package'},
                        {'lock_entry': {**self.lock, 'version': '9.9.9'}}]:
            with self.subTest(options=options), self.assertRaises(InputValidationError):
                self.attest(**options)

    def test_relative_root_is_rejected(self):
        with self.assertRaisesRegex(InputValidationError, '^APPROVED_ROOT_INVALID$'):
            self.attest(package_root=Path('node_modules/public-fixture'))
    def test_changed_file_during_read_rejected(self):
        from scripts.launch_recovery02 import npm_tree
        real_read = npm_tree.read_public_file
        def change_after_read(root, relative, **options):
            content = real_read(root, relative, **options)
            if relative == 'index.js':
                (Path(root) / relative).write_bytes(b'changed-after-read')
            return content
        with patch.object(npm_tree, 'read_public_file', side_effect=change_after_read), self.assertRaisesRegex(InputValidationError, '^INPUT_CHANGED$'):
            self.attest()


if __name__ == '__main__':
    unittest.main()
