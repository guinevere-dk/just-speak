"""Static workflow/data-transfer regression; never dispatches a workflow."""
import ast
import base64
import hashlib
import io
import json
from pathlib import Path
import re
import unittest
import zipfile
import yaml

ROOT=Path(__file__).resolve().parents[2]
from scripts.hosted_graph04.build_workflow import render, WORKFLOW_PATH
from scripts.hosted_graph04.execute import MAX_SECONDS, DRIVER_MAX_SECONDS, child_environment, gradle_command


class WorkflowContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        workflow,cls.manifest_raw,cls.receipt=render()
        cls.raw=workflow.encode()
        cls.y=yaml.load(cls.raw,Loader=yaml.BaseLoader)
        cls.m=json.loads(cls.manifest_raw)
        parts=[re.search(r", '([A-Za-z0-9+/=]+)',", step['run']).group(1)
               for step in cls.y['jobs']['prepare']['steps']
               if step.get('name','').startswith('Materialize pinned public controls')]
        cls.historical_toolkit=zipfile.ZipFile(io.BytesIO(base64.b64decode(''.join(parts),validate=True)))

    def test_only_manual_two_fresh_standard_windows_jobs(self):
        self.assertEqual(set(self.y['on']),{'workflow_dispatch'})
        self.assertEqual(set(self.y['jobs']),{'prepare','diagnose'})
        self.assertEqual(self.y['permissions'],{})
        for j in self.y['jobs'].values():self.assertEqual(j['runs-on'],'windows-2022')
        self.assertEqual(self.y['jobs']['diagnose']['timeout-minutes'],'25')
        self.assertEqual(self.y['jobs']['prepare']['timeout-minutes'],'5')

    def test_only_preparation_can_read_repo_and_checkout(self):
        self.assertEqual(self.y['jobs']['prepare']['permissions'],{'contents':'read'})
        self.assertEqual(self.y['jobs']['diagnose']['permissions'],{})
        prep=self.y['jobs']['prepare']['steps']
        checkouts=[x for x in prep if x.get('uses','').startswith('actions/checkout@')]
        self.assertEqual(len(checkouts),1)
        self.assertEqual(checkouts[0]['with']['persist-credentials'],'false')
        self.assertEqual(checkouts[0]['with']['ref'],self.m['appSha'])
        self.assertFalse(any('checkout@' in x.get('uses','') for x in self.y['jobs']['diagnose']['steps']))

    def test_one_shot_and_no_retry_trigger(self):
        for job in self.y['jobs'].values():
            self.assertIn('github.run_number == 1',job['if'])
            self.assertIn('github.run_attempt == 1',job['if'])
        self.assertIn('github.event.inputs.expected_commit == github.sha',self.y['jobs']['prepare']['if'])
        self.assertEqual(self.y['concurrency']['cancel-in-progress'],'false')

    def test_all_actions_commit_pinned_and_no_tokens_secrets_or_caches(self):
        for job in self.y['jobs'].values():
            for step in job['steps']:
                if 'uses' in step:self.assertRegex(step['uses'],r'^actions/(checkout|upload-artifact|download-artifact)@[a-f0-9]{40}$')
        text=self.raw.decode()
        for forbidden in ('${{ secrets.','${{ vars.','github-token:','persist-credentials: true','actions/cache@','environment:'):
            self.assertNotIn(forbidden,text)

    def test_exact_bundle_artifact_id_and_small_explicit_outputs(self):
        steps=self.y['jobs']['diagnose']['steps']
        download=[x for x in steps if x.get('uses','').startswith('actions/download-artifact@')][0]
        self.assertEqual(download['with']['artifact-ids'],'${{ needs.prepare.outputs.artifact_id }}')
        upload=[x for x in steps if x.get('uses','').startswith('actions/upload-artifact@')][0]
        self.assertEqual(upload['with']['retention-days'],'1')
        expected={'execution-receipt.json','observed-artifacts.json','verification-observations.json','source-integrity.json','runtime-graph.json'}
        self.assertEqual({x.rsplit('/',1)[-1] for x in upload['with']['path'].splitlines()},expected)
        self.assertNotIn('*',upload['with']['path'])
        self.assertNotIn('/hg04-public/',upload['with']['path'])
        self.assertTrue(all('/hg04-published/' in line for line in upload['with']['path'].splitlines()))

    def test_generated_files_digest_bound_to_actual_controls(self):
        self.assertEqual(hashlib.sha256(self.raw).hexdigest(),self.receipt['workflowSha256'])
        self.assertEqual(hashlib.sha256(self.manifest_raw).hexdigest(),self.receipt['manifestSha256'])
        for row in self.m['controlFiles']:
            raw=self.historical_toolkit.read(row['path'])
            self.assertEqual(len(raw),row['bytes']);self.assertEqual(hashlib.sha256(raw).hexdigest(),row['sha256'])
            self.assertEqual(raw,(ROOT/row['path']).read_bytes())
        self.assertEqual(hashlib.sha256((ROOT/'scripts/hosted_graph02/probe.init.gradle').read_bytes()).hexdigest(),self.m['probeSha256'])

    def test_embedded_toolkit_exact_and_run_lengths_valid(self):
        parts=[]
        for step in self.y['jobs']['prepare']['steps']:
            if step.get('name','').startswith('Materialize pinned public controls'):
                parts.append(re.search(r", '([A-Za-z0-9+/=]+)',",step['run']).group(1))
        raw=base64.b64decode(''.join(parts),validate=True)
        self.assertEqual(hashlib.sha256(raw).hexdigest(),self.receipt['toolkitSha256'])
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            expected={x['path'] for x in self.m['controlFiles']}|{'INPUTS.json','probe.init.gradle'}
            self.assertEqual(set(z.namelist()),expected)
            self.assertEqual(z.read('INPUTS.json'),self.manifest_raw)
            for row in self.m['controlFiles']:
                self.assertEqual(hashlib.sha256(z.read(row['path'])).hexdigest(),row['sha256'])
        for j in self.y['jobs'].values():
            for step in j['steps']:
                if 'run' in step:self.assertLessEqual(len(step['run']),21000)

    def test_updated_observers_are_embedded_and_imported(self):
        driver=self.historical_toolkit.read('scripts/hosted_graph04/execute.py').decode()
        for name in ('timings','cache_observations','error_observations'):
            self.assertIn('scripts/hosted_graph02/'+name+'.py',self.historical_toolkit.namelist())
            self.assertIn('from scripts.hosted_graph02.'+name+' import',driver)
        self.assertIn('from scripts.hosted_graph04.security import validate_public_output',driver)
        self.assertNotIn('scripts/hosted_graph02/execute.py',self.historical_toolkit.namelist())
        self.assertNotIn('scripts/hosted_graph04/preflight.py',self.historical_toolkit.namelist())

    def test_time_budget_and_manifest_bindings(self):
        self.assertEqual(MAX_SECONDS,1200)
        self.assertEqual(DRIVER_MAX_SECONDS,1320)
        self.assertEqual(sum(int(j['timeout-minutes']) for j in self.y['jobs'].values()),30)
        self.assertEqual(self.m['executionPolicy']['workflowPath'],WORKFLOW_PATH)
        for job in self.y['jobs'].values():
            self.assertIn(self.receipt['manifestSha256'],job['if'])
            self.assertIn("github.event.inputs.authorization == 'HOSTED-GRAPH-04-ONE-SHOT'",job['if'])
        self.assertIn('github.workflow_ref ==',self.y['jobs']['prepare']['if'])
        self.assertEqual(set(self.y['on']['workflow_dispatch']['inputs']),
            {'expected_commit','expected_manifest_sha','authorization'})

    def test_single_probe_command_and_fresh_token_free_environment(self):
        work=Path('X:/disposable')
        node=Path('X:/tool/node.exe');java=Path('X:/jdk');sdk=Path('X:/sdk')
        command=gradle_command(Path('X:/gradle.bat'),work,java)
        self.assertEqual([x for x in command if x.startswith(':')],[':app:veroryPublicClosureProbe'])
        self.assertFalse(any(x in command for x in ('assemble','bundle','build','sign')))
        env=child_environment(work,node,java,sdk,'X:/Windows')
        self.assertFalse(any(k.startswith(('ACTIONS_','GITHUB_')) for k in env))
        self.assertEqual(env['HOME'],str(work/'home'))
        self.assertEqual(env['GRADLE_USER_HOME'],str(work/'gradle-home'))

    def test_bootstrap_is_syntax_valid_and_checks_before_import(self):
        step=[x for x in self.y['jobs']['diagnose']['steps'] if x.get('id')=='diagnostic'][0]
        encoded=re.search(r"FromBase64String\('([A-Za-z0-9+/=]+)'\)",step['run']).group(1)
        script=base64.b64decode(encoded,validate=True).decode();ast.parse(script)
        self.assertLess(script.index('extract_bundle(root/'),script.index('code=subprocess.run'))
        self.assertIn(self.receipt['manifestSha256'],script)
        self.assertIn('timeout=1320',script)
        self.assertIn('env=env',script)
        for stream in ('stdin','stdout','stderr'):
            self.assertIn(stream+'=subprocess.DEVNULL',script)
        self.assertNotIn('env=os.environ',script)
        self.assertIn('scripts.hosted_graph04.execute',script)
        self.assertLess(script.index('code=subprocess.run'),script.index('export_checked_evidence(root/'))
        self.assertLess(script.index('export_checked_evidence(root/'),script.index('raise SystemExit(code)'))
        self.assertIn("publication['rejectedFiles'] or 'execution-receipt.json' not in publication['acceptedFiles']",script)
        self.assertIn('print(json.dumps(publication,sort_keys=True))',script)


if __name__=='__main__':unittest.main()
