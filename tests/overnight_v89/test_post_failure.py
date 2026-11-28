"""Exact failed-wrapper continuation evidence; fake argv and public fixtures only."""
import json,shutil,subprocess,unittest
from unittest.mock import patch
from scripts.overnight_v89 import prepare as p
from scripts.overnight_v89 import verify_post_failure as v
from scripts.overnight_v89.audit import load_completed_attempt
from tests.overnight_v89 import test_attempt_verification as fixture_cases

LOG=b'> Task :app:signInternalPlayReleaseBundle\n> Task :app:bundleInternalPlayRelease\nBUILD SUCCESSFUL in 9m 21s\n282 actionable tasks: 282 executed\n'


class PostFailureTests(unittest.TestCase):
    def setUp(self):
        self.root,self.contract,receipt,self.ch,_=fixture_cases.AttemptVerificationTests().fixture('v89-r2')
        wrapper=b"jarsigner.exe') -J-Duser.language=en -J-Duser.country=US\nkeytool.exe') -J-Duser.language=en -J-Duser.country=US"
        (self.root/'source/scripts/buildAndroidPlayBundle-v89-r1.ps1').write_bytes(wrapper)
        self.contract['wrapperSha256']=p.sha(wrapper);contract_raw=p.encoded(self.contract);self.ch=p.sha(contract_raw)
        (self.root/'control/v89-r2/launch-contract.json').write_bytes(contract_raw)
        marker=b'PLAY_UPLOAD_SIGNING_BUILD_FAILED: check external inputs and .local-beta/09b-a/play-aab/gradle-redacted.log if present.\n'
        self.receipt={**receipt,'status':'WRAPPER_FAILED','failureCode':'WRAPPER_NONZERO','gradleInvocationCount':None,'exitCode':1,
            'contractSha256':self.ch,'stdoutSha256':p.sha(marker),'stderrSha256':p.sha(b'')}
        self.receipt_raw=p.encoded(self.receipt);self.rh=p.sha(self.receipt_raw)
        for rel,raw in [('control/v89-r2/v89-launch-receipt.json',self.receipt_raw),('control/v89-r2/wrapper.stdout.local.log',marker),
            ('control/v89-r2/wrapper.stderr.local.log',b''),(v.LOG,LOG),(v.AAB,b'fake')]:
            path=self.root/rel;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(raw)
        size=patch.object(v,'AAB_BYTES',4);size.start();self.addCleanup(size.stop)

    def bind(self,rh=None,lh=None,ah=None):return v.bound_failed_inputs(self.root,self.ch,rh or self.rh,lh or p.sha(LOG),ah or p.sha(b'fake'))

    def test_separate_exact_failed_receipt_is_bound_without_promoting_original(self):
        before=(self.root/'control/v89-r2/v89-launch-receipt.json').read_bytes()
        _,receipt,evidence=self.bind()
        self.assertEqual(receipt['status'],'WRAPPER_FAILED');self.assertIsNone(receipt['gradleInvocationCount'])
        self.assertEqual(evidence['observedSuccessfulBuilds'],1)
        self.assertEqual((self.root/'control/v89-r2/v89-launch-receipt.json').read_bytes(),before)
        with self.assertRaisesRegex(ValueError,'WRAPPER_COMPLETION_REQUIRED'):load_completed_attempt(self.root,self.ch,self.rh,'v89-r2')

    def test_only_exact_safe_failure_can_reach_independent_verifier(self):
        for key,value in [('status','BLOCKED'),('failureCode','PRIVATE_INPUT_CHANGED'),('wrapperAttempts',0),('exitCode',2),
            ('privateInputsUnchanged',False),('activeProcessesAfterStop',1),('gradleInvocationCount',1),('signedAabApprovalConsumed',False)]:
            raw=p.encoded({**self.receipt,key:value});(self.root/'control/v89-r2/v89-launch-receipt.json').write_bytes(raw)
            with self.subTest(key=key):
                with self.assertRaisesRegex(ValueError,'EXACT_POSTCHECK_FAILURE_REQUIRED'):self.bind(rh=p.sha(raw))

    def test_missing_duplicate_failed_or_cached_build_evidence_rejected(self):
        for raw in (LOG.replace(b'BUILD SUCCESSFUL',b'BUILD FAILED'),LOG+LOG,LOG.replace(b'> Task :app:signInternalPlayReleaseBundle',b'> Task :app:signInternalPlayReleaseBundle UP-TO-DATE'),
            LOG.replace(b'282 executed',b'281 executed, 1 up-to-date'),LOG+b'FAILURE: synthetic failure\n'):
            with self.subTest(raw=raw[:40]):
                with self.assertRaises(ValueError):v.successful_gradle_log(raw)

    def test_current_aab_log_and_wrapper_logs_are_hash_bound(self):
        for rel in (v.AAB,v.LOG,'control/v89-r2/wrapper.stdout.local.log'):
            path=self.root/rel;raw=path.read_bytes();path.write_bytes(raw+b'changed')
            with self.subTest(rel=rel):
                with self.assertRaisesRegex(ValueError,'INPUT_HASH'):self.bind()
            path.write_bytes(raw)

    def test_bounded_public_argv_proof_matches_pinned_original_wrapper(self):
        record={'version':'5.1.1','unquoted':['-J-Duser','.language=en','-J-Duser','.country=US'],'quoted':['-J-Duser.language=en','-J-Duser.country=US']}
        proof={'schemaVersion':1,'mode':'SYNTHETIC_NATIVE_ARGV_ONLY','wrapperSha256':self.contract['wrapperSha256'],
            'records':[record,{**record,'version':'7.6.9'}],'nodeRecorderSha256':'a'*64,'probeScriptSha256':'b'*64,'buildCalls':0,'privateInputsRead':0}
        v.validate_argv_proof(p.encoded(proof),self.contract['wrapperSha256'])
        for bad in ({**proof,'wrapperSha256':'0'*64},{**proof,'mode':'REAL_BUILD'},{**proof,'buildCalls':1},
            {**proof,'records':[record,{**record,'version':'7.6.9','quoted':['wrong']}]},{**proof,'privatePath':'forbidden'}):
            with self.assertRaises(ValueError):v.validate_argv_proof(p.encoded(bad),self.contract['wrapperSha256'])

    def test_ps5_unquoted_jvm_option_bug_and_quoted_argv_in_both_shells(self):
        tool=self.root/'fake-argv.cjs';tool.write_text('process.stdout.write(JSON.stringify(process.argv.slice(2)));')
        script=r'''$ErrorActionPreference='Stop'
$env:PSModulePath=Join-Path $PSHOME 'Modules'
$tool=Join-Path $PSScriptRoot 'fake-argv.cjs';$node=(Get-Command node.exe).Source
$old=(& $node $tool -J-Duser.language=en -J-Duser.country=US)|ConvertFrom-Json
$fixed=(& $node $tool '-J-Duser.language=en' '-J-Duser.country=US')|ConvertFrom-Json
if($fixed[0] -cne '-J-Duser.language=en' -or $fixed[1] -cne '-J-Duser.country=US'){throw 'LITERAL_ARGV_FAILED'}
if($PSVersionTable.PSVersion.Major -eq 5 -and ($old[0] -cne '-J-Duser' -or $old[1] -cne '.language=en')){throw 'PS5_SPLIT_NOT_REPRODUCED'}
[pscustomobject]@{version=$PSVersionTable.PSVersion.ToString();oldFirst=$old[0];oldSecond=$old[1];fixedFirst=$fixed[0];fixedSecond=$fixed[1]}|ConvertTo-Json -Compress
'''
        entry=self.root/'argv-probe.ps1';entry.write_text(script)
        for shell in (shutil.which('powershell.exe'),shutil.which('pwsh.exe')):
            self.assertTrue(shell)
            result=subprocess.run([shell,'-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',str(entry)],capture_output=True,text=True,timeout=15)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            self.assertEqual(json.loads(result.stdout)['fixedFirst'],'-J-Duser.language=en')


if __name__=='__main__':unittest.main()
