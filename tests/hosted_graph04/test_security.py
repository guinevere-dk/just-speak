"""Offline adversarial boundaries: no processes, credentials, downloads or CI."""
import copy
import hashlib
import io
import json
import os
from pathlib import Path
import stat
import tempfile
import unittest
from unittest.mock import patch
import zipfile

from scripts.hosted_graph04 import bootstrap, execute, prepare, security

ROOT = Path(__file__).resolve().parents[2]
SECRET = 'ghp_' + 'Z' * 32  # Synthetic sentinel only.


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def graph():
    return {'schemaVersion': 1, 'status': 'GRAPH_ONLY_RESOLVED',
        'runnerSha': bootstrap.RUNNER_SHA, 'appSha': bootstrap.APP_SHA,
        'configuration': 'internalPlayReleaseRuntimeClasspath',
        'requestedAttributes': {'org.gradle.usage': 'java-runtime'},
        'componentCount': 1, 'edgeCount': 0, 'unresolvedCount': 0,
        'components': [{'kind': 'project', 'buildTreePath': ':app'}], 'edges': [],
        'artifactResolutionRequested': False, 'publicClosurePass': False, 'AAB_READY': False}


def manifest_fixture():
    source = b'{}'
    controls = {name: b'# inert\n' for name in bootstrap.REQUIRED_CONTROLS}
    manifest = {'schemaVersion': 1, 'task': bootstrap.TASK, 'appSha': bootstrap.APP_SHA,
        'runnerSha': bootstrap.RUNNER_SHA, 'guardImplementationSha': 'dad67b414676d5de7efc9eda4f48e08c6995d514',
        'inspectorSha': '7eccf3ac5fd4b87c376062c680013f14806c4ac2',
        'files': [{'path': 'package.json', 'bytes': len(source), 'sha256': sha(source),
            'gitBlobSha1': hashlib.sha1(b'blob 2\0' + source).hexdigest()}],
        'controlFiles': [{'path': name, 'bytes': len(raw), 'sha256': sha(raw)} for name, raw in sorted(controls.items())],
        'probeSha256': sha(b'// inert\n'), 'executionPolicy': {
            'workflowPath': bootstrap.WORKFLOW_PATH, 'authorization': 'HOSTED-GRAPH-04-ONE-SHOT',
            'branch': 'p1-ai-quality-spike', 'runNumber': 1, 'runAttempt': 1, 'prepareMinutes': 5,
            'diagnoseMinutes': 25, 'processDeadlineSeconds': 1200, 'driverDeadlineSeconds': 1320}}
    files = {'source/package.json': source, 'probe.init.gradle': b'// inert\n',
             **{'control/' + name: raw for name, raw in controls.items()}}
    return manifest, files


class ArchiveSecurity(unittest.TestCase):
    def bundle(self, mutate_manifest=None, mutate_files=None, mode=None, compression=zipfile.ZIP_STORED,
               duplicate_manifest_key=False):
        manifest, files = manifest_fixture()
        if mutate_manifest:
            mutate_manifest(manifest)
        raw_manifest = json.dumps(manifest).encode()
        if duplicate_manifest_key:
            raw_manifest = raw_manifest.replace(b'{', b'{"schemaVersion":1,', 1)
        files['INPUTS.json'] = raw_manifest
        if mutate_files:
            mutate_files(files)
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w') as archive:
            for name, raw in files.items():
                info = zipfile.ZipInfo(name)
                info.external_attr = ((stat.S_IFREG | 0o644) if mode is None else mode) << 16
                info.compress_type = compression
                archive.writestr(info, raw)
        return buf.getvalue(), sha(raw_manifest)

    def check_bundle(self, raw, manifest_sha, rejected=True):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
            root = Path(tmp)
            archive = root / 'input.zip'
            archive.write_bytes(raw)
            target = root / 'extracted'
            if rejected:
                with self.assertRaises((ValueError, KeyError, zipfile.BadZipFile)):
                    bootstrap.extract_bundle(archive, target, sha(raw), manifest_sha)
                self.assertFalse(target.exists(), 'Reject before writing any member')
            else:
                bootstrap.extract_bundle(archive, target, sha(raw), manifest_sha)
                self.assertEqual((target / 'source/package.json').read_bytes(), b'{}')
                with self.assertRaises(ValueError):
                    bootstrap.extract_bundle(archive, target, sha(raw), manifest_sha)

    def test_valid_exact_bundle_then_no_overwrite(self):
        self.check_bundle(*self.bundle(), rejected=False)

    def test_archive_requires_explicit_regular_0644(self):
        for mode in (stat.S_IFLNK | 0o644, stat.S_IFDIR | 0o644, stat.S_IFREG | 0o755, 0o644):
            with self.subTest(mode=mode):
                self.check_bundle(*self.bundle(mode=mode))

    def test_unsupported_compression_rejected(self):
        self.check_bundle(*self.bundle(compression=zipfile.ZIP_BZIP2))

    def test_extra_archive_member_cannot_escape_manifest(self):
        for name in ('extra.py', '../outside', 'source/CON.txt', 'source/App.tsx.', 'source/.git/config'):
            with self.subTest(name=name):
                self.check_bundle(*self.bundle(mutate_files=lambda files: files.update({name: b'x'})))

    def test_case_collision_rejected_before_write(self):
        self.check_bundle(*self.bundle(mutate_files=lambda files: files.update({'source/PACKAGE.json': b'{}'})))

    def test_duplicate_manifest_json_key_rejected(self):
        self.check_bundle(*self.bundle(duplicate_manifest_key=True))

    def test_mutated_public_bytes_rejected(self):
        self.check_bundle(*self.bundle(mutate_files=lambda files: files.update({'source/package.json': b'bad'})))

    def test_wrong_task_app_runner_or_policy_rejected(self):
        for field, value in (('task', 'RELEASE-004-HOSTED-GRAPH-02'), ('appSha', '0' * 40),
                             ('runnerSha', '0' * 40), ('schemaVersion', True)):
            with self.subTest(field=field):
                self.check_bundle(*self.bundle(mutate_manifest=lambda m: m.update({field: value})))
        for field, value in (('runNumber', 2), ('runAttempt', 2), ('runNumber', True), ('prepareMinutes', 5.0),
            ('diagnoseMinutes', 26), ('driverDeadlineSeconds', 720), ('authorization', 'HOSTED-GRAPH-02-ONE-SHOT')):
            with self.subTest(field=field, value=value):
                self.check_bundle(*self.bundle(mutate_manifest=lambda m: m['executionPolicy'].update({field: value})))

    def test_all_diagnostic_controls_required(self):
        for omitted in bootstrap.REQUIRED_CONTROLS:
            with self.subTest(omitted=omitted):
                self.check_bundle(*self.bundle(mutate_manifest=lambda m: m.update(
                    controlFiles=[x for x in m['controlFiles'] if x['path'] != omitted])))

    def test_git_blob_sha_independently_checked(self):
        self.check_bundle(*self.bundle(mutate_manifest=lambda m: m['files'][0].update(gitBlobSha1='0' * 40)))

    def test_windows_aliases_and_path_traversal_rejected(self):
        for name in ('', '.', '..', '../x', '/x', 'C:/x', 'a\\x', 'a//x', 'a/./x', 'a/../x',
                     'a/CON.txt', 'a/NUL', 'a/LPT1.log', 'a/file.', 'a/file ', 'a:stream'):
            with self.subTest(name=name), self.assertRaises(ValueError):
                prepare.safe_path(name)

    def test_protected_inputs_excluded(self):
        for name in ('android/local.properties', 'android/app/google-services.json', 'src/.env.production',
            'src/.npmrc', 'src/.git/config', 'src/node_modules/x.js', 'src/server/private.ts', 'src/key.p12',
            'src/user.sqlite3', 'src/voice.wav', 'src/password.txt', 'assets/private.pem'):
            with self.subTest(name=name), self.assertRaises(ValueError):
                prepare.source_allowed(name)


class EvidenceSecurity(unittest.TestCase):
    def test_graph_validates_with_no_trust_promotion(self):
        security.validate_public_output('runtime-graph.json', graph())

    def test_graph_unknown_fields_and_trust_claims_rejected(self):
        for field, value in (('stdout', 'raw output'), ('AAB_READY', True), ('publicClosurePass', True),
                             ('componentCount', True), ('schemaVersion', True)):
            data = graph()
            data[field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                security.validate_public_output('runtime-graph.json', data)

    def test_token_shaped_graph_attribute_rejected(self):
        for marker in (SECRET, 'github_pat_' + 'a' * 30, 'AKIA' + 'A' * 16,
                       'password=SYNTHETIC', 'C:\\Users\\Synthetic\\file', '/home/synthetic/key'):
            data = graph()
            data['requestedAttributes']['org.example.marker'] = marker
            with self.subTest(marker=marker), self.assertRaisesRegex(ValueError, '^PUBLIC_OUTPUT_REJECTED$'):
                security.validate_public_output('runtime-graph.json', data)

    def test_output_rejected_before_file_creation(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
            path = Path(tmp) / 'runtime-graph.json'
            data = graph()
            data['requestedAttributes']['example'] = SECRET
            with self.assertRaises(ValueError):
                execute.public_json(path, data)
            self.assertFalse(path.exists())

    def test_raw_log_unknown_filename_cannot_be_published(self):
        with self.assertRaises(ValueError):
            security.validate_public_output('stdout.json', {'schemaVersion': 1})

    def test_metadata_output_ignores_private_origin_and_rejects_token_coordinate(self):
        xml = ('<verification-metadata><components><component group="org.example" name="plugin" version="1.0">'
            '<artifact name="plugin.jar"><sha256 value="' + 'a' * 64 + '" origin="' + SECRET + '"/>'
            '</artifact></component></components></verification-metadata>')
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
            path = Path(tmp) / 'private.xml'
            path.write_text(xml)
            data = execute.verification_observations(path)
        security.validate_public_output('verification-observations.json', data)
        self.assertNotIn(SECRET, json.dumps(data))
        data['artifacts'][0]['module'] = SECRET
        with self.assertRaises(ValueError):
            security.validate_public_output('verification-observations.json', data)

    def test_xml_entities_cannot_enter_observations(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
            path = Path(tmp) / 'private.xml'
            path.write_text('<!DOCTYPE x [<!ENTITY private "synthetic">]><verification-metadata/>')
            with self.assertRaises(execute.ExecutionError):
                execute.verification_observations(path)

    def test_unknown_nested_fields_rejected_in_cache_and_source_integrity(self):
        data = {'schemaVersion': 1, 'provenance': 'FIRST_OBSERVATION_UNVERIFIED', 'trusted': False,
            'artifacts': [], 'totalBytes': None, 'status': 'NOT_OBSERVED',
            'errors': [{'errorCode': 'CACHE_LINK', 'stage': 'PATH_VALIDATION', 'count': 1, 'message': 'arbitrary'}]}
        with self.assertRaises(ValueError):
            security.validate_public_output('observed-artifacts.json', data)
        audit = {'schemaVersion': 1, 'scope': 'MANIFEST_ORIGINAL_FILES_ONLY', 'generatedFilesExcluded': True,
            'files': [{'path': 'src/.env', 'inputSha256': 'a' * 64, 'expectedDiagnosticSha256': 'a' * 64}]}
        with self.assertRaises(ValueError):
            security.validate_public_output('source-integrity.json', audit)

    def test_nonfinite_and_oversized_json_values_rejected(self):
        for value in (float('nan'), float('inf'), -float('inf'), 2**60):
            with self.subTest(value=value), self.assertRaises(ValueError):
                security.scan({'size': value})

    def test_public_relative_home_feature_path_is_not_a_host_user_directory(self):
        audit = {'schemaVersion': 1, 'scope': 'MANIFEST_ORIGINAL_FILES_ONLY', 'generatedFilesExcluded': True,
            'files': [{'path': 'src/features/home/resolveSpeakingEntry.ts', 'inputSha256': 'a' * 64,
                       'expectedDiagnosticSha256': 'a' * 64}]}
        security.validate_public_output('source-integrity.json', audit)

    def test_primary_exit_unconfirmed_fixed_code_preserves_failure_evidence(self):
        self.assertTrue(security.fixed_code('PRIMARY_EXIT_UNCONFIRMED'))
        self.assertFalse(security.fixed_code('PRIVATE_ARBITRARY_EXCEPTION'))

    def test_final_export_rejects_precreated_raw_filename_preserves_original(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
            root = Path(tmp).resolve()
            source = root / 'driver-output'
            source.mkdir()
            original = source / 'execution-receipt.json'
            raw = json.dumps({'schemaVersion': 1, 'message': SECRET}).encode()
            original.write_bytes(raw)
            (source / 'runtime-graph.json').write_text(json.dumps(graph()))
            (source / 'raw.log').write_text(SECRET)
            target = root / 'published'
            result = security.export_checked_evidence(source, target)
            self.assertEqual(result['status'], 'PARTIAL')
            self.assertEqual(result['acceptedFiles'], ['runtime-graph.json'])
            self.assertEqual(result['rejectedFiles'], ['execution-receipt.json'])
            self.assertEqual(original.read_bytes(), raw)
            self.assertEqual({p.name for p in target.iterdir()}, {'runtime-graph.json'})
            self.assertNotIn(SECRET, ''.join(p.read_text() for p in target.iterdir()))
            with self.assertRaises(ValueError):
                security.export_checked_evidence(source, target)

    def test_final_export_rejects_duplicate_keys_oversize_and_nonfinite(self):
        candidates = [b'{"schemaVersion":1,"schemaVersion":1}',
                      b'{"schemaVersion":1,"size":NaN}', b' ' * (1024 * 1024 + 1)]
        for raw in candidates:
            with self.subTest(size=len(raw)), tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
                root = Path(tmp).resolve()
                source = root / 'driver-output'
                source.mkdir()
                (source / 'execution-receipt.json').write_bytes(raw)
                result = security.export_checked_evidence(source, root / 'published')
                self.assertEqual(result['status'], 'REJECTED')
                self.assertEqual(result['rejectedFiles'], ['execution-receipt.json'])
                self.assertEqual(list((root / 'published').iterdir()), [])

    def test_final_export_validates_identity_before_any_content_read(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
            root = Path(tmp).resolve()
            source = root / 'driver-output'
            source.mkdir()
            (source / 'runtime-graph.json').write_text(json.dumps(graph()))
            real_checked = security._checked_path
            def reject_file(path, **kwargs):
                if path.name == 'runtime-graph.json':
                    raise security.PublicOutputError()
                return real_checked(path, **kwargs)
            with patch.object(security, '_checked_path', side_effect=reject_file), \
                    patch.object(security.os, 'open', side_effect=AssertionError('NO_LINK_READ')) as opened:
                result = security.export_checked_evidence(source, root / 'published')
            self.assertEqual(result['rejectedFiles'], ['runtime-graph.json'])
            opened.assert_not_called()

    def test_final_export_missing_source_is_unknown_not_success(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
            root = Path(tmp).resolve()
            result = security.export_checked_evidence(root / 'missing', root / 'published')
            self.assertEqual(result['status'], 'NOT_OBSERVED')
            self.assertEqual(set(result['missingFiles']), set(security.PUBLIC_FILES))
            self.assertFalse((root / 'published').exists())

    def test_child_environment_excludes_tokens_runtime_and_injection(self):
        poison = {key: SECRET for key in ('GITHUB_TOKEN', 'GH_TOKEN', 'ACTIONS_RUNTIME_TOKEN',
            'ACTIONS_RUNTIME_URL', 'ACTIONS_RESULTS_URL', 'JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS', 'GRADLE_OPTS',
            'NODE_OPTIONS', 'NPM_TOKEN', 'NPM_CONFIG_USERCONFIG', 'AWS_SECRET_ACCESS_KEY', 'PLAY_PASSWORD')}
        root = Path('C:/fresh-probe')
        with patch.dict(os.environ, poison):
            env = execute.child_environment(root, Path('C:/tools/node.exe'), Path('C:/jdk'), Path('C:/sdk'), 'C:/Windows')
        self.assertNotIn(SECRET, json.dumps(env))
        self.assertFalse(set(env) & (set(poison) - {'NPM_CONFIG_USERCONFIG'}))
        for key in ('HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'GRADLE_USER_HOME',
                    'NPM_CONFIG_CACHE', 'NPM_CONFIG_USERCONFIG', 'NPM_CONFIG_GLOBALCONFIG'):
            self.assertTrue(str(env[key]).startswith(str(root)), key)

    def test_exact_single_task_and_disabled_app_producers(self):
        command = execute.gradle_command(Path('C:/tools/gradle.bat'), Path('C:/fresh-probe'), Path('C:/jdk'))
        self.assertEqual([x for x in command if x.startswith(':')], [':app:veroryPublicClosureProbe'])
        self.assertEqual(command[-1], execute.PROBE_TASK)
        for forbidden in ('assemble', 'bundle', 'compile', 'sign', 'resources'):
            self.assertFalse(any(forbidden in x.lower() for x in command if not x.startswith('-')))
        self.assertLessEqual(execute.MAX_SECONDS, 20 * 60)
        self.assertLessEqual(execute.DRIVER_MAX_SECONDS, 22 * 60)

    def test_preflight_failure_produces_safe_unknown_receipt_without_subprocess(self):
        with tempfile.TemporaryDirectory(dir=Path(__file__).parent) as tmp:
            root = Path(tmp).resolve()
            with patch.dict(os.environ, {'GITHUB_ACTIONS': 'false'}), \
                    patch.object(execute.subprocess, 'Popen', side_effect=AssertionError('NO_PROCESS')) as popen, \
                    patch.object(execute, 'download_gradle', side_effect=AssertionError('NO_DOWNLOAD')) as download:
                code = execute.prepare_download_and_run(root / 'payload', root / 'work', root / 'public',
                    root / 'node.exe', root / 'jdk', root / 'sdk')
            receipt = json.loads((root / 'public/execution-receipt.json').read_bytes())
            self.assertEqual(code, 1)
            self.assertEqual(receipt['gradleLaunchCount'], 0)
            self.assertIsNone(receipt['workMeasurements']['networkBytes'])
            self.assertFalse(receipt['AAB_READY'])
            self.assertFalse(receipt['trusted'])
            self.assertEqual(receipt['productionDecision'], 'PRODUCTION_NO_GO')
            self.assertEqual(receipt['graphStatus'], 'NO_GRAPH_OBSERVED')
            security.validate_public_output('execution-receipt.json', receipt)
            altered = copy.deepcopy(receipt)
            altered['processes']['gradle'] = {'descendantContainmentProven': True}
            with self.assertRaises(ValueError):
                security.validate_public_output('execution-receipt.json', altered)
            altered = copy.deepcopy(receipt)
            altered['errorObservations']['arbitraryException'] = 'plain private message'
            with self.assertRaises(ValueError):
                security.validate_public_output('execution-receipt.json', altered)
            popen.assert_not_called()
            download.assert_not_called()


if __name__ == '__main__':
    unittest.main()
