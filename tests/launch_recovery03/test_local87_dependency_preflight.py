import tempfile,unittest
from pathlib import Path
from scripts.launch_recovery03 import local87_dependency_preflight as m

class ExactDependencyPreflightTests(unittest.TestCase):
    GAV=('example.group','library','1.0')
    def fixture(self,packaging='jar'):
        pom=('<project xmlns="http://maven.apache.org/POM/4.0.0"><packaging>'+packaging+'</packaging></project>').encode()
        files={'library-1.0.pom':[pom],'library-1.0.jar':[b'actual jar bytes']}
        pins={(*self.GAV,name):(m.sha(raw[0]),) for name,raw in files.items()}
        return pins,files,{name:raw[0] for name,raw in files.items()}

    def test_old_pom_only_acceptance_regression_is_blocked(self):
        pins,files,local=self.fixture();files.pop('library-1.0.jar');local.pop('library-1.0.jar')
        result=m.preflight([self.GAV],pins,{self.GAV:files},{self.GAV:local},closure_complete=True)
        self.assertFalse(result['ready']);self.assertEqual(result['fileMissing'],[{'gav':list(self.GAV),'name':'library-1.0.jar'}])

    def test_policy_pin_file_bytes_and_metadata_are_independent(self):
        pins,files,local=self.fixture()
        cached=m.assess_gav(self.GAV,pins,files)
        self.assertTrue(cached['artifactsVerified']);self.assertFalse(cached['ready']);self.assertEqual(cached['metadataStatus'],'CACHE_RESOLUTION_UNPROVEN')
        unpinned=m.assess_gav(self.GAV,{},files,local)
        self.assertFalse(unpinned['ready']);self.assertTrue(all(r['policyStatus']=='PIN_ABSENT' for r in unpinned['requiredArtifacts']))
        self.assertTrue(m.assess_gav(self.GAV,pins,files,local)['ready'])

    def test_genuine_pom_packaging_needs_no_jar(self):
        pins,files,local=self.fixture('pom');files.pop('library-1.0.jar');local.pop('library-1.0.jar')
        result=m.assess_gav(self.GAV,pins,files,local)
        self.assertTrue(result['ready']);self.assertEqual(len(result['requiredArtifacts']),1)

    def test_other_configuration_or_higher_version_never_substitutes(self):
        pins,files,local=self.fixture();other=('example.group','library','2.0')
        result=m.preflight([self.GAV],pins,{other:files},{other:local},closure_complete=True)
        self.assertFalse(result['ready']);self.assertEqual(len(result['fileMissing']),2)

    def test_complete_files_do_not_imply_transitive_closure(self):
        pins,files,local=self.fixture()
        result=m.preflight([self.GAV],pins,{self.GAV:files},{self.GAV:local})
        self.assertFalse(result['ready']);self.assertFalse(result['closureComplete'])
        self.assertTrue(m.preflight([self.GAV],pins,{self.GAV:files},{self.GAV:local},closure_complete=True)['ready'])

    def test_hash_mismatch_and_metadata_redirection_fail_closed(self):
        pins,files,local=self.fixture();files['library-1.0.jar']=[b'tampered'];local['library-1.0.jar']=b'tampered'
        self.assertFalse(m.assess_gav(self.GAV,pins,files,local)['ready'])
        pins,files,local=self.fixture();raw=files['library-1.0.pom'][0].replace(b'</project>',b'<!-- do_not_remove: published-with-gradle-metadata --></project>')
        files['library-1.0.pom']=[raw];local['library-1.0.pom']=raw;pins[(*self.GAV,'library-1.0.pom')]=(m.sha(raw),)
        result=m.assess_gav(self.GAV,pins,files,local)
        self.assertFalse(result['ready']);self.assertEqual(result['metadataStatus'],'GRADLE_MODULE_METADATA_REQUIRES_REVIEW')

    def test_dynamic_or_duplicate_requirements_rejected(self):
        for gav in [('example','library',version) for version in ('1.+','[1,2)','../1','LATEST','RELEASE','latest.release','latest.integration','1.0-SNAPSHOT')]:
            with self.assertRaisesRegex(ValueError,'EXACT_GAV_REQUIRED'):m.assess_gav(gav,{},{} )
        with self.assertRaisesRegex(ValueError,'EXACT_GRAPH_REQUIRED'):m.preflight([self.GAV,self.GAV],{},{})

    def test_readonly_inspection_of_real_maven_layout_requires_both_files(self):
        pins,files,local=self.fixture()
        artifacts=''.join('<artifact name="'+key[3]+'"><sha256 value="'+values[0]+'"/></artifact>' for key,values in pins.items())
        policy=('<verification-metadata xmlns="'+m.v.NS+'"><components><component group="example.group" name="library" version="1.0">'+artifacts+'</component></components></verification-metadata>').encode()
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);folder=root/'example/group/library/1.0';folder.mkdir(parents=True)
            (folder/'library-1.0.pom').write_bytes(local['library-1.0.pom'])
            first=m.inspect([self.GAV],policy,maven_roots=[root],closure_complete=True)
            self.assertFalse(first['ready']);self.assertEqual(len(first['fileMissing']),1)
            (folder/'library-1.0.jar').write_bytes(local['library-1.0.jar'])
            before={p:p.read_bytes() for p in folder.iterdir()}
            self.assertTrue(m.inspect([self.GAV],policy,maven_roots=[root],closure_complete=True)['ready'])
            self.assertEqual(before,{p:p.read_bytes() for p in folder.iterdir()})

if __name__=='__main__':unittest.main()
