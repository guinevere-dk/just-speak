"""Parse and exercise pure launcher guards. No Job, private binding or build."""
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / 'scripts/launch_recovery03/run_local87_once.ps1'


class Local87LauncherTests(unittest.TestCase):
    def run_helpers(self,program,extra_env=None):
        pwsh=shutil.which('pwsh')
        if not pwsh:self.skipTest('PowerShell unavailable')
        prefix=r'''
$ErrorActionPreference='Stop'
. $env:LR03_TEST_SCRIPT -Java21Home unused -Java17Home unused -NodeExecutable unused -PowerShellExecutable unused -AndroidSdk unused -PrechargedReceiveBytes 0 -FunctionsOnly
'''
        result=subprocess.run([pwsh,'-NoLogo','-NoProfile','-NonInteractive','-Command',prefix+program],
            capture_output=True,text=True,timeout=20,env={**os.environ,'LR03_TEST_SCRIPT':str(SCRIPT),**(extra_env or {})})
        self.assertEqual(result.returncode,0,result.stderr)
        return json.loads(result.stdout.strip())

    def test_parser_and_pure_guards_without_entering_launcher(self):
        pwsh = shutil.which('pwsh')
        if not pwsh:
            self.skipTest('PowerShell parser unavailable')
        program = r'''
$ErrorActionPreference='Stop'
$tokens=$null;$errors=$null
$null=[Management.Automation.Language.Parser]::ParseFile($env:LR03_TEST_SCRIPT,[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'PARSER_FAILED'}
. $env:LR03_TEST_SCRIPT -Java21Home unused -Java17Home unused -NodeExecutable unused -PowerShellExecutable unused -AndroidSdk unused -PrechargedReceiveBytes 0 -FunctionsOnly
$checks=[ordered]@{}
$checks.quoted=(Quote-Lr03 'C:\Public Tools\java.exe') -ceq '"C:\Public Tools\java.exe"'
$checks.delta=(Get-Lr03ReceiveDelta @{a=100L;b=20L} @{b=30L;a=200L}) -eq 110
foreach($case in @('interface','reset','newline','quote','trailing')) {
 $rejected=$false
 try {
  switch($case){
   interface {Get-Lr03ReceiveDelta @{a=1L} @{b=1L}}
   reset {Get-Lr03ReceiveDelta @{a=10L} @{a=9L}}
   newline {Quote-Lr03 "bad`nvalue"}
   quote {Quote-Lr03 'bad"value'}
   trailing {Quote-Lr03 'C:\ends\'}
  }
 } catch {$rejected=$true}
 $checks[$case]=$rejected
}
$checks|ConvertTo-Json -Compress
'''
        result = subprocess.run([pwsh, '-NoLogo', '-NoProfile', '-NonInteractive',
                                 '-Command', program],
                                capture_output=True, text=True, timeout=20,
                                env={**os.environ,'LR03_TEST_SCRIPT':str(SCRIPT)})
        self.assertEqual(result.returncode, 0, result.stderr)
        checks = json.loads(result.stdout.strip())
        self.assertEqual(set(checks), {'quoted','delta','interface','reset','newline','quote','trailing'})
        self.assertTrue(all(checks.values()), checks)

    def test_fixed_launch_contract_has_no_fallback_or_secret_output(self):
        text=SCRIPT.read_text(encoding='utf-8')
        self.assertIn('[IO.FileMode]::CreateNew', text)
        self.assertIn('[PlayIsolated.JobProcessRunner]::Start', text)
        self.assertIn('($launchSeconds*1000),524288,$cts.Token', text)
        self.assertIn('$cts.Cancel()', text)
        self.assertIn("$receipt.privateInputsUnchanged=$unchanged", text)
        self.assertNotIn('Process]::Start', text)
        self.assertNotIn('Invoke-Expression', text)
        self.assertNotIn('Write-Output $arguments', text)
        self.assertNotIn('Write-Output $binding', text)
        self.assertNotIn('Remove-Item', text)
        self.assertIsNone(re.search(r'(?im)^\s*\$(?:home|codex_home|pid)\s*=', text),
                          'Do not assign a reserved PowerShell process variable.')
        self.assertNotIn('C:\\Users\\', text)
        self.assertIn("$helper = Join-Path $control 'playWindowsJob.cs'", text)
        self.assertIn("$child['JAVA_TOOL_OPTIONS']='-Duser.home='+$candidateHome+' -Djava.io.tmpdir='+$temp", text)
        self.assertNotIn("GetEnvironmentVariable('JAVA_TOOL_OPTIONS'", text)
        self.assertIn("[Environment]::SetEnvironmentVariable('TEMP',$savedTemp,'Process')", text)
        self.assertIn("[Environment]::SetEnvironmentVariable('TMP',$savedTmp,'Process')", text)

    def test_attempt_alias_is_exact_and_preserves_original_layout(self):
        checks=self.run_helpers(r'''
$root='C:\b\r03-w87-f8200aa';$checks=[ordered]@{}
$old=Get-Lr03AttemptLayout $root ''; $new=Get-Lr03AttemptLayout $root 'local87-r2'
$checks.old=($old.attemptControl -ceq ($root+'\control')) -and ($old.wrapper -ceq ($root+'\source\scripts\buildAndroidPlayBundle.ps1'))
$checks.new=($new.attemptControl -ceq ($root+'\control\local87-r2')) -and ($new.wrapper -ceq ($root+'\source\scripts\buildAndroidPlayBundle-local87-r2.ps1'))
$checks.shared=$new.baseControl -ceq $old.baseControl
foreach($number in 3..5){
 $id='local87-r'+$number;$layout=Get-Lr03AttemptLayout $root $id
 $checks[$id]=($layout.attemptControl -ceq ($root+'\control\'+$id)) -and ($layout.wrapper -ceq ($root+'\source\scripts\buildAndroidPlayBundle-'+$id+'.ps1'))
}
foreach($bad in @('local87-r6','LOCAL87-R2','..\local87-r2','local87-r2\extra')){
 $reject=$false;try{$null=Get-Lr03AttemptLayout $root $bad}catch{$reject=$true};$checks[$bad]=$reject
}
$checks|ConvertTo-Json -Compress
''')
        self.assertTrue(all(checks.values()),checks)

    def test_batch_authorization_counter_and_shared_deadline_fail_closed(self):
        checks=self.run_helpers(r'''
$root='C:\b\r03-w87-f8200aa';$sha='0e632c59d775e072936044d5dce247ae74fb8cc2'
$good=@{schemaVersion=1;batchId='local87-r3-r5';status='OWNER_APPROVED';task='RELEASE-004-LAUNCH-RECOVERY-03';candidateRoot=$root;sourceSha=$sha;
attemptIds=@('local87-r3','local87-r4','local87-r5');maximumAttempts=3;startedUtc='2026-11-14T12:03:58Z';deadlineUtc='2026-11-14T13:03:58Z';
maximumReceivedBytes=8GB;maximumRootBytes=10GB;minimumReceivedChargeBytes=641041938;networkBaselineSha256=('a'*64);
playUpload=$false;deviceInstall=$false;productionChange=$false;priorAttemptsPreserved=$true}
$checks=[ordered]@{}
Assert-Lr03BatchAuthorization ([pscustomobject]$good) $root $sha 700000000;$checks.valid=$true
$decoded=($good|ConvertTo-Json)|ConvertFrom-Json
Assert-Lr03BatchAuthorization $decoded $root $sha 700000000;$checks.jsonDates=$true
$checks.jsonTime=(Get-Lr03BatchSeconds $decoded ([DateTimeOffset]::Parse('2026-11-14T13:02:58Z'))) -eq 60
$checks.cap=(Get-Lr03BatchSeconds ([pscustomobject]$good) ([DateTimeOffset]::Parse('2026-11-14T12:10:00Z'))) -eq 1200
$checks.remaining=(Get-Lr03BatchSeconds ([pscustomobject]$good) ([DateTimeOffset]::Parse('2026-11-14T13:02:58Z'))) -eq 60
foreach($pair in @(@('status','DRAFT'),@('maximumAttempts',4),@('maximumReceivedBytes',9GB),@('maximumRootBytes',11GB),@('deadlineUtc','2026-11-14T14:03:58Z'),@('playUpload',$true),@('candidateRoot','C:\b\other'),@('attemptIds',@('local87-r3','local87-r5')))){
 $bad=$good.Clone();$bad[$pair[0]]=$pair[1];$reject=$false
 try{Assert-Lr03BatchAuthorization ([pscustomobject]$bad) $root $sha 700000000}catch{$reject=$true};$checks[$pair[0]]=$reject
}
foreach($charge in @(0,641041937,8589934592)){
 $reject=$false;try{Assert-Lr03BatchAuthorization ([pscustomobject]$good) $root $sha $charge}catch{$reject=$true};$checks['charge'+$charge]=$reject
}
foreach($now in @('2026-11-14T12:03:57Z','2026-11-14T13:03:58Z','2026-11-14T13:04:00Z')){
 $reject=$false;try{$null=Get-Lr03BatchSeconds ([pscustomobject]$good) ([DateTimeOffset]::Parse($now))}catch{$reject=$true};$checks[$now]=$reject
}
$reject=$false;try{Assert-Lr03BatchAuthorization $null $root $sha 700000000}catch{$reject=$true};$checks.missing=$reject
$checks.r3=((Get-Lr03PriorIds 'local87-r3') -join ',') -ceq ',local87-r2'
$checks.r4=((Get-Lr03PriorIds 'local87-r4') -join ',') -ceq ',local87-r2,local87-r3'
$checks.r5=((Get-Lr03PriorIds 'local87-r5') -join ',') -ceq ',local87-r2,local87-r3,local87-r4'
$checks|ConvertTo-Json -Compress
''')
        self.assertTrue(all(checks.values()),checks)

    def test_batch_contract_checked_before_private_access_and_budget_not_reset(self):
        text=SCRIPT.read_text(encoding='utf-8')
        private=text.index("$binding=Read-Lr03Json")
        for guard in ('BATCH_AUTHORIZATION_HASH','BATCH_OUT_OF_SEQUENCE','PRIOR_NETWORK_CARRYOVER',
                      'PRIOR_STORAGE_LIMIT','PRIOR_BATCH_IDENTITY','CONTRACT_AUTHORIZATION_HASH','INIT_PIN_REQUIRED','INIT_HASH',
                      'TRANSFORM_INIT_PIN_REQUIRED','TRANSFORM_INIT_HASH','LINT_INIT_PIN_REQUIRED','LINT_INIT_HASH',
                      'R5_POLICY_PIN_REQUIRED','R5_POLICY_HASH'):
            self.assertLess(text.index(guard),private)
        self.assertIn("$locks['init']=Open-Lr03ReadLock (Join-Path $attemptControl 'local87-release-repository.init.gradle')",text)
        self.assertIn('$PrechargedReceiveBytes -ge $priorReceipt.totalReceivedChargeBytes',text)
        self.assertIn('$priorReceipt.sampledStoragePeakBytes)',text)
        self.assertIn('$marker.authorizationSha256=$authorizationSha',text)
        self.assertIn("$null=Get-Lr03BatchSeconds $batch ([DateTimeOffset]::UtcNow)",text)
        self.assertLess(text.index("$locks['transformInit']=Open-Lr03TransformInit $root $contract $AttemptId"),private)
        self.assertLess(text.index("$locks['lintInit']=Open-Lr03LintInit $root $contract"),private)
        self.assertLess(text.index("$locks['strictPolicy']=Open-Lr03ReadLock"),private)

    def test_r5_transform_uses_attempt_copy_and_lint_pin_rejects_drift(self):
        with tempfile.TemporaryDirectory(prefix='lr03-r5-init-test-') as folder:
            root=Path(folder)
            for relative,data in [('control/local87-transform/local87-transform-repository.init.gradle',b'old transform'),
                                  ('control/local87-r5/local87-transform-repository.init.gradle',b'new transform'),
                                  ('control/local87-lint/local87-lint-repository.init.gradle',b'lint')]:
                p=root/relative;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
            checks=self.run_helpers(r'''
$root=$env:LR03_TEST_DIRECTORY
$transform=Join-Path $root 'control\local87-r5\local87-transform-repository.init.gradle'
$lint=Join-Path $root 'control\local87-lint\local87-lint-repository.init.gradle'
$contract=[pscustomobject]@{transformInitSha256=(Get-FileHash -LiteralPath $transform -Algorithm SHA256).Hash.ToLowerInvariant();lintInitSha256=(Get-FileHash -LiteralPath $lint -Algorithm SHA256).Hash.ToLowerInvariant()}
$stream=Open-Lr03TransformInit $root $contract 'local87-r5';$stream.Dispose()
$checks=[ordered]@{r5Accept=$true}
$reject=$false;try{$stream=Open-Lr03TransformInit $root $contract 'local87-r4';$stream.Dispose()}catch{$reject=$_.Exception.Message -ceq 'TRANSFORM_INIT_HASH'};$checks.globalUnchanged=$reject
$stream=Open-Lr03LintInit $root $contract;$stream.Dispose();$checks.lintAccept=$true
[IO.File]::WriteAllText($lint,'changed')
$reject=$false;try{$stream=Open-Lr03LintInit $root $contract;$stream.Dispose()}catch{$reject=$_.Exception.Message -ceq 'LINT_INIT_HASH'};$checks.lintTamper=$reject
$reject=$false;try{$stream=Open-Lr03LintInit $root ([pscustomobject]@{});$stream.Dispose()}catch{$reject=$_.Exception.Message -ceq 'LINT_INIT_PIN_REQUIRED'};$checks.lintMissing=$reject
$checks|ConvertTo-Json -Compress
''',{'LR03_TEST_DIRECTORY':folder})
        self.assertTrue(all(checks.values()),checks)

    def test_transform_init_pinned_bytes_are_locked_and_tampering_rejected(self):
        with tempfile.TemporaryDirectory(prefix='lr03-transform-test-') as folder:
            path=Path(folder)/'control/local87-transform/local87-transform-repository.init.gradle'
            path.parent.mkdir(parents=True);path.write_bytes(b'public init')
            checks=self.run_helpers(r'''
$root=$env:LR03_TEST_DIRECTORY
$path=Join-Path $root 'control\local87-transform\local87-transform-repository.init.gradle'
$hash=(Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash.ToLowerInvariant()
$contract=[pscustomobject]@{transformInitSha256=$hash}
$stream=Open-Lr03TransformInit $root $contract
$checks=[ordered]@{accept=($stream.CanRead -and !$stream.CanWrite)}
$reject=$false;try{[IO.File]::WriteAllText($path,'changed')}catch{$reject=$true};$checks.locked=$reject
$stream.Dispose()
[IO.File]::WriteAllText($path,'changed')
$reject=$false;try{$bad=Open-Lr03TransformInit $root $contract;$bad.Dispose()}catch{$reject=$_.Exception.Message -ceq 'TRANSFORM_INIT_HASH'};$checks.tamper=$reject
$reject=$false;try{$bad=Open-Lr03TransformInit $root ([pscustomobject]@{});$bad.Dispose()}catch{$reject=$_.Exception.Message -ceq 'TRANSFORM_INIT_PIN_REQUIRED'};$checks.missing=$reject
$checks|ConvertTo-Json -Compress
''',{'LR03_TEST_DIRECTORY':folder})
        self.assertTrue(all(checks.values()),checks)

    def test_retry_requires_previous_failed_stopped_unchanged_attempt(self):
        checks=self.run_helpers(r'''
$sha='0e632c59d775e072936044d5dce247ae74fb8cc2'
$marker=[pscustomobject]@{sourceSha=$sha;maximumAttempts=1}
$good=@{sourceSha=$sha;wrapperAttempts=1;status='WRAPPER_FAILED';exitCode=1;signedAabApprovalConsumed=$true;activeProcessesAfterStop=0;privateInputsUnchanged=$true}
$checks=[ordered]@{}
Assert-Lr03PriorAttempt $marker ([pscustomobject]$good) $sha;$checks.accept=$true
foreach($pair in @(@('wrapperAttempts',2),@('status','RUNNING'),@('exitCode',0),@('signedAabApprovalConsumed',$false),@('activeProcessesAfterStop',1),@('privateInputsUnchanged',$false),@('sourceSha','wrong'))){
 $bad=$good.Clone();$bad[$pair[0]]=$pair[1];$reject=$false
 try{Assert-Lr03PriorAttempt $marker ([pscustomobject]$bad) $sha}catch{$reject=$true};$checks[$pair[0]]=$reject
}
$checks|ConvertTo-Json -Compress
''')
        self.assertTrue(all(checks.values()),checks)

    def test_duplicate_marker_is_refused_without_overwriting_evidence(self):
        with tempfile.TemporaryDirectory(prefix='lr03-marker-test-') as folder:
            checks=self.run_helpers(r'''
$path=Join-Path $env:LR03_TEST_DIRECTORY 'signed-build-attempt.json'
Write-Lr03New $path ([Text.Encoding]::UTF8.GetBytes('original-marker'))
$reject=$false;try{Write-Lr03New $path ([Text.Encoding]::UTF8.GetBytes('replacement'))}catch{$reject=$true}
@{duplicateRejected=$reject;originalPreserved=([IO.File]::ReadAllText($path) -ceq 'original-marker')}|ConvertTo-Json -Compress
''',{'LR03_TEST_DIRECTORY':folder})
        self.assertEqual(checks,{'duplicateRejected':True,'originalPreserved':True})


if __name__ == '__main__':
    unittest.main()
