"""Synthetic cumulative graph approval tests. No Gradle or C:\\b writes."""
import base64
import copy
import json
import os
from pathlib import Path, PureWindowsPath
import subprocess
import unittest
from contextlib import ExitStack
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
    fs=BatchInputs(files, hashes, dirs)
    if attempt == 2:
        add_a2_authorization(manifest,fs,elapsed)
    return manifest, fs


def add_a2_authorization(manifest,fs,elapsed=42191):
    batch=manifest['batch']; root=batch['root']
    supplement=dict(schemaVersion=1,approvalId=launch.A2_APPROVAL_ID,
        approvalGitSha=launch.A2_APPROVAL_GIT_SHA,originalApprovalSha256=batch['approvalSha256'],
        root=root,appSha=launch.APP_SHA,runnerSha=launch.RUNNER_SHA,attempt=2,
        maximumNewInvocations=1,a3Hold=True,cumulativeTimeoutMs=7200000,
        perInvocationTimeoutMs=1200000,hostRxLimitBytes=8*launch.GIB,rootLimitBytes=10*launch.GIB,
        entryMinFreeBytes=12*launch.GIB,runtimeMinFreeBytes=8*launch.GIB+128*1024**2,
        previousCumulativeElapsedMs=3209132,reviewDebitMs=launch.A2_REVIEW_DEBIT_MS,
        resumedUtc=launch.A2_RESUMED_UTC,priorCompletedUtc=launch.A2_PRIOR_COMPLETED_UTC,
        reviewPausedUtc=launch.A2_REVIEW_PAUSED_UTC,reviewCommitSha=launch.A2_REVIEW_COMMIT_SHA,
        policySha256=manifest['policySha256'])
    raw=json.dumps(supplement).encode()
    fs.files[launch._key(launch._join(root,launch.A2_AUTHORIZATION_FILE))]=raw
    batch['a2AuthorizationSha256']=original.digest(raw)
    replace_receipt(manifest,fs,{'preparationElapsedMs':3209132-elapsed,
        'cumulativeElapsedMs':3209132,'completedUtc':launch.A2_PRIOR_COMPLETED_UTC})
    debit=dict(approvalSha256=batch['approvalSha256'],preparationElapsedMs=3209132-elapsed+launch.A2_REVIEW_DEBIT_MS,
        a2AuthorizationSha256=batch['a2AuthorizationSha256'],observedUtc=launch.A2_RESUMED_UTC)
    raw=json.dumps(debit).encode()
    fs.files[launch._key(launch._join(root,'batch-preparation-a2.json'))]=raw
    batch['preparationDebitSha256']=original.digest(raw)


def replace_receipt(manifest, fs, values, n=1):
    path = launch._key(launch._join(manifest['batch']['root'], f'a{n}/output/graph-launch-receipt.json'))
    receipt = json.loads(fs.files[path])
    receipt.update(values)
    fs.files[path] = json.dumps(receipt).encode()
    manifest['batch']['priorAttempts'][n-1]['receiptSha256'] = original.digest(fs.files[path])


def a3_fixture():
    """Synthetic immutable a2 evidence and independently pinned a3 audit."""
    m,fs=fixture(3);b=m['batch'];root=b['root']
    def put(name,obj):
        raw=json.dumps(obj).encode();fs.files[launch._key(launch._join(root,name))]=raw
        return original.digest(raw)
    prior_hash=put(launch.A2_AUTHORIZATION_FILE,{'synthetic':'preserved a2 authorization'})
    replace_receipt(m,fs,dict(elapsedMs=151728,preparationElapsedMs=3057404,
        cumulativeElapsedMs=3209132,completedUtc=launch.A2_PRIOR_COMPLETED_UTC))
    markerpath=launch._key(launch._join(root,'a2/control/graph-invocation.json'))
    marker=json.loads(fs.files[markerpath]);marker['a2AuthorizationSha256']=prior_hash
    b['priorAttempts'][1]['markerSha256']=put('a2/control/graph-invocation.json',marker)
    replace_receipt(m,fs,dict(elapsedMs=156711,preparationElapsedMs=5685918,
        postDebitElapsedMs=228391,cumulativeElapsedMs=6222748,
        completedUtc=launch.A3_PRIOR_COMPLETED_UTC,a2AuthorizationSha256=prior_hash),n=2)
    proof=dict(status='STATIC_PREFLIGHT_COMPLETE',unverifiedArtifactCount=0,
        unresolvedRequirementCount=0,policySha256=m['policySha256'],
        basePolicySha256=launch.A2_POLICY_SHA256,baseChecksumCount=812,
        existingPinsPreserved=True,gradleInvoked=False,AAB_READY=False,
        finiteInventory=[{'source':'synthetic official proof','sha256':'e'*64}])
    proof_hash=put(launch.A3_PREFLIGHT_FILE,proof)
    supplement=dict(schemaVersion=1,approvalId=launch.A3_APPROVAL_ID,
        approvalGitSha=launch.A3_APPROVAL_GIT_SHA,originalApprovalSha256=b['approvalSha256'],
        priorAuthorizationSha256=prior_hash,root=root,appSha=launch.APP_SHA,runnerSha=launch.RUNNER_SHA,
        attempt=3,maximumNewInvocations=1,a4Forbidden=True,cumulativeTimeoutMs=9000000,
        perInvocationTimeoutMs=1200000,hostRxLimitBytes=8*launch.GIB,rootLimitBytes=10*launch.GIB,
        entryMinFreeBytes=12*launch.GIB,runtimeMinFreeBytes=8*launch.GIB+128*1024**2,
        previousCumulativeElapsedMs=6222748,reviewDebitMs=launch.A3_REVIEW_DEBIT_MS,
        resumedUtc=launch.A3_RESUMED_UTC,priorCompletedUtc=launch.A3_PRIOR_COMPLETED_UTC,
        reviewPausedUtc=launch.A3_REVIEW_PAUSED_UTC,reviewCommitSha=launch.A3_REVIEW_COMMIT_SHA,
        policySha256=m['policySha256'],staticPreflightSha256=proof_hash)
    b['a3AuthorizationSha256']=put(launch.A3_AUTHORIZATION_FILE,supplement)
    debit=dict(approvalSha256=b['approvalSha256'],preparationElapsedMs=6537478,
        a3AuthorizationSha256=b['a3AuthorizationSha256'],observedUtc=launch.A3_RESUMED_UTC)
    b['preparationDebitSha256']=put('batch-preparation-a3.json',debit)
    pins=dict(A3_POLICY_SHA256=m['policySha256'],A3_PREFLIGHT_SHA256=proof_hash,
        A3_PRIOR_AUTHORIZATION_SHA256=prior_hash,
        A3_PRIOR_MARKER_SHA256=b['priorAttempts'][1]['markerSha256'],
        A3_PRIOR_RECEIPT_SHA256=b['priorAttempts'][1]['receiptSha256'])
    return m,fs,pins


class A3PlanTests(unittest.TestCase):
    def prepare(self,m,fs,pins):
        raw=json.dumps(m).encode()
        with ExitStack() as stack:
            for key,value in pins.items():stack.enter_context(patch.object(launch,key,value))
            stack.enter_context(patch.object(launch,'patch_guard',side_effect=lambda name,data:
                b'PATCHED_CANARY' if name == launch.CANARY_PATH else b'PATCHED_TRANSFER'))
            stack.enter_context(patch('subprocess.Popen',side_effect=AssertionError('NO_PROCESS')))
            return launch.prepare_graph_plan(raw,expected_manifest_sha256=original.digest(raw),approved_root=m['root'],inputs=fs)

    def mutate(self,m,fs,filename,values,hashkey=None):
        path=launch._key(launch._join(m['batch']['root'],filename))
        obj=json.loads(fs.files[path]);obj.update(values);fs.files[path]=json.dumps(obj).encode()
        if hashkey:m['batch'][hashkey]=original.digest(fs.files[path])

    def test_a3_carries_a2_post_debit_and_review_with_fixed_last_attempt(self):
        m,fs,pins=a3_fixture();plan=self.prepare(m,fs,pins)
        self.assertEqual(plan['batch']['priorElapsedMs'],6845917)
        self.assertEqual(plan['batch']['priorRuntimeElapsedMs'],308439)
        self.assertEqual(plan['batch']['cumulativeTimeoutMs'],9000000)
        self.assertEqual(plan['timeoutMs'],1200000)
        self.assertEqual(plan['maximumInvocations'],1)
        self.assertEqual(plan['batch']['entryMinFreeBytes'],12*launch.GIB)
        self.assertFalse(plan['AAB_READY'])

    def test_a3_authorization_limits_identity_and_types_are_exact(self):
        for key,value in [('maximumNewInvocations',2),('a4Forbidden',False),('attempt',4),
                          ('cumulativeTimeoutMs',9000001),('perInvocationTimeoutMs',1200001),
                          ('reviewDebitMs',623168),('resumedUtc','2026-11-14T04:31:00Z'),
                          ('reviewCommitSha','0'*40),('approvalGitSha','0'*40),
                          ('staticPreflightSha256','0'*64),('policySha256','0'*64),
                          ('priorAuthorizationSha256','0'*64),('schemaVersion',True),
                          ('entryMinFreeBytes',12*launch.GIB-1),('runtimeMinFreeBytes',8*launch.GIB)]:
            m,fs,pins=a3_fixture();self.mutate(m,fs,launch.A3_AUTHORIZATION_FILE,{key:value},'a3AuthorizationSha256')
            with self.subTest(key=key),self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A3_AUTHORIZATION_CONTRACT'):
                self.prepare(m,fs,pins)

    def test_a3_unbound_or_manifest_chosen_policy_cannot_authorize(self):
        for key,value in [('A3_POLICY_SHA256',''),('A3_PREFLIGHT_SHA256',''),('A3_POLICY_SHA256','0'*64)]:
            m,fs,pins=a3_fixture();pins[key]=value
            with self.subTest(key=key),self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A3_POLICY_OR_PREFLIGHT_UNBOUND'):
                self.prepare(m,fs,pins)

    def test_a3_modified_audit_and_prior_files_rejected_by_pins(self):
        for filename in (launch.A3_PREFLIGHT_FILE,launch.A2_AUTHORIZATION_FILE):
            m,fs,pins=a3_fixture();self.mutate(m,fs,filename,{'unexpected':'unreviewed'})
            with self.subTest(filename=filename),self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_PIN'):
                self.prepare(m,fs,pins)
        m,fs,pins=a3_fixture();replace_receipt(m,fs,{'postDebitElapsedMs':0},n=2)
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A3_PREVIOUS_ELAPSED'):
            self.prepare(m,fs,pins)

    def test_a3_incomplete_audit_is_rejected_even_if_digest_rebound_in_test(self):
        for key,value in [('status','PARTIAL'),('unverifiedArtifactCount',1),('unresolvedRequirementCount',1),
                          ('existingPinsPreserved',False),('baseChecksumCount',811),('gradleInvoked',True),
                          ('AAB_READY',True),('unverifiedArtifactCount',False)]:
            m,fs,pins=a3_fixture();self.mutate(m,fs,launch.A3_PREFLIGHT_FILE,{key:value})
            pins['A3_PREFLIGHT_SHA256']=original.digest(fs.files[launch._key(launch._join(m['batch']['root'],launch.A3_PREFLIGHT_FILE))])
            self.mutate(m,fs,launch.A3_AUTHORIZATION_FILE,{'staticPreflightSha256':pins['A3_PREFLIGHT_SHA256']},'a3AuthorizationSha256')
            with self.subTest(key=key),self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A3_STATIC_PREFLIGHT_INCOMPLETE'):
                self.prepare(m,fs,pins)

    def test_a3_preparation_review_and_postdebit_cannot_be_omitted(self):
        for values,code in [({'preparationElapsedMs':6537477},'GRAPH_A3_WALL_DEBIT_ROLLBACK'),
                            ({'preparationElapsedMs':6309087},'GRAPH_A3_WALL_DEBIT_ROLLBACK'),
                            ({'observedUtc':'2026-11-14T04:30:01Z'},'GRAPH_A3_WALL_DEBIT_ROLLBACK'),
                            ({'observedUtc':'2026-11-14T04:29:59Z'},'GRAPH_A3_WALL_DEBIT_ROLLBACK'),
                            ({'observedUtc':'invalid'},'GRAPH_A3_WALL_CLOCK'),
                            ({'observedUtc':'2026-11-14T04:30:00'},'GRAPH_A3_WALL_CLOCK'),
                            ({'a3AuthorizationSha256':'0'*64},'GRAPH_A3_DEBIT_BINDING')]:
            m,fs,pins=a3_fixture();self.mutate(m,fs,'batch-preparation-a3.json',values,'preparationDebitSha256')
            with self.subTest(values=values),self.assertRaisesRegex(launch.GraphLaunchError,code):self.prepare(m,fs,pins)

    def test_a3_time_is_clamped_and_exhaustion_and_a4_are_blocked(self):
        m,fs,pins=a3_fixture();self.mutate(m,fs,'batch-preparation-a3.json',{'preparationElapsedMs':8500000},'preparationDebitSha256')
        self.assertEqual(self.prepare(m,fs,pins)['timeoutMs'],191561)
        self.mutate(m,fs,'batch-preparation-a3.json',{'preparationElapsedMs':8700000},'preparationDebitSha256')
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_TIME_EXHAUSTED'):self.prepare(m,fs,pins)
        m,fs,pins=a3_fixture();m['batch']['attempt']=4
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_ROOT_OR_ATTEMPT'):self.prepare(m,fs,pins)
        m,fs,pins=a3_fixture();m['batch']['a2AuthorizationSha256']='0'*64
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A3_ONLY'):self.prepare(m,fs,pins)


class BatchPlanTests(unittest.TestCase):
    def prepare(self, manifest=None, fs=None):
        if manifest is None:
            manifest, fs = fixture()
        raw = json.dumps(manifest).encode()
        with patch.object(launch, 'patch_guard', side_effect=lambda name,data:
                          b'PATCHED_CANARY' if name == launch.CANARY_PATH else b'PATCHED_TRANSFER'), \
             patch.object(launch,'A2_POLICY_SHA256',manifest['policySha256']), \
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

    def test_preparation_debit_and_prior_supervision_reduce_same_extended_budget(self):
        m,fs=fixture(2);path=launch._key(launch._join(m['batch']['root'],'batch-preparation-a2.json'))
        obj=json.loads(fs.files[path]);obj['preparationElapsedMs']=5100000;fs.files[path]=json.dumps(obj).encode()
        m['batch']['preparationDebitSha256']=original.digest(fs.files[path])
        plan=self.prepare(m,fs)
        self.assertEqual(plan['batch']['priorElapsedMs'],5100000+42191)
        self.assertEqual(plan['timeoutMs'],1200000)

    def test_preparation_debit_cannot_rollback_between_attempts(self):
        m,fs=fixture(2);replace_receipt(m,fs,{'preparationElapsedMs':5100000})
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

    def test_second_attempt_preserves_debit_and_third_is_held(self):
        m, fs = fixture(2)
        p = self.prepare(m, fs)
        self.assertEqual(p['batch']['priorElapsedMs'],3209132+launch.A2_REVIEW_DEBIT_MS)
        m, fs = fixture(3)
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A2_AUTHORIZATION_REQUIRED'):
            self.prepare(m,fs)

    def test_second_attempt_remaining_time_clamps_to_cumulative_cap(self):
        m,fs=fixture(2)
        path=launch._key(launch._join(m['batch']['root'],'batch-preparation-a2.json'))
        obj=json.loads(fs.files[path]);obj['preparationElapsedMs']=6600000-42191
        fs.files[path]=json.dumps(obj).encode();m['batch']['preparationDebitSha256']=original.digest(fs.files[path])
        p=self.prepare(m,fs)
        self.assertEqual(p['timeoutMs'],600000)

    def test_time_exhaustion_and_missing_sequence_are_rejected(self):
        m,fs=fixture(2)
        path=launch._key(launch._join(m['batch']['root'],'batch-preparation-a2.json'))
        obj=json.loads(fs.files[path]);obj['preparationElapsedMs']=7140000-42191
        fs.files[path]=json.dumps(obj).encode();m['batch']['preparationDebitSha256']=original.digest(fs.files[path])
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
        m, fs = fixture(2)
        keys=sorted(m['networkBaseline'])
        counters={keys[0]:m['networkBaseline'][keys[0]]-1,keys[1]:5000}
        charge=sum(counters[k]-m['networkBaseline'][k] for k in keys)
        replace_receipt(m,fs,{'finalNetworkCounters':counters,'chargedHostReceiveBytes':charge},n=1)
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

    def test_a2_exact_limits_and_pause_evidence_cannot_change(self):
        for key,value in [('attempt',3),('maximumNewInvocations',2),('a3Hold',False),
                          ('cumulativeTimeoutMs',7200001),('perInvocationTimeoutMs',1200001),
                          ('entryMinFreeBytes',12*launch.GIB-1),('runtimeMinFreeBytes',8*launch.GIB),
                          ('hostRxLimitBytes',9*launch.GIB),('rootLimitBytes',11*launch.GIB),
                          ('reviewDebitMs',1836054),('resumedUtc','2026-11-14T04:00:00Z'),
                          ('reviewCommitSha','0'*40),('originalApprovalSha256','0'*64),
                          ('policySha256','0'*64),('schemaVersion',True)]:
            m,fs=fixture(2);path=launch._key(launch._join(m['batch']['root'],launch.A2_AUTHORIZATION_FILE))
            value_obj=json.loads(fs.files[path]);value_obj[key]=value;fs.files[path]=json.dumps(value_obj).encode()
            m['batch']['a2AuthorizationSha256']=original.digest(fs.files[path])
            with self.subTest(key=key),self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A2_AUTHORIZATION_CONTRACT'):
                self.prepare(m,fs)

    def test_a2_supplement_is_pinned_and_third_attempt_remains_held(self):
        m,fs=fixture(2);m['batch']['a2AuthorizationSha256']='0'*64
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_BATCH_PIN'):
            self.prepare(m,fs)
        m,fs=fixture(3);m['batch']['a2AuthorizationSha256']='0'*64
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A2_ONLY'):
            self.prepare(m,fs)
        m,fs=fixture(2);del m['batch']['a2AuthorizationSha256']
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A2_AUTHORIZATION_REQUIRED'):
            self.prepare(m,fs)

    def test_a2_production_policy_pin_is_not_manifest_selected(self):
        m,fs=fixture(2)
        self.assertNotEqual(m['policySha256'],launch.A2_POLICY_SHA256)
        with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_A2_POLICY_PIN'):
            launch._prepare_batch(m,fs)

    def test_a2_review_and_continuous_preparation_debit_cannot_be_dropped(self):
        for change,code in [({'observedUtc':'2026-11-14T03:45:01Z'},'GRAPH_A2_WALL_DEBIT_ROLLBACK'),
                            ({'observedUtc':'2026-11-14T03:44:59Z'},'GRAPH_A2_WALL_DEBIT_ROLLBACK'),
                            ({'observedUtc':'not-time'},'GRAPH_A2_WALL_CLOCK'),
                            ({'preparationElapsedMs':5002995},'GRAPH_A2_WALL_DEBIT_ROLLBACK'),
                            ({'a2AuthorizationSha256':'0'*64},'GRAPH_A2_DEBIT_BINDING')]:
            m,fs=fixture(2);path=launch._key(launch._join(m['batch']['root'],'batch-preparation-a2.json'))
            obj=json.loads(fs.files[path]);obj.update(change);fs.files[path]=json.dumps(obj).encode()
            m['batch']['preparationDebitSha256']=original.digest(fs.files[path])
            with self.subTest(change=change),self.assertRaisesRegex(launch.GraphLaunchError,code):
                self.prepare(m,fs)
        for suffix in ('node_modules','a1/node_modules'):
            m,fs=fixture();fs.ambient.add(launch._key(launch._join(m['batch']['root'],suffix)))
            with self.assertRaisesRegex(launch.GraphLaunchError,'GRAPH_AMBIENT_NODE_MODULES'):
                self.prepare(m,fs)


@unittest.skipUnless(os.name=='nt','Windows PowerShell functions')
class BatchPowerShellTests(unittest.TestCase):
    def test_real_a3_function_carries_time_and_requires_completed_preflight(self):
        m,fs,pins=a3_fixture();plan=A3PlanTests().prepare(m,fs,pins)
        objects={k:json.loads(v) for k,v in fs.files.items() if k.endswith('.json')}
        small={k:plan[k] for k in ('batch','root','networkBaseline','appSha','runnerSha','policySha256','priorHostRxBytes','timeoutMs')}
        replacements={getattr(launch,key):pins[key] for key in
            ('A3_PRIOR_AUTHORIZATION_SHA256','A3_PRIOR_MARKER_SHA256','A3_PRIOR_RECEIPT_SHA256')}
        payload=json.dumps(dict(plan=small,objects=objects,pins=pins,replacements=replacements))
        path=Path(__file__).resolve().parents[2]/'scripts/launch_recovery02/run-graph.ps1'
        harness=r"""
$ErrorActionPreference='Stop';Set-StrictMode -Version Latest
$tokens=$null;$errors=$null
$ast=[Management.Automation.Language.Parser]::ParseFile($args[0],[ref]$tokens,[ref]$errors)
if($errors.Count){throw 'PS_SYNTAX'}
$fixture=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($env:GRAPH_SYNTHETIC_FIXTURE))|ConvertFrom-Json
$d=$ast.FindAll({param($node)$node -is [Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Assert-GraphBatch'},$false)
$definition=$d[0].Extent.Text
# Rebind only this in-memory synthetic function; the disk runner is untouched.
$definition=$definition -replace "(?m)\`$a3PolicySha='[^']*'",("`$a3PolicySha='"+$fixture.pins.A3_POLICY_SHA256+"'")
$definition=$definition -replace "(?m)\`$a3PreflightSha='[^']*'",("`$a3PreflightSha='"+$fixture.pins.A3_PREFLIGHT_SHA256+"'")
foreach($replacement in $fixture.replacements.PSObject.Properties){$definition=$definition.Replace($replacement.Name,[string]$replacement.Value)}
. ([scriptblock]::Create($definition))
function Assert-GraphPath($Path,$Directory){}
function Get-GraphUtcNow { return [DateTimeOffset]::Parse('2026-11-14T04:30:00Z') }
function Read-GraphPinnedJson($Path,$Sha256){return $fixture.objects.PSObject.Properties[$Path.ToLowerInvariant()].Value}
function Get-GraphBatchEntries($Root){return @([pscustomobject]@{Name='tools';Attributes=16},[pscustomobject]@{Name='batch-approval.json';Attributes=0},[pscustomobject]@{Name='a1';Attributes=16},[pscustomobject]@{Name='a2';Attributes=16},[pscustomobject]@{Name='a3';Attributes=16})}
$r=Assert-GraphBatch $fixture.plan
if($r.priorElapsedMs -ne 6845917 -or $r.attempt -ne 3 -or $r.lastReceiveBytes -ne 2000 -or $r.timeoutMs -ne 1200000 -or $r.cumulativeTimeoutMs -ne 9000000){throw 'BAD_A3_ACCOUNTING'}
function Get-GraphUtcNow { return [DateTimeOffset]::Parse('2026-11-14T04:31:00Z') }
$later=Assert-GraphBatch $fixture.plan
if($later.priorElapsedMs -ne 6905917 -or $later.postDebitElapsedMs -ne 60000){throw 'STALE_A3_TIME_NOT_CHARGED'}
function Get-GraphUtcNow { return [DateTimeOffset]::Parse('2026-11-14T05:05:00Z') }
$blocked=$false
try{[void](Assert-GraphBatch $fixture.plan)}catch{if($_.Exception.Message -eq 'GRAPH_BATCH_TIME_EXHAUSTED'){$blocked=$true}}
if(!$blocked){throw 'EXHAUSTED_A3_ALLOWED'}
function Get-GraphUtcNow { return [DateTimeOffset]::Parse('2026-11-14T04:30:00Z') }
$proof=$fixture.objects.PSObject.Properties['c:\b\synthetic-batch\batch-a3-preflight-20261114.json'].Value
$proof.unverifiedArtifactCount=1
$blocked=$false
try{[void](Assert-GraphBatch $fixture.plan)}catch{if($_.Exception.Message -eq 'GRAPH_A3_STATIC_PREFLIGHT_INCOMPLETE'){$blocked=$true}}
if(!$blocked){throw 'INCOMPLETE_AUDIT_ALLOWED'}
$proof.unverifiedArtifactCount=0
$authorization=$fixture.objects.PSObject.Properties['c:\b\synthetic-batch\batch-a3-authorization-20261114.json'].Value
$authorization.a4Forbidden=$false
$blocked=$false
try{[void](Assert-GraphBatch $fixture.plan)}catch{if($_.Exception.Message -eq 'GRAPH_A3_AUTHORIZATION_CONTRACT'){$blocked=$true}}
if(!$blocked){throw 'A4_ALLOWED'}
$authorization.a4Forbidden=$true
$receipt=$fixture.objects.PSObject.Properties['c:\b\synthetic-batch\a2\output\graph-launch-receipt.json'].Value
$receipt.postDebitElapsedMs=0
$blocked=$false
try{[void](Assert-GraphBatch $fixture.plan)}catch{if($_.Exception.Message -eq 'GRAPH_A3_PREVIOUS_ELAPSED'){$blocked=$true}}
if(!$blocked){throw 'A2_POSTDEBIT_DROPPED'}
'A3_FUNCTION_NO_CHILD_PASS'
"""
        command='& { '+harness+' } '+"'"+str(path).replace("'","''")+"'"
        env=dict(os.environ,GRAPH_SYNTHETIC_FIXTURE=base64.b64encode(payload.encode()).decode())
        ps=Path(os.environ['SystemRoot'])/'System32/WindowsPowerShell/v1.0/powershell.exe'
        result=subprocess.run([str(ps),'-NoProfile','-NonInteractive','-EncodedCommand',base64.b64encode(command.encode('utf-16le')).decode()],capture_output=True,text=True,timeout=30,env=env)
        self.assertEqual(result.returncode,0,result.stderr)
        self.assertIn('A3_FUNCTION_NO_CHILD_PASS',result.stdout)

    def test_real_batch_function_validates_prior_receipts_without_child_execution(self):
        m,fs=fixture(2)
        p=BatchPlanTests().prepare(m,fs)
        objects={k:json.loads(v) for k,v in fs.files.items() if k.endswith('.json')}
        small={k:p[k] for k in ('batch','root','networkBaseline','appSha','runnerSha','policySha256','priorHostRxBytes','timeoutMs')}
        # Only the isolated PS batch function runs; no policy file is read.
        small['policySha256']=launch.A2_POLICY_SHA256
        objects[launch._key(launch._join(m['batch']['root'],launch.A2_AUTHORIZATION_FILE))]['policySha256']=launch.A2_POLICY_SHA256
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
function Get-GraphUtcNow { return [DateTimeOffset]::Parse('2026-11-14T03:45:00Z') }
function Read-GraphPinnedJson($Path,$Sha256){return $fixture.objects.PSObject.Properties[$Path.ToLowerInvariant()].Value}
function Get-GraphBatchEntries($Root){return @([pscustomobject]@{Name='tools';Attributes=16},[pscustomobject]@{Name='batch-approval.json';Attributes=0},[pscustomobject]@{Name='a1';Attributes=16},[pscustomobject]@{Name='a2';Attributes=16})}
$r=Assert-GraphBatch $fixture.plan
if($r.priorElapsedMs -ne 5045187 -or $r.attempt -ne 2 -or $r.lastReceiveBytes -ne 1000 -or $r.entryMinFreeBytes -ne 12GB){throw 'BAD_BATCH_ACCOUNTING'}
function Get-GraphUtcNow { return [DateTimeOffset]::Parse('2026-11-14T03:46:00Z') }
$later=Assert-GraphBatch $fixture.plan
if($later.priorElapsedMs -ne 5105187 -or $later.postDebitElapsedMs -ne 60000){throw 'STALE_PLAN_TIME_NOT_CHARGED'}
function Get-GraphUtcNow { return [DateTimeOffset]::Parse('2026-11-14T04:21:00Z') }
$blocked=$false
try{[void](Assert-GraphBatch $fixture.plan)}catch{if($_.Exception.Message -eq 'GRAPH_BATCH_TIME_EXHAUSTED'){$blocked=$true}}
if(!$blocked){throw 'EXHAUSTED_STALE_PLAN_ALLOWED'}
function Get-GraphUtcNow { return [DateTimeOffset]::Parse('2026-11-14T03:45:00Z') }
$authorization=$fixture.objects.PSObject.Properties['c:\b\synthetic-batch\batch-a2-authorization-20261114.json'].Value
$authorization.a3Hold=$false
$blocked=$false
try{[void](Assert-GraphBatch $fixture.plan)}catch{if($_.Exception.Message -eq 'GRAPH_A2_AUTHORIZATION_CONTRACT'){$blocked=$true}}
if(!$blocked){throw 'A3_HOLD_REMOVAL_ALLOWED'}
$authorization.a3Hold=$true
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
Assert-GraphPreflightFreeSpace 12GB 12GB
$blocked=$false
try{Assert-GraphPreflightFreeSpace (12GB-1) 12GB}catch{
  if($_.Exception.Message -eq 'GRAPH_PREFLIGHT_FREE_SPACE'){$blocked=$true}
}
if(!$blocked){throw 'A2_ENTRY_RESERVE_NOT_ENFORCED'}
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
