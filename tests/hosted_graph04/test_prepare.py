"""Synthetic confidentiality/integrity boundaries; no CI, network or Gradle."""
import hashlib
import io
import json
from pathlib import Path
import stat
import tempfile
import unittest
import zipfile

from scripts.hosted_graph04.bootstrap import extract_bundle, REQUIRED_CONTROLS
from scripts.hosted_graph04.build_workflow import generate_inputs
from scripts.hosted_graph04.prepare import PreparationError,secret_scan,source_allowed,safe_path

ROOT=Path(__file__).resolve().parents[2]


class PublicBoundaryTests(unittest.TestCase):
    def test_public_source_exceptions_are_code_not_secret_inputs(self):
        for name in ('src/accounts/emailPasswordPolicy.ts','android/play-upload-signing-policy.json',
                     'android/app/firebase-client-config.gradle','scripts/firebaseAndroidClientConfig.cjs',
                     'src/server/accounts/contracts.ts'):
            source_allowed(name)

    def test_protected_paths_rejected(self):
        for name in ('src/.env.local','src/.npmrc','android/local.properties','android/app/google-services.json',
                     'src/server/secrets.ts','artifacts/evidence.json','docs/readme.md','src/a.p12',
                     'src/user.db','src/voice.m4a','src/password.txt','src/node_modules/package.json'):
            with self.subTest(name=name),self.assertRaises(PreparationError):source_allowed(name)

    def test_path_traversal_windows_devices_and_ambiguity_rejected(self):
        for name in ('../file','/root/file','C:/file','a/../file','a//b','a\\b','a/CON.txt','a/NUL','a:a','a/./b'):
            with self.subTest(name=name),self.assertRaises(PreparationError):safe_path(name)

    def test_secret_and_personal_path_bytes_rejected(self):
        for raw in (('ghp_'+'a'*32).encode(),('github_pat_'+'a'*32).encode(),
                    b'C:\\Users\\SyntheticUser\\file', b'-----BEGIN PRIVATE KEY-----'):
            with self.assertRaises(PreparationError):secret_scan(raw)
        secret_scan(b"const password = input.password; // public program, no credential value")


class BundleTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.manifest,_,_=generate_inputs()

    def fixture(self, **changes):
        files={'source/package.json':b'{}','probe.init.gradle':b'// inert\n'}
        sha=lambda b:hashlib.sha256(b).hexdigest()
        for name in REQUIRED_CONTROLS:files['control/'+name]=b'# inert\n'
        m=dict(self.manifest)
        m['files']=[{'path':'package.json','bytes':2,'sha256':sha(b'{}'),
                     'gitBlobSha1':hashlib.sha1(b'blob 2\0{}').hexdigest()}]
        m['controlFiles']=[{'path':name,'bytes':8,'sha256':sha(b'# inert\n')} for name in sorted(REQUIRED_CONTROLS)]
        m['probeSha256']=sha(files['probe.init.gradle'])
        manifest=json.dumps(m).encode();files['INPUTS.json']=manifest
        files.update(changes)
        buf=io.BytesIO()
        with zipfile.ZipFile(buf,'w') as z:
            for name,raw in files.items():
                i=zipfile.ZipInfo(name);i.external_attr=(stat.S_IFREG|0o644)<<16;z.writestr(i,raw)
        return buf.getvalue(),sha(manifest)

    def check(self,raw,manifest_sha,expected_failure=False,bundle_sha=None):
        base=ROOT/'artifacts';base.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='hg02-public-fixture-',dir=base) as temp:
            root=Path(temp).resolve();self.assertEqual(root.parent,base.resolve())
            archive=root/'bundle.zip';archive.write_bytes(raw);target=root/'out'
            action=lambda:extract_bundle(archive,target,bundle_sha or hashlib.sha256(raw).hexdigest(),manifest_sha)
            if expected_failure:
                with self.assertRaises((ValueError,KeyError)):action()
                self.assertFalse(target.exists())
            else:
                action();self.assertEqual((target/'source/package.json').read_bytes(),b'{}')
                with self.assertRaises(ValueError):action()

    def test_valid_bundle_and_no_overwrite(self):self.check(*self.fixture())
    def test_unlisted_file_rejected_before_write(self):self.check(*self.fixture(**{'extra.txt':b'x'}),expected_failure=True)
    def test_traversal_rejected_before_write(self):self.check(*self.fixture(**{'../escape':b'x'}),expected_failure=True)
    def test_corrupted_source_rejected(self):self.check(*self.fixture(**{'source/package.json':b'changed'}),expected_failure=True)
    def test_wrong_bundle_sha(self):self.check(*self.fixture(),expected_failure=True,bundle_sha='0'*64)
    def test_wrong_manifest_sha(self):
        raw,_=self.fixture();self.check(raw,'0'*64,expected_failure=True)


if __name__=='__main__':unittest.main()
