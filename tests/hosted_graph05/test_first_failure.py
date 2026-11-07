"""Deliberately synthetic logs only. Never reads HG04 private stdout."""
import ast
import hashlib
import importlib
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch
from scripts.hosted_graph05.first_failure import (observe_first_failure as observe,
    validate_observation, MAX_BYTES, KEYS, MODULES)
from scripts.hosted_graph05.bindings import PUBLIC_SCRIPTS, APP_SHA


def block(message="A problem occurred evaluating settings 'public-probe'.", location=None):
    where = "* Where:\n" + location + "\n\n" if location else ""
    return ("FAILURE: Build failed with an exception.\n\n" + where +
            "* What went wrong:\n" + message + "\n\n* Try:\n> Run with --stacktrace.\n").encode()


class FirstFailure(unittest.TestCase):
    def check(self, raw):
        value=observe(raw); validate_observation(value)
        self.assertEqual(set(value),KEYS)
        return value

    def test_settings_location_and_public_bounds(self):
        x=self.check(block(location="Settings file 'android/settings.gradle' line: 5"))
        self.assertEqual(x['publicScriptRef'],'android/settings.gradle')
        self.assertEqual(x['publicLine'],5)
        self.assertEqual(x['phase'],'SETTINGS_EVALUATION')
        self.assertEqual(x['evidenceLevel'],'OBSERVED_SYNTAX_UNTRUSTED')
        self.assertFalse(x['ambiguous'])

    def test_recognized_categories(self):
        for message, category in [
            ("A problem occurred configuring project ':app'.",'EVALUATION_FAILED'),
            ("Could not compile settings file 'android/settings.gradle'.",'SCRIPT_COMPILE_FAILED'),
            ("Plugin [id: 'com.facebook.react.settings'] was not found.",'PLUGIN_NOT_FOUND'),
            ("Could not resolve all files for configuration ':app:internalPlayReleaseRuntimeClasspath'.",'DEPENDENCY_UNRESOLVED'),
            ("Execution failed for task ':app:veroryPublicClosureProbe'.",'PROBE_EXECUTION_FAILED')]:
            with self.subTest(category=category):self.assertEqual(self.check(block(message))['failureCategory'],category)

    def test_only_explicit_modules(self):
        for m in MODULES:
            with self.subTest(module=m):self.assertEqual(self.check(block("Error: Cannot find module '"+m+"'"))['recognizedPublicModule'],m)

    def test_unknown_module_never_exported(self):
        self.assertIsNone(self.check(block("Error: Cannot find module 'private-account'"))['recognizedPublicModule'])

    def test_node_phase_unknown_without_script(self):
        self.assertEqual(self.check(block("Error: Cannot find module 'expo'"))['phase'],'UNKNOWN')

    def test_node_settings_phase_with_script(self):
        x=self.check(block("Error: Cannot find module 'expo'", "Settings file 'android/settings.gradle' line: 13"))
        self.assertEqual(x['phase'],'SETTINGS_EVALUATION')

    def test_empty(self):self.assertEqual(self.check(b'')['evidenceLevel'],'UNKNOWN')
    def test_short(self):self.assertEqual(self.check(b'exit 1')['evidenceLevel'],'UNKNOWN')
    def test_invalid_utf8(self):self.assertEqual(self.check(block()+b'\xff')['evidenceLevel'],'UNKNOWN')
    def test_size_limit(self):self.assertEqual(self.check(b'x'*(MAX_BYTES+1))['evidenceLevel'],'UNKNOWN')
    def test_exact_size_boundary(self):
        data=block();self.assertEqual(self.check(b'\n'*(MAX_BYTES-len(data))+data)['evidenceLevel'],'OBSERVED_SYNTAX_UNTRUSTED')
    def test_not_bytes(self):
        for raw in [None,False,'log',bytearray(block()),Path('private.log')]:
            with self.subTest(kind=type(raw).__name__):self.assertEqual(self.check(raw)['evidenceLevel'],'UNKNOWN')
    def test_nul(self):self.assertEqual(self.check(block()+b'\x00')['evidenceLevel'],'UNKNOWN')
    def test_escape_control(self):self.assertEqual(self.check(block()+b'\x1b[31m')['evidenceLevel'],'UNKNOWN')
    def test_truncated_footer(self):self.assertEqual(self.check(block().split(b'* Try:')[0])['evidenceLevel'],'UNKNOWN')
    def test_empty_footer(self):self.assertEqual(self.check(block().split(b'* Try:')[0]+b'* Try:\n')['evidenceLevel'],'UNKNOWN')
    def test_multiple_failures(self):self.assertTrue(self.check(block()+block())['ambiguous'])
    def test_different_failure_banner(self):self.assertTrue(self.check(block()+b'FAILURE: other failure')['ambiguous'])
    def test_multiple_what(self):self.assertTrue(self.check(block().replace(b'* Try:',b'* What went wrong:\n* Try:'))['ambiguous'])
    def test_nested_causes(self):self.assertTrue(self.check(block('Caused by: arbitrary.Exception'))['ambiguous'])
    def test_multiple_body_lines(self):self.assertTrue(self.check(block("Error: Cannot find module 'expo'\nError: Cannot find module 'react-native'"))['ambiguous'])
    def test_help_never_promoted(self):
        x=self.check(block('Unknown failure').replace(b'> Run with --stacktrace.',b"Error: Cannot find module 'expo'"))
        self.assertEqual(x['evidenceLevel'],'UNKNOWN')
    def test_stack_never_promoted(self):
        x=self.check(block('Unknown failure')+b"at settings.gradle:1 Error: Cannot find module 'expo'")
        self.assertIsNone(x['publicScriptRef']);self.assertIsNone(x['recognizedPublicModule'])
    def test_invalid_locations(self):
        for path in ['settings.gradle','Android/settings.gradle','android/settings.gradle/extra','android/../settings.gradle',
                     'android\\settings.gradle','C:/Users/SYNTHETIC/settings.gradle','/home/SYNTHETIC/android/settings.gradle',
                     'https://example.invalid/settings.gradle','android/link/settings.gradle']:
            with self.subTest(path=path):
                x=self.check(block(location="Settings file '"+path+"' line: 1"));self.assertTrue(x['ambiguous']);self.assertIsNone(x['publicScriptRef'])
    def test_invalid_lines(self):
        for line in ['0','40','-1','true','9999999','1.0']:
            with self.subTest(line=line):self.assertIsNone(self.check(block(location="Settings file 'android/settings.gradle' line: "+line))['publicLine'])
    def test_last_valid_line(self):
        self.assertEqual(self.check(block(location="Settings file 'android/settings.gradle' line: 39"))['publicLine'],39)
    def test_duplicate_where(self):self.assertTrue(self.check(block(location="Settings file 'android/settings.gradle' line: 1").replace(b'* Where:',b'* Where:\n* Where:'))['ambiguous'])
    def test_location_phase_conflict(self):self.assertTrue(self.check(block(location="Build file 'android/build.gradle' line: 5"))['ambiguous'])
    def test_private_values_not_echoed(self):
        markers=['SYNTHETIC_PERSON','FAKE_TOKEN_VALUE','https://private.invalid/?password=FAKE_TOKEN_VALUE']
        for m in markers:
            for raw in [block(m),block("Error: Cannot find module '"+m+"'"),block("A problem occurred evaluating settings '"+m+"'.")]:
                encoded=json.dumps(self.check(raw));self.assertNotIn(m,encoded)
    def test_schema_rejects_arbitrary_fields(self):
        x=self.check(b'');x['rawLog']='fake';self.assertRaises(ValueError,validate_observation,x)
    def test_schema_rejects_bad_types_values(self):
        for key,value in [('schemaVersion',True),('phase',[]),('publicLine',True),('recognizedPublicModule','private'),('ambiguous',1),('publicScriptRef','C:/private')]:
            with self.subTest(key=key):
                x=self.check(b'');x[key]=value;self.assertRaises(ValueError,validate_observation,x)
    def test_schema_rejects_unknown_with_claim(self):
        x=self.check(b'');x['publicScriptRef']='android/settings.gradle';self.assertRaises(ValueError,validate_observation,x)
    def test_reordered_headings(self):
        data=block().replace(b'* What went wrong:',b'* Try:').replace(b'* Try:\n>',b'* What went wrong:\n>')
        self.assertEqual(self.check(data)['evidenceLevel'],'UNKNOWN')
    def test_forged_valid_syntax_remains_untrusted(self):self.assertEqual(self.check(block())['evidenceLevel'],'OBSERVED_SYNTAX_UNTRUSTED')
    def test_import_no_external_side_effects(self):
        import scripts.hosted_graph05.first_failure as mod
        with patch('builtins.open',side_effect=AssertionError('file access')),patch('subprocess.Popen',side_effect=AssertionError('process')):
            importlib.reload(mod);self.assertEqual(mod.observe_first_failure(b'')['phase'],'UNKNOWN')
    def test_ast_allowed_imports_only(self):
        for p in Path('scripts/hosted_graph05').glob('*.py'):
            tree=ast.parse(p.read_text(encoding='utf-8'))
            for node in ast.walk(tree):
                if isinstance(node,ast.Import):self.assertEqual([n.name for n in node.names],['re'])
                if isinstance(node,ast.ImportFrom):self.assertEqual((node.level,node.module),(1,'bindings'))
                if isinstance(node,ast.Call) and isinstance(node.func,ast.Name):self.assertNotIn(node.func.id,{'open','exec','eval','__import__'})
    def test_frozen_bindings_match_public_manifest(self):
        manifest=json.loads(Path('scripts/hosted_graph04/generated/INPUTS.json').read_text())
        source={row['path']:row for row in manifest['files']}
        for path,binding in PUBLIC_SCRIPTS.items():
            raw=subprocess.check_output(['git','show',APP_SHA+':'+path])
            self.assertEqual(hashlib.sha256(raw).hexdigest(),binding['sha256'])
            self.assertEqual(binding['sha256'],source[path]['sha256'])
            self.assertEqual(len(raw.decode('utf-8').splitlines()),binding['lines'])
