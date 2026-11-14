"""Parse and exercise pure launcher guards. No Job, private binding or build."""
import json
import os
import re
from pathlib import Path
import shutil
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / 'scripts/launch_recovery03/run_local87_once.ps1'


class Local87LauncherTests(unittest.TestCase):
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
        self.assertIn('1200000,524288,$cts.Token', text)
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


if __name__ == '__main__':
    unittest.main()
