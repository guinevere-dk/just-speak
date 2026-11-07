"""Focused candidate tests; real public payload is read-only, fixtures preserved."""
import copy
import contextlib
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import unittest
import uuid
from unittest.mock import patch
from scripts.aab88_candidate import runner
from scripts.aab88_candidate.validator import validate_inventory,Rejected,APP,RUNNER,LOCK
from scripts.aab88_candidate.download import acquire
from scripts.aab88_candidate.prepare import stage

ROOT=Path(r'C:\b\u03-786c0b3')
POM=b'<project><modelVersion>4.0.0</modelVersion><groupId>example</groupId><artifactId>bom</artifactId><version>1</version><packaging>pom</packaging><dependencyManagement><dependencies><dependency><groupId>example</groupId><artifactId>managed</artifactId><version>2</version></dependency></dependencies></dependencyManagement></project>'
def fixture():
 root=Path('artifacts/unblock03-fixtures')/uuid.uuid4().hex;root.mkdir(parents=True)
 p=root/'metadata/example.pom';p.parent.mkdir();p.write_bytes(POM)
 trusted={'metadata/example.pom':{'size':len(POM),'sha256':hashlib.sha256(POM).hexdigest(),'origin':'https://repo.maven.apache.org/maven2/example/bom/1/bom-1.pom','integrity':'SYNTHETIC_TEST_PIN_ONLY'}}
 m={'schemaVersion':1,'kind':'PARTIAL_ATTESTED_PUBLIC_BYTES_ONLY','appSha':APP,'runnerSha':RUNNER,'lockSha256':LOCK,'platform':'windows-x64','files':[{'path':k,**v} for k,v in trusted.items()]}
 return root.absolute(),m,trusted

def checked(root,m,trusted):
 raw=json.dumps(m).encode();return validate_inventory(root,raw,hashlib.sha256(raw).hexdigest(),trusted)

def module():
 return {'formatVersion':'1.1','component':{'group':'example','module':'demo','version':'1'},'variants':[
  {'name':'debugRuntime','attributes':{'buildType':'debug'},'dependencies':[{'group':'example','module':'debug-only','version':{'requires':'1'}}]},
  {'name':'releaseRuntime','attributes':{'buildType':'release'},'dependencies':[],
   'dependencyConstraints':[{'group':'example','module':'managed','version':{'requires':'2'}}]}]}

class Candidate(unittest.TestCase):
 def test_actual_four_public_files_and_sri(self):
  raw=(ROOT/'partial-inventory.json').read_bytes();trusted=json.loads((ROOT/'trusted-input-pins.json').read_bytes())
  r=runner.inspect(ROOT/'public',raw,hashlib.sha256(raw).hexdigest(),trusted)
  self.assertEqual(r['inventory']['fileCount'],4);self.assertEqual(r['inventory']['bytes'],4454212)
  self.assertEqual(r['status'],'BLOCKED_RELEASE_SELECTION');self.assertFalse(r['reviewedManifestEmitted'])
  self.assertEqual(len(r['npmAttestations']),2);self.assertEqual(r['nodeClassification']['unattestedLocations'],874)
  self.assertEqual(r['nodeClassification']['unattestedUniqueArchives'],763)
  self.assertEqual(len(r['nodeClassification']['windowsX64IncompatibleOptional']),11)
  self.assertEqual(len(r['nodeClassification']['installScriptLocations']),3)
 def test_real_bom_legacy_management_bug(self):
  raw=(ROOT/'public/metadata/firebase-bom-34.7.0.pom').read_bytes()
  self.assertEqual(hashlib.sha256(raw).hexdigest(),'030f2951e64c1b6377a9339b9e1e46659c4bd0dd5d00969577a52efb67c71204')
  from xml.etree import ElementTree as ET
  xml=ET.fromstring(raw);legacy=[d for deps in xml.iter() if deps.tag.split('}')[-1]=='dependencies' for d in deps if d.tag.split('}')[-1]=='dependency']
  r=runner.metadata(raw);self.assertEqual(len(legacy),24);self.assertEqual(r['runtimeEdges'],0);self.assertEqual(r['managedConstraints'],24)
 def test_actual_claim_cannot_be_reused_or_overwritten(self):
  import time
  pins=json.loads((ROOT/'trusted-input-pins.json').read_bytes());lock=(ROOT/'public/metadata/package-lock.json').read_bytes()
  sources={k:(ROOT/'public',k) for k in pins if k!='metadata/package-lock.json'}
  before=(ROOT/'claim.json').read_bytes()
  with patch('os.mkdir',wraps=os.mkdir) as mkdir,patch('scripts.aab88_candidate.prepare.read_public_file',side_effect=AssertionError('must not copy')):
   self.assertRaises(Rejected,stage,ROOT,sources,lock,pins,time.time()+10)
  self.assertEqual(mkdir.call_count,1);self.assertEqual((ROOT/'claim.json').read_bytes(),before)
 def test_synthetic_bom_pom_only_does_not_require_jar(self):
  r=runner.metadata(POM);self.assertTrue(r['pomOnlyPublication']);self.assertEqual(r['runtimeEdges'],0);self.assertEqual(r['managedConstraints'],1)
 def test_parent_inheritance_with_exclusion(self):
  parent='<project><modelVersion>4.0.0</modelVersion><groupId>example</groupId><artifactId>parent</artifactId><version>1</version><packaging>pom</packaging><properties><dep.version>2</dep.version></properties><dependencies><dependency><groupId>example</groupId><artifactId>lib</artifactId><version>${dep.version}</version><exclusions><exclusion><groupId>example</groupId><artifactId>excluded</artifactId></exclusion></exclusions></dependency></dependencies></project>'
  child=b'<project><modelVersion>4.0.0</modelVersion><parent><groupId>example</groupId><artifactId>parent</artifactId><version>1</version></parent><artifactId>child</artifactId></project>'
  r=runner.metadata(child,documents={'example:parent:1':parent});self.assertEqual(r['runtimeEdges'],1)
  self.assertEqual(r['pom']['runtimeDependencies'][0]['version'],'2');self.assertFalse(r['actualSelectionProven'])
 def test_variants_not_unioned_constraints_not_edges(self):
  r=runner.metadata(POM,module(),'releaseRuntime');self.assertEqual(r['publishedVariant']['dependencies'],[])
  self.assertEqual(len(r['publishedVariant']['constraints']),1);self.assertFalse(r['actualSelectionProven'])
 def test_missing_selection_unknown(self):self.assertEqual(runner.metadata(POM,module())['publishedVariant']['status'],'NEEDS_GRADLE_SELECTION')
 def test_wrong_variant_rejected(self):self.assertRaises(Rejected,runner.metadata,POM,module(),'invented')
 def test_actual_unverified_download_not_promoted(self):
  receipt=json.loads((ROOT/'metadata-acquisition.json').read_bytes());self.assertEqual(receipt['status'],'PUBLIC_METADATA_ACQUISITION_STOP');self.assertEqual(receipt['files'],[])
  self.assertEqual(receipt['errorCode'],'HTTP_404')
 def test_guava_unsupported_profiles_fail_closed(self):
  raw=(ROOT/'metadata-examples/guava-32.1.3-jre.pom').read_bytes()
  self.assertRaises(Rejected,runner.metadata,raw)
 def test_valid_partial_fixture_never_full_ready(self):
  root,m,trusted=fixture();r=checked(root,m,trusted);self.assertEqual(r['status'],'PARTIAL_BYTES_VERIFIED');self.assertFalse(r['AAB_READY'])
 def test_forged_review_and_empty_arrays_rejected(self):
  for change in [('review','REVIEWED_OFFLINE_CLOSURE'),('files',[])]:
   root,m,trusted=fixture();m[change[0]]=change[1];self.assertRaises(Rejected,checked,root,m,trusted)
 def test_sha_platform_source_type_drift_rejected(self):
  for key,value in [('schemaVersion',True),('appSha','a'*40),('runnerSha','a'*40),('lockSha256','0'*64),('platform','windows-arm64')]:
   with self.subTest(key=key):root,m,trusted=fixture();m[key]=value;self.assertRaises(Rejected,checked,root,m,trusted)
 def test_origin_integrity_hash_missing_or_wrong(self):
  for key,value in [('origin','https://registry.npmjs.org.evil.invalid/p'),('integrity',''),('sha256','0'*64),('size',True)]:
   with self.subTest(key=key):root,m,trusted=fixture();m['files'][0][key]=value;self.assertRaises(Rejected,checked,root,m,trusted)
 def test_origin_cannot_be_learned_from_manifest(self):
  root,m,trusted=fixture();m['files'][0]['origin']='https://repo.maven.apache.org/maven2/other';self.assertRaises(Rejected,checked,root,m,trusted)
 def test_npm_sri_cannot_be_faked_even_in_pin_map(self):
  root,m,trusted=fixture();pin=next(iter(trusted.values()));pin['origin']='https://registry.npmjs.org/demo/-/demo-1.0.0.tgz';pin['integrity']='sha512-'+'A'*88
  m['files'][0]={'path':'metadata/example.pom',**pin};self.assertRaises(Rejected,checked,root,m,trusted)
 def test_missing_origin_and_sri_keys_rejected(self):
  for key in ['origin','integrity']:
   root,m,trusted=fixture();del m['files'][0][key];self.assertRaises(Rejected,checked,root,m,trusted)
 def test_actual_payload_tamper_and_unlisted_files_rejected(self):
  root,m,trusted=fixture();(root/'metadata/example.pom').write_bytes(b'changed');self.assertRaises(Rejected,checked,root,m,trusted)
  root,m,trusted=fixture();(root/'extra.txt').write_text('synthetic');self.assertRaises(Rejected,checked,root,m,trusted)
 def test_path_traversal_deny(self):
  for name in ['../example.pom','/absolute.pom','metadata/../example.pom',r'metadata\example.pom']:
   root,m,trusted=fixture();pin=next(iter(trusted.values()));trusted={name:pin};m['files']=[{'path':name,**pin}];self.assertRaises(Rejected,checked,root,m,trusted)
 def test_external_manifest_digest_required(self):
  root,m,trusted=fixture();self.assertRaises(Rejected,validate_inventory,root,json.dumps(m).encode(),'0'*64,trusted)
 def test_duplicate_keys_rejected(self):
  root,m,trusted=fixture();raw=json.dumps(m).replace('"schemaVersion": 1','"schemaVersion": 1, "schemaVersion": 1').encode();self.assertRaises(Rejected,validate_inventory,root,raw,hashlib.sha256(raw).hexdigest(),trusted)
 def test_link_and_hardlink_rejected(self):
  for kind in ['symlink','hardlink']:
   root,m,trusted=fixture();target=root/'metadata/example.pom'
   try:
    if kind=='hardlink':os.link(target,root/'alias.pom')
    else:
     linked=root/'link.pom';os.symlink(target.absolute(),linked);m['files'][0]['path']='link.pom';trusted={'link.pom':next(iter(trusted.values()))}
   except OSError as e:self.skipTest('Link creation permission unavailable')
   self.assertRaises(Rejected,checked,root,m,trusted)
 def test_metadata_exceptions_do_not_echo_private_context(self):
  with self.assertRaises(Rejected) as ctx:runner.metadata(b'\xffFAKE_SECRET')
  self.assertEqual(str(ctx.exception),'PUBLIC_METADATA_REJECTED')
 def test_build_inert_before_secret_getter(self):
  class Poison:
   def __getattribute__(self,name):raise AssertionError('secret read')
  self.assertFalse(runner.build(Poison())['buildAllowed'])
 def test_no_network_process_import_side_effect(self):
  import importlib,sys
  out,err=io.StringIO(),io.StringIO()
  with patch('subprocess.Popen',side_effect=AssertionError('process')),patch('urllib.request.OpenerDirector.open',side_effect=AssertionError('network')),contextlib.redirect_stdout(out),contextlib.redirect_stderr(err):
   importlib.import_module('scripts.aab88_candidate.runner');runner.metadata(POM)
  self.assertEqual(out.getvalue()+err.getvalue(),'')
 def test_downloads_not_retried_or_redirected(self):
  root=Path('artifacts/unblock03-fixtures')/uuid.uuid4().hex;root.mkdir(parents=True)
  import urllib.error,time
  with patch('urllib.request.OpenerDirector.open',side_effect=urllib.error.HTTPError('https://repo.maven.apache.org/maven2/com/google/guava/g/1/g.pom',404,'missing',None,None)) as called:
   r=acquire(root,[{'name':'g.pom','url':'https://repo.maven.apache.org/maven2/com/google/guava/g/1/g.pom','observedSha256':'0'*64}],time.time()+10)
  self.assertEqual(called.call_count,1);self.assertEqual(r['status'],'PUBLIC_METADATA_ACQUISITION_STOP')
 def test_unapproved_url_blocked_before_network(self):
  root=Path('artifacts/unblock03-fixtures')/uuid.uuid4().hex;root.mkdir(parents=True)
  import time
  with patch('urllib.request.OpenerDirector.open',side_effect=AssertionError('network')) as called:
   r=acquire(root,[{'name':'g.pom','url':'https://private.invalid/x','observedSha256':'0'*64}],time.time()+10)
  self.assertEqual(called.call_count,0);self.assertEqual(r['status'],'PUBLIC_METADATA_ACQUISITION_STOP')
