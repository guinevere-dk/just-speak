import datetime,json,subprocess,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from scripts.launch_recovery03 import prepare_local87_retry as m

ROOT=Path(__file__).resolve().parents[2]

class RetryPreparationTests(unittest.TestCase):
    def original(self):
        return (b'sourceRevision = (& git -C $repoRoot rev-parse HEAD)\n'
                b"'.local-beta\\verification-client-20261017\\signed'\n"
                b"    if ($InternalPlayCanary -and $Mode -eq 'Build') {\n    }")

    def test_each_attempt_changes_only_r2_log_and_init_references(self):
        for attempt in m.ATTEMPTS:
            result=m.wrapper_retry(self.original(),attempt)
            self.assertIn(('signed-'+attempt).encode(),result)
            self.assertIn(('/control/'+attempt+'/local87-release-repository.init.gradle').encode(),result)
            self.assertNotIn(b'local87-r2',result)
            self.assertIn(b'-Dmyopic.local87.taskRoot=C:/b/r03-w87-f8200aa',result)
            self.assertIn(m.r2.APP.encode(),result)
        with self.assertRaisesRegex(ValueError,'ATTEMPT_NOT_APPROVED'):m.wrapper_retry(self.original(),'local87-r6')

    def test_r4_transform_init_preserves_every_other_flag(self):
        r3=m.wrapper_retry(self.original(),'local87-r3')
        self.assertNotIn(m.TRANSFORM_INIT.encode(),r3)
        for attempt in ('local87-r4',):
            actual=m.wrapper_retry(self.original(),attempt)
            insertion=b"'-I','"+m.TRANSFORM_INIT.encode()+b"',"
            self.assertEqual(actual.count(insertion),1)
            self.assertEqual(actual.count(b"'-I'"),2)
            without=actual.replace(insertion,b'',1)
            expected=r3.replace(b'signed-local87-r3',('signed-'+attempt).encode()).replace(b'/control/local87-r3/',('/control/'+attempt+'/').encode())
            self.assertEqual(without,expected)

    def test_r5_three_exact_inits_preserve_other_wrapper_arguments(self):
        actual=m.wrapper_retry(self.original(),'local87-r5')
        self.assertEqual(actual.count(b"'-I'"),3)
        self.assertEqual(actual.count(m.R5_TRANSFORM_INIT.encode()),1)
        self.assertEqual(actual.count(m.LINT_INIT.encode()),1)
        self.assertNotIn(m.TRANSFORM_INIT.encode(),actual)
        without=actual.replace(b"'-I','"+m.LINT_INIT.encode()+b"', ",b'',1).replace(m.R5_TRANSFORM_INIT.encode(),m.TRANSFORM_INIT.encode())
        expected=m.wrapper_retry(self.original(),'local87-r4').replace(b'signed-local87-r4',b'signed-local87-r5').replace(b'/control/local87-r4/',b'/control/local87-r5/')
        self.assertEqual(without,expected)

    def test_previous_frozen_r3_r4_wrapper_bytes_remain_exact(self):
        original=subprocess.check_output(['git','-C',str(ROOT),'show',m.r2.APP+':scripts/buildAndroidPlayBundle.ps1'])
        expected={'local87-r3':'0037ccc5f8e5e1233dc08e2ba85a9f02a711e95c15a73d067390a3e40d8644a7',
                  'local87-r4':'9da562a023fe614b00d73ea03bbdfa307706d184d202f344ca24221c5d7cc8b0'}
        for attempt,sha in expected.items():self.assertEqual(m.digest(m.wrapper_retry(original,attempt)),sha)

    def test_r5_rebind_changes_only_single_policy_digest(self):
        raw=b'prefix '+m.r2.AFTER.encode()+b' suffix';new='a'*64
        self.assertEqual(m.rebind_policy(raw,new),b'prefix '+new.encode()+b' suffix')
        for bad in (b'no prior pin',raw+raw):
            with self.assertRaisesRegex(ValueError,'R5_POLICY_BINDING'):m.rebind_policy(bad,new)

    def test_r5_policy_application_archives_before_change_and_refuses_overwrite(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);policy=root/'verification.xml';archive=root/'prior/verification.xml'
            previous=b'old policy';candidate=b'approved appended policy';policy.write_bytes(previous)
            with patch.object(m.r2,'AFTER',m.digest(previous)):
                with self.assertRaisesRegex(ValueError,'R5_CANDIDATE_POLICY_DRIFT'):
                    m.apply_r5_policy(policy,archive,previous,candidate,'a'*64)
                self.assertEqual(policy.read_bytes(),previous);self.assertFalse(archive.exists())
                m.apply_r5_policy(policy,archive,previous,candidate,m.digest(candidate))
                self.assertEqual(policy.read_bytes(),candidate);self.assertEqual(archive.read_bytes(),previous)
                policy.write_bytes(previous)
                with self.assertRaises(FileExistsError):m.apply_r5_policy(policy,archive,previous,candidate,m.digest(candidate))
                self.assertEqual(policy.read_bytes(),previous);self.assertEqual(archive.read_bytes(),previous)

    def test_authorization_exact_hash_and_deadline(self):
        raw=(ROOT/'coordination/reports/RELEASE-004-LAUNCH-RECOVERY-03-LOCAL87-R3-R5-AUTHORIZATION.json').read_bytes()
        now=datetime.datetime(2026,11,14,12,10,tzinfo=datetime.timezone.utc)
        self.assertEqual(m.validate_authorization(raw,'local87-r3',now)['maximumAttempts'],3)
        with self.assertRaisesRegex(ValueError,'AUTHORIZATION_DIGEST'):m.validate_authorization(raw+b' ','local87-r3',now)
        with self.assertRaisesRegex(ValueError,'BATCH_DEADLINE'):m.validate_authorization(raw,'local87-r3',now+datetime.timedelta(hours=1))

    def test_previous_success_or_live_descendants_prevents_retry(self):
        marker={'sourceSha':m.r2.APP,'maximumAttempts':1}
        good={'sourceSha':m.r2.APP,'wrapperAttempts':1,'status':'WRAPPER_FAILED','exitCode':1,'signedAabApprovalConsumed':True,'activeProcessesAfterStop':0,'privateInputsUnchanged':True}
        m.validate_prior(marker,good)
        for changes in ({'status':'SUCCESS','exitCode':0},{'activeProcessesAfterStop':1},{'privateInputsUnchanged':False},{'wrapperAttempts':0}):
            with self.assertRaisesRegex(ValueError,'PRIOR_ATTEMPT_NOT_SAFELY_CLOSED'):m.validate_prior(marker,{**good,**changes})

    def test_archive_is_public_reports_only_and_preserves_source(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);p=root/'source/android/build/reports/problems/problems-report.html';p.parent.mkdir(parents=True);p.write_bytes(b'public report')
            unrelated=root/'control/untouched.txt';unrelated.parent.mkdir();unrelated.write_bytes(b'untouched')
            rows=m.public_reports(root)
            self.assertEqual(rows,[(p.relative_to(root),b'public report')]);self.assertEqual(p.read_bytes(),b'public report')

    def test_create_never_overwrites_existing_attempt_file(self):
        with tempfile.TemporaryDirectory() as td:
            p=Path(td)/'contract.json';m.create(p,b'first')
            with self.assertRaises(FileExistsError):m.create(p,b'second')
            self.assertEqual(p.read_bytes(),b'first')

if __name__=='__main__':unittest.main()
