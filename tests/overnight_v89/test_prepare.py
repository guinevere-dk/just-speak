"""Pure contract and tiny synthetic-copy regressions; no real staging/build/keys."""
import datetime, hashlib, json, os, stat, subprocess, tempfile, unittest
from types import SimpleNamespace
from pathlib import Path
from unittest.mock import patch
from scripts.overnight_v89 import prepare as p

REPO=Path(__file__).resolve().parents[2]
NOW=datetime.datetime(2026,11,15,22,30,tzinfo=datetime.timezone.utc)

class PreparationTests(unittest.TestCase):
    def test_exact_direct_approval(self): p.validate_auth(p.encoded(p.auth_record()),NOW)
    def test_wrong_source_rejected(self):
        value=p.auth_record();value['sourceSha']=p.BASE_APP
        with self.assertRaisesRegex(ValueError,'AUTHORIZATION_SCOPE'):p.validate_auth(p.encoded(value),NOW)
    def test_expired_or_future_rejected(self):
        for now in (NOW-datetime.timedelta(days=1),NOW+datetime.timedelta(days=1)):
            with self.assertRaisesRegex(ValueError,'AUTHORIZATION_TIME'):p.validate_auth(p.encoded(p.auth_record()),now)
    def test_no_new_attempt_or_receive_cap_or_upload_grant(self):
        for name,value in [('maximumAttempts',1),('maximumReceivedBytes',1),('playUpload',True),('deviceInstall',True),('productionChange',True)]:
            a=p.auth_record();a[name]=value
            with self.assertRaisesRegex(ValueError,'AUTHORIZATION_SCOPE'):p.validate_auth(p.encoded(a),NOW)
    def test_unsafe_paths(self):
        for path in ('../x','a/../b','/x','C:/x','a\\b','a//b','a/./b','a\x00b'):
            with self.assertRaisesRegex(ValueError,'RELATIVE_PATH'):p.relative(path)
    def test_new_copy_is_not_source_and_preserves_bytes(self):
        base=REPO/'artifacts/overnight-v89-synthetic';base.mkdir(parents=True,exist_ok=True)
        folder=Path(tempfile.mkdtemp(prefix='copy-',dir=base));src=folder/'public.jar';src.write_bytes(b'public-synthetic')
        root=folder/'new';root.mkdir();stage=p.Stager(root)
        stage.copy(src,'control/public.jar',p.sha(src.read_bytes()),src.stat().st_size)
        self.assertEqual(src.read_bytes(),(root/'control/public.jar').read_bytes())
        self.assertNotEqual(src.stat().st_ino,(root/'control/public.jar').stat().st_ino)
        before=stage.total;stage.copy(src,'control/public.jar',p.sha(src.read_bytes()))
        self.assertEqual(before,stage.total)
        with self.assertRaisesRegex(ValueError,'DUPLICATE_MISMATCH'):stage.put('control/public.jar',b'changed','SYNTHETIC')
        with self.assertRaisesRegex(ValueError,'INPUT_HASH'):p.read(src,'0'*64)
    def test_disk_floor_blocks_before_file_creation(self):
        base=REPO/'artifacts/overnight-v89-synthetic';base.mkdir(parents=True,exist_ok=True)
        root=Path(tempfile.mkdtemp(prefix='space-',dir=base));stage=p.Stager(root)
        with patch.object(p.shutil,'disk_usage',return_value=type('Disk',(),{'free':p.MIN_FREE})()):
            with self.assertRaisesRegex(ValueError,'PREPARE_FREE_SPACE'):stage.put('control/data',b'x','SYNTHETIC')
        self.assertFalse((root/'control/data').exists())
    def test_preflight_stager_reads_and_hashes_without_creating_root(self):
        base=REPO/'artifacts/overnight-v89-synthetic';base.mkdir(parents=True,exist_ok=True)
        folder=Path(tempfile.mkdtemp(prefix='dry-',dir=base));src=folder/'public.jar';src.write_bytes(b'synthetic-public')
        root=folder/'absent';stage=p.Stager(root,dry=True);stage.copy(src,'control/public.jar',p.sha(src.read_bytes()))
        self.assertFalse(root.exists());self.assertEqual(stage.total,len(b'synthetic-public'))
    def test_hardlink_metadata_rejected(self):
        with patch.object(Path,'lstat',return_value=SimpleNamespace(st_mode=stat.S_IFREG,st_nlink=2,st_file_attributes=0)):
            with self.assertRaisesRegex(ValueError,'PLAIN_INPUT_REQUIRED'):p.plain(Path('synthetic'))
    def test_v89_exact_public_git_sources_and_legal_policy_preserved(self):
        result=p.source_inputs(REPO)
        self.assertEqual(len(result),390)
        self.assertEqual(p.sha(result['package-lock.json'][0]),p.LOCK)
        self.assertEqual(json.loads(result['app.json'][0])['expo']['android']['versionCode'],89)
    def test_generated_wrapper_binding_and_postcheck(self):
        original=p.git(REPO,'show',p.APP+':scripts/buildAndroidPlayBundle.ps1')
        result=p.build_wrapper(original)
        self.assertIn(p.APP.encode(),result);self.assertNotIn(p.BASE_APP.encode(),result)
        self.assertIn(b'C:/b/v89-0981bf78',result);self.assertNotIn(b'C:/b/r03-w87-f8200aa',result)
        self.assertIn(b'signed-v89-r1',result);self.assertIn(b'$jarVerifyExit = $LASTEXITCODE',result)
        self.assertIn(b"$ErrorActionPreference = 'Continue'",result)
        self.assertIn(b"if ($certificateExit -ne 0)",result)
        self.assertIn(b'--offline',result)
        self.assertEqual(result.count(b"'-I'"),5)
        self.assertEqual(result.count(b" '-J-Duser.language=en' '-J-Duser.country=US' "),2)
        self.assertNotIn(b' -J-Duser.language=en -J-Duser.country=US ',result)
    def test_frozen_wrapper_change_rejected(self):
        with self.assertRaisesRegex(ValueError,'ORIGINAL_WRAPPER'):p.build_wrapper(b'not-the-approved-wrapper')
    def test_launcher_security_order_and_guards(self):
        code=(REPO/'scripts/overnight_v89/launch.ps1').read_text()
        self.assertLess(code.index('Assert-V89InputSet $root'),code.index("$locks['binding']="))
        self.assertLess(code.index('signed-build-attempt.json\') ($utf8'),code.index('JobProcessRunner]::Start'))
        for fragment in ('SUCCESS_ARTIFACT_REVIEW_REQUIRED','ATTEMPT_ALREADY_CONSUMED',"'-InternalVersionCode','89'",'8GB+128MB','10GB-640MB','524288','DESCENDANTS_REMAIN','PRIVATE_INPUT_CHANGED','JOB_STOP_UNCONFIRMED','V89_UNDECLARED_FILE'):
            self.assertIn(fragment,code)
        self.assertNotIn('Remove-Item',code);self.assertNotIn('Start-Process',code)
    def test_ps5_syntax_and_synthetic_contract_rejection(self):
        # Parse both scripts without running build bodies. Then run only exported
        # pure guards in a tiny fixture with the unchanged public helper files.
        base=REPO/'artifacts/overnight-v89-synthetic';base.mkdir(parents=True,exist_ok=True)
        root=Path(tempfile.mkdtemp(prefix='ps-',dir=base));(root/'helpers').mkdir()
        launcher=(REPO/'scripts/overnight_v89/launch.ps1').read_bytes();(root/'launch.ps1').write_bytes(launcher)
        for name,pin in p.HELPERS.items():(root/'helpers'/name).write_bytes(p.read(REPO/'scripts/launch_recovery03'/name,pin))
        original=p.git(REPO,'show',p.APP+':scripts/buildAndroidPlayBundle.ps1');(root/'wrapper.ps1').write_bytes(p.build_wrapper(original))
        fixture=r'''
$ErrorActionPreference='Stop'
$d=Split-Path -Parent $PSCommandPath
foreach($name in @('launch.ps1','wrapper.ps1')){$t=$null;$e=$null;[void][Management.Automation.Language.Parser]::ParseFile((Join-Path $d $name),[ref]$t,[ref]$e);if($e.Count){throw 'PARSE_FAILED'}}
. (Join-Path $d 'launch.ps1') -ContractSha256 ('a'*64) -AuthorizationSha256 ('b'*64) -PrivateBindingPath 'unused-synthetic' -Java21Home $d -Java17Home $d -NodeExecutable $d -PowerShellExecutable $d -AndroidSdk $d -FunctionsOnly
if($ContractSha256 -cne ('a'*64) -or $AuthorizationSha256 -cne ('b'*64) -or $PrivateBindingPath -cne 'unused-synthetic'){throw 'DOT_SOURCE_ARGUMENT_CLOBBER'}
Assert-V89Relative 'source/node_modules/@scope/pkg/package.json'
Assert-V89Relative 'source/node_modules/expo/node_modules/@expo/cli/static/template/[...rsc]+api.ts'
$bad=0;foreach($path in @('source/../secret','source/a\b','source/a//b','control/x:stream')){try{Assert-V89Relative $path}catch{$bad++}}
if($bad -ne 4){throw 'NEGATIVE_PATH_FAILED'}
$inputRoot=Join-Path $d 'inputs';[void][IO.Directory]::CreateDirectory($inputRoot);[void][IO.Directory]::CreateDirectory((Join-Path $inputRoot 'source'));[void][IO.Directory]::CreateDirectory((Join-Path $inputRoot 'control'))
[IO.File]::WriteAllText((Join-Path $inputRoot 'source/a.txt'),'public')
foreach($name in @('input-manifest.json','launch-contract.json','preparation.json')){[IO.File]::WriteAllText((Join-Path $inputRoot ('control/'+$name)),'{}')}
$row=@{relativePath='source/a.txt';bytes=6;sha256=(Get-FileHash -LiteralPath (Join-Path $inputRoot 'source/a.txt')).Hash.ToLowerInvariant()}
Assert-V89InputSet $inputRoot @($row) ('c'*64)
[IO.File]::WriteAllText((Join-Path $inputRoot 'source/extra.txt'),'undeclared')
$blocked=$false;try{Assert-V89InputSet $inputRoot @($row) ('c'*64)}catch{$blocked=$_.Exception.Message -eq 'V89_UNDECLARED_FILE'}
if(!$blocked){throw 'UNDECLARED_FILE_ACCEPTED'}
$env:OPENAI_API_KEY='synthetic-never-propagate';$env:NODE_OPTIONS='synthetic-never-propagate';$env:GRADLE_OPTS='synthetic-never-propagate'
$clean=New-V89ChildEnvironment $inputRoot $d (Join-Path $d 'node.exe') $d
foreach($key in @('OPENAI_API_KEY','NODE_OPTIONS','GRADLE_OPTS','PSModulePath')){if($clean.ContainsKey($key)){throw 'CHILD_ENV_LEAK'}}
if($clean.Count -ne 24 -or $clean['EXPO_OFFLINE'] -cne '1' -or $clean['JAVA_HOME'] -cne $d){throw 'CHILD_ENV_SHAPE'}
$start=[Diagnostics.ProcessStartInfo]::new();$start.FileName=Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe';$start.Arguments='-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command "if($env:OPENAI_API_KEY -or $env:NODE_OPTIONS){exit 9}; if(!(Get-Command Get-FileHash)){exit 8}; Write-Output CHILD_ENV_PASS"';$start.UseShellExecute=$false;$start.RedirectStandardOutput=$true;$start.RedirectStandardError=$true;$start.CreateNoWindow=$true;$start.EnvironmentVariables.Clear()
foreach($entry in $clean.GetEnumerator()){$start.EnvironmentVariables[$entry.Key]=$entry.Value}
$child=[Diagnostics.Process]::Start($start);$out=$child.StandardOutput.ReadToEnd();$err=$child.StandardError.ReadToEnd();if(!$child.WaitForExit(10000)){$child.Kill();throw 'SYNTHETIC_CHILD_TIMEOUT'}
if($child.ExitCode -ne 0 -or $out -notmatch 'CHILD_ENV_PASS'){throw 'CLEAN_PS5_CHILD_FAILED'};$child.Dispose()
$text=[IO.File]::ReadAllText((Join-Path $d 'launch.ps1'));$from=$text.IndexOf('    if($canWriteReceipt -and $null -ne $drive)');$to=$text.IndexOf('    foreach($stream in $locks.Values)', $from)
$canWriteReceipt=$true;$drive=$null;$receipt=[ordered]@{wrapperAttempts=0;status='BLOCKED'};$failureCode='V89_INPUT_CHANGED'
& ([ScriptBlock]::Create($text.Substring($from,$to-$from)))
if($receipt.finalResourceCheck -cne 'NOT_STARTED_BEFORE_PREFLIGHT_REJECTION' -or $failureCode -cne 'V89_INPUT_CHANGED'){throw 'NULL_DRIVE_PREFLIGHT_FINALIZE'}
Write-Output 'SYNTHETIC_PS5_GUARDS_PASS'
'''
        (root/'fixture.ps1').write_text(fixture)
        shells=['powershell']
        if Path('C:/Program Files/PowerShell/7/pwsh.exe').is_file():shells.append('C:/Program Files/PowerShell/7/pwsh.exe')
        for shell in shells:
            # Each run has its own fixture path; no prior tiny evidence is removed.
            if shell!=shells[0]:
                fixture=fixture.replace("'inputs'","'inputs-ps7'");(root/'fixture-ps7.ps1').write_text(fixture)
            entry=root/('fixture.ps1' if shell==shells[0] else 'fixture-ps7.ps1')
            result=subprocess.run([shell,'-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',str(entry)],capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            self.assertIn('SYNTHETIC_PS5_GUARDS_PASS',result.stdout)

if __name__=='__main__':unittest.main()
