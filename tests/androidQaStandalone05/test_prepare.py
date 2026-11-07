import importlib.util
from pathlib import Path
import subprocess
import unittest

BASE = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location('qa_prepare', BASE / 'scripts/androidQaStandalone05/prepare.py')
qa = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qa)

class QaBoundaries(unittest.TestCase):
    def test_public_source_denies_protected_material(self):
        for name in ['android/app/google-services.json','android/local.properties','.env','upload.p12','artifacts/evidence.json','src/private.db','android/app/debug.keystore']:
            with self.subTest(name=name): self.assertFalse(qa.public_source(name))
        self.assertTrue(qa.public_source('src/dev/fixtures/synthetic-tone.m4a'))
        self.assertTrue(qa.public_source('android/app/play-upload-signing.gradle'))

    def test_namespace_is_not_database(self):
        self.assertFalse(qa.skip_dependency('expo-sqlite/android/src/main/java/expo/modules/sqlite', True))
        self.assertFalse(qa.skip_dependency('expo-sqlite/local-maven-repo/expo/modules/sqlite/1.0/sqlite-1.0.aar', False))
        self.assertTrue(qa.skip_dependency('private.sqlite', False))
        self.assertTrue(qa.skip_dependency('.npmrc', False))
        self.assertTrue(qa.skip_dependency('module/android/build', True))

    def test_local_guard_minimal_patch_preserves_original_rejection_body(self):
        original = subprocess.check_output(['git','show',qa.APP+':android/app/local-fast-development.gradle'], cwd=BASE).decode()
        result = qa.patch_local(original)
        tail = original.split("    if (appTasks.any { it.contains('devlocal') }) {",1)[1]
        self.assertTrue(result.endswith(tail))
        self.assertIn("taskNames == [':app:assembleQaDebug']", result)
        self.assertIn("== ['predevlocalbuild']", result)
        self.assertIn('!qaOnly', result)
        self.assertIn("findProperty('veroryFirebaseConfigFile')", result)
        with self.assertRaises(RuntimeError): qa.patch_local('unexpected input')

    def test_guard_rejects_mixed_tasks_and_requires_embedded_js(self):
        guard=(BASE/'scripts/androidQaStandalone05/qa-guard.init.gradle').read_text()
        for marker in ["requested != [':app:assembleQaDebug']", "contains('release')", "contains('billing')", "contains('prod')", "verifyplayuploadsigning", "verifydksoftsigning", "it != 'predevlocalbuild'", "createbundleqadebugjsandassets", "ORG_GRADLE_PROJECT_", "PLAY_UPLOAD_SIGNING_", "DKSOFT_SIGNING_", "versionCode != 88"]:
            with self.subTest(marker=marker): self.assertIn(marker, guard)

    def test_identity_and_single_attempt_contract(self):
        overlay=(BASE/'scripts/androidQaStandalone05/qa-overlay.gradle').read_text()
        self.assertIn("applicationIdSuffix = '.qa'", overlay)
        self.assertNotIn('debuggableVariants', overlay)
        self.assertIn("'VERORY_LOCAL_FAST_DEV', 'false'", overlay)
        script=(BASE/'scripts/androidQaStandalone05/run-once.ps1').read_text()
        self.assertEqual(script.count('[PlayIsolated.JobProcessRunner]::Start('),1)
        self.assertIn('QA_ALREADY_ATTEMPTED_NO_RETRY',script)
        self.assertIn('1800000, 4194304',script)
        self.assertIn('Get-QaReceiveDelta',script)
        self.assertIn('10GB',script)
        self.assertIn('2GB',script)
        self.assertNotIn('adb.exe',script)

if __name__ == '__main__': unittest.main()
