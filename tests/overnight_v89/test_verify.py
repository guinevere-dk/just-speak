import hashlib,unittest
from pathlib import Path
from scripts.overnight_v89.verify import manifest_checks,ManifestError,verified_source

XML=b'<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.justspeak.app" android:versionCode="89" android:versionName="1.1.10"><uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/><application android:allowBackup="false"/></manifest>'

class VerifyTests(unittest.TestCase):
    def test_exact_prior_verifier_source_with_line_endings_only(self):
        raw=(Path(__file__).resolve().parents[2]/'scripts/launch_recovery03/verify_local87_aab.py').read_bytes()
        self.assertEqual(verified_source(raw),raw.replace(b'\r\n',b'\n'))
        with self.assertRaisesRegex(ValueError,'VERIFIER_SOURCE_HASH'):verified_source(raw+b'#changed')
    def test_v89_identity_and_original_manifest_digest(self):
        result=manifest_checks(XML)
        self.assertEqual(result['versionCode'],89);self.assertEqual(result['versionName'],'1.1.10')
        self.assertEqual(result['manifestXmlSha256'],hashlib.sha256(XML).hexdigest())
    def test_v88_or_wrong_product_rejected(self):
        for raw in (XML.replace(b'"89"',b'"88"'),XML.replace(b'1.1.10',b'1.1.9'),XML.replace(b'com.justspeak.app',b'other.app')):
            with self.assertRaisesRegex(ManifestError,'MANIFEST_IDENTITY'):manifest_checks(raw)
    def test_release_flags_enforced(self):
        for raw in (XML.replace(b'allowBackup="false"',b'allowBackup="true"'),XML.replace(b'<application ',b'<application android:debuggable="true" '),XML.replace(b'<application ',b'<application android:testOnly="true" ')):
            with self.assertRaisesRegex(ManifestError,'MANIFEST_RELEASE_FLAGS'):manifest_checks(raw)
    def test_sdk_and_entity_rejected(self):
        with self.assertRaisesRegex(ManifestError,'MANIFEST_SDK'):manifest_checks(XML.replace(b'Version="36"',b'Version="35"'))
        with self.assertRaisesRegex(ManifestError,'MANIFEST_XML_BOUNDARY'):manifest_checks(b'<!DOCTYPE manifest>'+XML)

if __name__=='__main__':unittest.main()
