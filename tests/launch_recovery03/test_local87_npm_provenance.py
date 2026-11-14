import base64,hashlib,io,tarfile,unittest
from scripts.launch_recovery03 import local87_npm_provenance as m

class NpmProvenanceTests(unittest.TestCase):
    def archive(self,members):
        buffer=io.BytesIO()
        with tarfile.open(fileobj=buffer,mode='w:gz') as tar:
            for name,data,kind in members:
                info=tarfile.TarInfo(name);info.size=len(data)
                if kind=='link':info.type=tarfile.SYMTYPE;info.linkname='other';info.size=0
                tar.addfile(info,io.BytesIO(data) if kind!='link' else None)
        raw=buffer.getvalue();return raw,'sha512-'+base64.b64encode(hashlib.sha512(raw).digest()).decode()

    def test_archive_sri_and_every_installed_maven_member_match(self):
        files={'g/a/1/a-1.pom':b'pom','g/a/1/a-1.aar':b'aar','g/a/maven-metadata.xml':b'metadata'}
        raw,sri=self.archive([('package/local-maven-repo/'+name,data,'file') for name,data in files.items()])
        result=m.verify_tarball(raw,sri,files)
        self.assertTrue(result['archiveSriVerified']);self.assertEqual(len(result['members']),3)
        self.assertEqual(result['archiveSha256'],m.digest(raw))

    def test_cache_content_address_does_not_replace_sri_check(self):
        raw,sri=self.archive([('package/local-maven-repo/g/a/1/a-1.aar',b'original','file')])
        changed,_=self.archive([('package/local-maven-repo/g/a/1/a-1.aar',b'changed','file')])
        with self.assertRaisesRegex(ValueError,'NPM_ARCHIVE_SRI_MISMATCH'):m.verify_tarball(changed,sri,{'g/a/1/a-1.aar':b'changed'})

    def test_installed_tamper_and_inventory_omission_rejected(self):
        raw,sri=self.archive([('package/local-maven-repo/g/a/1/a-1.aar',b'official','file')])
        with self.assertRaisesRegex(ValueError,'NPM_MAVEN_MEMBER_BYTES'):m.verify_tarball(raw,sri,{'g/a/1/a-1.aar':b'changed'})
        with self.assertRaisesRegex(ValueError,'NPM_MAVEN_MEMBER_NOT_INSTALLED'):m.verify_tarball(raw,sri,{})
        with self.assertRaisesRegex(ValueError,'NPM_MAVEN_INVENTORY_MISMATCH'):m.verify_tarball(raw,sri,{'g/a/1/a-1.aar':b'official','g/a/1/extra.jar':b'extra'})

    def test_archive_traversal_links_and_duplicate_members_rejected(self):
        for members,code in [([('package/../outside',b'x','file')],'NPM_ARCHIVE_UNSAFE_PATH'),
                             ([('package/local-maven-repo/g/a/1/a-1.aar',b'','link')],'NPM_MAVEN_SPECIAL_MEMBER'),
                             ([('package/local-maven-repo/g/a/1/a-1.aar',b'x','file')]*2,'NPM_MAVEN_DUPLICATE_MEMBER')]:
            raw,sri=self.archive(members)
            with self.assertRaisesRegex(ValueError,code):m.verify_tarball(raw,sri,{'g/a/1/a-1.aar':b'x'})

    def test_module_and_pom_coordinates_must_match_repository_path(self):
        self.assertEqual(m.artifact_key('g/a/1/a-1-sources.jar',b'sources'),('g','a','1','a-1-sources.jar'))
        self.assertEqual(m.artifact_key('g/a/1/a-1.aar',b'aar'),('g','a','1','a-1.aar'))
        with self.assertRaisesRegex(ValueError,'NPM_MODULE_COORDINATE'):m.artifact_key('g/a/1/a-1.module',b'{"component":{"group":"other","module":"a","version":"1"}}')
        with self.assertRaisesRegex(ValueError,'NPM_POM_COORDINATE'):m.artifact_key('g/a/1/a-1.pom',b'<project xmlns="http://maven.apache.org/POM/4.0.0"><groupId>other</groupId><artifactId>a</artifactId><version>1</version></project>')

    def test_policy_appends_aar_sources_and_preserves_existing_rules(self):
        oldpin='a'*64;newpin='b'*64
        base=('<verification-metadata xmlns="'+m.v.NS+'"><configuration><verify-metadata>true</verify-metadata><verify-signatures>false</verify-signatures></configuration><components><component group="g" name="old" version="1"><artifact name="old-1.jar"><sha256 value="'+oldpin+'"/></artifact></component></components></verification-metadata>').encode()
        rows=[{'key':['g','a','1','a-1.aar'],'sha256':newpin},{'key':['g','a','1','a-1-sources.jar'],'sha256':newpin}]
        candidate=m.append_policy(base,rows);pins=m.v._pins(candidate)
        self.assertEqual(pins[('g','old','1','old-1.jar')],(oldpin,));self.assertEqual(len(pins),3)
        self.assertNotIn(b'ignored-artifacts',candidate)
        with self.assertRaisesRegex(ValueError,'NPM_EXISTING_PIN_MISMATCH'):m.append_policy(base,[{'key':['g','old','1','old-1.jar'],'sha256':newpin}])

if __name__=='__main__':unittest.main()
