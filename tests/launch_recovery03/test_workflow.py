import ast
import base64
import copy
import datetime as dt
import hashlib
import io
import json
from pathlib import Path
import re
import stat
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import zipfile
import yaml

from scripts.launch_recovery03 import workflow as w


def row(name,body):
    return {'path':name,'bytes':len(body),'sha256':w.digest(body),
            'gitBlobSha1':hashlib.sha1(b'blob '+str(len(body)).encode()+b'\0'+body).hexdigest()}


def fixture():
    source={'App.tsx':b'export const publicFixture = true;\n'}
    controls={name:b'# public trusted synthetic control\n' for name in w.REQUIRED_CONTROLS}
    repository=Path(__file__).resolve().parents[2]
    controls[w.SESSION_AUTH_PATH]=(repository/w.SESSION_AUTH_PATH).read_bytes()
    controls[w.HISTORY_PATH]=(repository/w.HISTORY_PATH).read_bytes()
    m={'schemaVersion':1,'task':w.TASK,'appSha':w.APP_SHA,'runnerSha':w.RUNNER_SHA,
       'implementationSha':'a'*40,'startedUtc':w.STARTED_UTC,
       'executionSession':copy.deepcopy(w.SESSION_BINDING),
       'carryover':{'priorStoredBytes':0,'priorGradleStarts':0,'historyComplete':True,'previousRuns':[]},
       'files':[row(n,b) for n,b in source.items()],
       'controlFiles':[row(n,b) for n,b in sorted(controls.items())],
       'executionPolicy':{'workflowPath':w.WORKFLOW_PATH,'authorization':w.AUTHORIZATION,
        'branch':'p1-ai-quality-spike','runNumber':w.EXPECTED_RUN_NUMBER,'runAttempt':1,
        'gradleStartsMaximum':2,'gradleSecondsMaximum':1200,'activitySecondsMaximum':3600,'reportReserveSeconds':300,
        'receiveBytesMaximum':8*1024**3,'storageBytesMaximum':10*1024**3,
        'entryFreeBytesMinimum':12*1024**3,'runtimeFreeBytesMinimum':8*1024**3+128*1024**2,
        'prepareMinutes':5,'executeMinutes':50,'artifactBytesMaximum':200*1024**2,
        'costMaximum':0,'signingAllowed':False}}
    entries={'INPUTS.json':w.canonical(m),**{'source/'+n:b for n,b in source.items()},
             **{'control/'+n:b for n,b in controls.items()}}
    return m,entries


def zip_bytes(entries, mutate=None):
    out=io.BytesIO()
    with zipfile.ZipFile(out,'w') as z:
        for name,raw in entries.items():
            i=zipfile.ZipInfo(name,(2026,11,14,0,0,0));i.compress_type=zipfile.ZIP_DEFLATED
            i.external_attr=(stat.S_IFREG|0o644)<<16
            if mutate:mutate(i)
            z.writestr(i,raw)
    return out.getvalue()


class TransferTests(unittest.TestCase):
    def setUp(self):self.m,self.entries=fixture()

    def extract(self,raw,*,bundle_pin=None,manifest_pin=None):
        with tempfile.TemporaryDirectory(prefix='lr03-test-') as tmp:
            root=Path(tmp);p=root/'input.zip';p.write_bytes(raw)
            return w.extract_bundle(p,root/'out',bundle_pin or w.digest(raw),
                                    manifest_pin or w.digest(self.entries['INPUTS.json']))

    def test_exact_public_archive_roundtrip(self):
        self.assertEqual(self.extract(zip_bytes(self.entries)),self.m)

    def test_wrong_archive_hash_precedes_extraction(self):
        with self.assertRaisesRegex(w.WorkflowError,'BUNDLE_DIGEST'):
            self.extract(zip_bytes(self.entries),bundle_pin='0'*64)

    def test_wrong_manifest_hash(self):
        with self.assertRaisesRegex(w.WorkflowError,'MANIFEST_DIGEST'):
            self.extract(zip_bytes(self.entries),manifest_pin='0'*64)

    def test_unlisted_member_and_traversal_rejected(self):
        for name in ('unlisted.txt','../escape','source/.git/config','source/google-services.json'):
            with self.subTest(name=name):
                entries=dict(self.entries);entries[name]=b'public'
                with self.assertRaises(w.WorkflowError):self.extract(zip_bytes(entries))

    def test_source_tampering_rejected(self):
        entries=dict(self.entries);entries['source/App.tsx']+=b'change'
        with self.assertRaisesRegex(w.WorkflowError,'FILE_DIGEST'):
            self.extract(zip_bytes(entries))

    def test_source_git_blob_mismatch(self):
        m=copy.deepcopy(self.m);m['files'][0]['gitBlobSha1']='0'*40
        entries=dict(self.entries);entries['INPUTS.json']=w.canonical(m)
        with self.assertRaisesRegex(w.WorkflowError,'GIT_BLOB'):
            self.extract(zip_bytes(entries),manifest_pin=w.digest(entries['INPUTS.json']))

    def test_symlink_mode_rejected(self):
        def mutate(i):i.external_attr=(stat.S_IFLNK|0o777)<<16
        with self.assertRaisesRegex(w.WorkflowError,'ZIP_MODE'):
            self.extract(zip_bytes(self.entries,mutate))

    def test_duplicate_case_path_rejected(self):
        entries=dict(self.entries);entries['source/app.tsx']=entries['source/App.tsx']
        with self.assertRaisesRegex(w.WorkflowError,'ZIP_LIST'):
            self.extract(zip_bytes(entries))

    def test_credential_content_rejected(self):
        secret=b'ghp_'+b'A'*40
        with self.assertRaisesRegex(w.WorkflowError,'PUBLIC_INPUT_SCAN'):w.secret_scan(secret)

    def test_existing_destination_not_overwritten(self):
        with tempfile.TemporaryDirectory(prefix='lr03-test-') as tmp:
            root=Path(tmp);p=root/'input.zip';raw=zip_bytes(self.entries);p.write_bytes(raw)
            dest=root/'out';dest.mkdir();(dest/'preserve').write_bytes(b'keep')
            with self.assertRaisesRegex(w.WorkflowError,'DESTINATION_EXISTS'):
                w.extract_bundle(p,dest,w.digest(raw),w.digest(self.entries['INPUTS.json']))
            self.assertEqual((dest/'preserve').read_bytes(),b'keep')

    def test_policy_boundary_exact_and_types(self):
        for key,value in [('gradleStartsMaximum',3),('signingAllowed',True),('runAttempt',2),('costMaximum',True)]:
            m=copy.deepcopy(self.m);m['executionPolicy'][key]=value
            with self.subTest(key=key),self.assertRaisesRegex(w.WorkflowError,'EXECUTION_POLICY'):
                w.manifest_check(m)

    def test_protected_manifest_paths(self):
        for name in ('android/google-services.json','config/upload.p12','.env','node_modules/module.js','a/../App.tsx'):
            m=copy.deepcopy(self.m);m['files'][0]['path']=name
            with self.subTest(name=name),self.assertRaises(w.WorkflowError):w.manifest_check(m)

    def test_arbitrary_control_rejected(self):
        m=copy.deepcopy(self.m);m['controlFiles'].append(row('scripts/other.py',b'public'))
        with self.assertRaisesRegex(w.WorkflowError,'CONTROL_PATH'):w.manifest_check(m)

    def test_duplicate_json_rejected(self):
        with self.assertRaisesRegex(w.WorkflowError,'DUPLICATE_JSON_KEY'):
            json.loads('{"x":1,"x":2}',object_pairs_hook=w.unique)


class WorkflowTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        m,_=fixture();cls.text,cls.manifest,cls.receipt=w.render(m)
        cls.y=yaml.load(cls.text,Loader=yaml.BaseLoader)

    def test_manual_only_two_fresh_vms(self):
        self.assertEqual(set(self.y['on']),{'workflow_dispatch'})
        self.assertEqual(set(self.y['jobs']),{'prepare','execute'})
        self.assertEqual(self.y['permissions'],{})
        self.assertEqual(self.y['jobs']['prepare']['runs-on'],'ubuntu-24.04')
        self.assertEqual(self.y['jobs']['execute']['runs-on'],'ubuntu-22.04')

    def test_fixed_source_controls_checkout_preparation_only(self):
        checkouts=[s for s in self.y['jobs']['prepare']['steps'] if s.get('uses','').startswith('actions/checkout@')]
        self.assertEqual({s['with']['ref'] for s in checkouts},{w.APP_SHA,'a'*40})
        for s in checkouts:
            self.assertEqual(s['with']['persist-credentials'],'false')
            self.assertEqual(s['with']['submodules'],'false')
            self.assertEqual(s['with']['lfs'],'false')
        self.assertFalse(any('checkout@' in s.get('uses','') for s in self.y['jobs']['execute']['steps']))
        self.assertEqual(self.y['jobs']['execute']['permissions'],{})

    def test_one_shot_exact_binding(self):
        for job in self.y['jobs'].values():
            for expected in ('github.run_number == '+str(w.EXPECTED_RUN_NUMBER),'github.run_attempt == 1',
                             'github.event.inputs.expected_commit == github.sha',self.receipt['manifestSha256']):
                self.assertIn(expected,job['if'])
        self.assertEqual(self.y['concurrency']['cancel-in-progress'],'false')

    def test_actions_pinned_no_secrets_cache_or_environment(self):
        for job in self.y['jobs'].values():
            for step in job['steps']:
                if 'uses' in step:self.assertRegex(step['uses'],r'^actions/(checkout|upload-artifact|download-artifact)@[a-f0-9]{40}$')
        for forbidden in ('${{ secrets.','${{ vars.','github-token:','actions/cache@','environment:','persist-credentials: true'):
            self.assertNotIn(forbidden,self.text)

    def test_explicit_outputs_and_retention(self):
        upload=self.y['jobs']['execute']['steps'][-1]
        self.assertEqual(upload['with']['retention-days'],'1')
        paths=upload['with']['path'].splitlines()
        self.assertEqual({p.rsplit('/',1)[-1] for p in paths},
            {'execution-receipt.json','source-integrity.json','dependency-verification.json','aab-verification.json','candidate.aab'})
        self.assertTrue(all('/lr03-published/' in p for p in paths));self.assertNotIn('*',upload['with']['path'])

    def test_manifest_parts_reassemble(self):
        parts=[re.search(r"printf '%s' '([A-Za-z0-9+/=]+)'",s['run']).group(1)
               for s in self.y['jobs']['prepare']['steps'] if s['name'].startswith('Materialize exact manifest')]
        self.assertEqual(base64.b64decode(''.join(parts),validate=True),self.manifest)

    def test_bootstrap_syntax_and_digest_before_child(self):
        parts=[re.search(r"printf '%s' '([A-Za-z0-9+/=]+)'",s['run']).group(1)
               for s in self.y['jobs']['execute']['steps'] if s['name'].startswith('Materialize pinned bootstrap')]
        boot=base64.b64decode(''.join(parts),validate=True).decode();ast.parse(boot)
        self.assertEqual(w.digest(boot.encode()),self.receipt['bootstrapSha256'])
        self.assertLess(boot.index("extract_bundle(root/"),boot.index('result=subprocess.run'))
        self.assertNotIn('env=os.environ',boot)
        self.assertIn("safe_env={'PATH':",boot)
        self.assertIn("output=root/'lr03-unpublished'",boot)
        self.assertLess(boot.index("'AAB_PROOF_INVALID'"),boot.index('published.mkdir()'))
        self.assertIn("aab.get('signed') is False",boot)
        self.assertIn('REQUIRED_CONTROLS=set('+repr(tuple(sorted(w.REQUIRED_CONTROLS)))+')',boot)

    def test_steps_are_bounded(self):
        self.assertEqual(self.y['jobs']['prepare']['timeout-minutes'],'5')
        self.assertEqual(self.y['jobs']['execute']['timeout-minutes'],'50')
        for job in self.y['jobs'].values():
            for step in job['steps']:
                if 'run' in step:self.assertLessEqual(len(step['run']),21000)

    def test_local_receive_carry_is_data_not_shell_program(self):
        package=next(s for s in self.y['jobs']['prepare']['steps'] if s.get('id')=='package')
        self.assertEqual(package['env']['LR03_LOCAL_RX'],'${{ github.event.inputs.prior_local_rx_bytes }}')
        self.assertNotIn('${{ github.event.inputs.',package['run'])
        self.assertIn('--prior-local-rx "$LR03_LOCAL_RX"',package['run'])


class PublicationTests(unittest.TestCase):
    def run_bootstrap(self,outputs):
        class FrozenDatetime(dt.datetime):
            @classmethod
            def now(cls,tz=None):return cls(2026,11,14,9,46,0,tzinfo=dt.timezone.utc)
        m,entries=fixture();packed=zip_bytes(entries);manifest_pin=w.digest(entries['INPUTS.json'])
        with tempfile.TemporaryDirectory(prefix='lr03-publish-') as tmp:
            root=Path(tmp);(root/'lr03-received').mkdir()
            (root/'lr03-received/public-inputs.zip').write_bytes(packed)
            tool=root/'tools';(tool/'node/22.23.4/x64').mkdir(parents=True)
            env={'RUNNER_TEMP':str(root),'LR03_BUNDLE_SHA':w.digest(packed),'LR03_PRIOR_RX':'100',
                 'RUNNER_TOOL_CACHE':str(tool),'JAVA_HOME_17_X64':str(root/'jdk17'),
                 'JAVA_HOME_21_X64':str(root/'jdk21'),'ANDROID_HOME':str(root/'sdk'),
                 'GITHUB_ACTIONS':'true','RUNNER_ENVIRONMENT':'github-hosted','RUNNER_OS':'Linux',
                 'GITHUB_TOKEN':'synthetic-not-forwarded','ACTIONS_RUNTIME_TOKEN':'synthetic-not-forwarded'}
            def execute(*args,**kwargs):
                self.assertEqual(set(kwargs['env']),{'PATH','LANG','HOME','GITHUB_ACTIONS','RUNNER_ENVIRONMENT','RUNNER_OS'})
                argv=args[0]
                self.assertEqual(argv[:4],['sudo','-n','/usr/bin/env','-i'])
                self.assertEqual(argv[4:10],[key+'='+value for key,value in sorted(kwargs['env'].items())])
                self.assertFalse(any('synthetic-not-forwarded' in token for token in argv))
                self.assertEqual(argv[11:14],['-B','-m','scripts.launch_recovery03.execute'])
                self.assertEqual(argv[argv.index('--prior-stored-bytes')+1],str(m['carryover']['priorStoredBytes']))
                self.assertEqual(argv[argv.index('--prior-gradle-starts')+1],str(m['carryover']['priorGradleStarts']))
                self.assertEqual(kwargs['timeout'],2460)
                out=root/'lr03-unpublished';out.mkdir()
                for name,raw in outputs.items():(out/name).write_bytes(raw)
                return SimpleNamespace(returncode=0)
            with patch.dict('os.environ',env,clear=True),patch('subprocess.run',side_effect=execute),patch('sys.stdout',new=io.StringIO()),patch('datetime.datetime',FrozenDatetime):
                with self.assertRaises(SystemExit) as caught:
                    exec(compile(w._bootstrap(manifest_pin),'<bound-bootstrap>','exec'),{'__name__':'__main__'})
            published=root/'lr03-published'
            return caught.exception.code,sorted(p.name for p in published.iterdir()) if published.exists() else []

    def test_rejected_raw_output_is_not_left_in_upload_path(self):
        code,files=self.run_bootstrap({'execution-receipt.json':b'{"status":"STOP"}',
                                     'raw.log':b'private raw log must not upload'})
        self.assertEqual((code,files),(1,[]))

    def test_unsigned_claim_requires_matching_digest_and_version(self):
        code,files=self.run_bootstrap({'execution-receipt.json':b'{"status":"FINISHED"}',
             'candidate.aab':b'not-a-real-aab',
             'aab-verification.json':b'{"status":"UNSIGNED_AAB_CANDIDATE","sha256":"wrong","package":"com.justspeak.app","versionCode":88,"signed":false}'})
        self.assertEqual((code,files),(1,[]))

    def test_sanitized_failure_receipt_can_publish_without_aab(self):
        code,files=self.run_bootstrap({'execution-receipt.json':b'{"status":"BLOCKED","GradleCalls":0}'})
        self.assertEqual((code,files),(0,['execution-receipt.json']))


class CarryoverTests(unittest.TestCase):
    def previous(self):
        return {'priorStoredBytes':(w.EXPECTED_RUN_NUMBER-1)*1024**2,'priorGradleStarts':0,'historyComplete':True,'previousRuns':[
            {'runId':str(i),'observedStorageHighWaterBytes':1024**2,'conservativeStorageUpperBoundBytes':1024**2,
             'measurementComplete':True,'receiptSha256':str(i)*64,'gradleStarts':0} for i in range(1,w.EXPECTED_RUN_NUMBER)]}
    def test_missing_history_cannot_reset_usage(self):
        with self.assertRaisesRegex(w.WorkflowError,'CARRYOVER_SCHEMA'):w.validate_carryover(None)
        value=fixture()[0]['carryover'];value['previousRuns']=[];value['priorStoredBytes']=0
        with self.assertRaisesRegex(w.WorkflowError,'PRIOR_RUN_HISTORY_MISSING'):w.validate_carryover(value)
    def test_last_sample_or_partial_measurement_not_promoted_to_proven_peak(self):
        value=self.previous();value['previousRuns'][0]['measurementComplete']=False
        with self.assertRaisesRegex(w.WorkflowError,'PRIOR_STORAGE_UPPER_BOUND_UNPROVEN'):w.validate_carryover(value)
    def test_upper_bound_must_cover_observed_peak_and_sum_exactly(self):
        value=self.previous();value['previousRuns'][0]['conservativeStorageUpperBoundBytes']=0
        with self.assertRaisesRegex(w.WorkflowError,'PRIOR_RUN_COUNTER'):w.validate_carryover(value)
        value=self.previous();value['priorStoredBytes']+=1
        with self.assertRaisesRegex(w.WorkflowError,'PRIOR_RUN_COUNTER_SUM'):w.validate_carryover(value)
    def test_previous_gradle_start_prevents_fresh_two_call_pipeline(self):
        manifest=fixture()[0];manifest['carryover']=self.previous();manifest['carryover']['previousRuns'][0]['gradleStarts']=1;manifest['carryover']['priorGradleStarts']=1
        with self.assertRaisesRegex(w.WorkflowError,'GRADLE_BUDGET_REQUIRES_NEW_APPROVAL'):w.manifest_check(manifest)
    def test_unproven_history_rejected_even_with_numeric_counters(self):
        value=self.previous();value['historyComplete']=False
        with self.assertRaisesRegex(w.WorkflowError,'PRIOR_RUN_HISTORY_UNPROVEN'):w.validate_carryover(value)


class SessionAuthorizationTests(unittest.TestCase):
    def test_new_empty_budget_requires_exact_explicit_authorization(self):
        manifest=fixture()[0]
        with self.assertRaisesRegex(w.WorkflowError,'PRIOR_RUN_HISTORY_MISSING'):w.validate_carryover(manifest['carryover'])
        w.validate_carryover(manifest['carryover'],execution_session=manifest['executionSession'])
        w.manifest_check(manifest)
        self.assertEqual(manifest['executionSession']['priorHistory']['previousGradleStarts'],3)
        self.assertEqual(manifest['executionSession']['priorHistory']['previousSessionGradleStarts'],1)
        self.assertEqual(manifest['executionSession']['priorHistory']['previousEarlierSessionGradleStarts'],2)
        self.assertEqual(manifest['executionSession']['priorHistory']['previousStoragePeak'],'UNPROVEN')
    def test_authorization_or_history_digest_tamper_rejected(self):
        for field in ('authorizationRecord','priorHistory'):
            manifest=fixture()[0];manifest['executionSession'][field]['sha256']='0'*64
            with self.assertRaisesRegex(w.WorkflowError,'EXPLICIT_SESSION_AUTHORIZATION_REQUIRED'):w.manifest_check(manifest)
    def test_bound_documents_must_be_in_public_bundle_with_exact_bytes(self):
        manifest=fixture()[0]
        for row_value in manifest['controlFiles']:
            if row_value['path']==w.SESSION_AUTH_PATH:row_value['sha256']='0'*64
        with self.assertRaisesRegex(w.WorkflowError,'SESSION_DOCUMENT_BINDING'):w.manifest_check(manifest)
    def test_new_session_limits_remain_unsigned_and_finite(self):
        manifest=fixture()[0]
        self.assertEqual(manifest['executionPolicy']['activitySecondsMaximum'],3600)
        self.assertEqual(manifest['executionPolicy']['reportReserveSeconds'],300)
        self.assertEqual(manifest['executionPolicy']['gradleStartsMaximum'],2)
        self.assertFalse(manifest['executionPolicy']['signingAllowed'])
        self.assertEqual(manifest['startedUtc'],'2026-11-14T09:32:00Z')
        self.assertEqual(manifest['executionPolicy']['runNumber'],6)
        self.assertEqual(manifest['executionPolicy']['runAttempt'],1)
        self.assertEqual(manifest['executionSession']['id'],'RELEASE-004-LAUNCH-RECOVERY-03-BUILD-SESSION-04')


if __name__=='__main__':unittest.main()
