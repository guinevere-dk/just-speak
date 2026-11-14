import unittest

from scripts.launch_recovery03 import local_public_plan as p


class LocalSelectionTests(unittest.TestCase):
    def row(self,path='react-native/package.json'):
        return {'path':path,'identity':[100,12345,20,30],'sha256':'a'*64}

    def test_reuses_finite_bytes_and_hash_without_old_source_inode(self):
        result=p.select_node_inputs([self.row(),self.row('hermes-compiler/package.json')])
        self.assertEqual(result['nodeFileCount'],2);self.assertEqual(result['nodeBytes'],200)
        self.assertEqual(set(result['nodeFiles'][0]),{'path','bytes','sha256'})
        self.assertFalse(result['originalIdentityUsedForCopiedFile'])
        self.assertFalse(result['fileBytesRevalidated']);self.assertFalse(result['releaseDependencyClosureVerified'])
        self.assertEqual(result['filesystemMutations'],0);self.assertEqual(result['GradleCalls'],0)
        self.assertEqual(result['gradleArchive']['sha256'],p.qa.ZIP_SHA)

    def test_paths_cannot_select_secrets_generated_outputs_or_escape(self):
        for path in ('../key','/private','module/.env','module/google-services.json',
                     'module/android/build/output.bin','module/.gradle/cache.bin','module/test.p12'):
            with self.subTest(path=path),self.assertRaises(ValueError):p.select_node_inputs([self.row(path)])

    def test_existing_expo_route_template_keeps_literal_bracket_filename(self):
        path='expo/node_modules/@expo/cli/static/template/[...rsc]+api.ts'
        self.assertEqual(p.select_node_inputs([self.row(path)])['nodeFiles'][0]['path'],path)

    def test_duplicate_windows_path_or_missing_hash_rejected(self):
        with self.assertRaises(ValueError):p.select_node_inputs([self.row(),self.row('React-Native/package.json')])
        row=self.row();row.pop('sha256')
        with self.assertRaises(ValueError):p.select_node_inputs([row])

    def test_bad_size_identity_or_digest_rejected(self):
        for field,value in [('identity',[-1,1,2,3]),('identity',[True,1,2,3]),
                            ('identity',[1,2,3]),('sha256','not-verified')]:
            row=self.row();row[field]=value
            with self.subTest(field=field,value=value),self.assertRaises(ValueError):p.select_node_inputs([row])


if __name__=='__main__':unittest.main()
