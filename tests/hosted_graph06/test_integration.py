"""Synthetic bytes, frozen public three-file fixtures, no Gradle/CI/network."""
import ast
import contextlib
import hashlib
import importlib
import io
import json
import os
from pathlib import Path
import subprocess
from types import SimpleNamespace
import unittest
from unittest.mock import patch
import uuid
from scripts.hosted_graph05.bindings import APP_SHA, PUBLIC_SCRIPTS
from scripts.hosted_graph06.root_binding import bind_public_root, BindingError, windows_root, checked
from scripts.hosted_graph06.parser import observe_bound_failure
from scripts.hosted_graph06 import publisher as pub
from scripts.hosted_graph06 import toolkit

AREA=Path('artifacts/release004-hosted-graph06-offline')

def new_area():
    p=AREA/uuid.uuid4().hex;p.mkdir(parents=True,exist_ok=False);return p.absolute()

def source_fixture():
    root=new_area()
    for name in PUBLIC_SCRIPTS:
        p=root/name;p.parent.mkdir(parents=True,exist_ok=True)
        p.write_bytes(subprocess.check_output(['git','show',APP_SHA+':'+name]))
    return root

def log(root,message="A problem occurred evaluating settings 'public-probe'.",nested=None,line=5,path=None):
    location=path if path is not None else str(root/'android/settings.gradle')
    body=message+('\n   > '+nested if nested else '')
    return ("FAILURE: Build failed with an exception.\n\n* Where:\nSettings file '"+location+"' line: "+str(line)+
            "\n\n* What went wrong:\n"+body+"\n\n* Try:\n> Run with --stacktrace.\n").encode()

class Integration(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root=source_fixture();cls.binding=bind_public_root(str(cls.root))
    def observe(self,raw):
        x=observe_bound_failure(raw,self.binding);pub.validate(x);return x
    def candidate(self,raw,**kw):
        opts=dict(collector_finished=True,reader_closed=True,expected_input_sha256=hashlib.sha256(raw).hexdigest())
        opts.update(kw);return pub.candidate(raw,str(self.root),**opts)
    def test_actual_windows_root_three_hashes(self):
        self.assertEqual(os.name,'nt');self.assertNotIn(str(self.root),repr(self.binding))
        self.assertEqual(self.binding.relative(str(self.root/'android/settings.gradle')),'android/settings.gradle')
    def test_absolute_windows_recognized(self):
        x=self.observe(log(self.root));self.assertEqual(x['phase'],'SETTINGS_EVALUATION');self.assertEqual(x['publicLine'],5)
        self.assertEqual(x['evidenceLevel'],'OBSERVED_SYNTAX_UNTRUSTED')
    def test_single_nested_module_recognized(self):
        x=self.observe(log(self.root,nested="Error: Cannot find module 'expo'"))
        self.assertEqual(x['failureCategory'],'NODE_MODULE_NOT_FOUND');self.assertEqual(x['phase'],'SETTINGS_EVALUATION')
    def test_eight_public_modules(self):
        for module in pub.MODULES:
            with self.subTest(module=module):self.assertEqual(self.observe(log(self.root,nested="Error: Cannot find module '"+module+"'"))['recognizedPublicModule'],module)
    def test_arbitrary_nested_modules_unknown(self):
        self.assertEqual(self.observe(log(self.root,nested="Error: Cannot find module 'FAKE_PRIVATE'"))['phase'],'UNKNOWN')
    def test_second_nested_cause_unknown(self):
        self.assertTrue(self.observe(log(self.root,nested="Error: Cannot find module 'expo'\n   > Error: Cannot find module 'react-native'"))['ambiguous'])
    def test_caused_by_chain_unknown(self):self.assertTrue(self.observe(log(self.root,nested="Caused by: FAKE_PRIVATE.Exception"))['ambiguous'])
    def test_duplicate_headings(self):
        for heading in [b'* Where:',b'* What went wrong:',b'* Try:']:
            with self.subTest(heading=heading):self.assertTrue(self.observe(log(self.root).replace(heading,heading+b'\n'+heading))['ambiguous'])
    def test_duplicate_failures(self):self.assertTrue(self.observe(log(self.root)+log(self.root))['ambiguous'])
    def test_location_mutations_unknown(self):
        full=str(self.root/'android/settings.gradle')
        paths=[full.replace('settings.gradle','Settings.gradle'),full.replace('android','Android'),full.replace('\\','/'),
               full.replace(full[:2],'D:' if full[:2]!='D:' else 'E:'),full+'extra',full+':secret',
               str(self.root/'other/android/settings.gradle'),str(self.root/'android/../android/settings.gradle'),
               'settings.gradle:1','android/settings.gradle',r'\\server\share\android\settings.gradle',
               r'\\?\C:\root\android\settings.gradle',r'C:\Users\SYNTHETIC_OTHER\android\settings.gradle']
        for path in paths:
            with self.subTest(path=path):self.assertEqual(self.observe(log(self.root,path=path))['phase'],'UNKNOWN')
    def test_line_bounds(self):
        for line in [0,40,-1,True,'1.0']:
            with self.subTest(line=line):self.assertIsNone(self.observe(log(self.root,line=line))['publicLine'])
    def test_line_last_valid(self):self.assertEqual(self.observe(log(self.root,line=39))['publicLine'],39)
    def test_truncated_and_invalid_bytes(self):
        raw=log(self.root)
        for b in [b'',b'error',raw.split(b'* Try:')[0],raw+b'\x00',raw+b'\xff',raw+b'\x1b']:
            with self.subTest(length=len(b)):self.assertEqual(self.observe(b)['phase'],'UNKNOWN')
    def test_limit_boundary(self):
        raw=log(self.root);self.assertEqual(self.observe(b'\n'*(1024*1024-len(raw))+raw)['phase'],'SETTINGS_EVALUATION')
        self.assertEqual(self.observe(b'x'*(1024*1024+1))['phase'],'UNKNOWN')
    def test_help_and_stack_not_promoted(self):
        raw=log(self.root,message='Unrecognized failure')+b"\nat settings.gradle:1 Error: Cannot find module 'expo'"
        self.assertEqual(self.observe(raw)['phase'],'UNKNOWN')
    def test_end_to_end_closed_json_no_graph_success(self):
        code,raw=self.candidate(log(self.root,nested="Error: Cannot find module 'expo'"))
        self.assertEqual(code,'OBSERVATION_ONLY_NO_GRAPH');x=pub.revalidate(raw)
        self.assertEqual(len(x),8);self.assertEqual(x['recognizedPublicModule'],'expo')
        self.assertNotIn(str(self.root).encode(),raw);self.assertNotIn(b'rootCause',raw)
    def test_unknown_is_safe_not_graph(self):
        code,raw=self.candidate(log(self.root,message='Unrecognized failure'))
        self.assertEqual(code,'OBSERVATION_ONLY_NO_GRAPH');self.assertEqual(pub.revalidate(raw)['evidenceLevel'],'UNKNOWN')
    def test_reader_collector_unfinished_no_read(self):
        for kw in [dict(reader_closed=False),dict(collector_finished=False),dict(reader_closed=1)]:
            with self.subTest(kw=kw),patch.object(pub,'bind_public_root',side_effect=AssertionError('must not read')):
                self.assertEqual(self.candidate(log(self.root),**kw),('PRIVATE_COLLECTION_INCOMPLETE',None))
    def test_input_hash_collision(self):self.assertEqual(self.candidate(log(self.root),expected_input_sha256='0'*64),('PUBLIC_BINDING_REJECTED',None))
    def test_output_path_version_collision(self):
        for path in ['first-failure-observation.json','hg04/first-failure-observation.json','../hg06/first-failure-observation.json']:
            with self.subTest(path=path):self.assertEqual(self.candidate(log(self.root),output_path=path),('PUBLIC_BINDING_REJECTED',None))
    def test_output_hash_collision(self):self.assertEqual(self.candidate(log(self.root),expected_output_sha256='0'*64),('PUBLIC_BINDING_REJECTED',None))
    def test_expected_output_hash(self):
        _,raw=self.candidate(log(self.root));self.assertEqual(self.candidate(log(self.root),expected_output_sha256=hashlib.sha256(raw).hexdigest())[1],raw)
    def test_schema_injection_suppressed(self):
        for value in [{'private':'FAKE_SECRET'},dict(schemaVersion=True)]:
            with self.subTest(value=value),patch.object(pub,'observe_bound_failure',return_value=value):
                self.assertEqual(self.candidate(log(self.root)),('PUBLIC_OUTPUT_REJECTED',None))
    def test_invalid_schema_types_and_messages(self):
        baseline=self.observe(log(self.root))
        for key,value in [('phase',[]),('schemaVersion',True),('publicLine',True),('publicLine',40),('recognizedPublicModule','FAKE_SECRET'),('publicScriptRef','C:/FAKE_SECRET'),('ambiguous',1),('extra','FAKE_SECRET')]:
            x=dict(baseline);x[key]=value
            with self.subTest(key=key):
                with self.assertRaises(pub.OutputError) as ctx:pub.validate(x)
                self.assertEqual(str(ctx.exception),'PUBLIC_OUTPUT_REJECTED')
    def test_revalidate_duplicate_and_raw_input(self):
        for raw in [b'{"schemaVersion":1,"schemaVersion":1}',b'FAKE_SECRET',b'{"v":NaN}',b'x'*2049]:
            with self.subTest(length=len(raw)):self.assertRaises(pub.OutputError,pub.revalidate,raw)
    def test_no_stderr_stdout_or_private_exception(self):
        out,err=io.StringIO(),io.StringIO()
        with contextlib.redirect_stdout(out),contextlib.redirect_stderr(err),patch('io.open',side_effect=OSError('FAKE_SECRET_PATH')):
            self.assertEqual(self.candidate(log(self.root)),('PUBLIC_OUTPUT_REJECTED',None))
        self.assertEqual(out.getvalue()+err.getvalue(),'')
    def test_parser_private_exception_never_escapes(self):
        out,err=io.StringIO(),io.StringIO()
        with contextlib.redirect_stdout(out),contextlib.redirect_stderr(err),patch.object(pub,'observe_bound_failure',side_effect=RuntimeError('FAKE_SECRET_CONTEXT')):
            self.assertEqual(self.candidate(log(self.root)),('PUBLIC_OUTPUT_REJECTED',None))
        self.assertEqual(out.getvalue()+err.getvalue(),'')
    def test_oversize_pipeline_does_not_bind_or_publish(self):
        with patch.object(pub,'bind_public_root',side_effect=AssertionError('unexpected IO')):
            self.assertEqual(self.candidate(b'x'*(1024*1024+1)),('PRIVATE_INPUT_REJECTED',None))
    def test_no_original_log_bytes_or_stack_exported(self):
        raw=log(self.root,nested="Error: Cannot find module 'expo'")+b'\nat FAKE_PRIVATE.Exception (FAKE_PRIVATE:1)'
        _,public=self.candidate(raw)
        self.assertNotIn(b'FAKE_PRIVATE',public)
        self.assertNotIn(b'Error:',public)
    def test_unbound_object_not_accepted(self):
        self.assertEqual(observe_bound_failure(log(self.root),{'root':str(self.root)})['phase'],'UNKNOWN')
    def test_tokens_paths_urls_never_exported(self):
        for marker in ['FAKE_TOKEN_VALUE','https://private.invalid/?password=FAKE_SECRET',r'C:\Users\SYNTHETIC_PRIVATE\file']:
            for raw in [log(self.root,message=marker),log(self.root,nested="Error: Cannot find module '"+marker+"'"),log(self.root,message="A problem occurred evaluating settings '"+marker+"'.")]:
                code,payload=self.candidate(raw);self.assertEqual(code,'OBSERVATION_ONLY_NO_GRAPH');self.assertNotIn(marker.encode(),payload)
    def test_source_hash_mutation_blocked(self):
        root=source_fixture();(root/'android/settings.gradle').write_bytes(b'synthetic mutated')
        with self.assertRaises(BindingError) as ctx:bind_public_root(str(root))
        self.assertEqual(str(ctx.exception),'PUBLIC_ROOT_REJECTED')
    def test_reparse_and_hardlink_policy_mocked(self):
        real=Path.lstat
        for attrs,nlink in [(0x400,1),(0,2)]:
            def fake(p,*a,**k):
                info=real(p,*a,**k)
                if str(p)==str(self.root/'android/settings.gradle'):
                    return SimpleNamespace(st_mode=info.st_mode,st_file_attributes=attrs,st_nlink=nlink)
                return info
            with self.subTest(attrs=attrs,nlink=nlink),patch.object(Path,'lstat',fake):
                self.assertRaises(BindingError,bind_public_root,str(self.root))
    def test_symlink_policy_mocked(self):
        real=Path.lstat
        def fake(p,*a,**k):
            if p==self.root/'android':return SimpleNamespace(st_mode=0o120777,st_file_attributes=0)
            return real(p,*a,**k)
        with patch.object(Path,'lstat',fake):self.assertRaises(BindingError,bind_public_root,str(self.root))
    def test_root_spelling_rejections(self):
        for root in [r'c:\root',r'C:\root\..\other','C:\\root\\',r'C:\root:ads',r'\\server\share',r'C:/root',r'C:\CON',r'C:\root.']:
            with self.subTest(root=root):self.assertRaises(BindingError,windows_root,root)
    def test_import_inert_existing_runner_not_imported(self):
        import sys
        before={k:sys.modules.get(k) for k in ['scripts.hosted_graph04.execute','scripts.hosted_graph04.bootstrap','scripts.hosted_graph04.security']}
        out,err=io.StringIO(),io.StringIO()
        with patch('io.open',side_effect=AssertionError('file')),patch('subprocess.Popen',side_effect=AssertionError('process')),contextlib.redirect_stdout(out),contextlib.redirect_stderr(err):
            for name in ['scripts.hosted_graph06.root_binding','scripts.hosted_graph06.parser','scripts.hosted_graph06.publisher','scripts.hosted_graph06.toolkit']:
                # Import cached modules; AST test separately forbids top-level work.
                importlib.import_module(name)
        self.assertEqual(out.getvalue()+err.getvalue(),'')
        self.assertEqual(before,{k:sys.modules.get(k) for k in before})
    def test_static_no_runner_network_import_or_top_level_calls(self):
        allowed={'hashlib','json','os','pathlib','re','stat','scripts.hosted_graph05.bindings','scripts.hosted_graph05.first_failure','root_binding','parser','publisher'}
        for p in Path('scripts/hosted_graph06').glob('*.py'):
            tree=ast.parse(p.read_text(encoding='utf-8'))
            for n in ast.walk(tree):
                if isinstance(n,ast.Import):self.assertTrue(all(x.name in allowed for x in n.names))
                if isinstance(n,ast.ImportFrom):self.assertIn(n.module,allowed)
            for n in tree.body:
                if isinstance(n,ast.Expr):self.assertIsInstance(n.value,ast.Constant)

class Manifest(unittest.TestCase):
    def test_generated_manifest_equals_exact_git_blob_package(self):
        root=new_area()
        for path in toolkit.CONTROLS:
            p=root/path;p.parent.mkdir(parents=True,exist_ok=True)
            p.write_bytes(subprocess.check_output(['git','show',':'+path]))
        raw=Path('scripts/hosted_graph06/generated/toolkit-manifest.json').read_bytes()
        self.assertEqual(toolkit.create_manifest(root),raw)
        self.assertTrue(toolkit.verify_manifest(raw,hashlib.sha256(raw).hexdigest(),root))
    def test_generate_verify_and_external_digest(self):
        raw=toolkit.create_manifest(Path.cwd());digest=hashlib.sha256(raw).hexdigest()
        self.assertTrue(toolkit.verify_manifest(raw,digest,Path.cwd()))
        self.assertRaises(pub.OutputError,toolkit.verify_manifest,raw,'0'*64,Path.cwd())
    def test_version_path_mutation_even_with_new_digest(self):
        raw=toolkit.create_manifest(Path.cwd());value=json.loads(raw)
        for key,change in [('schemaVersion',2),('outputPath','hg04/receipt.json'),('controls',[])]:
            x=dict(value);x[key]=change;b=json.dumps(x).encode()
            with self.subTest(key=key):self.assertRaises(pub.OutputError,toolkit.verify_manifest,b,hashlib.sha256(b).hexdigest(),Path.cwd())
    def test_control_bytes_changed_rejected(self):
        raw=toolkit.create_manifest(Path.cwd());root=new_area()
        for path in toolkit.CONTROLS:
            p=root/path;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(Path(path).read_bytes())
        (root/toolkit.CONTROLS[0]).write_bytes(b'synthetic change')
        self.assertRaises(pub.OutputError,toolkit.verify_manifest,raw,hashlib.sha256(raw).hexdigest(),root)
