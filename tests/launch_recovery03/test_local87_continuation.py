import datetime,hashlib,json,os,shutil,subprocess,tempfile,unittest
from pathlib import Path
from scripts.launch_recovery03 import prepare_local87_continuation as m

REPO=Path(__file__).resolve().parents[2]
SCRIPT=REPO/'scripts/launch_recovery03/run_local87_continuation.ps1'

def authorization():
    return {'schemaVersion':1,'batchId':'local87-continuation','status':'OWNER_APPROVED','task':'RELEASE-004-LAUNCH-RECOVERY-03',
            'candidateRoot':str(m.ROOT),'sourceSha':m.APP,'firstAttemptNumber':6,'attemptPolicy':'SEQUENTIAL_UNTIL_VERIFIED_AAB','stopOnSuccess':True,
            'startedUtc':'2026-11-14T12:56:29Z','userApproval':'Continue until success without an attempt count limit.',
            'baselinePolicySha256':m.BASE_POLICY,'policyChangeScope':'APPEND_ONLY_VERIFIED_PUBLIC_DEPENDENCIES',
            'maximumAttemptSeconds':1200,'maximumReceivedBytes':8*1024**3,'maximumRootBytes':10*1024**3,
            'minimumFreeBytes':8*1024**3+128*1024**2,'maximumOutputBytes':4*1024**2,'minimumReceivedChargeBytes':1652300581,
            'networkBaselineSha256':m.NETWORK_BASELINE,'playUpload':False,'deviceInstall':False,'productionChange':False,'priorAttemptsPreserved':True}

class ContinuationTests(unittest.TestCase):
    def helpers(self,program,extra=None):
        pwsh=shutil.which('pwsh')
        if not pwsh:self.skipTest('PowerShell unavailable')
        prefix=". $env:CONT_SCRIPT -Java21Home unused -Java17Home unused -NodeExecutable unused -PowerShellExecutable unused -AndroidSdk unused -PrechargedReceiveBytes 1700000000 -AttemptId local87-r6 -FunctionsOnly\n"
        result=subprocess.run([pwsh,'-NoLogo','-NoProfile','-NonInteractive','-Command',prefix+program],capture_output=True,text=True,
                              env={**os.environ,'CONT_SCRIPT':str(SCRIPT),'CONT_AUTH':json.dumps(authorization()),**(extra or {})},timeout=25)
        self.assertEqual(result.returncode,0,result.stderr);return json.loads(result.stdout)

    def test_unlimited_authorization_has_no_old_deadline_or_count_cap(self):
        raw=json.dumps(authorization()).encode();later=datetime.datetime(2099,1,1,tzinfo=datetime.timezone.utc)
        self.assertEqual(m.validate_authorization(raw,later)['firstAttemptNumber'],6)
        for key,value in [('deadlineUtc','2099-01-01T00:00:00Z'),('maximumAttempts',10),('maximumReceivedBytes',9*1024**3),('stopOnSuccess',False)]:
            with self.assertRaises(ValueError):m.validate_authorization(json.dumps({**authorization(),key:value}).encode(),later)
        for attempt in ('local87-r6','local87-r7','local87-r10','local87-r1000'):self.assertGreaterEqual(m.number(attempt),6)
        for attempt in ('local87-r5','local87-r06','local87-r6/../private','LOCAL87-R6'):
            with self.assertRaises(ValueError):m.number(attempt)

    def test_wrapper_preserves_every_original_flag_and_old_attempts(self):
        original=subprocess.check_output(['git','-C',str(REPO),'show',m.APP+':scripts/buildAndroidPlayBundle.ps1'])
        actual=m.wrapper(original,'local87-r6')
        self.assertEqual(actual.count(b"'-I'"),4)
        self.assertNotIn(b'signed-local87-r5',actual);self.assertNotIn(b'/control/local87-r5/',actual)
        expected=m.prior.wrapper_retry(original,'local87-r5')
        restored=actual.replace(b'signed-local87-r6',b'signed-local87-r5').replace(b'/control/local87-r6/',b'/control/local87-r5/')
        restored=restored.replace(b'C:/b/r03-w87-f8200aa/control/local87-r5/local87-lint-repository.init.gradle',m.prior.LINT_INIT.encode())
        restored=restored.replace(b"'-I','C:/b/r03-w87-f8200aa/control/local87-r5/local87-public-repository.init.gradle', ",b'')
        self.assertEqual(restored,expected)
        legacy=REPO/'scripts/launch_recovery03/run_local87_once.ps1'
        self.assertEqual(m.digest(legacy.read_bytes()),'f250017c2363eaf30aec9af403857fed3fac051adb2ec296ecccb0a09ecc3902')

    def test_append_only_policy_preserves_configuration_and_existing_values(self):
        def xml(pin,extra='',config='true'):
            return ('<verification-metadata xmlns="'+m.v.NS+'"><configuration><verify-metadata>'+config+'</verify-metadata></configuration><components><component group="g" name="a" version="1"><artifact name="a-1.jar"><sha256 value="'+pin+'"/></artifact></component>'+extra+'</components></verification-metadata>').encode()
        old=xml('a'*64);extra='<component group="g" name="b" version="1"><artifact name="b-1.jar"><sha256 value="'+'b'*64+'"/></artifact></component>'
        self.assertEqual(len(m.append_only(old,xml('a'*64,extra))[1]),2)
        for bad in (xml('c'*64),xml('a'*64,config='false')):
            with self.assertRaises(ValueError):m.append_only(old,bad)

    def test_package_checks_artifact_proof_and_policy_without_writes(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td);folder=root/'control/local87-public-r6';artifact=folder/'public-maven/example/a/1/a-1.pom'
            artifact.parent.mkdir(parents=True);data=b'<project/>';artifact.write_bytes(data);sha=m.digest(data)
            base=('<verification-metadata xmlns="'+m.v.NS+'"><components><component group="old" name="a" version="1"><artifact name="a.jar"><sha256 value="'+'a'*64+'"/></artifact></component></components></verification-metadata>').encode()
            candidate=base.replace(b'</components>',('<component group="example" name="a" version="1"><artifact name="a-1.pom"><sha256 value="'+sha+'"/></artifact></component></components>').encode())
            (folder/'verification-metadata.xml').write_bytes(candidate)
            key=['example','a','1','a-1.pom'];proof={'key':key,'bytes':len(data),'sha256':sha,'officialUrl':'https://repo.maven.apache.org/maven2/example/a/1/a-1.pom','publishedChecksums':{'sha1':hashlib.sha1(data).hexdigest()}}
            proof_raw=(json.dumps(proof)+'\n').encode();(folder/'official-proof').mkdir();(folder/'official-proof/artifact-observations.jsonl').write_bytes(proof_raw)
            manifest={'schema':1,'status':'OFFICIAL_PUBLIC_FILES_AUTHENTICATED','basePolicySha256':m.digest(base),'policySha256':m.digest(candidate),'officialProofSha256':m.digest(proof_raw),'files':[{'key':key,'relativePath':'example/a/1/a-1.pom','bytes':len(data),'sha256':sha}]}
            (folder/'public-repository-manifest.json').write_text(json.dumps(manifest))
            before={p:p.read_bytes() for p in folder.rglob('*') if p.is_file()}
            returned=m.package(root,'control/local87-public-r6',base)
            self.assertEqual(returned[0],candidate);self.assertEqual(len(returned[1]),4)
            self.assertEqual(before,{p:p.read_bytes() for p in before})
            artifact.write_bytes(b'tampered')
            with self.assertRaisesRegex(ValueError,'PUBLIC_PACKAGE_FILE'):m.package(root,'control/local87-public-r6',base)

    def test_powershell_guards_preserve_parameters_and_no_batch_limit(self):
        checks=self.helpers(r'''
$a=$env:CONT_AUTH|ConvertFrom-Json
Assert-Lr03ContinuationAuthorization $a 'C:\b\r03-w87-f8200aa' '0e632c59d775e072936044d5dce247ae74fb8cc2' 1700000000
$checks=[ordered]@{accepted=$true;attemptPreserved=($AttemptId -ceq 'local87-r6');pathsPreserved=($Java21Home -ceq 'unused');r10=((Get-Lr03ContinuationNumber 'local87-r10') -eq 10)}
$a|Add-Member -NotePropertyName deadlineUtc -NotePropertyValue '2099-01-01'
$bad=$false;try{Assert-Lr03ContinuationAuthorization $a 'C:\b\r03-w87-f8200aa' '0e632c59d775e072936044d5dce247ae74fb8cc2' 1700000000}catch{$bad=$_.Exception.Message -ceq 'CONTINUATION_NO_REPLACEMENT_CAP'};$checks.rejectCap=$bad
$tokens=$null;$errors=$null;$null=[Management.Automation.Language.Parser]::ParseFile($env:CONT_SCRIPT,[ref]$tokens,[ref]$errors);$checks.parses=$errors.Count -eq 0
$checks|ConvertTo-Json -Compress
''')
        self.assertTrue(all(checks.values()),checks)

    def test_all_public_checks_precede_private_access_and_job_flow_is_retained(self):
        text=SCRIPT.read_text();private=text.index('$binding=Read-Lr03Json')
        for check in ('CONTINUATION_AUTHORIZATION_HASH','PRIOR_EVIDENCE_CHANGED','CONTINUATION_PUBLIC_INPUT_COUNT','CONTINUATION_POLICY_HASH','SUCCESS_ARTIFACT_REVIEW_REQUIRED'):
            self.assertLess(text.index(check),private)
        self.assertIn('$cts.Cancel()',text);self.assertIn('[PlayIsolated.JobProcessRunner]::Start',text)
        self.assertIn('$clock.Elapsed.TotalSeconds -lt 1200',text)
        self.assertNotIn('Get-Lr03BatchSeconds',text);self.assertNotIn('Invoke-Expression',text)
        self.assertIn('Open-Lr03ContinuationPublic $root $row',text)

if __name__=='__main__':unittest.main()
