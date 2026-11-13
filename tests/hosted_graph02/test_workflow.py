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
GENERATED=ROOT/'scripts/hosted_graph02/generated'


class WorkflowContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.raw=(GENERATED/'release004-hosted-graph-02.yml').read_bytes()
        cls.y=yaml.load(cls.raw,Loader=yaml.BaseLoader)
        cls.manifest_raw=(GENERATED/'INPUTS.json').read_bytes()
        cls.m=json.loads(cls.manifest_raw)
        cls.receipt=json.loads((GENERATED/'generation.json').read_bytes())
        parts=[re.search(r", '([A-Za-z0-9+/=]+)',", step['run']).group(1)
               for step in cls.y['jobs']['prepare']['steps']
               if step.get('name','').startswith('Materialize pinned public controls')]
        cls.historical_toolkit=zipfile.ZipFile(io.BytesIO(base64.b64decode(''.join(parts),validate=True)))

    def test_only_manual_two_fresh_standard_windows_jobs(self):
        self.assertEqual(set(self.y['on']),{'workflow_dispatch'})
        self.assertEqual(set(self.y['jobs']),{'prepare','diagnose'})
        self.assertEqual(self.y['permissions'],{})
        for j in self.y['jobs'].values():self.assertEqual(j['runs-on'],'windows-2022')
        self.assertEqual(self.y['jobs']['diagnose']['timeout-minutes'],'15')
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

    def test_generated_files_digest_bound_to_actual_controls(self):
        self.assertEqual(hashlib.sha256(self.raw).hexdigest(),self.receipt['workflowSha256'])
        self.assertEqual(hashlib.sha256(self.manifest_raw).hexdigest(),self.receipt['manifestSha256'])
        for row in self.m['controlFiles']:
            raw=self.historical_toolkit.read(row['path'])
            self.assertEqual(len(raw),row['bytes']);self.assertEqual(hashlib.sha256(raw).hexdigest(),row['sha256'])
            # The immutable workflow embeds historical inspector bytes. Later
            # independent inspector fixes must not rewrite that historical CI.
            if row['path'] not in ('scripts/hosted_graph02/execute.py', 'scripts/aab88_public/inputs.py'):
                self.assertEqual(raw,(ROOT/row['path']).read_bytes().replace(b'\r\n',b'\n'))
        probe=(ROOT/'scripts/hosted_graph02/probe.init.gradle').read_bytes().replace(b'\r\n',b'\n')
        self.assertEqual(hashlib.sha256(probe).hexdigest(),self.m['probeSha256'])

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

    def test_updated_observer_is_not_bound_to_historical_workflow(self):
        # HG03 must not regenerate or silently deploy this exhausted HG02 bundle.
        old=self.historical_toolkit.read('scripts/hosted_graph02/execute.py')
        self.assertNotEqual(old,(ROOT/'scripts/hosted_graph02/execute.py').read_bytes())
        for name in ('timings.py','cache_observations.py','error_observations.py'):
            self.assertNotIn('scripts/hosted_graph02/'+name,self.historical_toolkit.namelist())

    def test_bootstrap_is_syntax_valid_and_checks_before_import(self):
        step=[x for x in self.y['jobs']['diagnose']['steps'] if x.get('id')=='diagnostic'][0]
        encoded=re.search(r"FromBase64String\('([A-Za-z0-9+/=]+)'\)",step['run']).group(1)
        script=base64.b64decode(encoded,validate=True).decode();ast.parse(script)
        self.assertLess(script.index('extract_bundle(root/'),script.index('code=subprocess.call'))
        self.assertIn(self.receipt['manifestSha256'],script)


if __name__=='__main__':unittest.main()
