import datetime,json,tempfile,unittest
from pathlib import Path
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

    def test_transform_init_is_added_only_to_r4_r5_without_changing_other_flags(self):
        r3=m.wrapper_retry(self.original(),'local87-r3')
        self.assertNotIn(m.TRANSFORM_INIT.encode(),r3)
        for attempt in ('local87-r4','local87-r5'):
            actual=m.wrapper_retry(self.original(),attempt)
            insertion=b"'-I','"+m.TRANSFORM_INIT.encode()+b"',"
            self.assertEqual(actual.count(insertion),1)
            self.assertEqual(actual.count(b"'-I'"),2)
            without=actual.replace(insertion,b'',1)
            expected=r3.replace(b'signed-local87-r3',('signed-'+attempt).encode()).replace(b'/control/local87-r3/',('/control/'+attempt+'/').encode())
            self.assertEqual(without,expected)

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
