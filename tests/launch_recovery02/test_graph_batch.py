"""Synthetic cumulative graph approval tests. No Gradle or C:\\b writes."""
import base64
import copy
import json
import os
from pathlib import Path, PureWindowsPath
import subprocess
import unittest
from unittest.mock import patch

import test_graph_launch as original
from scripts.launch_recovery02 import graph_launch as launch


class BatchInputs(original.FakeInputs):
    def tree(self, root):
        key = launch._key(root)
        return ({p for p in self.files if launch._under(p, root)},
                {p for p in self.directories if p == key or launch._under(p, root)})


def fixture(attempt=1, elapsed=42191):
    old, oldfs = original.fixture()
    batchroot = 'C:\\b\\synthetic-batch'
    root = launch._join(batchroot, 'a' + str(attempt))
    oldroot = old['root']
    def remap(path):
        relative = str(PureWindowsPath(path).relative_to(PureWindowsPath(oldroot)))
        return launch._join(batchroot if relative.lower().startswith('tools\\') else root, relative)
    manifest = copy.deepcopy(old)
    manifest.update(approvalId=launch.BATCH_APPROVAL_ID, root=root, priorHostRxBytes=0)
    for key in ('javaHome', 'nodeExe', 'gradleHome', 'androidSdk'):
        manifest[key] = remap(old[key])
    manifest['jdkHomes'] = [remap(p) for p in old['jdkHomes']]
    manifest['inputFiles'] = [{**r, 'path': remap(r['path'])} for r in old['inputFiles']]
    files = {launch._key(remap(p)): data for p, data in oldfs.files.items()}
    hashes = {launch._key(remap(p)): value for p, value in oldfs.fingerprints.items()}
    dirs = {launch._key(batchroot), launch._key(root), launch._key(launch._join(batchroot, 'tools'))}
    dirs.update(launch._key(launch._join(root, name)) for name in launch.MUTABLE_DIRS)
    approval = dict(schemaVersion=1, approvalId=launch.BATCH_APPROVAL_ID,
                    appSha=launch.APP_SHA, runnerSha=launch.RUNNER_SHA, root=batchroot,
                    networkBaseline=manifest['networkBaseline'], maximumInvocations=3,
                    cumulativeTimeoutMs=3600000, perInvocationTimeoutMs=1800000,
                    hostRxLimitBytes=8*launch.GIB, rootLimitBytes=10*launch.GIB,
                    minFreeBytes=8*launch.GIB)
    approvalraw = json.dumps(approval).encode()
    approvalhash = original.digest(approvalraw)
    files[launch._key(launch._join(batchroot, 'batch-approval.json'))] = approvalraw
    prior = []
    for n in range(1, attempt):
        oldroot = launch._join(batchroot, 'a' + str(n))
        dirs.add(launch._key(oldroot))
        marker = dict(approvalId=launch.BATCH_APPROVAL_ID, batchAttempt=n,
                      batchApprovalSha256=approvalhash, planSha256='f'*64)
        receipt = dict(marker, gradleLaunchRequests=1, activeDescendantsAfterStop=0,
                       rootProcessExited=True, abort=None, failure=None, exitCode=1,
                       elapsedMs=elapsed, preparationElapsedMs=0, chargedHostReceiveBytes=1000*n,
                       finalNetworkCounters={k:v+500*n for k,v in manifest['networkBaseline'].items()})
        row = {'attempt': n}
        for suffix, obj, hashkey in [('control/graph-invocation.json', marker, 'markerSha256'),
                                      ('output/graph-launch-receipt.json', receipt, 'receiptSha256')]:
            raw = json.dumps(obj).encode()
            files[launch._key(launch._join(oldroot, suffix))] = raw
            row[hashkey] = original.digest(raw)
        prior.append(row)
    debitraw=json.dumps({'approvalSha256':approvalhash,'preparationElapsedMs':0}).encode()
    files[launch._key(launch._join(batchroot,f'batch-preparation-a{attempt}.json'))]=debitraw
    manifest['batch'] = dict(root=batchroot, attempt=attempt, approvalSha256=approvalhash, priorAttempts=prior, preparationDebitSha256=original.digest(debitraw))
    return manifest, BatchInputs(files, hashes, dirs)


def replace_receipt(manifest, fs, values, n=1):
    path = launch._key(launch._join(manifest['batch']['root'], f'a{n}/output/graph-launch-receipt.json'))
    receipt = json.loads(fs.files[path])
    receipt.update(values)
    fs.files[path] = json.dumps(receipt).encode()
    manifest['batch']['priorAttempts'][n-1]['receiptSha256'] = original.digest(fs.files[path])


class BatchPlanTests(unittest.TestCase):
    def prepare(self, manifest=None, fs=None):
        if manifest is None:
            manifest, fs = fixture()
        raw = json.dumps(manifest).encode()
        with patch.object(launch, 'patch_guard', side_effect=lambda name,data:
                          b'PATCHED_CANARY' if name == launch.CANARY_PATH else b'PATCHED_TRANSFER'), \
             patch('subprocess.Popen', side_effect=AssertionError('NO_PROCESS')):
            return launch.prepare_graph_plan(raw, expected_manifest_sha256=original.digest(raw),
                                             approved_root=manifest['root'], inputs=fs)

    def test_first_attempt_shared_public_tools_fresh_mutable_paths(self):
        plan = self.prepare()
        self.assertEqual(plan['batch']['attempt'], 1)
        self.assertEqual(plan['batch']['priorElapsedMs'], 0)
        self.assertEqual(plan['timeoutMs'], 1800000)
        self.assertEqual(plan['maximumInvocations'], 1)
        self.assertEqual(plan['priorHostRxBytes'], 0)
        self.assertEqual(plan['batch']['stopReserveBytes'], 128*1024**2)
        self.assertIn('synthetic-batch\\tools\\jdk21', plan['javaExe'])
        self.assertIn('synthetic-batch\\a1\\gradle-home', plan['environment']['GRADLE_USER_HOME'])
        self.assertFalse(plan['AAB_READY'])

    def test_unstarted_first_attempt_control_revision_preserves_old_files(self):
        m,fs=fixture();m['controlRevision']=2
        for suffix,data in [('control/run-graph-r2.ps1',b'NEW_REVIEWED_RUNNER'),('control/graph-plan.json',b'OLD_PLAN_PRESERVED')]:
            path=launch._join(m['root'],suffix);key=launch._key(path)
            fs.files[key]=data;fs.fingerprints[key]=original.digest(data)
            m['inputFiles'].append({'path':path,'sha256':original.digest(data),'bytes':len(data)})
        plan=self.prepare(m,fs)
        self.assertEqual(plan['controlRevision'],2)
        self.assertEqual(plan['launcherSha256'],original.digest(b'NEW_REVIEWED_RUNNER'))
        self.assertIn(launch._key(launch._join(m['root'],'control/run-graph.ps1')),fs.files)
        fs.ambient.add(launch._key(launch._join(m['root'],'control/graph-invocation.json')))
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_REVISION_AFTER_START'):
            self.prepare(m,fs)

    def test_control_revision_cannot_skip_marker_or_switch_other_attempt(self):
        for attempt,revision in ((1,3),(2,2)):
            m,fs=fixture(attempt);m['controlRevision']=revision
            with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_CONTROL_REVISION'):
                self.prepare(m,fs)
        m,fs=fixture();m['controlRevision']=2
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_REQUIRED_INPUT_MISSING'):
            self.prepare(m,fs)

    def test_preparation_debit_required_nonnegative_and_within_remaining_budget(self):
        m,fs=fixture();del m['batch']['preparationDebitSha256']
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_SCHEMA'):
            self.prepare(m,fs)
        for value,code in ((-1,'GRAPH_PREPARATION_DEBIT_INVALID'),(3540000,'GRAPH_BATCH_TIME_EXHAUSTED')):
            m,fs=fixture();path=launch._key(launch._join(m['batch']['root'],'batch-preparation-a1.json'))
            obj=json.loads(fs.files[path]);obj['preparationElapsedMs']=value;fs.files[path]=json.dumps(obj).encode()
            m['batch']['preparationDebitSha256']=original.digest(fs.files[path])
            with self.subTest(value=value),self.assertRaisesRegex(launch.GraphLaunchError,code):
                self.prepare(m,fs)

    def test_preparation_debit_and_prior_supervision_reduce_one_shared_hour(self):
        m,fs=fixture(2);path=launch._key(launch._join(m['batch']['root'],'batch-preparation-a2.json'))
        obj=json.loads(fs.files[path]);obj['preparationElapsedMs']=2031929;fs.files[path]=json.dumps(obj).encode()
        m['batch']['preparationDebitSha256']=original.digest(fs.files[path])
        plan=self.prepare(m,fs)
        self.assertEqual(plan['batch']['priorElapsedMs'],2031929+42191)
        self.assertEqual(plan['timeoutMs'],3600000-2031929-42191)

    def test_preparation_debit_cannot_rollback_between_attempts(self):
        m,fs=fixture(2);replace_receipt(m,fs,{'preparationElapsedMs':1000})
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_PREPARATION_DEBIT_ROLLBACK'):
            self.prepare(m,fs)

    def test_lifetime_network_counter_above_old_limit_is_not_fresh_batch_charge(self):
        m, fs = fixture()
        m['networkBaseline'] = {k: 20*launch.GIB for k in original.TEST_PHYSICAL_IDS}
        p = launch._key(launch._join(m['batch']['root'], 'batch-approval.json'))
        a = json.loads(fs.files[p]); a['networkBaseline'] = m['networkBaseline']
        fs.files[p] = json.dumps(a).encode()
        m['batch']['approvalSha256'] = original.digest(fs.files[p])
        dp=launch._key(launch._join(m['batch']['root'],'batch-preparation-a1.json'))
        dobj=json.loads(fs.files[dp]);dobj['approvalSha256']=m['batch']['approvalSha256'];fs.files[dp]=json.dumps(dobj).encode();m['batch']['preparationDebitSha256']=original.digest(fs.files[dp])
        self.assertEqual(self.prepare(m, fs)['priorHostRxBytes'], 0)

    def test_second_and_third_attempt_accumulate_completed_receipts(self):
        for n in (2,3):
            m, fs = fixture(n)
            p = self.prepare(m, fs)
            self.assertEqual(p['batch']['priorElapsedMs'], (n-1)*42191)

    def test_third_attempt_remaining_time_clamps_to_cumulative_cap(self):
        m, fs = fixture(3, 1500000)
        p = self.prepare(m, fs)
        self.assertEqual(p['timeoutMs'], 600000)

    def test_time_exhaustion_and_missing_sequence_are_rejected(self):
        m, fs = fixture(3, 1800000)
        with self.assertRaisesRegex(launch.GraphLaunchError, 'GRAPH_BATCH_TIME_EXHAUSTED'):
            self.prepare(m, fs)
        m, fs = fixture(2); m['batch']['priorAttempts'] = []
        with self.assertRaisesRegex(launch.GraphLaunchError, 'GRAPH_BATCH_SEQUENCE'):
            self.prepare(m, fs)

    def test_fourth_invocation_and_root_alias_rejected(self):
        for change in ({'attempt':4}, {'root':'C:\\b\\other'}):
            m, fs = fixture(); m['batch'].update(change)
            with self.assertRaisesRegex(launch.GraphLaunchError, 'GRAPH_BATCH_ROOT_OR_ATTEMPT'):
                self.prepare(m, fs)

    def test_approval_cannot_change_budget_baseline_or_identity(self):
        for key,value in [('maximumInvocations',4),('cumulativeTimeoutMs',7200000),
                          ('rootLimitBytes',11*launch.GIB),('networkBaseline',{}),
                          ('appSha','0'*40),('schemaVersion',True)]:
            m, fs = fixture()
            path=launch._key(launch._join(m['batch']['root'],'batch-approval.json'))
            obj=json.loads(fs.files[path]); obj[key]=value; fs.files[path]=json.dumps(obj).encode()
            m['batch']['approvalSha256']=original.digest(fs.files[path])
            with self.subTest(key=key), self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_APPROVAL_CONTRACT'):
                self.prepare(m,fs)

    def test_approval_or_receipt_digest_drift_rejected(self):
        for n in (1,2):
            m,fs=fixture(n)
            if n==1: m['batch']['approvalSha256']='0'*64
            else: m['batch']['priorAttempts'][0]['receiptSha256']='0'*64
            with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_PIN'):
                self.prepare(m,fs)

    def test_prior_descendants_unknown_failure_abort_and_bad_binding_reject_retry(self):
        for key,value in [('activeDescendantsAfterStop',1),('rootProcessExited',False),
                          ('abort','GRAPH_TIME_LIMIT'),('failure','UNKNOWN'),('exitCode',None),
                          ('batchAttempt',2),('planSha256','0'*64),('elapsedMs',-1)]:
            m,fs=fixture(2); replace_receipt(m,fs,{key:value})
            with self.subTest(key=key),self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_PRIOR_UNSAFE'):
                self.prepare(m,fs)

    def test_prior_per_adapter_reset_is_rejected_even_with_larger_aggregate(self):
        m, fs = fixture(3)
        keys=sorted(m['networkBaseline'])
        counters={keys[0]:599,keys[1]:5000}
        charge=sum(counters[k]-m['networkBaseline'][k] for k in keys)
        replace_receipt(m,fs,{'finalNetworkCounters':counters,'chargedHostReceiveBytes':charge},n=2)
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_NETWORK_HISTORY'):
            self.prepare(m,fs)

    def test_prior_counter_charge_mismatch_and_missing_vector_rejected(self):
        for mutation in ({'chargedHostReceiveBytes':0},{'finalNetworkCounters':None}):
            m,fs=fixture(2);replace_receipt(m,fs,mutation)
            with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_NETWORK_HISTORY'):
                self.prepare(m,fs)

    def test_unreviewed_shared_tool_bytes_or_previous_attempt_tool_path_rejected(self):
        m,fs=fixture(); fs.files[launch._key(launch._join(m['batch']['root'],'tools/extra.exe'))]=b'extra'
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_UNLISTED_OR_MISSING_INPUT'):
            self.prepare(m,fs)
        m,fs=fixture(2);m['javaHome']=launch._join(m['batch']['root'],'a1/tools/jdk21')
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_TOOL_OUTSIDE_ROOT'):
            self.prepare(m,fs)

    def test_future_attempt_unscoped_file_and_ambient_node_modules_rejected(self):
        for leaf in ('unreviewed.json','a2/prepared.txt'):
            m,fs=fixture();fs.files[launch._key(launch._join(m['batch']['root'],leaf))]=b'extra'
            with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_UNEXPECTED_ENTRY'):
                self.prepare(m,fs)
        for suffix in ('node_modules','a1/node_modules'):
            m,fs=fixture();fs.ambient.add(launch._key(launch._join(m['batch']['root'],suffix)))
            with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_AMBIENT_NODE_MODULES'):
                self.prepare(m,fs)


@unittest.skipUnless(os.name=='nt','Windows PowerShell functions')
class BatchPowerShellTests(unittest.TestCase):
    def test_real_batch_function_validates_prior_receipts_without_child_execution(self):
        m,fs=fixture(2)
        p=BatchPlanTests().prepare(m,fs)
        objects={k:json.loads(v) for k,v in fs.files.items() if k.endswith('.json')}
        small={k:p[k] for k in ('batch','root','networkBaseline','appSha','runnerSha','priorHostRxBytes','timeoutMs')}
        payload=json.dumps({'plan':small,'objects':objects})
        path=Path(__file__).resolve().parents[2]/'scripts/launch_recovery02/run-graph.ps1'
        harness=r"""
$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
$tokens=$null;$errors=$null
$ast=[Management.Automation.Language.Parser]::ParseFile($args[0],[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'PS_SYNTAX'}
$d=$ast.FindAll({param($node)$node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Assert-GraphBatch'},$false)
. ([scriptblock]::Create($d[0].Extent.Text))
$counter=$ast.FindAll({param($node)$node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Get-GraphReceive'},$false)
. ([scriptblock]::Create($counter[0].Extent.Text))
$fixture=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($args[1]))|ConvertFrom-Json
function Assert-GraphPath($Path,$Directory){}
function Read-GraphPinnedJson($Path,$Sha256){return $fixture.objects.PSObject.Properties[$Path.ToLowerInvariant()].Value}
function Get-GraphBatchEntries($Root){return @([pscustomobject]@{Name='tools';Attributes=16},[pscustomobject]@{Name='batch-approval.json';Attributes=0},[pscustomobject]@{Name='a1';Attributes=16},[pscustomobject]@{Name='a2';Attributes=16})}
$r=Assert-GraphBatch $fixture.plan
if($r.priorElapsedMs -ne 42191 -or $r.attempt -ne 2 -or $r.lastReceiveBytes -ne 1000){throw 'BAD_BATCH_ACCOUNTING'}
$receipt=$fixture.objects.PSObject.Properties['c:\b\synthetic-batch\a1\output\graph-launch-receipt.json'].Value
$receipt.activeDescendantsAfterStop=1
$blocked=$false
try{[void](Assert-GraphBatch $fixture.plan)}catch{if($_.Exception.Message -eq 'GRAPH_BATCH_PRIOR_UNSAFE'){$blocked=$true}}
if(!$blocked){throw 'UNSAFE_PRIOR_ALLOWED'}
$graphPhysicalIds=@('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222')
$baseline=[pscustomobject]@{$graphPhysicalIds[0]=100L;$graphPhysicalIds[1]=100L}
$previous=@{$graphPhysicalIds[0]=500L;$graphPhysicalIds[1]=500L}
$current=@{$graphPhysicalIds[0]=499L;$graphPhysicalIds[1]=5000L}
$blocked=$false
try{[void](Get-GraphReceive $baseline $current 0L $previous)}catch{if($_.Exception.Message -eq 'GRAPH_NETWORK_COUNTER_RESET'){$blocked=$true}}
if(!$blocked){throw 'MASKED_PER_ADAPTER_RESET_ALLOWED'}
'BATCH_FUNCTION_NO_CHILD_PASS'
"""
        command='& { '+harness+' } '+"'"+str(path).replace("'","''")+"' '"+base64.b64encode(payload.encode()).decode()+"'"
        ps=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
        result=subprocess.run([str(ps),'-NoProfile','-NonInteractive','-EncodedCommand',base64.b64encode(command.encode('utf-16le')).decode()],capture_output=True,text=True,timeout=30)
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertIn('BATCH_FUNCTION_NO_CHILD_PASS',result.stdout)


@unittest.skipUnless(os.name=='nt','Windows PowerShell preflight functions')
class PreflightFreeSpaceTests(unittest.TestCase):
    def run_function(self, body):
        path=Path(__file__).resolve().parents[2]/'scripts/launch_recovery02/run-graph.ps1'
        harness=r"""
$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
$tokens=$null;$errors=$null
$ast=[Management.Automation.Language.Parser]::ParseFile($args[0],[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'PS_SYNTAX'}
$d=$ast.FindAll({param($node)$node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Assert-GraphPreflightFreeSpace'},$false)
if(@($d).Count -ne 1){throw 'GUARD_NOT_UNIQUE'}
. ([scriptblock]::Create($d[0].Extent.Text))
"""+body+"\n'PREFLIGHT_FREE_SPACE_TEST_PASS'\n"
        command='& { '+harness+' } '+"'"+str(path).replace("'","''")+"'"
        ps=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
        result=subprocess.run([str(ps),'-NoProfile','-NonInteractive','-EncodedCommand',base64.b64encode(command.encode('utf-16le')).decode()],capture_output=True,text=True,timeout=30)
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertIn('PREFLIGHT_FREE_SPACE_TEST_PASS',result.stdout)

    def test_preflight_time_is_subtracted_and_exhaustion_blocks_child(self):
        self.run_function(r"""
$timeGuard=$ast.FindAll({param($node)$node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Get-GraphChildTimeout'},$false)
. ([scriptblock]::Create($timeGuard[0].Extent.Text))
if((Get-GraphChildTimeout 1500000L 100000L 60000L) -ne 1340000){throw 'PREFLIGHT_TIME_NOT_CHARGED'}
$blocked=$false
try{[void](Get-GraphChildTimeout 1500000L 1440000L 60000L)}catch{
  if($_.Exception.Message -eq 'GRAPH_PREFLIGHT_TIME_LIMIT'){$blocked=$true}
}
if(!$blocked){throw 'EXHAUSTED_PREFLIGHT_ALLOWED_CHILD'}
""")

    def test_direct_dotnet_metadata_rejects_missing_wrong_type_and_junction_ancestor(self):
        self.run_function(r"""
$d=$ast.FindAll({param($node)$node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Assert-GraphPath'},$false)
. ([scriptblock]::Create($d[0].Extent.Text))
$fixtureRoot=Join-Path ([IO.Path]::GetTempPath()) ('graph-path-fixture-'+[Guid]::NewGuid().ToString('N'))
$target=Join-Path $fixtureRoot 'target';$junction=Join-Path $fixtureRoot 'junction'
[void][IO.Directory]::CreateDirectory($target)
$file=Join-Path $target 'public.txt';[IO.File]::WriteAllText($file,'SYNTHETIC')
try {
    Assert-GraphPath $file
    Assert-GraphPath $target $true
    foreach($case in @(@((Join-Path $fixtureRoot 'missing'),$false),@($file,$true),@($target,$false),@($null,$false))){
        $rejected=$false
        try { Assert-GraphPath $case[0] $case[1] } catch { $rejected=$true }
        if(!$rejected){throw 'INVALID_METADATA_PATH_ACCEPTED'}
    }
    [void](New-Item -ItemType Junction -Path $junction -Target $target)
    foreach($path in @($junction,(Join-Path $junction 'public.txt'))){
        $rejected=$false
        try{Assert-GraphPath $path ($path -eq $junction)}catch{if($_.Exception.Message -eq 'GRAPH_REPARSE'){$rejected=$true}}
        if(!$rejected){throw 'JUNCTION_OR_ANCESTOR_ACCEPTED'}
    }
} finally {
    # Exact newly-created test paths only; remove the junction itself without traversal.
    if(Test-Path -LiteralPath $junction){[IO.Directory]::Delete($junction)}
    if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file -Force}
    if(Test-Path -LiteralPath $target){Remove-Item -LiteralPath $target -Force}
    if(Test-Path -LiteralPath $fixtureRoot){Remove-Item -LiteralPath $fixtureRoot -Force}
}
""")

    def test_observed_low_space_blocks_both_approval_modes(self):
        self.run_function(r"""
foreach($minimum in @(8GB,(8GB+128MB))){
  $blocked=$false
  try{Assert-GraphPreflightFreeSpace 7510000000L $minimum}catch{
    if($_.Exception.Message -eq 'GRAPH_PREFLIGHT_FREE_SPACE'){$blocked=$true}
  }
  if(!$blocked){throw 'OBSERVED_LOW_SPACE_ALLOWED'}
}
""")

    def test_exact_old_and_batch_reserve_boundaries(self):
        self.run_function(r"""
Assert-GraphPreflightFreeSpace 8GB 8GB
Assert-GraphPreflightFreeSpace (8GB+128MB) (8GB+128MB)
Assert-GraphPreflightFreeSpace (8GB+128MB+1) (8GB+128MB)
$blocked=$false
try{Assert-GraphPreflightFreeSpace (8GB+128MB-1) (8GB+128MB)}catch{
  if($_.Exception.Message -eq 'GRAPH_PREFLIGHT_FREE_SPACE'){$blocked=$true}
}
if(!$blocked){throw 'BATCH_RESERVE_NOT_ENFORCED'}
""")

    def test_actual_input_hash_loop_stops_after_128_when_host_space_falls(self):
        self.run_function(r"""
# Execute only the real AST-selected immutable-input loop with mocked file reads.
# No script body, Job helper, Java, filesystem writes or C:\b access is executed.
$loop=$ast.FindAll({param($node)$node -is [Management.Automation.Language.ForEachStatementAst] -and $node.Condition.Extent.Text -eq '$plan.inputFiles'},$false)
if(@($loop).Count -ne 1){throw 'HASH_LOOP_NOT_UNIQUE'}
$root='C:\b\synthetic-free-space';$batchState=$null
$expectedFiles=[Collections.Generic.HashSet[string]]::new([StringComparer]::OrdinalIgnoreCase)
$graphPreflightMinFree=8GB;$graphPreflightHashed=0;$script:hashReads=0;$script:freeReads=0
$plan=[pscustomobject]@{inputFiles=@(1..129|ForEach-Object{[pscustomobject]@{path=($root+'\file'+$_);bytes=1;sha256=('a'*64)}})}
function Assert-GraphPath($Path){}
function Get-Item($LiteralPath){return [pscustomobject]@{Length=1}}
function Get-FileHash($LiteralPath,$Algorithm){$script:hashReads++;return [pscustomobject]@{Hash=('a'*64)}}
function Get-GraphFreeBytes{$script:freeReads++;return 7510000000L}
$blocked=$false
try{. ([scriptblock]::Create($loop[0].Extent.Text))}catch{
  if($_.Exception.Message -eq 'GRAPH_PREFLIGHT_FREE_SPACE'){$blocked=$true}
}
if(!$blocked -or $script:hashReads -ne 128 -or $script:freeReads -ne 1){throw 'MID_PREFLIGHT_SPACE_DROP_NOT_STOPPED'}
""")

if __name__=='__main__':
    unittest.main()
