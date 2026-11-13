"""Synthetic, offline cache audits; never read the real npm/user cache."""
import base64
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

from scripts.aab88_public.inputs import InputValidationError
from scripts.launch_recovery02 import cache_audit as audit


class CacheAuditSecurityTests(unittest.TestCase):
    def setUp(self):
        self.artifacts = Path(__file__).resolve().parents[2] / 'artifacts'
        self.artifacts.mkdir(exist_ok=True)
        self.temporary = tempfile.TemporaryDirectory(prefix='lr02-cache-audit-test-', dir=self.artifacts)
        self.root = Path(self.temporary.name)
        self.addCleanup(self.temporary.cleanup)

    @staticmethod
    def archive(name='public-fixture', version='1.0.0', extras=(), manifest=None):
        manifest = manifest if manifest is not None else {'name': name, 'version': version}
        content = io.BytesIO()
        with tarfile.open(fileobj=content, mode='w', format=tarfile.USTAR_FORMAT) as bundle:
            entries = [('package/package.json', json.dumps(manifest).encode(), tarfile.REGTYPE)]
            entries.extend(extras)
            for filename, data, kind in entries:
                info = tarfile.TarInfo(filename)
                info.type = kind
                info.size = len(data) if kind == tarfile.REGTYPE else 0
                if kind in (tarfile.SYMTYPE, tarfile.LNKTYPE):
                    info.linkname = '../../outside'
                bundle.addfile(info, io.BytesIO(data) if info.size else None)
        return gzip.compress(content.getvalue(), mtime=0)

    @staticmethod
    def entry(raw, name='public-fixture', version='1.0.0'):
        digest = base64.b64encode(hashlib.sha512(raw).digest()).decode()
        return {'version': version, 'resolved': f'https://registry.npmjs.org/{name}/-/{name.rsplit("/", 1)[-1]}-{version}.tgz', 'integrity': 'sha512-' + digest}

    def cache(self, raw, entry=None):
        entry = entry or self.entry(raw)
        hex_digest = base64.b64decode(entry['integrity'][7:]).hex()
        path = self.root / '_cacache/content-v2/sha512' / hex_digest[:2] / hex_digest[2:4] / hex_digest[4:]
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
        return path

    @staticmethod
    def lock(entries):
        return json.dumps({'lockfileVersion': 3, 'packages': {'': {'name': 'test-only'}, **entries}}, separators=(',', ':')).encode()

    def run_audit(self, entries=None, *, raw_lock=None, root=None, **kwargs):
        lock = raw_lock if raw_lock is not None else self.lock(entries or {})
        return audit.audit_archive_cache(lock, self.root if root is None else root,
            expected_lock_sha=hashlib.sha256(lock).hexdigest(), **kwargs)

    def snapshot(self):
        return {p.relative_to(self.root).as_posix(): (p.stat().st_size, p.stat().st_mtime_ns, hashlib.sha256(p.read_bytes()).hexdigest())
                for p in self.root.rglob('*') if p.is_file()}

    def test_supported_archive_only_attests_bytes_never_readiness(self):
        raw = self.archive(extras=[('package/index.js', b'throw new Error("MUST NOT EXECUTE");', tarfile.REGTYPE)])
        self.cache(raw)
        result = self.run_audit({'node_modules/public-fixture': self.entry(raw)})
        item = result['records'][0]
        self.assertEqual((item['cache_status'], item['structure_status']), ('SHA512_MATCH', 'SUPPORTED_PUBLIC_ARCHIVE'))
        self.assertEqual(item['sha256'], hashlib.sha256(raw).hexdigest())
        self.assertEqual(item['actual_sha512'], hashlib.sha512(raw).hexdigest())
        self.assertEqual(result['observedArchiveBytes'], len(raw))
        for field in ('executedPackageCode', 'bootstrapClosureVerified', 'releaseGraphCaptured', 'AAB_READY'):
            self.assertIs(result[field], False)

    def test_missing_corrupt_and_structure_rejected_stay_distinct(self):
        missing = self.archive('missing')
        corrupt = self.archive('corrupt')
        malformed = b'this is not an npm tar archive'
        self.cache(b'wrong cache bytes', self.entry(corrupt, 'corrupt'))
        self.cache(malformed, self.entry(malformed, 'malformed'))
        result = self.run_audit({
            'node_modules/missing': self.entry(missing, 'missing'),
            'node_modules/corrupt': self.entry(corrupt, 'corrupt'),
            'node_modules/malformed': self.entry(malformed, 'malformed')})
        entries = {r['package']: r for r in result['records']}
        self.assertEqual(entries['missing']['cache_status'], 'UNAVAILABLE_OR_REJECTED')
        self.assertEqual(entries['missing']['error_code'], 'PUBLIC_INPUT_UNREADABLE')
        self.assertNotIn('sha256', entries['missing'])
        self.assertEqual(entries['corrupt']['cache_status'], 'SHA512_MISMATCH')
        self.assertEqual(entries['corrupt']['structure_status'], 'NOT_INSPECTED')
        self.assertEqual(entries['malformed']['cache_status'], 'SHA512_MATCH')
        self.assertEqual(entries['malformed']['structure_status'], 'REJECTED_BY_ARCHIVE_POLICY')
        self.assertEqual(entries['malformed']['error_code'], 'NPM_ARCHIVE_INVALID')

    def test_alias_and_nested_locations_share_one_content_attestation(self):
        raw = self.archive('@public/fixture')
        entry = self.entry(raw, '@public/fixture')
        self.cache(raw, entry)
        locations = ['node_modules/@public/fixture', 'node_modules/outer/node_modules/@public/fixture', 'node_modules/fixture-alias']
        with patch.object(audit, 'read_public_file', wraps=audit.read_public_file) as reader:
            result = self.run_audit(dict.fromkeys(locations, entry))
        self.assertEqual((result['archiveCount'], result['locationCount']), (1, 3))
        self.assertEqual(result['records'][0]['locations'], locations)
        self.assertEqual(reader.call_count, 1)

    def test_strong_sri_does_not_bypass_archive_identity(self):
        raw = self.archive('different-package')
        entry = self.entry(raw)
        self.cache(raw, entry)
        result = self.run_audit({'node_modules/public-fixture': entry})['records'][0]
        self.assertEqual(result['cache_status'], 'SHA512_MATCH')
        self.assertEqual(result['structure_status'], 'REJECTED_BY_ARCHIVE_POLICY')
        self.assertEqual(result['error_code'], 'PACKAGE_IDENTITY_MISMATCH')

    def test_archive_traversal_links_secrets_and_case_collisions_rejected(self):
        attacks = [
            [('package/../../outside', b'not-public', tarfile.REGTYPE)],
            [('package/link', b'', tarfile.SYMTYPE)],
            [('package/hardlink', b'', tarfile.LNKTYPE)],
            [('package/.npmrc', b'synthetic-do-not-echo-secret', tarfile.REGTYPE)],
            [('package/Config.js', b'a', tarfile.REGTYPE), ('package/config.js', b'b', tarfile.REGTYPE)],
        ]
        for extra in attacks:
            with self.subTest(member=extra[0][0]):
                raw = self.archive(extras=extra)
                self.cache(raw)
                result = self.run_audit({'node_modules/public-fixture': self.entry(raw)})
                self.assertEqual(result['records'][0]['cache_status'], 'SHA512_MATCH')
                self.assertEqual(result['records'][0]['structure_status'], 'REJECTED_BY_ARCHIVE_POLICY')
                self.assertNotIn('synthetic-do-not-echo-secret', json.dumps(result))
                self.assertNotIn(str(self.root), json.dumps(result))

    def test_frozen_lock_must_match_before_any_cache_read(self):
        raw = self.lock({})
        with patch.object(audit, 'read_public_file', side_effect=AssertionError('read before pin')):
            for kwargs in ({}, {'expected_lock_sha': '0' * 64}, {'expected_lock_sha': 'bad'}):
                with self.subTest(kwargs=kwargs), self.assertRaisesRegex(InputValidationError, '^FROZEN_LOCK_MISMATCH$'):
                    audit.audit_archive_cache(raw, self.root, **kwargs)

    def test_invalid_json_duplicate_keys_and_schema_rejected(self):
        cases = [(b'{', 'LOCK_INVALID'), (b'[]', 'LOCK_INVALID'),
                 (b'{"packages":[]}', 'LOCK_INVALID'),
                 (b'{"packages":{},"packages":{}}', 'LOCK_DUPLICATE_KEY')]
        for data, error in cases:
            with self.subTest(error=error, data=data), self.assertRaisesRegex(InputValidationError, '^' + error + '$'):
                self.run_audit(raw_lock=data)

    def test_lock_traversal_and_non_package_locations_rejected(self):
        entry = self.entry(self.archive())
        for location in ('../node_modules/public-fixture', 'node_modules/../public-fixture',
                         'node_modules\\public-fixture', '/node_modules/public-fixture',
                         'node_modules/public-fixture/index.js', 'node_modules/public-fixture:ads'):
            with self.subTest(location=location), self.assertRaisesRegex(InputValidationError, '^LOCK_LOCATION_INVALID$'):
                self.run_audit({location: entry})

    def test_nonofficial_or_nonexact_registry_rejected(self):
        entry = self.entry(self.archive())
        original = entry['resolved']
        variants = [original.replace('https:', 'http:'), original.replace('npmjs.org', 'npmjs.org.evil.invalid'),
                    original.replace('registry.npmjs.org', 'user:secret@registry.npmjs.org'),
                    original + '?x=1', original + '#fragment', original.replace('1.0.0.tgz', '2.0.0.tgz'),
                    original.replace('registry.npmjs.org', 'registry.npmjs.org:443'),
                    original.replace('/public-fixture/-/', '/%70ublic-fixture/-/')]
        for url in variants:
            with self.subTest(url=url), self.assertRaisesRegex(InputValidationError, '^LOCK_REGISTRY_INVALID$'):
                self.run_audit({'node_modules/public-fixture': {**entry, 'resolved': url}})

    def test_weak_multiple_or_noncanonical_integrity_rejected(self):
        entry = self.entry(self.archive())
        valid = entry['integrity']
        last = valid[-3]
        alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
        alternate = alphabet[alphabet.index(last) + 1]
        for sri in ('sha1-' + 'a' * 28, valid + ' ' + valid, valid[:-3] + alternate + '==', 'sha512-not-valid', None):
            with self.subTest(sri=sri), self.assertRaisesRegex(InputValidationError, '^LOCK_SRI_INVALID$'):
                self.run_audit({'node_modules/public-fixture': {**entry, 'integrity': sri}})

    def test_invalid_resource_limits_fail_before_reads(self):
        for kwargs in ({'max_archives': 0}, {'max_archives': True}, {'max_archives': 1001},
                       {'max_seconds': 0}, {'max_seconds': True}, {'max_seconds': float('nan')},
                       {'max_seconds': float('inf')}, {'max_seconds': 301}):
            with self.subTest(kwargs=kwargs), self.assertRaisesRegex(InputValidationError, '^AUDIT_LIMIT_INVALID$'):
                self.run_audit(**kwargs)

    def test_archive_limit_counts_unique_not_location_count(self):
        one, two = self.entry(self.archive()), self.entry(self.archive('second'), 'second')
        with self.assertRaisesRegex(InputValidationError, '^ARCHIVE_COUNT_LIMIT$'):
            self.run_audit({'node_modules/one': one, 'node_modules/two': two}, max_archives=1)
        result = self.run_audit({'node_modules/one': one, 'node_modules/alias': one}, max_archives=1)
        self.assertEqual((result['archiveCount'], result['locationCount']), (1, 2))

    def test_bad_approved_root_is_fatal_even_for_empty_lock(self):
        for root in ('relative-cache', self.root / '..' / 'unsafe', Path(self.root.anchor)):
            for entries in ({}, {'node_modules/public-fixture': self.entry(self.archive())}):
                with self.subTest(root=str(root), nonempty=bool(entries)), self.assertRaises(InputValidationError):
                    self.run_audit(entries, root=root)

    def test_single_slow_read_must_not_return_a_success_receipt(self):
        raw = self.archive()
        self.cache(raw)
        clock = [0]
        real_reader = audit.read_public_file
        def slow_reader(*args, **kwargs):
            result = real_reader(*args, **kwargs)
            clock[0] = 121
            return result
        with patch.object(audit.time, 'monotonic', side_effect=lambda: clock[0]), patch.object(audit, 'read_public_file', side_effect=slow_reader):
            with self.assertRaisesRegex(InputValidationError, '^AUDIT_TIME_LIMIT$'):
                self.run_audit({'node_modules/public-fixture': self.entry(raw)}, max_seconds=120)

    def test_empty_lock_is_not_a_successful_audit(self):
        with self.assertRaisesRegex(InputValidationError, '^LOCK_EMPTY$'):
            self.run_audit({})

    def test_missing_file_and_private_named_roots_are_fatal(self):
        file_root = self.root / 'not-a-directory'
        file_root.write_bytes(b'fixture')
        private_root = self.root / '.npmrc'
        private_root.mkdir()
        for root in (self.root / 'absent', file_root, private_root):
            with self.subTest(root=str(root)), self.assertRaisesRegex(InputValidationError, '^AUDIT_ROOT_INVALID$'):
                self.run_audit({'node_modules/public-fixture': self.entry(self.archive())}, root=root)

    def test_hardlinked_cache_leaf_is_rejected_without_mutation(self):
        raw = self.archive()
        source = self.cache(raw)
        os.link(source, self.root / 'fixture-hardlink')
        before = self.snapshot()
        result = self.run_audit({'node_modules/public-fixture': self.entry(raw)})['records'][0]
        self.assertEqual(result['cache_status'], 'UNAVAILABLE_OR_REJECTED')
        self.assertEqual(result['error_code'], 'REGULAR_SINGLE_LINK_REQUIRED')
        self.assertNotIn('sha256', result)
        self.assertEqual(self.snapshot(), before)

    def test_single_slow_structure_check_must_not_return_a_success_receipt(self):
        raw = self.archive()
        self.cache(raw)
        clock = [0]
        real_attest = audit.attest_npm_archive
        def slow_attest(*args, **kwargs):
            result = real_attest(*args, **kwargs)
            clock[0] = 121
            return result
        with patch.object(audit.time, 'monotonic', side_effect=lambda: clock[0]), patch.object(audit, 'attest_npm_archive', side_effect=slow_attest):
            with self.assertRaisesRegex(InputValidationError, '^AUDIT_TIME_LIMIT$'):
                self.run_audit({'node_modules/public-fixture': self.entry(raw)}, max_seconds=120)

    def test_offline_audit_never_executes_scripts_connects_or_mutates_cache(self):
        manifest = {'name': 'public-fixture', 'version': '1.0.0', 'scripts': {'preinstall': 'MUST_NOT_EXECUTE', 'install': 'MUST_NOT_EXECUTE'}}
        raw = self.archive(manifest=manifest)
        self.cache(raw)
        before = self.snapshot()
        forbidden = AssertionError('AUDIT_EXTERNAL_ACTION_FORBIDDEN')
        with patch('socket.create_connection', side_effect=forbidden), patch('urllib.request.urlopen', side_effect=forbidden), \
             patch('subprocess.Popen', side_effect=forbidden), patch('subprocess.run', side_effect=forbidden), \
             patch('os.system', side_effect=forbidden), patch('tarfile.TarFile.extract', side_effect=forbidden), \
             patch('tarfile.TarFile.extractall', side_effect=forbidden):
            result = self.run_audit({'node_modules/public-fixture': self.entry(raw)})
        self.assertEqual(result['records'][0]['structure_status'], 'SUPPORTED_PUBLIC_ARCHIVE')
        self.assertEqual(self.snapshot(), before)
        self.assertFalse((self.root / 'package').exists())


if __name__ == '__main__':
    unittest.main()
