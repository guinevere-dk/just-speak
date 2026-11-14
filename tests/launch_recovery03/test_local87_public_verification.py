"""Public post-build checks only; synthetic native commands, no signing or Gradle."""
import json,os,shutil,subprocess,tempfile,unittest
from pathlib import Path
from scripts.launch_recovery03 import prepare_local87_continuation as m

REPO=Path(__file__).resolve().parents[2]

class PublicVerificationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.original=subprocess.check_output(['git','-C',str(REPO),'show',m.APP+':scripts/buildAndroidPlayBundle.ps1'])

    def test_prior_attempt_wrappers_are_byte_preserved(self):
        expected_hashes={6:'cfdf24cedfbb91ea82c3ee1f58f82515f97a2e75702b8c67bff7eca6a4b20e58',
                         7:'7df80b151e38505fcefc5d60cbc9f2a9c66df8d5e1008d19048a8af1a9e78c96',
                         8:'715edac09e168a0a805b3097e86b8108eb50e271d923b8b76dc57dc159a5145d'}
        for number in (6,7,8):
            attempt='local87-r'+str(number)
            names=['local87-public-repository.init.gradle'] if number<8 else ['local87-public-repository-r8.init.gradle','local87-public-repository-r6.init.gradle']
            # The new repair applies only after the completed R8 build.
            raw=m.wrapper(self.original,attempt,names)
            self.assertEqual(m.digest(raw),expected_hashes[number])
            self.assertNotIn(b'$verificationErrorPreference',raw)
            self.assertIn(b"$jarVerify = & (Join-Path $jdkBin 'jarsigner.exe') -verify $bundle 2>&1",raw)
        old=m.wrapper(self.original,'local87-r8')
        new=m.wrapper(self.original,'local87-r9')
        expected=m.repair_public_verification(old.replace(b'local87-r8',b'local87-r9'))
        self.assertEqual(new,expected)
        self.assertIn(b'-J-Duser.language=en -J-Duser.country=US',new)
        with self.assertRaisesRegex(ValueError,'CONTINUATION_PUBLIC_VERIFICATION_ANCHOR'):
            m.repair_public_verification(new)

    def test_ps5_and_ps7_native_stderr_capture_retains_exit_and_signer_checks(self):
        if os.name!='nt':self.skipTest('Windows native stderr semantics')
        ps5=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
        ps7=shutil.which('pwsh')
        self.assertTrue(ps5.is_file());self.assertIsNotNone(ps7)
        raw=m.wrapper(self.original,'local87-r9').decode()
        start=raw.index('    $verificationErrorPreference =')
        end=raw.index('    # AGP',start)
        block=raw[start:end].replace("(Join-Path $jdkBin 'jarsigner.exe')",'$env:SIGNER_COMMAND').replace("(Join-Path $jdkBin 'keytool.exe')",'$env:CERT_COMMAND')
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);signer=root/'signer.cmd';cert=root/'cert.cmd'
            signer.write_text('@echo off\n@echo Picked up JAVA_TOOL_OPTIONS: synthetic 1>&2\n@echo %SIGNER_TEXT%\n@exit /b %SIGNER_EXIT%\n')
            cert.write_text('@echo off\n@echo Picked up JAVA_TOOL_OPTIONS: synthetic 1>&2\n@echo SHA256: %CERT_FINGERPRINT%\n@exit /b %CERT_EXIT%\n')
            program="$ErrorActionPreference='Stop';$bundle='synthetic-unused';$policy=[pscustomobject]@{certificateSha256='AABB'};$status='PASS';$failureId=$null\ntry {\n"+block+"\n}catch{$status=$_.Exception.Message;$failureId=$_.FullyQualifiedErrorId}\n@{status=$status;failureId=$failureId;preference=[string]$ErrorActionPreference;version=$PSVersionTable.PSVersion.Major}|ConvertTo-Json -Compress"
            cases=[('success',0,'jar verified.',0,'AA:BB','PASS'),
                   ('signer_nonzero',1,'jar verified.',0,'AA:BB','Bundle JAR signature invalid.'),
                   ('signer_exit4',4,'jar verified.',0,'AA:BB','Bundle JAR signature invalid.'),
                   ('missing_success_phrase',0,'unverified archive',0,'AA:BB','Bundle JAR signature invalid.'),
                   ('certificate_nonzero',0,'jar verified.',1,'AA:BB','Bundle certificate unavailable.'),
                   ('certificate_mismatch',0,'jar verified.',0,'CC:DD','Bundle upload signer mismatch.')]
            for shell in (str(ps5),ps7):
                for name,signer_exit,text,cert_exit,fingerprint,expected in cases:
                    with self.subTest(shell=Path(shell).name,case=name):
                        env={**os.environ,'SIGNER_COMMAND':str(signer),'CERT_COMMAND':str(cert),'SIGNER_TEXT':text,
                             'SIGNER_EXIT':str(signer_exit),'CERT_EXIT':str(cert_exit),'CERT_FINGERPRINT':fingerprint}
                        run=subprocess.run([shell,'-NoLogo','-NoProfile','-NonInteractive','-Command',program],env=env,capture_output=True,text=True,timeout=20)
                        self.assertEqual(run.returncode,0,run.stderr)
                        result=json.loads(run.stdout)
                        self.assertEqual(result['status'],expected,result)
                        self.assertEqual(result['preference'],'Stop',result)

if __name__=='__main__':unittest.main()
