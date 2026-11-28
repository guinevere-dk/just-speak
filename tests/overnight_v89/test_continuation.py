"""Small owned fixtures only; no staged root, signing inputs or build invocation."""
import datetime, hashlib, json, os, shutil, subprocess, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from scripts.overnight_v89 import prepare as p
from scripts.overnight_v89 import prepare_continuation as c

REPO=Path(__file__).resolve().parents[2]
NOW=datetime.datetime(2026,11,15,22,30,tzinfo=datetime.timezone.utc)


class ContinuationTests(unittest.TestCase):
    def setUp(self):
        base=REPO/'artifacts/overnight-v89-synthetic';base.mkdir(parents=True,exist_ok=True)
        self.root=Path(tempfile.mkdtemp(prefix='continuation-',dir=base))
        self.patches=[patch.object(p,'ROOT',self.root),patch.object(c,'EXPECTED_BASE_INPUT_FILES',3)]
        for item in self.patches:item.start()
        self.addCleanup(lambda:[item.stop() for item in reversed(self.patches)])
        self.raw={'control/run-v89.ps1':b'synthetic old launcher','source/scripts/buildAndroidPlayBundle-v89-r1.ps1':b'synthetic never-run wrapper',
            'control/authorization.json':p.encoded(p.auth_record())}
        for rel,raw in self.raw.items():self.put(rel,raw)
        rows=[c.record(rel,raw,'SYNTHETIC_PUBLIC') for rel,raw in self.raw.items()]
        manifest=p.encoded(rows);self.put(c.OLD_METADATA[0],manifest)
        self.contract={'task':p.TASK,'appSha':p.APP,'candidateRoot':str(self.root).replace('/','\\'),'attemptId':'v89-r1',
            'versionCode':89,'versionName':'1.1.10','jobSha256':p.JOB,'strictPolicySha256':p.POLICY,'publicOnly':True,
            'protectedInputsTransferred':0,'downloadCalls':0,'gradleCalls':0,'authorizationSha256':p.sha(self.raw['control/authorization.json']),
            'inputManifestSha256':p.sha(manifest),'inputFiles':3,'inputBytes':sum(r['bytes'] for r in rows),
            'launcherSha256':p.sha(self.raw['control/run-v89.ps1']),'wrapperSha256':p.sha(self.raw['source/scripts/buildAndroidPlayBundle-v89-r1.ps1'])}
        self.contract_raw=p.encoded(self.contract);self.put(c.OLD_METADATA[1],self.contract_raw)
        self.receipt={'task':p.TASK,'sourceSha':p.APP,'attemptId':'v89-r1','contractSha256':p.sha(self.contract_raw),
            'authorizationSha256':self.contract['authorizationSha256'],'status':'BLOCKED','failureCode':'V89_INPUT_COUNT',
            'wrapperAttempts':0,'privateInputsUnchanged':None,'signedAabApprovalConsumed':False,'gradleInvocationCount':None}
        self.receipt_raw=p.encoded(self.receipt);self.put(c.OLD_RECEIPT,self.receipt_raw)
        prep={'status':'V89_PUBLIC_INPUTS_PREPARED','sourceSha':p.APP,'contractSha256':p.sha(self.contract_raw),
            'authorizationSha256':self.contract['authorizationSha256'],'privateInputsRead':0,'downloads':0,'gradleCalls':0}
        self.put(c.OLD_METADATA[2],p.encoded(prep))
        self.before={rel:p.sha((self.root/rel).read_bytes()) for rel in c.file_set(self.root)}

    def put(self,rel,raw):
        path=self.root/rel;path.parent.mkdir(parents=True,exist_ok=True);path.write_bytes(raw)

    def run_prepare(self,preflight=False):
        return c.prepare_continuation(REPO,p.sha(self.contract_raw),p.sha(self.receipt_raw),preflight,NOW)

    def test_preflight_creates_nothing_and_predicts_exact_contract(self):
        preflight=self.run_prepare(True);self.assertEqual(c.file_set(self.root),set(self.before))
        result=self.run_prepare();self.assertEqual(preflight['contractSha256'],result['contractSha256'])
        self.assertEqual(result['existingPublicFilesRecopied'],0);self.assertEqual(result['newControlFiles'],4)
        self.assertEqual(result['wrapperAttemptNamespace'],'v89-r1');self.assertEqual(result['previousWrapperAttempts'],0)
        self.assertEqual(result['privateInputsRead'],0);self.assertEqual(result['gradleCalls'],0)
        for rel,digest in self.before.items():self.assertEqual(p.sha((self.root/rel).read_bytes()),digest)
        rows=json.loads((self.root/c.PREFIX/'input-manifest.json').read_bytes())
        self.assertEqual({r['relativePath'] for r in rows},set(self.before)|{c.PREFIX+'/run-v89.ps1'})
        for row in rows:self.assertEqual(p.sha((self.root/row['relativePath']).read_bytes()),row['sha256'])
        self.assertEqual(c.file_set(self.root),set(self.before)|{c.PREFIX+'/'+n for n in ('run-v89.ps1','input-manifest.json','launch-contract.json','preparation.json')})
        with self.assertRaisesRegex(ValueError,'NEW_ATTEMPT_REQUIRED'):self.run_prepare()

    def test_changed_original_rejected_before_new_attempt(self):
        self.put('control/run-v89.ps1',b'changed')
        with self.assertRaisesRegex(ValueError,'INPUT_HASH'):self.run_prepare()
        self.assertFalse((self.root/c.PREFIX).exists())

    def test_unknown_file_rejected_without_reading_its_body(self):
        self.put('source/unknown-private-file',b'never-read')
        original=p.read
        def bounded(path,*args):
            self.assertNotEqual(Path(path).name,'unknown-private-file')
            return original(path,*args)
        with patch.object(p,'read',side_effect=bounded):
            with self.assertRaisesRegex(ValueError,'UNDECLARED_OR_MISSING_FILE'):self.run_prepare()
        self.assertFalse((self.root/c.PREFIX).exists())

    def test_used_wrapper_private_read_or_different_failure_is_not_replayable(self):
        for key,value in [('wrapperAttempts',1),('privateInputsUnchanged',True),('signedAabApprovalConsumed',True),
            ('gradleInvocationCount',1),('failureCode','WRAPPER_NONZERO')]:
            bad={**self.receipt,key:value};self.receipt_raw=p.encoded(bad);self.put(c.OLD_RECEIPT,self.receipt_raw)
            with self.assertRaisesRegex(ValueError,'PREVIOUS_WRAPPER_NOT_UNUSED'):self.run_prepare()
            self.assertFalse((self.root/c.PREFIX).exists())

    def test_partial_new_control_failure_is_preserved_not_replayed(self):
        original=p.Stager.put
        def fail(stage,rel,*args):
            if rel.endswith('/input-manifest.json'):raise OSError('SYNTHETIC_DISK_FAILURE')
            return original(stage,rel,*args)
        with patch.object(p.Stager,'put',fail):
            with self.assertRaisesRegex(OSError,'SYNTHETIC_DISK_FAILURE'):self.run_prepare()
        self.assertTrue((self.root/c.PREFIX/'run-v89.ps1').is_file())
        with self.assertRaisesRegex(ValueError,'NEW_ATTEMPT_REQUIRED'):self.run_prepare()
        for rel,digest in self.before.items():self.assertEqual(p.sha((self.root/rel).read_bytes()),digest)

    def test_pinned_receipt_hash_and_expired_authorization_reject(self):
        self.put(c.OLD_RECEIPT,self.receipt_raw+b' ')
        with self.assertRaisesRegex(ValueError,'INPUT_HASH'):self.run_prepare()
        self.put(c.OLD_RECEIPT,self.receipt_raw)
        with self.assertRaisesRegex(ValueError,'AUTHORIZATION_TIME'):
            c.prepare_continuation(REPO,p.sha(self.contract_raw),p.sha(self.receipt_raw),True,NOW+datetime.timedelta(days=1))

    def test_hardlinked_original_is_rejected_before_control_creation(self):
        os.link(self.root/'control/run-v89.ps1',self.root/'hardlinked-original')
        with self.assertRaisesRegex(ValueError,'PLAIN_INPUT_REQUIRED'):self.run_prepare()
        self.assertFalse((self.root/c.PREFIX).exists())

    def test_r2_functions_import_only_pinned_parent_helpers_in_both_shells(self):
        fixture=self.root/'pure-launcher-fixture';helpers=fixture/'helpers';helpers.mkdir(parents=True)
        attempt=fixture/'v89-r2';attempt.mkdir()
        (attempt/'run-v89.ps1').write_bytes((REPO/'scripts/overnight_v89/launch.ps1').read_bytes())
        for name,pin in p.HELPERS.items():(helpers/name).write_bytes(p.read(REPO/'scripts/launch_recovery03'/name,pin))
        script=r'''$ErrorActionPreference='Stop'
$d=$PSScriptRoot
. (Join-Path $d 'v89-r2/run-v89.ps1') -ContractSha256 ('a'*64) -AuthorizationSha256 ('b'*64) -PrivateBindingPath 'synthetic-never-read' -Java21Home $d -Java17Home $d -NodeExecutable $d -PowerShellExecutable $d -AndroidSdk $d -FunctionsOnly
if(!$isV89R2 -or $helperControl -cne $d -or $PrivateBindingPath -cne 'synthetic-never-read'){throw 'R2_FUNCTIONS_BINDING'}
Assert-V89Relative 'control/v89-r2/input-manifest.json'
Write-Output 'R2_PURE_FUNCTIONS_PASS'
'''
        (fixture/'probe.ps1').write_text(script)
        for shell in (shutil.which('powershell.exe'),shutil.which('pwsh.exe')):
            self.assertTrue(shell)
            result=subprocess.run([shell,'-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',str(fixture/'probe.ps1')],capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr);self.assertIn('R2_PURE_FUNCTIONS_PASS',result.stdout)

    def test_both_powershell_versions_normalize_actual_31751_row_array(self):
        code=(REPO/'scripts/overnight_v89/launch.ps1').read_text()
        lines=code.splitlines();parse='\n'.join(line.strip() for line in lines if line.strip().startswith(('$parsedRows=','$rows=@($parsedRows)')))
        self.assertEqual(len(parse.splitlines()),2)
        fixture=self.root/'parser-only';fixture.mkdir()
        rows=[{'relativePath':'source/public-'+str(i),'bytes':0,'sha256':'a'*64} for i in range(31751)]
        (fixture/'input.json').write_text(json.dumps(rows))
        script=r'''$ErrorActionPreference='Stop'
Set-StrictMode -Version Latest
$env:PSModulePath=Join-Path $PSHOME 'Modules'
$inventoryPath=Join-Path $PSScriptRoot 'input.json'
$legacy=@([IO.File]::ReadAllText($inventoryPath)|ConvertFrom-Json)
__PARSE__
if($rows.Count -ne 31751 -or $rows[0].relativePath -cne 'source/public-0' -or $rows[31750].relativePath -cne 'source/public-31750'){throw 'ARRAY_NORMALIZATION_FAILED'}
if($PSVersionTable.PSVersion.Major -eq 5 -and $legacy.Count -ne 1){throw 'PS5_REPRODUCTION_CHANGED'}
foreach($json in @('[]','[{}]','[[{}]]','{}')){
 $parsedRows=ConvertFrom-Json -InputObject $json;$rows=@($parsedRows)
 if($rows.Count -eq 31751){throw 'WRONG_COUNT_ACCEPTED'}
}
[pscustomobject]@{version=$PSVersionTable.PSVersion.ToString();legacyCount=$legacy.Count;normalizedCount=31751;buildCalls=0;privateReads=0}|ConvertTo-Json -Compress
'''.replace('__PARSE__',parse)
        (fixture/'probe.ps1').write_text(script)
        shells=[shutil.which('powershell.exe'),shutil.which('pwsh.exe')]
        self.assertTrue(all(shells),'PS5_AND_PS7_REQUIRED_FOR_THIS_WINDOWS_REGRESSION')
        versions=[]
        for shell in shells:
            result=subprocess.run([shell,'-NoLogo','-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',str(fixture/'probe.ps1')],capture_output=True,text=True,timeout=30)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            observation=json.loads(result.stdout);versions.append(observation['version'].split('.')[0])
            self.assertEqual(observation['normalizedCount'],31751);self.assertEqual(observation['privateReads'],0)
        self.assertEqual(versions,['5','7'])


if __name__=='__main__':unittest.main()
