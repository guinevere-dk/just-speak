"""Public synthetic receipt binding only; never runs an AAB verifier tool or build."""
import contextlib,io,json,tempfile,unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch
from scripts.overnight_v89 import prepare as p
from scripts.overnight_v89.audit import load_completed_attempt
from scripts.overnight_v89 import verify as v

REPO=Path(__file__).resolve().parents[2]


class AttemptVerificationTests(unittest.TestCase):
    def fixture(self,attempt):
        base=REPO/'artifacts/overnight-v89-synthetic';base.mkdir(parents=True,exist_ok=True)
        root=Path(tempfile.mkdtemp(prefix='verify-binding-',dir=base))
        control=root/'control';contract_control=control/attempt if attempt=='v89-r2' else control
        def put(path,raw):path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(raw)
        auth=b'public synthetic authorization';launcher=b'public synthetic launcher';wrapper=b'public synthetic unused wrapper';manifest=b'[]'
        put(control/'authorization.json',auth);put(contract_control/'run-v89.ps1',launcher)
        put(root/'source/scripts/buildAndroidPlayBundle-v89-r1.ps1',wrapper);put(contract_control/'input-manifest.json',manifest)
        contract={'task':p.TASK,'appSha':p.APP,'versionCode':89,'versionName':'1.1.10','attemptId':attempt,
            'candidateRoot':str(root).replace('/','\\'),'strictPolicySha256':p.POLICY,'jobSha256':p.JOB,
            'authorizationSha256':p.sha(auth),'launcherSha256':p.sha(launcher),'wrapperSha256':p.sha(wrapper),'inputManifestSha256':p.sha(manifest)}
        if attempt=='v89-r2':
            prior_contract=b'public synthetic original contract';put(control/'launch-contract.json',prior_contract)
            prior={'task':p.TASK,'sourceSha':p.APP,'attemptId':'v89-r1','contractSha256':p.sha(prior_contract),
                'authorizationSha256':p.sha(auth),'status':'BLOCKED','failureCode':'V89_INPUT_COUNT','wrapperAttempts':0,
                'privateInputsUnchanged':None,'signedAabApprovalConsumed':False,'gradleInvocationCount':None}
            prior_raw=p.encoded(prior);put(control/'v89-r1/v89-launch-receipt.json',prior_raw)
            contract.update(previousContractSha256=p.sha(prior_contract),previousReceiptSha256=p.sha(prior_raw),
                continuationReason='PS5_JSON_ARRAY_ENUMERATION',wrapperAttemptNamespace='v89-r1')
        raw=p.encoded(contract);put(contract_control/'launch-contract.json',raw)
        receipt={'task':p.TASK,'sourceSha':p.APP,'versionCode':89,'versionName':'1.1.10','attemptId':attempt,
            'contractSha256':p.sha(raw),'authorizationSha256':p.sha(auth),'status':'WRAPPER_COMPLETED_ARTIFACT_REVIEW_REQUIRED',
            'wrapperAttempts':1,'gradleInvocationCount':1,'signedAabApprovalConsumed':True,'exitCode':0,
            'activeProcessesAfterStop':0,'privateInputsUnchanged':True,'failureCode':None}
        if attempt=='v89-r2':receipt.update(wrapperAttemptNamespace='v89-r1',previousReceiptSha256=contract['previousReceiptSha256'])
        receipt_raw=p.encoded(receipt);put(control/attempt/'v89-launch-receipt.json',receipt_raw)
        return root,contract,receipt,p.sha(raw),p.sha(receipt_raw)

    def test_r1_and_r2_choose_exact_original_or_new_contract_without_mutation(self):
        for attempt in ('v89-r1','v89-r2'):
            root,contract,receipt,ch,rh=self.fixture(attempt)
            before={x.relative_to(root):p.sha(x.read_bytes()) for x in root.rglob('*') if x.is_file()}
            actual,folder=load_completed_attempt(root,ch,rh,attempt)
            self.assertEqual(actual,contract);self.assertEqual(folder,root/'control'/attempt if attempt=='v89-r2' else root/'control')
            self.assertEqual(before,{x.relative_to(root):p.sha(x.read_bytes()) for x in root.rglob('*') if x.is_file()})

    def test_incomplete_wrong_bound_or_unsafe_receipt_cannot_certify_artifact(self):
        root,contract,receipt,ch,rh=self.fixture('v89-r2');path=root/'control/v89-r2/v89-launch-receipt.json'
        for key,value in [('status','BLOCKED'),('wrapperAttempts',0),('gradleInvocationCount',None),('signedAabApprovalConsumed',False),
            ('exitCode',1),('activeProcessesAfterStop',1),('privateInputsUnchanged',None),('failureCode','STOP'),
            ('contractSha256','0'*64),('authorizationSha256','0'*64),('attemptId','v89-r1'),('versionCode',88),('exitCode',False)]:
            bad=p.encoded({**receipt,key:value});path.write_bytes(bad)
            with self.subTest(key=key):
                with self.assertRaisesRegex(ValueError,'WRAPPER_COMPLETION_REQUIRED'):load_completed_attempt(root,ch,p.sha(bad),'v89-r2')

    def test_receipt_or_old_evidence_changes_are_rejected_by_pinned_hash(self):
        for rel in ('control/v89-r2/v89-launch-receipt.json','control/v89-r1/v89-launch-receipt.json','control/launch-contract.json'):
            root,_,_,ch,rh=self.fixture('v89-r2');path=root/rel;path.write_bytes(path.read_bytes()+b' ')
            with self.assertRaisesRegex(ValueError,'INPUT_HASH'):load_completed_attempt(root,ch,rh,'v89-r2')

    def test_wrong_attempt_and_continuation_chain_are_rejected(self):
        root,_,receipt,ch,rh=self.fixture('v89-r2')
        with self.assertRaisesRegex(ValueError,'ATTEMPT_SELECTION'):load_completed_attempt(root,ch,rh,'../v89-r2')
        bad=p.encoded({**receipt,'previousReceiptSha256':'0'*64});(root/'control/v89-r2/v89-launch-receipt.json').write_bytes(bad)
        with self.assertRaisesRegex(ValueError,'CONTINUATION_RECEIPT_BINDING'):load_completed_attempt(root,ch,p.sha(bad),'v89-r2')

    def test_verify_stops_before_importing_tools_when_wrapper_receipt_is_incomplete(self):
        root,_,receipt,ch,rh=self.fixture('v89-r2');bad=p.encoded({**receipt,'privateInputsUnchanged':None})
        (root/'control/v89-r2/v89-launch-receipt.json').write_bytes(bad)
        args=SimpleNamespace(evidence_repo=str(REPO),contract_sha256=ch,receipt_sha256=p.sha(bad),attempt='v89-r2')
        with patch.object(v,'ROOT',root),patch.object(v,'verified_source') as verifier:
            with self.assertRaisesRegex(ValueError,'WRAPPER_COMPLETION_REQUIRED'):v.verify(args)
            verifier.assert_not_called()

    def test_verify_delegation_rechecks_exact_receipt_after_synthetic_verifier(self):
        root,_,receipt,ch,rh=self.fixture('v89-r2')
        args=SimpleNamespace(evidence_repo=str(REPO),contract_sha256=ch,receipt_sha256=rh,attempt='v89-r2')
        # Mock only the tool executor source. This does not validate any real AAB.
        with patch.object(v,'ROOT',root),patch.object(v,'verified_source',return_value=b'def verify(args):\n args.synthetic_called=True\n return 0\n'),contextlib.redirect_stdout(io.StringIO()) as output:
            self.assertEqual(v.verify(args),0);self.assertTrue(args.synthetic_called)
            self.assertEqual(json.loads(output.getvalue())['receiptSha256'],rh)
        changed=b'def verify(args):\n from pathlib import Path\n Path(args.changed_receipt).write_bytes(b"changed synthetic receipt")\n return 0\n'
        args.changed_receipt=str(root/'control/v89-r2/v89-launch-receipt.json')
        with patch.object(v,'ROOT',root),patch.object(v,'verified_source',return_value=changed):
            with self.assertRaisesRegex(ValueError,'INPUT_HASH'):v.verify(args)


if __name__=='__main__':unittest.main()
