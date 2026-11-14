import base64
import datetime as dt
import hashlib
import io
import json
from pathlib import Path
import stat
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch,MagicMock
import zipfile
import urllib.error

from scripts.launch_recovery03 import execute as e


class CommandTests(unittest.TestCase):
    def test_android_preferences_directory_is_new_private_task_state(self):
        with tempfile.TemporaryDirectory() as tmp,patch.object(e.os,'chown',create=True) as chown:
            root=Path(tmp);target=e.initialize_android_preferences(root)
            self.assertEqual(target,root/'android-user-home');self.assertEqual(list(target.iterdir()),[])
            chown.assert_called_once_with(target,10001,10001)
            (target/'preserved-settings').write_text('synthetic')
            with self.assertRaises(FileExistsError):e.initialize_android_preferences(root)
            self.assertEqual((target/'preserved-settings').read_text(),'synthetic')

    def test_two_fixed_unsigned_calls_and_isolation_validator(self):
        commands=e.command_map();e.isolation.validate_commands(commands)
        for name in ('gradle-observation','gradle-strict'):
            a=commands[name]
            self.assertEqual(a.count(':app:bundleRelease'),1)
            self.assertIn('-PveroryRecovery03UnsignedAab=true',a)
            self.assertIn('--no-build-cache',a)
            for flag in e.unsigned.FEATURE_FLAGS:self.assertIn('-P'+flag+'=false',a)
            self.assertFalse(any('signing' in x.lower() for x in a))
        self.assertIn('/work/gradle-home1',commands['gradle-observation'])
        self.assertIn('/work/gradle-home2',commands['gradle-strict'])
        self.assertIn('--dependency-verification=strict',commands['gradle-strict'])
        self.assertIn('--rerun-tasks',commands['gradle-strict'])
        self.assertNotIn('--write-verification-metadata',commands['gradle-strict'])

    def test_unknown_failure_has_no_automatic_retry(self):
        for text in (b'CMake failed',b'OutOfMemory',b'Could not resolve dependency',b'permission denied'):
            self.assertIsNone(e.retry_reason(text))
        self.assertEqual(e.retry_reason(b'Dependency verification failed for configuration x'),'OBSERVED_DEPENDENCY_POLICY_COMPLETED')

    def test_sanitizer_preserves_bounded_categories_without_secrets_or_paths(self):
        raw=(b'FAILURE: password=synthetic-secret\nerror: C:\\Users\\Synthetic\\private.txt\n'
             b'Could not fetch https://example.invalid/path?token=synthetic\nCaused by: sk-synthetic123456789\n')*30
        result=e.safe_summary(raw);text=json.dumps(result)
        self.assertLessEqual(len(result['lines']),16)
        for needle in ('synthetic-secret','Users','synthetic123','https://','private.txt'):self.assertNotIn(needle,text)
        self.assertEqual(result['rawLogSha256'],hashlib.sha256(raw).hexdigest())

    def test_no_raw_error_lines_without_diagnostic_markers(self):
        self.assertEqual(e.safe_summary(b'personal information\n')['lines'],[])

    def test_release_notes_and_warnings_cannot_displace_complete_failure_block(self):
        startup=('Here are the highlights of this release:\nNew release: faster configuration\n'
                 'WARNING: native access may change\n')*15
        failure=('FAILURE: Build failed with an exception.\n\n* What went wrong:\n'
                 'A problem occurred configuring root project.\n'
                 '> Failed to create the exact output.\n'
                 '  > Permission denied for generated file\n\n* Try:\nRun with --stacktrace\n')
        result=e.safe_summary((startup+failure).encode());body='\n'.join(result['lines'])
        self.assertIn('Permission denied for generated file',body)
        self.assertIn('A problem occurred configuring root project.',body)
        self.assertNotIn('highlights',body);self.assertNotIn('WARNING',body);self.assertNotIn('--stacktrace',body)
        self.assertEqual(result['failureBlocksDetected'],1);self.assertFalse(result['truncated'])

    def test_two_failures_keep_both_deep_causes_with_explicit_bounded_truncation(self):
        def block(name):
            return ('* What went wrong:\nA problem occurred in '+name+'\n'+
                    ''.join('  context '+name+' '+str(i)+'\n' for i in range(30))+
                    '> Outer '+name+'\n  > Deepest '+name+'\n* Try:\nAdvice\n')
        result=e.safe_summary((block('first')+block('second')).encode());body='\n'.join(result['lines'])
        self.assertIn('Deepest first',body);self.assertIn('Deepest second',body)
        self.assertIn('A problem occurred in first',body);self.assertIn('A problem occurred in second',body)
        self.assertEqual(result['failureBlocksDetected'],2);self.assertEqual(len(result['lines']),16)
        self.assertTrue(result['truncated']);self.assertGreater(result['omittedCandidateLines'],0)

    def test_nested_stack_causes_are_retained_without_stack_or_sensitive_values(self):
        raw=(b'* What went wrong:\nExecution failed for task compile.\n* Try:\nAdvice\n'
             b'* Exception is:\njava.lang.RuntimeException\n at private.stack.Method.run(Method.java:1)\n'
             b'Caused by: IOException at /home/runner/private/file.txt\n'
             b'Caused by: password=SYNTHETIC_SECRET Authorization: Bearer SYNTHETIC_TOKEN\n')
        result=e.safe_summary(raw);body=json.dumps(result)
        self.assertIn('IOException at [PATH]',body);self.assertIn('REDACTED_SENSITIVE_ERROR_LINE',body)
        for item in ('SYNTHETIC_SECRET','SYNTHETIC_TOKEN','private.stack','file.txt'):self.assertNotIn(item,body)
        self.assertFalse(result['rootCauseConfirmed'])

    def test_startup_release_marker_alone_is_not_an_error(self):
        raw=b'Here are the highlights of this release:\nNew release: faster builds\nWARNING: native access warning\n'
        self.assertEqual(e.safe_summary(raw)['lines'],[])

    def test_complete_private_key_pem_bodies_are_redacted_before_failure_selection(self):
        body='QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo='
        for label in ('PRIVATE KEY','RSA PRIVATE KEY','EC PRIVATE KEY','ENCRYPTED PRIVATE KEY','OPENSSH PRIVATE KEY','rsa private key'):
            with self.subTest(label=label):
                raw=('* What went wrong:\nExecution failed.\n-----BEGIN '+label+'-----\n'+body+
                     '\n-----END '+label+'-----\n> Safe public diagnostic\n* Try:\nAdvice\n').encode()
                result=e.safe_summary(raw);rendered=json.dumps(result)
                self.assertNotIn(body,rendered);self.assertNotIn('-----BEGIN',rendered);self.assertNotIn('-----END',rendered)
                self.assertIn('Safe public diagnostic',rendered);self.assertIn('REDACTED',rendered)
                self.assertEqual(result['rawLogSha256'],hashlib.sha256(raw).hexdigest());self.assertEqual(result['rawLogBytes'],len(raw))

    def test_unterminated_private_key_body_redacts_through_end_of_log(self):
        for label in ('PRIVATE KEY','RSA PRIVATE KEY','EC PRIVATE KEY','ENCRYPTED PRIVATE KEY'):
            with self.subTest(label=label):
                raw=('* What went wrong:\nExecution failed.\n-----BEGIN '+label+'-----\n'
                     'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=\nmore-synthetic-body\n').encode()
                result=e.safe_summary(raw);rendered=json.dumps(result)
                self.assertNotIn('QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo=',rendered)
                self.assertNotIn('more-synthetic-body',rendered);self.assertIn('Execution failed.',rendered)
                self.assertEqual(result['rawLogSha256'],hashlib.sha256(raw).hexdigest())


class NpmTests(unittest.TestCase):
    def lock(self):
        return {'lockfileVersion':3,'packages':{'':{},'node_modules/example':{'resolved':'https://registry.npmjs.org/example/-/example-1.0.0.tgz','integrity':'sha512-'+base64.b64encode(b'x'*64).decode()}}}
    def test_every_public_tarball_requires_sri(self):
        self.assertEqual(e.validate_npm_lock(json.dumps(self.lock()).encode())['tarballEntries'],1)
    def test_private_or_mutable_sources_rejected(self):
        for url in ('https://private.invalid/a.tgz','git+https://github.com/x/y','file:../private','https://registry.npmjs.org/x.tgz?token=x'):
            lock=self.lock();lock['packages']['node_modules/example']['resolved']=url
            with self.assertRaises(e.ExecutionError):e.validate_npm_lock(json.dumps(lock).encode())
    def test_missing_or_wrong_sri_rejected(self):
        for sri in ('','sha256-xxx','sha512-notbase64','sha512-'+base64.b64encode(b'x').decode()):
            lock=self.lock();lock['packages']['node_modules/example']['integrity']=sri
            with self.assertRaises(e.ExecutionError):e.validate_npm_lock(json.dumps(lock).encode())


class InventoryTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory(prefix='lr03-execute-test-');self.root=Path(self.tmp.name)
        (self.root/'App.tsx').write_bytes(b'public input');self.baseline=e.snapshot(self.root)
    def tearDown(self):self.tmp.cleanup()
    def test_input_mutation_and_removal_fail(self):
        (self.root/'App.tsx').write_bytes(b'changed')
        with self.assertRaisesRegex(e.ExecutionError,'SOURCE_BYTES_CHANGED'):e.verify_source(self.root,self.baseline)
    def test_new_executable_configuration_rejected(self):
        (self.root/'buildSrc').mkdir();(self.root/'buildSrc'/'build.gradle').write_bytes(b'bad')
        with self.assertRaisesRegex(e.ExecutionError,'SOURCE_UNEXPECTED_ENTRY'):e.verify_source(self.root,self.baseline)
    def test_generated_build_output_allowed(self):
        (self.root/'android').mkdir();(self.root/'android/build.gradle').write_bytes(b'public build')
        baseline=e.snapshot(self.root)
        (self.root/'android/build').mkdir();(self.root/'android/build/output.txt').write_bytes(b'generated')
        self.assertEqual(e.verify_source(self.root,baseline)['status'],'SOURCE_AND_NODE_INPUTS_UNCHANGED')
    def test_kotlin_output_only_at_declared_project_root(self):
        (self.root/'android').mkdir();(self.root/'android/build.gradle').write_bytes(b'public build')
        baseline=e.snapshot(self.root)
        (self.root/'android/.kotlin').mkdir();(self.root/'android/.kotlin/cache.bin').write_bytes(b'generated')
        e.verify_source(self.root,baseline)
        (self.root/'unrelated').mkdir();(self.root/'unrelated/build').mkdir();(self.root/'unrelated/build/injected.js').write_bytes(b'not a declared output')
        with self.assertRaisesRegex(e.ExecutionError,'SOURCE_UNEXPECTED_ENTRY'):e.verify_source(self.root,baseline)
    def test_observation_policy_exception_is_exact_and_stage_bound(self):
        p=self.root/e.OBSERVED_POLICY;p.parent.mkdir(parents=True);p.write_bytes(b'observed only')
        with self.assertRaisesRegex(e.ExecutionError,'SOURCE_UNEXPECTED_ENTRY'):e.verify_source(self.root,self.baseline)
        e.verify_source(self.root,self.baseline,observation=True)
        (p.parent/'other.gradle').write_bytes(b'not allowed')
        with self.assertRaisesRegex(e.ExecutionError,'SOURCE_UNEXPECTED_ENTRY'):e.verify_source(self.root,self.baseline,observation=True)
    def test_node_input_change_detected(self):
        n=self.root/'node_modules';n.mkdir();(n/'module.js').write_bytes(b'public package');baseline=e.snapshot(n)
        e.verify_source(self.root,self.baseline,baseline)
        (n/'module.js').write_bytes(b'mutated')
        with self.assertRaisesRegex(e.ExecutionError,'NODE_BYTES_CHANGED'):e.verify_source(self.root,self.baseline,baseline)


class GradleProjectPermissionTests(unittest.TestCase):
    def test_nested_react_native_and_expo_projects_are_writable_candidates(self):
        roots=['android','android/app','node_modules/@react-native/gradle-plugin',
          'node_modules/@react-native/gradle-plugin/shared','node_modules/@react-native/gradle-plugin/shared-testutil',
          'node_modules/@react-native/gradle-plugin/settings-plugin','node_modules/@react-native/gradle-plugin/react-native-gradle-plugin',
          'node_modules/expo-modules-autolinking/android/expo-gradle-plugin',
          'node_modules/expo-modules-autolinking/android/expo-gradle-plugin/expo-autolinking-plugin-shared']
        paths=[p+'/build.gradle.kts' for p in roots]+['android/settings.gradle','src/feature.ts',
          'node_modules/@react-native/gradle-plugin/shared/src/main/kotlin/Example.kt']
        self.assertEqual(e.gradle_project_directories(paths),sorted(roots))
        self.assertNotIn('src',e.gradle_project_directories(paths))
    def test_missing_android_and_escaping_or_root_markers_rejected(self):
        for paths in (['src/a.ts'],['android/build.gradle','../escape/build.gradle'],
                      ['android/build.gradle','/absolute/build.gradle'],['android/build.gradle','build.gradle']):
            with self.assertRaisesRegex(e.ExecutionError,'GRADLE_PROJECT_DIRECTORY_PLAN'):
                e.gradle_project_directories(paths)
    def test_freeze_records_sticky_boundary_without_executing_host_permission_changes(self):
        paths={'android/build.gradle':{},'android/app/build.gradle':{},
          'node_modules/@react-native/gradle-plugin/shared/build.gradle.kts':{}}
        roots=e.gradle_project_directories(paths)
        proof={'projectDirectories':roots,'projectMode':'01777','observationPolicyWritable':True}
        with patch.object(e,'snapshot',return_value=paths),patch.object(e.subprocess,'run',return_value=SimpleNamespace(returncode=0,stdout=json.dumps(proof).encode())) as proc:
            self.assertEqual(e.freeze_inputs(Path('/mnt/lr03-'+'a'*20+'/work/source'),observation=True),proof)
        args=proc.call_args.args[0];script=args[4]
        self.assertIn('os.chmod(p,0o1777 if writable else 0o555)',script)
        self.assertIn('os.chown(q,0,0,follow_symlinks=False)',script)
        self.assertIn('else 0o444',script)
        self.assertEqual(json.loads(args[-2]),roots)
        self.assertIn('android/.kotlin',json.loads(args[-1]))
        self.assertNotIn("any(n in ('build'",script)
    def test_published_npm_build_inputs_never_get_output_exemption(self):
        paths={'android/build.gradle':{},'node_modules/public/build/index.js':{},
          'node_modules/public/build.gradle':{}}
        roots=e.generated_roots(paths)
        self.assertNotIn('node_modules/public/build',roots)
        self.assertIn('node_modules/public/.kotlin',roots)
        self.assertIn('android/build',roots)
    def test_bad_freeze_proof_stops_before_gradle(self):
        with patch.object(e,'snapshot',return_value={'android/build.gradle':{}}),patch.object(e.subprocess,'run',return_value=SimpleNamespace(returncode=0,stdout=b'{"projectDirectories":["android"],"projectMode":"0777"}')):
            with self.assertRaisesRegex(e.ExecutionError,'INPUT_FREEZE_PROOF'):
                e.freeze_inputs(Path('/mnt/lr03-'+'a'*20+'/work/source'))


class ArchiveTests(unittest.TestCase):
    def extract(self,entries,strip=False):
        with tempfile.TemporaryDirectory(prefix='lr03-archive-test-') as tmp:
            root=Path(tmp);p=root/'a.zip'
            with zipfile.ZipFile(p,'w') as z:
                for name,raw,mode in entries:
                    info=zipfile.ZipInfo(name);info.filename=name;info.external_attr=mode<<16;z.writestr(info,raw)
            e.extract_zip(p,root/'out',strip_top=strip)
            return {x.relative_to(root/'out').as_posix():x.read_bytes() for x in (root/'out').rglob('*') if x.is_file()}
    def test_exact_archive_strip_top(self):
        self.assertEqual(self.extract([('sdk/source.properties',b'Pkg.Revision=1',stat.S_IFREG|0o644)],True),{'source.properties':b'Pkg.Revision=1'})
    def test_traversal_absolute_duplicate_and_special_rejected(self):
        cases=[('../escape',stat.S_IFREG|0o644),('/absolute',stat.S_IFREG|0o644),('sdk/pipe',stat.S_IFIFO|0o644)]
        for name,mode in cases:
            with self.subTest(name=name),self.assertRaises(e.ExecutionError):self.extract([(name,b'x',mode)])
        with self.assertRaisesRegex(e.ExecutionError,'ARCHIVE_DUPLICATE'):
            self.extract([('a',b'x',stat.S_IFREG|0o644),('A',b'y',stat.S_IFREG|0o644)])
    def test_raw_backslash_entry_rejected_before_extract(self):
        # Windows zipfile normalizes its separator while reading; simulate the
        # raw entry the target Linux host exposes to the validator.
        info=zipfile.ZipInfo('sdk/bad');info.filename='sdk\\bad';info.external_attr=(stat.S_IFREG|0o644)<<16
        archive=MagicMock();archive.__enter__.return_value.infolist.return_value=[info]
        with tempfile.TemporaryDirectory(prefix='lr03-archive-test-') as tmp,patch.object(e.zipfile,'ZipFile',return_value=archive):
            with self.assertRaisesRegex(e.ExecutionError,'ARCHIVE_UNSAFE_ENTRY'):e.extract_zip('unused',Path(tmp)/'new')
    def test_escaping_tool_symlink_rejected(self):
        with self.assertRaisesRegex(e.ExecutionError,'ARCHIVE_LINK_ESCAPE'):
            self.extract([('sdk/link',b'../../outside',stat.S_IFLNK|0o777)],True)
    def test_multiple_sdk_top_roots_rejected(self):
        with self.assertRaisesRegex(e.ExecutionError,'ARCHIVE_TOP_DIRECTORY'):
            self.extract([('sdk/a',b'x',stat.S_IFREG|0o644),('other/b',b'y',stat.S_IFREG|0o644)],True)
    def test_cmake_explicit_multiroot_layout_preserved(self):
        result=self.extract([('bin/cmake',b'public executable',stat.S_IFREG|0o755),
            ('share/cmake/Modules/module.txt',b'public module',stat.S_IFREG|0o644),
            ('source.properties',b'Pkg.Revision=3.22.1',stat.S_IFREG|0o644)],False)
        self.assertEqual(set(result),{'bin/cmake','share/cmake/Modules/module.txt','source.properties'})


class CacheTests(unittest.TestCase):
    def test_only_verified_raw_gav_files_seed_fresh_home(self):
        with tempfile.TemporaryDirectory(prefix='lr03-cache-test-') as tmp:
            root=Path(tmp);cache=root/'source';raw=b'public artifact';pin=hashlib.sha1(raw).hexdigest()
            file=cache/'org.example'/'sample'/'1.0'/pin/'sample-1.0.jar';file.parent.mkdir(parents=True);file.write_bytes(raw)
            row={'group':'org.example','module':'sample','version':'1.0','name':'sample-1.0.jar','sha256':e.sha(raw)}
            result=e.seed_verified_cache(cache,root/'fresh',[row])
            self.assertEqual(result['files'],1);self.assertFalse(result['compiledMetadataCopied'])
            with self.assertRaisesRegex(e.ExecutionError,'SECOND_CACHE_ALREADY_EXISTS'):e.seed_verified_cache(cache,root/'fresh',[row])
    def test_unknown_cache_hash_rejected(self):
        with tempfile.TemporaryDirectory(prefix='lr03-cache-test-') as tmp:
            root=Path(tmp);cache=root/'source';raw=b'not approved';pin=hashlib.sha1(raw).hexdigest()
            file=cache/'org.example'/'sample'/'1.0'/pin/'sample-1.0.jar';file.parent.mkdir(parents=True);file.write_bytes(raw)
            with self.assertRaisesRegex(e.ExecutionError,'SECOND_CACHE_NOT_VERIFIED'):e.seed_verified_cache(cache,root/'fresh',[])
    def test_projected_copy_over_free_floor_stops_before_artifact_write(self):
        with tempfile.TemporaryDirectory(prefix='lr03-cache-budget-test-') as tmp:
            root=Path(tmp);cache=root/'source';raw=b'public artifact';pin=hashlib.sha1(raw).hexdigest()
            f=cache/'org.example/sample/1.0'/pin/'sample-1.0.jar';f.parent.mkdir(parents=True);f.write_bytes(raw)
            row={'group':'org.example','module':'sample','version':'1.0','name':'sample-1.0.jar','sha256':e.sha(raw)}
            monitor=SimpleNamespace(sample=MagicMock(return_value={'freeBytes':e.isolation.LIMITS['runtimeFreeBytes'],'cumulativeStoredBytes':1}))
            with self.assertRaisesRegex(e.ExecutionError,'SECOND_CACHE_PROJECTED_FREE_SPACE'):
                e.seed_verified_cache(cache,root/'fresh',[row],monitor=monitor)
            self.assertFalse(any((root/'fresh').rglob('*.jar')))
            self.assertEqual(f.read_bytes(),raw)
    def test_projected_copy_storage_limit_and_per_file_monitoring(self):
        with tempfile.TemporaryDirectory(prefix='lr03-cache-budget-test-') as tmp:
            root=Path(tmp);cache=root/'source';raw=b'public artifact';pin=hashlib.sha1(raw).hexdigest()
            f=cache/'org.example/sample/1.0'/pin/'sample-1.0.jar';f.parent.mkdir(parents=True);f.write_bytes(raw)
            row={'group':'org.example','module':'sample','version':'1.0','name':'sample-1.0.jar','sha256':e.sha(raw)}
            stop=e.isolation.LIMITS['storedBytes']-e.isolation.STOP_RESERVES['storedBytes']
            monitor=SimpleNamespace(sample=MagicMock(return_value={'freeBytes':20*e.GIB,'cumulativeStoredBytes':stop-len(raw)}))
            with self.assertRaisesRegex(e.ExecutionError,'SECOND_CACHE_PROJECTED_STORAGE_LIMIT'):
                e.seed_verified_cache(cache,root/'blocked',[row],monitor=monitor)
            monitor.sample.return_value['cumulativeStoredBytes']=1
            result=e.seed_verified_cache(cache,root/'fresh',[row],monitor=monitor)
            self.assertEqual(result['files'],1);self.assertEqual(monitor.sample.call_count,6)
    def test_verified_relocation_preserves_inode_bytes_and_compiled_cache_siblings(self):
        with tempfile.TemporaryDirectory(prefix='lr03-cache-move-test-') as tmp:
            root=Path(tmp);cache=root/'source';raw=b'public artifact';pin=hashlib.sha1(raw).hexdigest()
            f=cache/'org.example/sample/1.0'/pin/'sample-1.0.jar';f.parent.mkdir(parents=True);f.write_bytes(raw)
            inode=f.stat().st_ino;(root/'compiled-metadata').write_bytes(b'not seeded')
            row={'group':'org.example','module':'sample','version':'1.0','name':'sample-1.0.jar','sha256':e.sha(raw)}
            with patch.object(e,'validate_cache_relocation_scope'):
                result=e.seed_verified_cache(cache,root/'fresh',[row],relocate=True)
            moved=root/'fresh'/f.relative_to(cache)
            self.assertEqual(moved.stat().st_ino,inode);self.assertEqual(moved.read_bytes(),raw)
            self.assertFalse(f.exists());self.assertTrue(f.parent.is_dir());self.assertTrue((root/'compiled-metadata').is_file())
            self.assertEqual(result['mode'],'VERIFIED_SAME_FILESYSTEM_RENAME');self.assertEqual(result['deletedFiles'],0)
    def test_relocation_scope_and_unverified_bytes_fail_before_move(self):
        with self.assertRaisesRegex(e.ExecutionError,'CACHE_RELOCATION_SCOPE'):
            e.validate_cache_relocation_scope(Path('/other/source'),Path('/other/dest'))
        with tempfile.TemporaryDirectory(prefix='lr03-cache-move-test-') as tmp:
            root=Path(tmp);cache=root/'source';raw=b'public artifact';pin=hashlib.sha1(raw).hexdigest()
            f=cache/'org.example/sample/1.0'/pin/'sample-1.0.jar';f.parent.mkdir(parents=True);f.write_bytes(raw)
            row={'group':'org.example','module':'sample','version':'1.0','name':'sample-1.0.jar','sha256':'0'*64}
            with patch.object(e,'validate_cache_relocation_scope'),self.assertRaisesRegex(e.ExecutionError,'SECOND_CACHE_NOT_VERIFIED'):
                e.seed_verified_cache(cache,root/'fresh',[row],relocate=True)
            self.assertEqual(f.read_bytes(),raw);self.assertFalse(any((root/'fresh').rglob('*.jar')))


class QuarantineTests(unittest.TestCase):
    def test_settings_only_project_kotlin_output_is_quarantined(self):
        with tempfile.TemporaryDirectory(prefix='lr03-kotlin-quarantine-test-') as tmp:
            root=Path(tmp);(root/'node_modules/plugin/.kotlin').mkdir(parents=True)
            node={'plugin/settings.gradle.kts':{'sha256':'public input'}}
            self.assertEqual(e.generated_quarantine_plan(root,{},node),['node_modules/plugin/.kotlin'])
            self.assertIn("'.kotlin'",e.QUARANTINE_SCRIPT)
    def test_only_known_gradle_project_output_roots_selected(self):
        with tempfile.TemporaryDirectory(prefix='lr03-quarantine-test-') as tmp:
            root=Path(tmp)
            for rel in ('android/app/build','android/app/.cxx','node_modules/example/build','unrelated/build'):(root/rel).mkdir(parents=True)
            source={'android/app/build.gradle':{'sha256':'fixture'}}
            node={'example/build/index.js':{'sha256':'public npm input'}}
            self.assertEqual(e.generated_quarantine_plan(root,source,node),['android/app/.cxx','android/app/build'])
    def test_published_npm_file_under_candidate_root_blocks_move(self):
        with tempfile.TemporaryDirectory(prefix='lr03-quarantine-test-') as tmp:
            root=Path(tmp);(root/'node_modules/example/build').mkdir(parents=True)
            node={'example/build.gradle':{},'example/build/index.js':{}}
            with self.assertRaisesRegex(e.ExecutionError,'GENERATED_ROOT_CONTAINS_INPUT'):e.generated_quarantine_plan(root,{},node)
    def test_frozen_source_input_under_output_root_blocks_move(self):
        with tempfile.TemporaryDirectory(prefix='lr03-quarantine-test-') as tmp:
            root=Path(tmp);(root/'android/app/build').mkdir(parents=True)
            source={'android/app/build.gradle':{},'android/app/build/committed.bin':{}}
            with self.assertRaisesRegex(e.ExecutionError,'GENERATED_ROOT_CONTAINS_INPUT'):e.generated_quarantine_plan(root,source,{})
    def test_helper_accepts_only_fixed_new_task_scope_and_preserves_by_rename(self):
        with tempfile.TemporaryDirectory(prefix='lr03-scope-test-') as tmp:
            root=Path(tmp);source=root/'source';source.mkdir();(source/'original').write_bytes(b'preserve')
            target=root/'not-authorized'
            result=subprocess.run([sys.executable,'-B','-c',e.QUARANTINE_SCRIPT],input=json.dumps({'source':str(source),'destination':str(target),'roots':[]}).encode(),stdout=subprocess.PIPE,stderr=subprocess.PIPE)
            self.assertNotEqual(result.returncode,0);self.assertFalse(target.exists())
            self.assertEqual((source/'original').read_bytes(),b'preserve')


class FailureReceiptTests(unittest.TestCase):
    def publication_fixture(self):
        payload=b'synthetic verified AAB'
        receipt={'status':'UNSIGNED_AAB_CANDIDATE_VERIFIED','strictAabSha256':e.sha(payload),
          'finalStop':{'stopped':True,'remainingContainerProcesses':0},
          'finalResources':{'status':'WITHIN_LIMITS','cumulativeStoredBytes':e.GIB}}
        source={'finalVerification':{'status':'SOURCE_AND_NODE_INPUTS_UNCHANGED','afterConfirmedStop':True,'nodeBaselineAvailable':True}}
        return payload,receipt,source

    def test_late_resource_or_input_failure_cannot_publish_candidate(self):
        for failure in ('resource','input','stop','unchecked_resources'):
            payload,receipt,source=self.publication_fixture()
            if failure=='resource':receipt['resourceFailure']='FREE_SPACE_LIMIT'
            elif failure=='input':source['finalVerification']={'status':'FAILED_OR_NOT_RUN','reason':'NODE_BYTES_CHANGED'}
            elif failure=='stop':receipt['finalStop']={'stopped':False}
            else:receipt['finalResources']={'status':'OBSERVED_NOT_VALIDATED'}
            with self.subTest(failure=failure),tempfile.TemporaryDirectory() as tmp:
                output=Path(tmp)/'out';output.mkdir();original=Path(tmp)/'source-candidate.aab';original.write_bytes(payload)
                with self.assertRaisesRegex(e.ExecutionError,'CANDIDATE_FINAL_GATES_NOT_PASSED'):
                    e.publish_verified_candidate(output,payload,receipt,source)
                self.assertEqual(list(output.iterdir()),[]);self.assertEqual(original.read_bytes(),payload)
                self.assertFalse((Path(tmp)/'out-candidate.pending').exists())

    def test_candidate_published_only_after_terminal_checks_and_complete_copy(self):
        payload,receipt,source=self.publication_fixture()
        with tempfile.TemporaryDirectory() as tmp,patch.object(e.shutil,'disk_usage',return_value=SimpleNamespace(free=20*e.GIB)):
            output=Path(tmp)/'out';output.mkdir()
            result=e.publish_verified_candidate(output,payload,receipt,source)
            self.assertEqual((output/'candidate.aab').read_bytes(),payload)
            self.assertFalse((Path(tmp)/'out-candidate.pending').exists())
            self.assertTrue(result['publishedAfterFinalChecks'])
            self.assertEqual(result['cumulativeStoredBytesIncludingPublication'],e.GIB+len(payload))

    def test_space_drop_during_publication_preserves_unpublished_copy_outside_output(self):
        payload,receipt,source=self.publication_fixture();floor=e.isolation.LIMITS['runtimeFreeBytes']
        with tempfile.TemporaryDirectory() as tmp,patch.object(e.shutil,'disk_usage',side_effect=[SimpleNamespace(free=20*e.GIB),SimpleNamespace(free=floor-1)]):
            output=Path(tmp)/'out';output.mkdir()
            with self.assertRaisesRegex(e.ExecutionError,'CANDIDATE_PUBLICATION_FREE_SPACE'):
                e.publish_verified_candidate(output,payload,receipt,source)
            self.assertEqual(list(output.iterdir()),[])
            self.assertEqual((Path(tmp)/'out-candidate.pending').read_bytes(),payload)

    def test_final_input_check_after_boundary_failure_checks_source_and_npm(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp);(root/'App.tsx').write_bytes(b'original')
            source=e.snapshot(root);node=root/'node_modules';node.mkdir();(node/'module.js').write_bytes(b'public')
            packages=e.snapshot(node)
            result=e.final_source_verification(root,source,packages,{'stopped':True,'remainingContainerProcesses':0})
            self.assertTrue(result['afterConfirmedStop']);self.assertTrue(result['nodeBaselineAvailable'])
            self.assertEqual(result['sourceFiles'],1);self.assertEqual(result['nodeFiles'],1)
            (node/'module.js').write_bytes(b'modified')
            with self.assertRaisesRegex(e.ExecutionError,'NODE_BYTES_CHANGED'):
                e.final_source_verification(root,source,packages,{'stopped':True,'remainingContainerProcesses':0})

    def test_final_input_check_does_not_read_while_descendants_may_remain(self):
        for stop in ({'stopped':False},{'stopped':True,'remainingContainerProcesses':1},{'stopped':True}):
            with patch.object(e,'verify_source') as verify:
                with self.assertRaisesRegex(e.ExecutionError,'REQUIRES_CONFIRMED_STOP'):
                    e.final_source_verification(Path('/never-read'),{},None,stop)
                verify.assert_not_called()

    def test_host_preflight_failure_does_not_start_download_or_gradle(self):
        with tempfile.TemporaryDirectory(prefix='lr03-receipt-test-') as tmp:
            out=Path(tmp)/'out';args=SimpleNamespace(output=str(out))
            with patch.object(e.isolation,'capture_baseline',side_effect=e.isolation.IsolationError('HOST_NOT_ALLOWED')),patch.object(e,'download') as download:
                self.assertEqual(e.execute(args),2)
            download.assert_not_called();receipt=json.loads((out/'execution-receipt.json').read_text())
            self.assertEqual(receipt['failure'],'HOST_NOT_ALLOWED');self.assertEqual(receipt['gradleStarts'],0)
            self.assertEqual(receipt['signedAabApprovalUsed'],0);self.assertFalse(receipt['AAB_READY'])
    def test_unexpected_exception_message_is_not_published(self):
        with tempfile.TemporaryDirectory(prefix='lr03-receipt-test-') as tmp:
            out=Path(tmp)/'out';args=SimpleNamespace(output=str(out))
            with patch.object(e.isolation,'capture_baseline',side_effect=ValueError('SYNTHETIC_SECRET')):e.execute(args)
            raw=(out/'execution-receipt.json').read_text();self.assertNotIn('SYNTHETIC_SECRET',raw)
            self.assertIn('UNEXPECTED_CONTROLLER_FAILURE_ValueError',raw)


class OfficialRedirectTests(unittest.TestCase):
    source='https://plugins.gradle.org/m2/org/example/sample/1.0/sample-1.0.jar'
    destination='https://plugins-artifacts.gradle.org/org.example/sample/1.0/sample-1.0.jar'
    def response(self,url,body):
        r=MagicMock();r.__enter__.return_value=r;r.geturl.return_value=url;r.status=200
        r.read.side_effect=[body,b''];return r
    def test_approved_official_redirect_recorded_and_checksum_body_unchanged(self):
        opener=MagicMock();opener.open.side_effect=[urllib.error.HTTPError(self.source,302,'redirect',{'Location':self.destination},None),self.response(self.destination,b'official bytes')]
        with patch.object(e.urllib.request,'build_opener',return_value=opener):
            result=e.official_fetch(SimpleNamespace(sample=lambda:None))(self.source,1024)
        self.assertEqual(result['body'],b'official bytes');self.assertEqual(result['url'],self.destination)
        self.assertEqual(result['redirects'],[{'from':self.source,'to':self.destination,'status':302}])
        self.assertEqual(opener.open.call_count,2)
    def test_foreign_or_authenticated_redirect_never_followed(self):
        for target in ('https://evil.invalid/sample-1.0.jar',self.destination+'?token=unexpected','http://plugins-artifacts.gradle.org/org.example/sample/1.0/sample-1.0.jar'):
            opener=MagicMock();opener.open.side_effect=urllib.error.HTTPError(self.source,302,'redirect',{'Location':target},None)
            with patch.object(e.urllib.request,'build_opener',return_value=opener):
                with self.assertRaises(e.verification.VerificationError):e.official_fetch(SimpleNamespace(sample=lambda:None))(self.source,1024)
            self.assertEqual(opener.open.call_count,1)
    def test_direct_official_response_schema_remains_unchanged(self):
        opener=MagicMock();opener.open.return_value=self.response(self.source,b'official')
        with patch.object(e.urllib.request,'build_opener',return_value=opener):
            result=e.official_fetch(SimpleNamespace(sample=lambda:None))(self.source,100)
        self.assertEqual(set(result),{'url','status','body'})


class SetupBoundaryTests(unittest.TestCase):
    def test_fast_setup_exit_cannot_bypass_output_limit(self):
        process=SimpleNamespace(poll=lambda:0,returncode=0)
        with tempfile.TemporaryDirectory(prefix='lr03-setup-test-') as tmp,patch.object(e.subprocess,'Popen',return_value=process),patch.object(e.os,'fstat',return_value=SimpleNamespace(st_size=8*1024**2)):
            with self.assertRaisesRegex(e.ExecutionError,'SETUP_OUTPUT_LIMIT'):
                e.run_setup(['synthetic-never-executed'],SimpleNamespace(sample=lambda:None),Path(tmp),'synthetic')
    def test_fast_setup_exit_still_samples_final_resources(self):
        process=SimpleNamespace(poll=lambda:0,returncode=0);monitor=SimpleNamespace(sample=MagicMock())
        with tempfile.TemporaryDirectory(prefix='lr03-setup-test-') as tmp,patch.object(e.subprocess,'Popen',return_value=process):
            e.run_setup(['synthetic-never-executed'],monitor,Path(tmp),'synthetic')
        monitor.sample.assert_called_once()


class ToolRedirectTests(unittest.TestCase):
    def asset(self,filename):
        return 'https://release-assets.githubusercontent.com/github-production-release-asset/123/opaque?response-content-disposition=attachment%3B%20filename%3D'+filename+'&sig=not-published'
    def test_exact_gradle_release_route_allowed(self):
        e.validate_tool_redirect(e.GRADLE_URL,e.GRADLE_URL,e.GRADLE_GITHUB_URL,1)
        asset=self.asset('gradle-9.3.1-bin.zip')
        e.validate_tool_redirect(e.GRADLE_URL,e.GRADLE_GITHUB_URL,asset,2)
        self.assertNotIn('sig=',e.public_download_url(asset))
    def test_foreign_version_domain_credentials_http_or_extra_hop_rejected(self):
        targets=[e.GRADLE_GITHUB_URL.replace('9.3.1','9.4.0'),e.GRADLE_GITHUB_URL+'?token=x',
                 'http://github.com/gradle/gradle-distributions/releases/download/v9.3.1/gradle-9.3.1-bin.zip',
                 'https://evil.invalid/gradle-9.3.1-bin.zip']
        for target in targets:
            with self.assertRaises(e.ExecutionError):e.validate_tool_redirect(e.GRADLE_URL,e.GRADLE_URL,target,1)
        with self.assertRaisesRegex(e.ExecutionError,'DOWNLOAD_REDIRECT_LIMIT'):
            e.validate_tool_redirect(e.GRADLE_URL,e.GRADLE_GITHUB_URL,self.asset('gradle-9.3.1-bin.zip'),4)
    def test_asset_filename_cannot_change(self):
        with self.assertRaisesRegex(e.ExecutionError,'DOWNLOAD_OFFICIAL_ASSET_FILENAME'):
            e.validate_tool_redirect(e.GRADLE_URL,e.GRADLE_GITHUB_URL,self.asset('wrong.zip'),2)
    def test_redirect_does_not_bypass_pinned_archive_hash(self):
        opener=MagicMock();response=MagicMock();response.__enter__.return_value=response
        response.geturl.return_value=e.GRADLE_GITHUB_URL;response.status=200;response.read.side_effect=[b'not gradle',b'']
        opener.open.side_effect=[urllib.error.HTTPError(e.GRADLE_URL,307,'redirect',{'Location':e.GRADLE_GITHUB_URL},None),response]
        with tempfile.TemporaryDirectory(prefix='lr03-download-test-') as tmp,patch.object(e.urllib.request,'build_opener',return_value=opener):
            with self.assertRaisesRegex(e.ExecutionError,'DOWNLOAD_INTEGRITY'):
                e.download(e.GRADLE_URL,Path(tmp)/'new.zip',monitor=SimpleNamespace(sample=lambda:None),maximum=100,checksum=e.GRADLE_SHA)
        self.assertEqual(opener.open.call_count,2)


class MemoryArchiveTests(unittest.TestCase):
    def fake(self,body):
        opener=MagicMock();response=MagicMock();response.__enter__.return_value=response
        response.geturl.return_value=e.GRADLE_URL;response.status=200;response.read.side_effect=[body,b'']
        opener.open.return_value=response;return opener
    def test_pinned_archive_buffer_creates_no_zip_file(self):
        body=b'public synthetic zip bytes';opener=self.fake(body)
        with patch.object(e.urllib.request,'build_opener',return_value=opener),patch.object(e.Path,'open',side_effect=AssertionError('no file may be opened')):
            archive,proof=e.download(e.GRADLE_URL,None,monitor=SimpleNamespace(sample=lambda:None),maximum=len(body),expected_size=len(body),checksum=e.sha(body),memory=True)
        self.assertEqual(archive.read(),body);archive.close()
        self.assertEqual(proof['sha256'],e.sha(body));self.assertEqual(proof['bytes'],len(body))
        self.assertEqual(proof['archiveStorage'],'BOUNDED_MEMORY_ONLY_NO_ZIP_FILE_CREATED')
    def test_memory_archive_size_hash_and_bound_fail_closed(self):
        body=b'public archive'
        for size,pin,code in ((len(body)-1,e.sha(body),'DOWNLOAD_SIZE_LIMIT'),(len(body)+1,e.sha(body),'DOWNLOAD_INTEGRITY'),(len(body),'0'*64,'DOWNLOAD_INTEGRITY')):
            with self.subTest(code=code),patch.object(e.urllib.request,'build_opener',return_value=self.fake(body)):
                with self.assertRaisesRegex(e.ExecutionError,code):
                    e.download(e.GRADLE_URL,None,monitor=SimpleNamespace(sample=lambda:None),maximum=size,expected_size=size,checksum=pin,memory=True)
        with patch.object(e.urllib.request,'build_opener') as network:
            with self.assertRaisesRegex(e.ExecutionError,'MEMORY_ARCHIVE_BOUND'):
                e.download(e.GRADLE_URL,None,monitor=SimpleNamespace(sample=lambda:None),maximum=701*1024**2,expected_size=701*1024**2,checksum=e.GRADLE_SHA,memory=True)
            network.assert_not_called()
    def test_memory_archive_sha1_and_independent_sha256_receipt(self):
        body=b'official sdk fixture'
        with patch.object(e.urllib.request,'build_opener',return_value=self.fake(body)):
            archive,proof=e.download(e.GRADLE_URL,None,monitor=SimpleNamespace(sample=lambda:None),maximum=len(body),expected_size=len(body),checksum=hashlib.sha1(body).hexdigest(),algorithm='sha1',memory=True)
        self.assertEqual(proof['sha256'],e.sha(body));self.assertEqual(proof['checksum'],hashlib.sha1(body).hexdigest());archive.close()


class PublicCaPreparationTests(unittest.TestCase):
    def listing(self,body=b'trustedCertEntry\ntrustedCertEntry',code=0):
        return SimpleNamespace(stdout=body,stderr=b'',returncode=code)
    def test_only_certificate_entry_listing_passes_before_copy(self):
        self.assertEqual(e.validate_public_ca_listing(self.listing()),2)
    def test_private_secret_empty_and_failed_inspection_rejected(self):
        for body in (b'trustedCertEntry\nPrivateKeyEntry',b'trustedCertEntry\nSecretKeyEntry',b'no entries'):
            with self.assertRaisesRegex(e.ExecutionError,'PUBLIC_CA_CONTAINS_KEYS_OR_EMPTY'):
                e.validate_public_ca_listing(self.listing(body))
        with self.assertRaisesRegex(e.ExecutionError,'PUBLIC_CA_INSPECTION_FAILED'):
            e.validate_public_ca_listing(self.listing(code=1))
    def test_listing_output_limit_prevents_unbounded_receipt(self):
        with self.assertRaisesRegex(e.ExecutionError,'PUBLIC_CA_INSPECTION_FAILED'):
            e.validate_public_ca_listing(self.listing(b'x'*(2*1024**2+1)))


class VolumeTests(unittest.TestCase):
    def test_run6_capacity_rejected_even_though_legacy_entry_floor_passed(self):
        free=14570233856
        self.assertGreater(free,e.isolation.LIMITS['entryFreeBytes'])
        with self.assertRaisesRegex(e.ExecutionError,'TASK_CAPACITY_ADMISSION_FAILED') as error:
            e.capacity_admission(free_bytes=free,current_stored_bytes=0,prior_stored_bytes=0,entry=True)
        proof=error.exception.evidence
        self.assertEqual(proof['requiredFreeBytes'],18*e.GIB+128*1024**2)
        self.assertEqual(proof['remainingAuthorizedGrowthBytes'],10*e.GIB)
        self.assertFalse(proof['admitted'])

    def test_current_task_and_images_are_not_reserved_twice(self):
        current=4*e.GIB;prior=1*e.GIB
        required=e.isolation.LIMITS['runtimeFreeBytes']+5*e.GIB
        proof=e.capacity_admission(free_bytes=required,current_stored_bytes=current,prior_stored_bytes=prior)
        self.assertTrue(proof['admitted']);self.assertEqual(proof['remainingAuthorizedGrowthBytes'],5*e.GIB)
        self.assertEqual(proof['requiredFreeBytes'],required)
        with self.assertRaises(e.ExecutionError):
            e.capacity_admission(free_bytes=required-1,current_stored_bytes=current,prior_stored_bytes=prior)

    def test_reclaimed_current_bytes_do_not_use_historical_peak_as_free_capacity(self):
        floor=e.isolation.LIMITS['runtimeFreeBytes']
        # A historical peak of7GiB does not erase room needed to regrow from current3GiB.
        with self.assertRaises(e.ExecutionError):
            e.capacity_admission(free_bytes=floor+4*e.GIB,current_stored_bytes=3*e.GIB,prior_stored_bytes=0)
        proof=e.capacity_admission(free_bytes=floor+7*e.GIB,current_stored_bytes=3*e.GIB,prior_stored_bytes=0)
        self.assertEqual(proof['remainingAuthorizedGrowthBytes'],7*e.GIB)

    def test_bad_capacity_numbers_and_existing_floors_remain_rejected(self):
        for current,prior in ((-1,0),(True,0),(0,-1),(0,False),(9*e.GIB,2*e.GIB)):
            with self.assertRaisesRegex(e.ExecutionError,'CAPACITY_STORAGE_ACCOUNTING_INVALID'):
                e.capacity_admission(free_bytes=30*e.GIB,current_stored_bytes=current,prior_stored_bytes=prior)
        with self.assertRaises(e.ExecutionError):
            e.capacity_admission(free_bytes=11*e.GIB,current_stored_bytes=9*e.GIB,prior_stored_bytes=0,entry=True)

    def test_larger_canonical_volume_selected_without_mutation(self):
        with patch.object(e.Path,'resolve',lambda path,strict=True:path),patch.object(e.Path,'is_dir',return_value=True),patch.object(e.Path,'is_symlink',return_value=False),patch.object(e.Path,'stat',return_value=SimpleNamespace(st_dev=123)),patch.object(e.shutil,'disk_usage',side_effect=lambda path:SimpleNamespace(free=(30 if path.name=='tmp' else 15)*e.GIB)):
            selected,proof=e.select_task_volume()
        self.assertEqual(selected,Path('/tmp'));self.assertEqual(proof['selected'],'/tmp')
        self.assertFalse(proof['existingFilesChanged']);self.assertEqual(len(proof['candidates']),2)
    def test_no_eligible_volume_stops_before_creation(self):
        with patch.object(e.Path,'resolve',lambda path,strict=True:path),patch.object(e.Path,'is_dir',return_value=True),patch.object(e.Path,'is_symlink',return_value=False),patch.object(e.Path,'stat',return_value=SimpleNamespace(st_dev=123)),patch.object(e.shutil,'disk_usage',return_value=SimpleNamespace(free=11*e.GIB)):
            with self.assertRaisesRegex(e.ExecutionError,'TASK_ENTRY_FREE_SPACE'):e.select_task_volume()


class CaseSensitivityTests(unittest.TestCase):
    def test_linux_ndk_header_case_pairs_require_proved_sensitive_volume(self):
        names=['ndk/sysroot/linux/xt_RATEEST.h','ndk/sysroot/linux/xt_rateest.h']
        with self.assertRaisesRegex(e.ExecutionError,'ARCHIVE_DUPLICATE'):e.validate_archive_names(names)
        e.validate_archive_names(names,case_sensitive=True)
    def test_exact_duplicate_never_allowed(self):
        for proof in (False,True):
            with self.assertRaisesRegex(e.ExecutionError,'ARCHIVE_EXACT_DUPLICATE'):
                e.validate_archive_names(['header.h','header.h'],case_sensitive=proof)
    def test_case_insensitive_actual_create_fails_closed(self):
        with tempfile.TemporaryDirectory(prefix='lr03-case-test-') as tmp:
            with patch.object(e.Path,'open',side_effect=[MagicMock(),FileExistsError()]):
                with self.assertRaisesRegex(e.ExecutionError,'CASE_INSENSITIVE_FILESYSTEM'):
                    e.prove_case_sensitive(Path(tmp)/'new-proof')
    def test_proof_must_match_extraction_device(self):
        with tempfile.TemporaryDirectory(prefix='lr03-case-test-') as tmp:
            root=Path(tmp);proof={'status':'CASE_SENSITIVE_FILESYSTEM_PROVED','device':root.stat().st_dev+1,'lowerInode':1,'upperInode':2,'distinctContents':True}
            with self.assertRaisesRegex(e.ExecutionError,'ARCHIVE_CASE_PROOF_REQUIRED'):
                e.extract_zip('not-opened',root/'new',case_proof=proof)
    def test_setup_failure_preserves_sanitized_summary(self):
        with tempfile.TemporaryDirectory(prefix='lr03-setup-failure-test-') as tmp:
            def fail(argv,**kwargs):
                kwargs['stderr'].write(b'ERROR: public tool unavailable\nE: password=SYNTHETIC_SECRET\n');kwargs['stderr'].flush()
                return SimpleNamespace(poll=lambda:1,returncode=1)
            with patch.object(e.subprocess,'Popen',side_effect=fail):
                with self.assertRaises(e.ExecutionError) as caught:
                    e.run_setup(['synthetic'],SimpleNamespace(sample=lambda:None),Path(tmp),'synthetic')
            summary=caught.exception.evidence
            self.assertIn('public tool unavailable',json.dumps(summary));self.assertNotIn('SYNTHETIC_SECRET',json.dumps(summary))


class CarryoverRuntimeTests(unittest.TestCase):
    def test_failing_free_space_sample_retains_actual_free_rx_and_time(self):
        with tempfile.TemporaryDirectory() as tmp:
            monitor=e.SetupMonitor(Path(tmp),{'physicalInterfaces':['eth0'],'images':{}},dt.datetime.now(dt.timezone.utc).isoformat(),123,0)
            free=e.isolation.LIMITS['runtimeFreeBytes']-1
            with patch.object(e.isolation,'physical_rx',return_value={'eth0':456}),patch.object(e.isolation,'images',return_value={}),patch.object(e.isolation,'tree_bytes',return_value=1000),patch.object(e.shutil,'disk_usage',return_value=SimpleNamespace(free=free)):
                with self.assertRaisesRegex(e.ExecutionError,'FREE_SPACE_LIMIT'):monitor.sample()
            self.assertEqual(monitor.last['freeBytes'],free);self.assertEqual(monitor.last['receivedBytes'],579)
            self.assertEqual(monitor.last['status'],'OBSERVED_NOT_VALIDATED');self.assertIn('observedUtc',monitor.last)
            self.assertFalse(monitor.last['measurementComplete'])

    def test_current_storage_decrease_cannot_erase_prior_high_water(self):
        with tempfile.TemporaryDirectory(prefix='lr03-highwater-test-') as tmp:
            baseline={'physicalInterfaces':['eth0'],'images':{}}
            monitor=e.SetupMonitor(Path(tmp),baseline,dt.datetime.now(dt.timezone.utc).isoformat(),0,100)
            with patch.object(e.isolation,'physical_rx',return_value={'eth0':10}),patch.object(e.isolation,'images',return_value={}),patch.object(e.isolation,'tree_bytes',side_effect=[200,50]),patch.object(e.shutil,'disk_usage',return_value=SimpleNamespace(free=30*e.GIB)):
                first=monitor.sample();second=monitor.sample()
            self.assertEqual(second['cumulativeStoredBytes'],first['cumulativeStoredBytes'])
            self.assertEqual(second['currentStorageHighWaterBytes'],200+64*1024**2)
            self.assertFalse(second['measurementComplete'])
    def test_cumulative_budget_enforced_even_when_current_vm_is_small(self):
        with tempfile.TemporaryDirectory(prefix='lr03-highwater-test-') as tmp:
            monitor=e.SetupMonitor(Path(tmp),{'physicalInterfaces':['eth0'],'images':{}},dt.datetime.now(dt.timezone.utc).isoformat(),0,9*e.GIB)
            with patch.object(e.isolation,'physical_rx',return_value={'eth0':10}),patch.object(e.isolation,'images',return_value={}),patch.object(e.isolation,'tree_bytes',return_value=2*e.GIB),patch.object(e.shutil,'disk_usage',return_value=SimpleNamespace(free=30*e.GIB)):
                with self.assertRaisesRegex(e.ExecutionError,'CUMULATIVE_STORAGE_LIMIT'):monitor.sample()
            self.assertGreater(monitor.storage_high_water,2*e.GIB)
    def test_sigterm_handler_records_signal_and_requests_controlled_exit(self):
        receipt={}
        with patch.object(e.signal,'signal',return_value=e.signal.SIG_DFL) as signal_call:
            previous=e.install_receipt_signal_handlers(receipt);handler=signal_call.call_args_list[0].args[1]
            with self.assertRaisesRegex(e.ExecutionError,'CONTROLLER_SIGNAL_SIGTERM'):handler(e.signal.SIGTERM,None)
        self.assertEqual(receipt['interruption']['signal'],'SIGTERM');self.assertEqual(len(previous),2)
        self.assertIn('SIGKILL',receipt['interruption']['receiptPreservation'])
    def test_plugin_artifact_and_network_context_retained_without_credentials(self):
        raw=(b"Plugin [id: 'org.gradle.toolchains.foojay-resolver-convention', version: '1.0.0'] was not found\n"
             b"- Plugin Repositories (could not resolve plugin artifact 'org.gradle.toolchains:resolver:1.0.0')\n"
             b'Searched in the following repositories:\nGoogle\nMavenRepo\nGradle Central Plugin Repository\n'
             b'Caused by: SSLHandshakeException trustAnchors PKIX\nAuthorization: Bearer SYNTHETIC_CREDENTIAL\n')
        result=e.safe_summary(raw);body=json.dumps(result)
        self.assertIn('foojay-resolver-convention',body);self.assertIn('MavenRepo',body)
        self.assertNotIn('SYNTHETIC_CREDENTIAL',body);self.assertIn('TLS',result['categories']);self.assertFalse(result['rootCauseConfirmed'])


if __name__=='__main__':unittest.main()
