import tempfile
import unittest
from pathlib import Path
import zipfile

from scripts.launch_recovery03.verify_local87_aab import (
    VerificationFailure, inspect_zip, manifest_checks, signature_summary,
)


MANIFEST = (b'<manifest xmlns:android="http://schemas.android.com/apk/res/android" '
            b'package="com.justspeak.app" android:versionCode="88" android:versionName="1.1.9">'
            b'<uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/>'
            b'<application android:allowBackup="false"/></manifest>')


class Local87AabVerificationTests(unittest.TestCase):
    def bundle(self, directory, replacements=None, extra=None):
        members = {
            'META-INF/MANIFEST.MF': b'Manifest-Version: 1.0\n',
            'META-INF/UPLOAD.RSA': b'synthetic-not-a-real-signature',
            'BundleConfig.pb': b'fixture', 'base/manifest/AndroidManifest.xml': b'fixture',
            'base/resources.pb': b'fixture', 'base/dex/classes.dex': b'dex-fixture',
            'base/lib/arm64-v8a/libhermes.so': b'fixture',
            'base/assets/index.android.bundle': bytes.fromhex('c61fbc03c103191f') + b'fixture',
        }
        members.update(replacements or {})
        members.update(extra or {})
        target = Path(directory) / 'fixture.aab'
        with zipfile.ZipFile(target, 'w') as archive:
            for name, value in members.items():
                archive.writestr(name, value)
        return target

    def test_manifest_exact_identity_and_release_flags(self):
        result = manifest_checks(MANIFEST)
        self.assertEqual(result['versionCode'], 88)
        self.assertFalse(result['allowBackup'])
        self.assertFalse(result['debuggable'])

    def test_wrong_version_debug_test_or_backup_fails(self):
        bad = [MANIFEST.replace(b'Code="88"', b'Code="87"'),
               MANIFEST.replace(b'allowBackup="false"', b'allowBackup="true"'),
               MANIFEST.replace(b'<application ', b'<application android:debuggable="true" '),
               MANIFEST.replace(b'<application ', b'<application android:testOnly="true" ')]
        for raw in bad:
            with self.subTest(raw=raw), self.assertRaises(VerificationFailure):
                manifest_checks(raw)

    def test_manifest_dtd_rejected(self):
        with self.assertRaises(VerificationFailure):
            manifest_checks(b'<!DOCTYPE manifest>' + MANIFEST)

    def test_zip_structure_is_not_claimed_signature_verification(self):
        with tempfile.TemporaryDirectory() as directory:
            result = inspect_zip(self.bundle(directory))
            self.assertEqual(result['abi'], ['arm64-v8a'])
            self.assertTrue(result['crcAllMembersRead'])
            self.assertNotIn('signatureVerified', result)

    def test_other_abi_or_non_hermes_bundle_rejected(self):
        for replacement, extra in [({'base/assets/index.android.bundle': b'plain js'}, None),
                                    (None, {'base/lib/x86_64/libextra.so': b'fixture'})]:
            with tempfile.TemporaryDirectory() as directory, self.assertRaises(VerificationFailure):
                inspect_zip(self.bundle(directory, replacement, extra))

    def test_secret_filename_path_traversal_and_private_key_marker_rejected(self):
        for extra in [{'base/assets/key.p12': b'fixture'}, {'../outside': b'fixture'},
                      {'base/assets/data.txt': b'-----BEGIN PRIVATE KEY-----\nsynthetic\n'}]:
            with tempfile.TemporaryDirectory() as directory, self.assertRaises(VerificationFailure):
                inspect_zip(self.bundle(directory, extra=extra))

    def test_private_key_marker_spanning_stream_boundary_rejected(self):
        marker = b'x' * (1024**2 - 10) + b'-----BEGIN RSA PRIVATE KEY-----\nsynthetic'
        with tempfile.TemporaryDirectory() as directory, self.assertRaises(VerificationFailure):
            inspect_zip(self.bundle(directory, extra={'base/assets/synthetic.txt': marker}))

    def test_self_signed_strict_warning_is_preserved(self):
        raw = (b'jar verified, with signer errors.\nWarning:\n'
               b'The signer certificate is self-signed. The certificate chain is invalid.\n'
               b'Manifest is missing when reading via JarInputStream.')
        result = signature_summary(4, raw)
        self.assertEqual(result['strictExit'], 4)
        self.assertFalse(result['warningFree'])
        self.assertTrue(result['jarInputStreamWarning'])

    def test_unsigned_expired_or_unexpected_strict_error_rejected(self):
        for code, raw in [(4, b'jar verified with unknown errors'),
                          (0, b'jar verified. unsigned entries'),
                          (0, b'jar verified. certificate has expired'),
                          (1, b'jar verified')]:
            with self.subTest(code=code), self.assertRaises(VerificationFailure):
                signature_summary(code, raw)


if __name__ == '__main__':
    unittest.main()
