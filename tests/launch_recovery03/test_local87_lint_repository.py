import hashlib,json,tempfile,unittest
from pathlib import Path
from scripts.launch_recovery03 import local87_lint_repository as m

ROOT=Path(__file__).resolve().parents[2]
BASE=ROOT/'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-EVIDENCE/transform-api-candidate-verification.xml'

class LintRepositoryTests(unittest.TestCase):
    def fixture(self,root,pom_extra=''):
        files=[]
        for g,a,v in m.GAVS:
            for ext in ('pom','jar'):
                name=a+'-'+v+'.'+ext
                raw=(('<project xmlns="http://maven.apache.org/POM/4.0.0">'+pom_extra+'</project>') if ext=='pom' else 'public fixture '+name).encode()
                p=root/g/a/v/hashlib.sha1(raw).hexdigest()/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(raw)
                files.append({'group':g,'module':a,'version':v,'name':name,'bytes':len(raw),'sha256':m.digest(raw),'sha1':hashlib.sha1(raw).hexdigest(),'url':m.expected_url((g,a,v,name))})
        return {'files':files}

    def test_exact18_selection_and_append_only1652_pins(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);plan=self.fixture(root);base=BASE.read_bytes();before=m.v._pins(base)
            rows=m.select_files(root,plan,base);candidate=m.candidate_policy(base,rows);after=m.v._pins(candidate)
            self.assertEqual(len(rows),18);self.assertEqual(len(after),len(before)+18)
            self.assertEqual(sum(map(len,after.values())),1670)
            self.assertTrue(all(after[k]==values for k,values in before.items()))
            self.assertEqual(BASE.read_bytes(),base)

    def test_invalid_source_or_duplicate_rejected(self):
        for mode,code in [('tamper','LINT_SOURCE_DRIFT'),('duplicate','LINT_EXACT_ONE_SOURCE')]:
            with self.subTest(mode=mode),tempfile.TemporaryDirectory() as td:
                root=Path(td);plan=self.fixture(root);p=next(root.glob('*/*/*/*/*.jar'))
                if mode=='tamper':p.write_bytes(b'changed')
                else:
                    q=p.parent.parent/'duplicate'/p.name;q.parent.mkdir();q.write_bytes(p.read_bytes())
                with self.assertRaisesRegex(ValueError,code):m.select_files(root,plan,BASE.read_bytes())

    def test_metadata_marker_parent_and_unreviewed_transitive_rejected(self):
        for extra,code in [('<!-- do_not_remove: published-with-gradle-metadata -->','LINT_MODULE_METADATA_REQUIRED'),
                           ('<parent/>','LINT_UNREVIEWED_PARENT'),
                           ('<dependencies><dependency><groupId>other</groupId><artifactId>new</artifactId><version>1</version></dependency></dependencies>','LINT_TRANSITIVE_OUTSIDE_REVIEWED_SET')]:
            with self.subTest(code=code),tempfile.TemporaryDirectory() as td:
                root=Path(td);plan=self.fixture(root,extra)
                with self.assertRaisesRegex(ValueError,code):m.select_files(root,plan,BASE.read_bytes())

    def test_optional_transitive_is_not_downloaded(self):
        extra='<dependencies><dependency><groupId>other</groupId><artifactId>optional</artifactId><version>1</version><optional>true</optional></dependency></dependencies>'
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);rows=m.select_files(root,self.fixture(root,extra),BASE.read_bytes());self.assertEqual(len(rows),18)

    def test_existing_module_metadata_rejected(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);plan=self.fixture(root);p=next(root.glob('*/*/*/*/*.pom'));p.with_suffix('.module').write_bytes(b'{}')
            with self.assertRaisesRegex(ValueError,'LINT_EXISTING_MODULE_REQUIRES_REVIEW'):m.select_files(root,plan,BASE.read_bytes())

    def test_render_has_exact_nine_version_filters_and_bound_hashes(self):
        rendered=m.render('a'*64,'b'*64).decode()
        self.assertEqual(rendered.count('includeVersion('),9);self.assertIn('project.repositories.maven {',rendered)
        self.assertIn("expectedManifest = '"+'a'*64+"'",rendered)
        self.assertIn("expectedPolicy = '"+'b'*64+"'",rendered)
        self.assertNotIn('ignoreGradleMetadataRedirection',rendered);self.assertNotIn('artifact()',rendered)

if __name__=='__main__':unittest.main()
