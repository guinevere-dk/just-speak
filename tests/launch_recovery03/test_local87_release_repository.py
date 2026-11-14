import hashlib,json,tempfile,unittest
from pathlib import Path
from scripts.launch_recovery03 import local87_release_repository as m

class PublicRepositoryTests(unittest.TestCase):
    def fixture(self,root):
        pins={};proof=[]
        for group,module,version in m.MODULES:
            for suffix in ('.module','.pom','-release.aar'):
                name=module+'-'+version+suffix;raw=('public '+name).encode();h=hashlib.sha256(raw).hexdigest()
                p=root/group/module/version/hashlib.sha1(raw).hexdigest()/name;p.parent.mkdir(parents=True);p.write_bytes(raw)
                key=(group,module,version,name);pins[key]=(h,)
                proof.append(dict(zip(('group','module','version','name'),key))|{'bytes':len(raw),'sha256':h,'cacheMatchesOfficial':True,'publishedChecksums':{'sha1':hashlib.sha1(raw).hexdigest()},'status':'NEW_OFFICIAL_BYTES_AND_CHECKSUM_MATCH'})
        return pins,proof

    def test_exact_six_inputs_selected_and_no_debug(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);pins,proof=self.fixture(root);rows=m.select_files(root,pins,proof)
            self.assertEqual(len(rows),6);self.assertEqual(sum(r['relativePath'].endswith('-release.aar') for r in rows),2)
            self.assertFalse(any('debug' in r['relativePath'] for r in rows))

    def test_tampered_file_and_unverified_release_rejected(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);pins,proof=self.fixture(root)
            proof[-1]['cacheMatchesOfficial']=False
            with self.assertRaisesRegex(ValueError,'RELEASE_OFFICIAL_PROVENANCE'):m.select_files(root,pins,proof)
            proof[-1]['cacheMatchesOfficial']=True
            next(root.glob('*/*/*/*/*-release.aar')).write_bytes(b'changed')
            with self.assertRaisesRegex(ValueError,'REVIEWED_POLICY_DIGEST'):m.select_files(root,pins,proof)

    def test_ambiguous_copy_rejected(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);pins,proof=self.fixture(root);p=next(root.glob('*/*/*/*/*.pom'));duplicate=p.parent.parent/'1'/p.name;duplicate.parent.mkdir();duplicate.write_bytes(p.read_bytes())
            with self.assertRaisesRegex(ValueError,'EXACT_ONE_PUBLIC_SOURCE'):m.select_files(root,pins,proof)

    def test_init_scope_and_guards_are_exact(self):
        text=Path(m.__file__).with_name('local87-release-repository.init.gradle').read_text()
        self.assertEqual(text.count('includeVersion('),2)
        self.assertIn("[\':app:bundleInternalPlayRelease\']",text)
        self.assertIn('DependencyVerificationMode.STRICT',text)
        self.assertIn('gradleMetadata(); mavenPom()',text)
        self.assertIn('project.repositories.maven {',text)
        self.assertNotIn('artifact()',text)
        self.assertNotIn('init.d',text)

if __name__=='__main__':unittest.main()
