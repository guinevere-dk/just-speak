"""Offline layout compatibility keeps original SRI and rejects unsafe aliases."""
import base64
import hashlib
import io
import json
import tarfile
import unittest
from unittest.mock import patch

from scripts.aab88_public.inputs import InputValidationError, attest_npm_archive
from scripts.launch_recovery02.npm_archive import attest_npm_members


def make_archive(name='agent-base', version='7.1.4', root='package', entries=None,
                 manifest_name=None, manifest_version=None):
    raw = io.BytesIO()
    manifest = json.dumps({'name': manifest_name or name, 'version': manifest_version or version,
                          'scripts': {'postinstall': 'must-not-execute'}}).encode()
    items = [(root + '/package.json', manifest, tarfile.REGTYPE)]
    items += entries if entries is not None else [(root + '/./dist/index.js', b'public-js', tarfile.REGTYPE)]
    with tarfile.open(fileobj=raw, mode='w:gz') as tar:
        for path, content, kind in items:
            item = tarfile.TarInfo(path)
            item.type = kind
            if kind == tarfile.REGTYPE:
                item.size = len(content)
                tar.addfile(item, io.BytesIO(content))
            else:
                item.linkname = root + '/package.json'
                tar.addfile(item)
    data = raw.getvalue()
    args = {'resolved_url': f'https://registry.npmjs.org/{name}/-/{name.rsplit("/",1)[-1]}-{version}.tgz',
            'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode(),
            'package_name': name, 'version': version}
    return data, args


class NpmArchiveCompatibilityTests(unittest.TestCase):
    def test_default_api_and_old_api_remain_strict(self):
        data, args = make_archive()
        for call in [attest_npm_archive, attest_npm_members]:
            with self.subTest(call=call.__name__), self.assertRaises(InputValidationError):
                call(data, **args)

    def test_explicit_dot_opt_in_preserves_original_hash_and_bytes(self):
        data, args = make_archive()
        result = attest_npm_members(data, **args, allow_dot_segments=True)
        self.assertEqual(result['attestation']['sha256'], hashlib.sha256(data).hexdigest())
        self.assertEqual(result['attestation']['integrity'], args['integrity'])
        self.assertEqual(result['canonicalizedMemberCount'], 1)
        member = next(m for m in result['members'] if m['path'] == 'dist/index.js')
        self.assertEqual(member['rawPath'], 'package/./dist/index.js')
        self.assertEqual(member['content'], b'public-js')
        self.assertNotIn('AAB_READY', result)

    def test_exact_types_basename_root(self):
        data, args = make_archive(name='@types/istanbul-lib-coverage', version='2.0.6',
            root='istanbul-lib-coverage', entries=[('istanbul-lib-coverage/index.d.ts', b'public-type', tarfile.REGTYPE)])
        result = attest_npm_members(data, **args, allow_types_root=True)
        self.assertEqual({m['path'] for m in result['members']}, {'package.json', 'index.d.ts'})
        self.assertEqual(result['attestation']['sha256'], hashlib.sha256(data).hexdigest())

    def test_wrong_types_root_rejected(self):
        data, args = make_archive(name='@types/istanbul-lib-coverage', version='2.0.6', root='other-root',
            entries=[('other-root/index.d.ts', b'x', tarfile.REGTYPE)])
        with self.assertRaisesRegex(InputValidationError, '^PACKAGE_IDENTITY_MISMATCH$'):
            attest_npm_members(data, **args, allow_types_root=True)

    def test_non_types_package_cannot_request_types_exception(self):
        data, args = make_archive()
        with self.assertRaisesRegex(InputValidationError, '^LEGACY_TYPES_CONTEXT_INVALID$'):
            attest_npm_members(data, **args, allow_types_root=True)

    def test_manifest_identity_checked_before_canonical_mapping(self):
        for change in [{'manifest_name': 'wrong-package'}, {'manifest_version': '0.0.0'}]:
            data, args = make_archive(**change)
            with self.subTest(change=change), self.assertRaisesRegex(InputValidationError, '^PACKAGE_IDENTITY_MISMATCH$'):
                attest_npm_members(data, **args, allow_dot_segments=True)

    def test_original_sri_checked_before_tar_parse(self):
        data, args = make_archive()
        with patch('tarfile.open', side_effect=AssertionError('NO_PARSE_BEFORE_SRI')), \
             self.assertRaisesRegex(InputValidationError, '^NPM_INTEGRITY_MISMATCH$'):
            attest_npm_members(data + b'tamper', **args, allow_dot_segments=True)

    def test_post_normalization_collision_rejected(self):
        for paths in [('package/x.js', 'package/./x.js'), ('package/A.js', 'package/./a.js')]:
            data, args = make_archive(entries=[(p, b'x', tarfile.REGTYPE) for p in paths])
            with self.subTest(paths=paths), self.assertRaisesRegex(InputValidationError, '^INPUT_PATH_COLLISION$'):
                attest_npm_members(data, **args, allow_dot_segments=True)

    def test_multiple_canonical_manifests_rejected(self):
        data, args = make_archive(entries=[('package/./package.json', b'{}', tarfile.REGTYPE)])
        with self.assertRaisesRegex(InputValidationError, '^PACKAGE_MANIFEST_INVALID$'):
            attest_npm_members(data, **args, allow_dot_segments=True)

    def test_dotdot_absolute_empty_and_backslash_paths_rejected(self):
        for path in ['package/../escape', '/package/x', './package/x', 'package//x',
                     'package/./../x', 'package/dir\\x', 'package/file:stream']:
            data, args = make_archive(entries=[(path, b'x', tarfile.REGTYPE)])
            with self.subTest(path=path), self.assertRaises(InputValidationError):
                attest_npm_members(data, **args, allow_dot_segments=True)

    def test_private_inputs_still_rejected_after_normalization(self):
        for path in ['package/./key.p12', 'package/./private.db', 'package/./data.sqlite',
                     'package/./.env', 'package/./.git/config']:
            data, args = make_archive(entries=[(path, b'x', tarfile.REGTYPE)])
            with self.subTest(path=path), self.assertRaisesRegex(InputValidationError, '^PRIVATE_INPUT_FORBIDDEN$'):
                attest_npm_members(data, **args, allow_dot_segments=True)

    def test_links_and_special_members_forbidden(self):
        for kind in [tarfile.SYMTYPE, tarfile.LNKTYPE, tarfile.FIFOTYPE, tarfile.CHRTYPE]:
            data, args = make_archive(entries=[('package/./link', b'', kind)])
            with self.subTest(kind=kind), self.assertRaisesRegex(InputValidationError, '^ARCHIVE_MEMBER_TYPE_FORBIDDEN$'):
                attest_npm_members(data, **args, allow_dot_segments=True)

    def test_mixed_standard_and_legacy_roots_rejected(self):
        data, args = make_archive(name='@types/fixture', root='fixture',
            entries=[('package/index.d.ts', b'x', tarfile.REGTYPE)])
        with self.assertRaisesRegex(InputValidationError, '^ARCHIVE_ROOT_INVALID$'):
            attest_npm_members(data, **args, allow_types_root=True)

    def test_noncanonical_url_and_sri_rejected(self):
        data, args = make_archive()
        for override in [{'resolved_url': 'https://private.invalid/package'}, {'integrity': 'sha256-wrong'},
                         {'integrity': 'sha512-' + base64.b64encode(b'x' * 64).decode()}]:
            with self.subTest(override=override), self.assertRaises(InputValidationError):
                attest_npm_members(data, **{**args, **override}, allow_dot_segments=True)

    def test_resource_limits_and_invalid_flags(self):
        data, args = make_archive()
        for override in [{'max_archive_bytes': 1}, {'max_unpacked_bytes': 1}, {'max_members': 1},
                         {'allow_types_root': 1}, {'max_members': True}]:
            with self.subTest(override=override), self.assertRaises(InputValidationError):
                attest_npm_members(data, **args, allow_dot_segments=True, **override)

    def test_no_extraction_network_or_execution(self):
        data, args = make_archive()
        with patch.object(tarfile.TarFile, 'extractall', side_effect=AssertionError('NO_EXTRACT')), \
             patch('subprocess.run', side_effect=AssertionError('NO_EXECUTE')), \
             patch('urllib.request.urlopen', side_effect=AssertionError('NO_NETWORK')):
            attest_npm_members(data, **args, allow_dot_segments=True)

    def test_exact_known_identical_pairs_record_both_original_sources(self):
        for name, version in [('agent-base', '7.1.4'), ('https-proxy-agent', '7.0.6')]:
            entries = [('package/./dist/index.js', b'identical-public-bytes', tarfile.REGTYPE),
                       ('package/dist/index.js', b'identical-public-bytes', tarfile.REGTYPE)]
            data, args = make_archive(name=name, version=version, entries=entries)
            with self.subTest(name=name):
                result = attest_npm_members(data, **args, allow_dot_segments=True,
                    allow_known_identical_dot_duplicate=True)
                record = next(m for m in result['members'] if m['path'] == 'dist/index.js')
                self.assertEqual(set(record['rawPaths']), {x[0] for x in entries})
                self.assertEqual(result['deduplicatedMemberCount'], 1)
                self.assertEqual(result['attestation']['sha256'], hashlib.sha256(data).hexdigest())

    def test_known_pair_differing_bytes_and_third_copy_are_rejected(self):
        for entries in [
            [('package/./dist/index.js', b'a', tarfile.REGTYPE), ('package/dist/index.js', b'b', tarfile.REGTYPE)],
            [('package/./dist/index.js', b'a', tarfile.REGTYPE), ('package/dist/index.js', b'a', tarfile.REGTYPE),
             ('package/dist/index.js', b'a', tarfile.REGTYPE)],
            [('package/./dist/Index.js', b'a', tarfile.REGTYPE), ('package/dist/index.js', b'a', tarfile.REGTYPE)],
        ]:
            data, args = make_archive(entries=entries)
            with self.subTest(paths=[x[0] for x in entries]), self.assertRaisesRegex(InputValidationError, '^INPUT_PATH_COLLISION$'):
                attest_npm_members(data, **args, allow_dot_segments=True,
                    allow_known_identical_dot_duplicate=True)

    def test_known_duplicate_exception_cannot_be_used_for_other_identity(self):
        for name, version in [('other', '7.1.4'), ('agent-base', '7.1.5'), ('https-proxy-agent', '7.0.5')]:
            data, args = make_archive(name=name, version=version)
            with self.subTest(name=name, version=version), self.assertRaisesRegex(InputValidationError, '^KNOWN_DUPLICATE_CONTEXT_INVALID$'):
                attest_npm_members(data, **args, allow_dot_segments=True,
                    allow_known_identical_dot_duplicate=True)

    def test_exact_known_identity_does_not_allow_other_duplicate_paths(self):
        entries = [('package/./x.js', b'a', tarfile.REGTYPE), ('package/x.js', b'a', tarfile.REGTYPE)]
        data, args = make_archive(entries=entries)
        with self.assertRaisesRegex(InputValidationError, '^INPUT_PATH_COLLISION$'):
            attest_npm_members(data, **args, allow_dot_segments=True,
                allow_known_identical_dot_duplicate=True)

    def test_alias_identity_remains_explicit(self):
        data, args = make_archive()
        result = attest_npm_members(data, **args, install_name='public-alias',
            alias='npm:agent-base@7.1.4', allow_dot_segments=True)
        self.assertEqual(result['attestation']['install_name'], 'public-alias')
        with self.assertRaisesRegex(InputValidationError, '^PACKAGE_ALIAS_INVALID$'):
            attest_npm_members(data, **args, install_name='public-alias',
                alias='npm:other@7.1.4', allow_dot_segments=True)


if __name__ == '__main__':
    unittest.main()
