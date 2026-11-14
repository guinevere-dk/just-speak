import unittest
from scripts.launch_recovery03.local87_public_delta import append_policy,relative
from scripts.launch_recovery03.verification import _pins,NS

class PublicDeltaTests(unittest.TestCase):
    def base(self):
        return ('<verification-metadata xmlns="'+NS+'"><configuration><verify-metadata>true</verify-metadata><verify-signatures>false</verify-signatures></configuration><components><component group="g" name="a" version="1"><artifact name="a-1.pom"><sha256 value="'+'a'*64+'"/></artifact></component></components></verification-metadata>').encode()
    def test_preserves_pins_and_appends(self):
        row={'key':['g','b','2','b-2.jar'],'sha256':'b'*64}
        after=_pins(append_policy(self.base(),[row]))
        self.assertEqual(after,{('g','a','1','a-1.pom'):('a'*64,),('g','b','2','b-2.jar'):('b'*64,)})
    def test_rejects_existing_hash_change(self):
        with self.assertRaisesRegex(ValueError,'EXISTING_PIN_MISMATCH'):
            append_policy(self.base(),[{'key':['g','a','1','a-1.pom'],'sha256':'b'*64}])
    def test_accepts_existing_pin_without_duplicate(self):
        self.assertEqual(_pins(append_policy(self.base(),[{'key':['g','a','1','a-1.pom'],'sha256':'a'*64}])),_pins(self.base()))
    def test_rejects_unreviewed_paths_and_extensions(self):
        for key in (['g','a','1','../a-1.pom'],['g','a','1','a-1.exe'],['g','a','1','different-1.pom'],['../g','a','1','a-1.pom']):
            with self.subTest(key=key),self.assertRaises(ValueError):relative(key)
    def test_parent_pom_layout(self):
        self.assertEqual(relative(['com.google.errorprone','error_prone_parent','2.28.0','error_prone_parent-2.28.0.pom']),'com/google/errorprone/error_prone_parent/2.28.0/error_prone_parent-2.28.0.pom')
    def test_rejects_duplicate_new_pin(self):
        row={'key':['g','b','2','b-2.jar'],'sha256':'b'*64}
        with self.assertRaisesRegex(ValueError,'DUPLICATE'):append_policy(self.base(),[row,row])

if __name__=='__main__':unittest.main()
