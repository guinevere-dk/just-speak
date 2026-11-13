"""Synthetic, offline regression coverage for fresh published npm source staging."""
import base64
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
from scripts.launch_recovery02 import npm_stage as stage


def archive(name='public-fixture', version='1.2.3', members=None):
    stream = io.BytesIO()
    manifest = json.dumps({'name': name, 'version': version,
                          'scripts': {'postinstall': 'must-not-execute'}}).encode()
    entries = [('package/package.json', manifest, tarfile.REGTYPE)]
    entries += members if members is not None else [('package/index.js', b'public-fixture', tarfile.REGTYPE)]
    with tarfile.open(fileobj=stream, mode='w:gz') as output:
        for path, data, kind in entries:
            item = tarfile.TarInfo(path)
            item.type = kind
            if kind == tarfile.REGTYPE:
                item.size = len(data)
                output.addfile(item, io.BytesIO(data))
            else:
                item.linkname = 'package/package.json'
                output.addfile(item)
    raw = stream.getvalue()
    entry = {'version': version,
             'resolved': f'https://registry.npmjs.org/{name}/-/{name.rsplit("/", 1)[-1]}-{version}.tgz',
             'integrity': 'sha512-' + base64.b64encode(hashlib.sha512(raw).digest()).decode()}
    return raw, entry


class NpmStageTests(unittest.TestCase):
    def setUp(self):
        parent = Path(__file__).parent.resolve()
        self.temp = tempfile.TemporaryDirectory(prefix='npm-stage-fixture-', dir=parent)
        self.base = Path(self.temp.name)
        def cleanup():
            resolved = self.base.resolve()
            if resolved.parent != parent or not resolved.name.startswith('npm-stage-fixture-'):
                raise RuntimeError('SYNTHETIC_CLEANUP_BOUNDARY')
            self.temp.cleanup()
        self.addCleanup(cleanup)
        self.root = self.base / 'fresh-source'
        self.location = 'node_modules/public-fixture'
        raw, entry = archive()
        self.set_inputs({self.location: entry}, {self.location: raw})

    def set_inputs(self, entries, archives):
        self.entries = entries
        self.archives = archives
        self.locations = list(entries)
        self.lock = json.dumps({'lockfileVersion': 3, 'packages': {'': {}, **entries}}).encode()
        self.pin = hashlib.sha256(self.lock).hexdigest()

    def plan(self, **updates):
        args = dict(lock_bytes=self.lock, locations=self.locations, archives=self.archives)
        args.update(updates)
        with patch.object(stage, 'FROZEN_LOCK_SHA256', self.pin):
            return stage.plan_npm_stage(**args)

    def prepare(self, **updates):
        args = dict(destination=self.root, approved_parent=self.base, lock_bytes=self.lock,
                    locations=self.locations, archives=self.archives,
                    expected_plan_sha256=self.plan()['planSha256'])
        args.update(updates)
        with patch.object(stage, 'FROZEN_LOCK_SHA256', self.pin):
            return stage.prepare_npm_stage(**args)

    def test_plan_performs_no_filesystem_operation(self):
        with patch.object(Path, 'mkdir', side_effect=AssertionError('NO_WRITE')), \
             patch.object(Path, 'open', side_effect=AssertionError('NO_OPEN')):
            result = self.plan()
        self.assertEqual(result['status'], 'PARTIAL_PUBLIC_SOURCE_PLAN')
        self.assertEqual(result['fileCount'], 2)
        self.assertFalse(self.root.exists())
        self.assertNotIn('_content', json.dumps(result))

    def test_fresh_stage_matches_manifest_without_readiness_claim(self):
        result = self.prepare()
        self.assertEqual(result['status'], 'PARTIAL_PUBLIC_SOURCE_STAGE')
        self.assertFalse(result['runtimeClosureVerified'])
        self.assertFalse(result['executableEnvironmentVerified'])
        self.assertFalse(result['AAB_READY'])
        manifest = json.loads((self.root / 'stage-manifest.json').read_text())
        for row in manifest['files']:
            p = self.root / row['path']
            self.assertEqual(p.stat().st_nlink, 1)
            self.assertEqual(hashlib.sha256(p.read_bytes()).hexdigest(), row['sha256'])
        self.assertNotIn(str(self.base), json.dumps(manifest))
        self.assertEqual((self.root / self.location / 'index.js').read_bytes(), b'public-fixture')

    def test_excludes_existing_install_compiled_outputs(self):
        old = self.base / 'old-install'
        old.mkdir()
        (old / 'untrusted.jar').write_bytes(b'old-public-build-output')
        self.prepare()
        self.assertEqual((old / 'untrusted.jar').read_bytes(), b'old-public-build-output')
        self.assertEqual(list(self.root.rglob('*.jar')), [])

    def test_existing_destination_and_contents_preserved(self):
        self.root.mkdir()
        saved = self.root / 'user-material.txt'
        saved.write_bytes(b'synthetic-preserve')
        with self.assertRaisesRegex(InputValidationError, '^STAGE_DESTINATION_EXISTS$'):
            self.prepare()
        self.assertEqual(saved.read_bytes(), b'synthetic-preserve')

    def test_wrong_frozen_lock_rejected_before_creation(self):
        with self.assertRaisesRegex(InputValidationError, '^STAGE_FROZEN_LOCK_MISMATCH$'):
            self.prepare(lock_bytes=self.lock + b' ')
        self.assertFalse(self.root.exists())

    def test_wrong_plan_digest_rejected_before_creation(self):
        with self.assertRaisesRegex(InputValidationError, '^STAGE_PLAN_DIGEST_MISMATCH$'):
            self.prepare(expected_plan_sha256='0' * 64)
        self.assertFalse(self.root.exists())

    def test_complete_explicit_archive_set_required(self):
        for mapping in [{}, {**self.archives, 'node_modules/unselected': b'extra'}]:
            with self.subTest(mapping=list(mapping)), self.assertRaisesRegex(InputValidationError, '^STAGE_EXPLICIT_INPUT_SET_REQUIRED$'):
                self.prepare(archives=mapping)
        self.assertFalse(self.root.exists())

    def test_second_archive_bad_hash_prevents_all_writes(self):
        raw, entry = archive('second-fixture')
        self.set_inputs({**self.entries, 'node_modules/second-fixture': entry},
                        {**self.archives, 'node_modules/second-fixture': raw})
        digest = self.plan()['planSha256']
        bad = {**self.archives, 'node_modules/second-fixture': raw + b'tampered'}
        with patch.object(Path, 'mkdir', side_effect=AssertionError('NO_PARTIAL_CREATE')), \
             patch.object(stage, 'FROZEN_LOCK_SHA256', self.pin), \
             self.assertRaisesRegex(InputValidationError, '^NPM_INTEGRITY_MISMATCH$'):
            stage.prepare_npm_stage(self.root, approved_parent=self.base, lock_bytes=self.lock,
                locations=self.locations, archives=bad, expected_plan_sha256=digest)

    def test_traversal_private_leaf_and_links_rejected_before_creation(self):
        cases = [('package/../escape', tarfile.REGTYPE), ('package/key.p12', tarfile.REGTYPE),
                 ('package/.env', tarfile.REGTYPE), ('package/link', tarfile.SYMTYPE),
                 ('package/link', tarfile.LNKTYPE), ('package/fifo', tarfile.FIFOTYPE)]
        for name, kind in cases:
            raw, entry = archive(members=[(name, b'public-synthetic', kind)])
            self.set_inputs({self.location: entry}, {self.location: raw})
            with self.subTest(name=name, kind=kind), self.assertRaises(InputValidationError):
                self.plan()
            self.assertFalse(self.root.exists())

    def test_case_collision_rejected(self):
        raw, entry = archive(members=[('package/A.js', b'a', tarfile.REGTYPE),
                                      ('package/a.js', b'b', tarfile.REGTYPE)])
        self.set_inputs({self.location: entry}, {self.location: raw})
        with self.assertRaisesRegex(InputValidationError, '^INPUT_PATH_COLLISION$'):
            self.plan()

    def test_duplicate_selected_location_rejected(self):
        with self.assertRaisesRegex(InputValidationError, '^STAGE_EXPLICIT_INPUT_SET_REQUIRED$'):
            self.plan(locations=[self.location, self.location])

    def test_location_boundary_and_private_location_rejected(self):
        raw, entry = archive()
        for name in ['../node_modules/public-fixture', 'src/public-fixture', 'node_modules/.env',
                     'node_modules/public-fixture/unselected', '/node_modules/public-fixture']:
            self.set_inputs({name: entry}, {name: raw})
            with self.subTest(name=name), self.assertRaises(InputValidationError):
                self.plan()

    def test_alias_uses_explicit_frozen_lock_identity(self):
        raw, entry = archive('public-target')
        loc = 'node_modules/public-alias'
        self.set_inputs({loc: {**entry, 'name': 'public-target'}}, {loc: raw})
        result = self.prepare()
        self.assertEqual(result['fileCount'], 2)
        self.assertTrue((self.root / loc / 'index.js').exists())

    def test_unmarked_alias_fails_identity_url_check(self):
        raw, entry = archive('public-target')
        loc = 'node_modules/public-alias'
        self.set_inputs({loc: entry}, {loc: raw})
        with self.assertRaisesRegex(InputValidationError, '^NPM_REGISTRY_URL_INVALID$'):
            self.plan()

    def test_nested_location_and_shared_archive(self):
        nested = self.location + '/node_modules/public-fixture'
        entry = self.entries[self.location]
        raw = self.archives[self.location]
        self.set_inputs({self.location: entry, nested: entry}, {self.location: raw, nested: raw})
        plan = self.plan()
        self.assertEqual(plan['uniqueArchiveCount'], 1)
        self.assertEqual(plan['packageLocationCount'], 2)
        self.prepare()
        self.assertTrue((self.root / nested / 'index.js').exists())

    def test_archive_payload_collision_with_explicit_nested_package(self):
        raw, entry = archive(members=[('package/node_modules/child/package.json', b'collision', tarfile.REGTYPE)])
        child, child_entry = archive('child')
        nested = self.location + '/node_modules/child'
        self.set_inputs({self.location: entry, nested: child_entry}, {self.location: raw, nested: child})
        with self.assertRaisesRegex(InputValidationError, '^INPUT_PATH_COLLISION$'):
            self.plan()

    def test_exact_expo_namespace_directory_allowed_but_db_leaf_blocked(self):
        loc = 'node_modules/expo-sqlite'
        prefix = 'package/local-maven-repo/host/exp/exponent/expo.modules.sqlite/'
        raw, entry = archive('expo-sqlite', members=[(prefix + '1.2.3/public.pom', b'<project/>', tarfile.REGTYPE)])
        self.set_inputs({loc: entry}, {loc: raw})
        self.prepare()
        raw, entry = archive('expo-sqlite', members=[(prefix + '1.2.3/private.sqlite', b'private-fixture', tarfile.REGTYPE)])
        self.set_inputs({loc: entry}, {loc: raw})
        with self.assertRaisesRegex(InputValidationError, '^PRIVATE_INPUT_FORBIDDEN$'):
            self.plan()

    def test_reparse_approved_parent_rejected(self):
        real = stage._safe_stat
        def reject(path):
            if Path(path) == self.base:
                raise InputValidationError('LINK_INPUT_FORBIDDEN')
            return real(path)
        with patch.object(stage, '_safe_stat', reject), self.assertRaisesRegex(InputValidationError, '^LINK_INPUT_FORBIDDEN$'):
            self.prepare()
        self.assertFalse(self.root.exists())

    def test_destination_must_be_direct_child_of_approved_parent(self):
        with self.assertRaisesRegex(InputValidationError, '^STAGE_DESTINATION_BOUNDARY$'):
            self.prepare(destination=self.base / 'extra' / 'nested')
        self.assertFalse((self.base / 'extra').exists())

    def test_racing_existing_file_never_overwritten(self):
        original = stage._write_exclusive
        def insert(root, target, content):
            if target.name == 'index.js':
                stage._mkdir_parents(root, target.parent)
                target.write_bytes(b'existing-race-fixture')
            return original(root, target, content)
        with patch.object(stage, '_write_exclusive', insert), self.assertRaisesRegex(InputValidationError, '^STAGE_WRITE_FAILED_PARTIAL_PRESERVED$'):
            self.prepare()
        self.assertEqual((self.root / self.location / 'index.js').read_bytes(), b'existing-race-fixture')
        self.assertTrue((self.root / 'stage-claim.json').exists())
        self.assertFalse((self.root / 'stage-receipt.json').exists())

    def test_unexpected_output_is_rejected_and_preserved(self):
        original = stage._write_exclusive
        def insert(root, target, content):
            original(root, target, content)
            if target.name == 'index.js':
                (root / 'unexpected.txt').write_bytes(b'extra-fixture')
        with patch.object(stage, '_write_exclusive', insert), self.assertRaisesRegex(InputValidationError, '^STAGE_UNEXPECTED_OUTPUT$'):
            self.prepare()
        self.assertEqual((self.root / 'unexpected.txt').read_bytes(), b'extra-fixture')
        self.assertFalse((self.root / 'stage-receipt.json').exists())

    def test_hardlinked_output_rejected(self):
        original = stage._write_exclusive
        def link(root, target, content):
            original(root, target, content)
            if target.name == 'index.js':
                os.link(target, root / 'unexpected-link.js')
        with patch.object(stage, '_write_exclusive', link), self.assertRaisesRegex(InputValidationError, 'REGULAR_SINGLE_LINK_REQUIRED|STAGE_SINGLE_LINK_REQUIRED'):
            self.prepare()
        self.assertTrue(self.root.exists())

    def test_payload_change_after_write_rejected(self):
        original = stage._write_exclusive
        def change(root, target, content):
            original(root, target, content)
            if target.name == 'index.js':
                target.write_bytes(b'modified-output')
        with patch.object(stage, '_write_exclusive', change), self.assertRaises(InputValidationError):
            self.prepare()
        self.assertFalse((self.root / 'stage-receipt.json').exists())

    def test_no_subprocess_network_lifecycle_or_extractall(self):
        with patch('subprocess.run', side_effect=AssertionError('NO_EXECUTE')), \
             patch('urllib.request.urlopen', side_effect=AssertionError('NO_NETWORK')), \
             patch.object(tarfile.TarFile, 'extractall', side_effect=AssertionError('NO_EXTRACTALL')):
            self.prepare()

    def test_resource_limits_before_writes(self):
        for key in ['MAX_ARCHIVE_BYTES', 'MAX_TOTAL_ARCHIVE_BYTES', 'MAX_TOTAL_FILE_BYTES', 'MAX_FILES']:
            with self.subTest(key=key), patch.object(stage, key, 1), self.assertRaises(InputValidationError):
                self.plan()
            self.assertFalse(self.root.exists())

    def test_invalid_lock_entry_types_and_bundled_inputs(self):
        raw, entry = archive()
        for change in [{'version': []}, {'link': True}, {'inBundle': True}, {'name': 42}]:
            self.set_inputs({self.location: {**entry, **change}}, {self.location: raw})
            with self.subTest(change=change), self.assertRaises(InputValidationError):
                self.plan()

    def test_candidate_dot_mapping_is_staged_with_original_receipt(self):
        loc = 'node_modules/agent-base'
        raw, entry = archive('agent-base', '7.1.4',
            members=[('package/./dist/index.js', b'canonical-public-js', tarfile.REGTYPE)])
        self.set_inputs({loc: entry}, {loc: raw})
        plan = self.plan()
        mapped = next(item for item in plan['files'] if item['memberPath'] == 'dist/index.js')
        self.assertEqual(mapped['rawArchivePath'], 'package/./dist/index.js')
        self.assertEqual(plan['packages'][0]['archiveSha256'], hashlib.sha256(raw).hexdigest())
        self.prepare()
        self.assertEqual((self.root / loc / 'dist/index.js').read_bytes(), b'canonical-public-js')

    def test_candidate_types_root_mapping_is_staged(self):
        import io
        loc = 'node_modules/@types/public-fixture'
        raw, entry = archive('@types/public-fixture')
        changed = io.BytesIO()
        with tarfile.open(fileobj=io.BytesIO(raw), mode='r:gz') as old, tarfile.open(fileobj=changed, mode='w:gz') as new:
            for member in old:
                member.name = member.name.replace('package/', 'public-fixture/', 1)
                new.addfile(member, old.extractfile(member))
        raw = changed.getvalue()
        entry['integrity'] = 'sha512-' + base64.b64encode(hashlib.sha512(raw).digest()).decode()
        self.set_inputs({loc: entry}, {loc: raw})
        plan = self.plan()
        self.assertTrue(all(item['rawArchivePath'].startswith('public-fixture/') for item in plan['files']))
        self.prepare()
        self.assertTrue((self.root / loc / 'index.js').exists())

    def test_zero_byte_published_member(self):
        raw, entry = archive(members=[('package/empty.js', b'', tarfile.REGTYPE)])
        self.set_inputs({self.location: entry}, {self.location: raw})
        self.prepare()
        self.assertEqual((self.root / self.location / 'empty.js').stat().st_size, 0)


if __name__ == '__main__':
    unittest.main()
