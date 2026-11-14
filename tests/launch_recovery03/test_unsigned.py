"""Frozen-blob and synthetic contract tests; no Gradle/network/secret reads."""
from copy import deepcopy
from hashlib import sha1, sha256
from pathlib import Path
import subprocess
import unittest

from scripts.launch_recovery03.unsigned import (
    APP_SHA, TASK, PROPERTY, FEATURE_FLAGS, SOURCE_SHA256, REQUIRED_PUBLIC_PATHS,
    UnsignedCopyError, patch_unsigned_sources, validate_unsigned_contract,
    source_allowed, validate_public_payload, make_public_manifest,
)

ROOT=Path(__file__).resolve().parents[2]


class FrozenUnsignedPatchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.sources={p:subprocess.check_output(['git','show',APP_SHA+':'+p],cwd=ROOT) for p in SOURCE_SHA256}

    def test_exact_three_reversible_edits_preserve_original(self):
        before=deepcopy(self.sources);result=patch_unsigned_sources(self.sources)
        self.assertEqual(self.sources,before)
        self.assertEqual(set(result['files']),set(SOURCE_SHA256))
        for row in result['proof']:
            self.assertEqual(row['beforeSha256'],SOURCE_SHA256[row['path']])
            self.assertEqual(row['afterSha256'],sha256(result['files'][row['path']]).hexdigest())
            self.assertTrue(row['reversePreservesOriginal'])
        self.assertEqual(result['task'],':app:bundleRelease')
        self.assertEqual((result['package'],result['versionCode'],result['versionName']),('com.justspeak.app',88,'1.1.9'))
        self.assertEqual(result['candidateKind'],'UNSIGNED_DEFAULT_FEATURES_DISABLED')
        self.assertFalse(result['artifactExists']);self.assertFalse(result['AAB_READY'])

    def test_changed_crlf_or_prepatched_sources_rejected(self):
        result=patch_unsigned_sources(self.sources)
        for path in self.sources:
            for raw in (self.sources[path]+b' ',self.sources[path].replace(b'\n',b'\r\n'),result['files'][path]):
                bad=dict(self.sources);bad[path]=raw
                with self.subTest(path=path),self.assertRaises(UnsignedCopyError):patch_unsigned_sources(bad)

    def test_source_set_must_be_exact(self):
        for bad in ({},{**self.sources,'unrelated.gradle':b''}):
            with self.assertRaises(UnsignedCopyError):patch_unsigned_sources(bad)

    def test_original_explicit_signing_verifier_and_checks_remain(self):
        result=patch_unsigned_sources(self.sources)['files']
        text=result['android/app/dksoft-signing.gradle']
        self.assertIn(b"tasks.register('verifyDksoftSigning') { doLast { verifyIdentity() } }",text)
        self.assertIn(b'certificate.checkValidity()',text)
        self.assertIn(b'if (fingerprint != policy.certificateSha256)',text)
        self.assertEqual(text.count(b'verifyIdentity()'),2)
        self.assertIn(b"gradle.startParameter.taskNames == [':app:bundleRelease']",text)
        self.assertIn(b"throw new GradleException('RECOVERY03_UNSIGNED_CONTRACT')",text)

    def test_public_copy_default_features_and_shared_node_only(self):
        out=patch_unsigned_sources(self.sources)['files']
        text=out['android/app/local-fast-development.gradle']
        self.assertIn(b"== ['predevlocalbuild']",text)
        self.assertIn(b"LOCAL_DEV_REQUIRES_ISOLATED_OFFLINE_APK",text)
        for flag in FEATURE_FLAGS:self.assertIn(flag.encode(),text)
        self.assertIn(b"every { findProperty(it) == 'false' }",text)
        self.assertIn(b"!findProperty('veroryFirebaseConfigFile')",text)
        build=out['android/app/build.gradle']
        self.assertIn(b'signingConfig signingConfigs.playUpload',build)
        self.assertIn(b'applicationId \'com.justspeak.app\'',build)
        self.assertNotIn(b'.qa',build)


class UnsignedContractTests(unittest.TestCase):
    def good(self):
        return dict(requested_tasks=[TASK],properties={PROPERTY:'true',**{x:'false' for x in FEATURE_FLAGS}},
                    signing_config=None,environment_names=['PATH','JAVA_HOME'])

    def test_exact_request_accepts_without_artifact_claim(self):
        x=validate_unsigned_contract(**self.good());self.assertFalse(x['artifactExists']);self.assertFalse(x['AAB_READY'])

    def test_alias_mixed_aggregate_and_signing_tasks_rejected(self):
        for tasks in (['bundleRelease'],[':app:bR'],['build'],[TASK,':app:tasks'],[':app:bundleInternalPlayRelease'],[':app:verifyDksoftSigning']):
            x=self.good();x['requested_tasks']=tasks
            with self.subTest(tasks=tasks),self.assertRaises(UnsignedCopyError):validate_unsigned_contract(**x)

    def test_every_feature_must_be_explicit_false(self):
        for flag in FEATURE_FLAGS:
            for value in ('true',False,None):
                x=self.good();x['properties'][flag]=value
                with self.subTest(flag=flag,value=value),self.assertRaises(UnsignedCopyError):validate_unsigned_contract(**x)

    def test_no_implicit_optin(self):
        for value in ('false',True,None):
            x=self.good();x['properties'][PROPERTY]=value
            with self.assertRaises(UnsignedCopyError):validate_unsigned_contract(**x)

    def test_firebase_or_any_signer_rejected(self):
        x=self.good();x['properties']['veroryFirebaseConfigFile']='synthetic-fixture.json'
        with self.assertRaises(UnsignedCopyError):validate_unsigned_contract(**x)
        x=self.good();x['signing_config']='debug'
        with self.assertRaises(UnsignedCopyError):validate_unsigned_contract(**x)

    def test_secret_environment_names_rejected(self):
        for name in ('PLAY_UPLOAD_SIGNING_STORE_FILE','DKSOFT_SIGNING_KEY_ALIAS','ORG_GRADLE_PROJECT_secret','play_upload_signing_store_file'):
            x=self.good();x['environment_names'].append(name)
            with self.subTest(name=name),self.assertRaises(UnsignedCopyError):validate_unsigned_contract(**x)

    def test_only_shared_predevlocal_node_allowed(self):
        x=self.good();x['devlocal_tasks']=['predevlocalbuild'];validate_unsigned_contract(**x)
        for tasks in (['assembledevlocal'],['predevlocalbuild','assembledevlocal'],['predevlocalbuild','predevlocalbuild']):
            x=self.good();x['devlocal_tasks']=tasks
            with self.assertRaises(UnsignedCopyError):validate_unsigned_contract(**x)

    def test_identity_drift_rejected(self):
        for key,value in (('package','com.justspeak.app.qa'),('version_code',87),('version_code',88.0),('version_name','1.1.9.internal-play.preview')):
            x=self.good();x[key]=value
            with self.assertRaises(UnsignedCopyError):validate_unsigned_contract(**x)


class PublicSourceTests(unittest.TestCase):
    def test_needed_client_modules_and_exact_synthetic_fixture_allowed(self):
        for path in REQUIRED_PUBLIC_PATHS | {'src/features/home/HomeScreen.tsx','src/features/settings/TransferWorkspace.tsx','src/ui/ChoiceRow.tsx','assets/splash-icon.png'}:
            with self.subTest(path=path):self.assertTrue(source_allowed(path))

    def test_protected_paths_server_runtime_and_traversal_excluded(self):
        for path in ('../App.tsx','/App.tsx','android/../App.tsx','android\\app\\build.gradle','android//app/build.gradle',
                     'android/app/google-services.json','android/local.properties','android/app/debug.keystore',
                     'android/key.p12','src/database.sqlite','src/test.dpapi','src/user.m4a','src/.env.production',
                     'node_modules/pkg/index.js','android/app/build/result.xml','src/server/runGateway.ts',
                     'src/server/accounts/accountVerificationSecrets.ts','src/ai/benchmark/audioCaptureHarness.v1.ts',
                     'src/features/dev/DevAudioCaptureScreen.tsx','src/CON.ts','src/a.ts:secret'):
            with self.subTest(path=path):self.assertFalse(source_allowed(path))

    def test_live_secret_and_personal_path_content_rejected(self):
        fixtures=(b'-----BEGIN PRIVATE KEY-----',b'ghp_'+b'a'*40,b'AIza'+b'a'*35,b'C:/Users/SYNTHETIC/placeholder')
        for raw in fixtures:
            with self.subTest(),self.assertRaises(UnsignedCopyError):validate_public_payload('src/public.ts',raw)

    def test_generated_output_not_accepted_as_source(self):
        with self.assertRaises(UnsignedCopyError):validate_public_payload('android/app/build/BuildConfig.java',b'fake')

    def tree(self):
        data={p:b'public synthetic fixture' for p in REQUIRED_PUBLIC_PATHS}
        rows=[{'path':p,'mode':'100644','type':'blob','gitBlobSha1':sha1(b'blob '+str(len(v)).encode()+b'\0'+v).hexdigest()} for p,v in data.items()]
        return rows,data

    def test_manifest_candidate_is_not_execution_or_aab_evidence(self):
        rows,data=self.tree();x=make_public_manifest(rows,data,source_sha=APP_SHA)
        self.assertEqual(len(x['files']),len(REQUIRED_PUBLIC_PATHS));self.assertFalse(x['AAB_READY']);self.assertEqual(x['GradleCalls'],0)

    def test_missing_client_input_extra_payload_wrong_commit_or_blob_rejected(self):
        rows,data=self.tree()
        with self.assertRaises(UnsignedCopyError):make_public_manifest(rows[1:],data,source_sha=APP_SHA)
        with self.assertRaises(UnsignedCopyError):make_public_manifest(rows,{**data,'extra.ts':b'bad'},source_sha=APP_SHA)
        with self.assertRaises(UnsignedCopyError):make_public_manifest(rows,data,source_sha='0'*40)
        data[rows[0]['path']]+=b' drift'
        with self.assertRaises(UnsignedCopyError):make_public_manifest(rows,data,source_sha=APP_SHA)

    def test_selected_links_duplicates_or_gitlinks_rejected(self):
        for mode,kind in (('120000','blob'),('160000','commit')):
            rows,data=self.tree();rows[0].update(mode=mode,type=kind)
            with self.assertRaises(UnsignedCopyError):make_public_manifest(rows,data,source_sha=APP_SHA)
        rows,data=self.tree();rows.append(dict(rows[0]))
        with self.assertRaises(UnsignedCopyError):make_public_manifest(rows,data,source_sha=APP_SHA)

    def test_real_frozen_public_tree_has_complete_fixed_git_blob_bytes(self):
        raw=subprocess.check_output(['git','ls-tree','-rz',APP_SHA],cwd=ROOT)
        rows=[];data={}
        for entry in raw.split(b'\0'):
            if not entry:continue
            meta,path=entry.split(b'\t',1);mode,kind,oid=meta.decode().split();path=path.decode()
            row={'path':path,'mode':mode,'type':kind,'gitBlobSha1':oid};rows.append(row)
            if source_allowed(path):data[path]=subprocess.check_output(['git','cat-file','blob',oid],cwd=ROOT)
        x=make_public_manifest(rows,data,source_sha=APP_SHA)
        self.assertGreater(len(x['files']),344)
        self.assertLess(len(x['files']),464)
        self.assertTrue(REQUIRED_PUBLIC_PATHS <= {r['path'] for r in x['files']})


if __name__=='__main__':unittest.main()
