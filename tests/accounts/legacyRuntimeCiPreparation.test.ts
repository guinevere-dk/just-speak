import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
const prep=require('../../scripts/recovery/prepareLegacyRuntimeCi.cjs');
const builder=require('../../scripts/recovery/legacyMaintenancePackage.cjs');
const hash=(text:string)=>crypto.createHash('sha256').update(text).digest('hex');
const clone=(value:any)=>JSON.parse(JSON.stringify(value));
const json=(value:any)=>JSON.stringify(value,null,2)+'\n';
const revision=prep.HELPER_REVISION;
const packages=Object.fromEntries(['account','gateway'].map(role=>[role,builder.buildLegacyMaintenancePackage({repoRoot:process.cwd(),role,recoveryRevision:revision})]));
const smoke="'use strict';\n// Public synthetic preparation fixture, never a server.\n";
const sourceHashes=Object.fromEntries(prep.SOURCE_FILES.map((name:string)=>[name,name.endsWith('/legacyRuntimeSmoke.cjs')?hash(smoke):'a'.repeat(64)]));
const assemble=()=>prep.makePreparation({...packages,smoke,revision,sourceHashes});
const ownedRoots:string[]=[];
function root(){const result=fs.mkdtempSync(path.join(os.tmpdir(),'legacy-ci-prep-fixture-'));ownedRoots.push(result);return result;}
// New fixture evidence is retained; no existing files or failed outputs removed.

test('frozen exact Account and Gateway artifacts produce six bounded public files without installation',()=>{
  const result=assemble();
  expect(Object.keys(result.files).sort()).toEqual(['account-source-package.json','gateway-source-package.json','legacyRuntimeSmoke.cjs','package-lock.json','package.json','preparation-manifest.json']);
  expect(result.manifest.helperRevision).toBe('88c61eef0d943239e56425fd484430baf0145bdd');
  expect(result.manifest.compiler).toBe('6.0.3');
  expect(result.manifest.artifactIds).toEqual(prep.ARTIFACTS);
  expect(result.manifest.runtimeLocks.account.entries).toBe(192);
  expect(result.manifest.runtimeLocks.gateway.entries).toBe(2);
  expect(result.manifest.npmExecuted).toBe(false);
  expect(result.manifest.productionAccess).toBe(false);
  expect(result.manifest.nativeDependenciesVerified).toBe(false);
  for(const [name,entry]of Object.entries(result.manifest.files) as any){expect(entry.sha256).toBe(hash(result.files[name]));expect(entry.bytes).toBe(Buffer.byteLength(result.files[name]));}
  expect(result.files['package-lock.json']).toBe(packages.account.payload['package-lock.json']);
});

test('new output is exclusive, synced and verifies every emitted byte',()=>{
  const base=root(),output=path.join(base,'prepared'),prepared=assemble();
  const receipt=prep.writePreparation(output,prepared);
  expect(receipt.files).toBe(6);expect(receipt.manifestSha256).toBe(hash(prepared.files['preparation-manifest.json']));
  for(const [name,text]of Object.entries(prepared.files))expect(fs.readFileSync(path.join(output,name),'utf8')).toBe(text);
  expect(()=>prep.writePreparation(output,prepared)).toThrow('OUTPUT_NOT_EMPTY');
  expect(fs.readdirSync(output).sort()).toEqual(Object.keys(prepared.files).sort());
});

test('existing empty output works, existing user file is preserved',()=>{
  const base=root(),empty=path.join(base,'empty');fs.mkdirSync(empty);expect(prep.writePreparation(empty,assemble()).files).toBe(6);
  const occupied=path.join(base,'occupied');fs.mkdirSync(occupied);fs.writeFileSync(path.join(occupied,'keep.txt'),'SYNTHETIC_KEEP',{flag:'wx'});
  expect(()=>prep.writePreparation(occupied,assemble())).toThrow('OUTPUT_NOT_EMPTY');
  expect(fs.readFileSync(path.join(occupied,'keep.txt'),'utf8')).toBe('SYNTHETIC_KEEP');
});

test.each(['payload','manifest','helper'])('rejects %s tampering against fixed artifact IDs',kind=>{
  const bad=clone(packages.account);
  if(kind==='payload')bad.payload['package.json']+=' ';
  if(kind==='manifest')bad.manifest.nativeDependenciesVerified=true;
  if(kind==='helper')bad.manifest.helperSources[0].workingSourceOverride=true;
  expect(()=>prep.makePreparation({account:bad,gateway:packages.gateway,smoke,revision,sourceHashes})).toThrow('LEGACY_PACKAGE_');
});

test('smoke hash, revision and bounded source map are mandatory',()=>{
  expect(()=>prep.makePreparation({...packages,smoke:smoke+' ',revision,sourceHashes})).toThrow('SMOKE_HASH');
  expect(()=>prep.makePreparation({...packages,smoke,revision:'HEAD',sourceHashes})).toThrow('REVISION_INPUT');
  expect(()=>prep.makePreparation({...packages,smoke,revision,sourceHashes:{}})).toThrow('REVISION_INPUT');
});

test.each(['http','other-host','username','query','port','encoded-path','file'])('lock rejects %s origin before any installation',kind=>{
  const lock=JSON.parse(packages.account.payload['package-lock.json']),entry=Object.values(lock.packages)[1] as any;
  entry.resolved=({http:'http://registry.npmjs.org/pkg/-/pkg.tgz','other-host':'https://example.invalid/pkg.tgz',username:'https://user@registry.npmjs.org/pkg.tgz',query:'https://registry.npmjs.org/pkg.tgz?token=synthetic',port:'https://registry.npmjs.org:8443/pkg.tgz','encoded-path':'https://registry.npmjs.org/%2e%2e/pkg.tgz',file:'file:./pkg.tgz'} as any)[kind];
  expect(()=>prep.validateRuntimeLock(packages.account.payload['package.json'],json(lock))).toThrow('LOCK_ORIGIN');
});

test.each(['sha1','multiple','invalid','short'])('lock rejects %s integrity',kind=>{
  const lock=JSON.parse(packages.account.payload['package-lock.json']),entry=Object.values(lock.packages)[1] as any;
  entry.integrity=({sha1:'sha1-'+Buffer.alloc(20).toString('base64'),multiple:entry.integrity+' '+entry.integrity,invalid:'sha512-'+'.'.repeat(88),short:'sha512-'+Buffer.alloc(63).toString('base64')} as any)[kind];
  expect(()=>prep.validateRuntimeLock(packages.account.payload['package.json'],json(lock))).toThrow('LOCK_INTEGRITY');
});

test.each(['link','escape','root','scripts','version'])('lock rejects %s mismatch',kind=>{
  const lock=JSON.parse(packages.account.payload['package-lock.json']),pkg=JSON.parse(packages.account.payload['package.json']);
  const key=Object.keys(lock.packages)[1];
  if(kind==='link')lock.packages[key].link=true;
  if(kind==='escape'){lock.packages['node_modules/../escape']=lock.packages[key];delete lock.packages[key];}
  if(kind==='root')lock.packages[''].name='different';
  if(kind==='scripts')pkg.scripts={preinstall:'echo forbidden'};
  if(kind==='version')lock.packages['node_modules/'+Object.keys(pkg.dependencies)[0]].version='0.0.0';
  expect(()=>prep.validateRuntimeLock(json(pkg),json(lock))).toThrow('LEGACY_CI_PREP_LOCK_');
});

test('public env names and PEM marker are allowed; actual synthetic-shaped credentials and private paths fail',()=>{
  expect(prep.publicText("process.env.OPENAI_API_KEY; const marker='-----BEGIN PRIVATE KEY-----';")).toBe(true);
  const forbidden=['sk-proj-'+ 'A'.repeat(40),'ghp_'+'A'.repeat(32),'-----BEGIN PRIVATE KEY-----\n'+'A'.repeat(64)+'\n-----END PRIVATE KEY-----',String.raw`C:\Users\synthetic\private.txt`,'/home/synthetic/private.txt'];
  for(const value of forbidden)expect(()=>prep.publicText(value)).toThrow('PUBLIC_TEXT_SENSITIVE');
});

test('output shape and relative output are rejected without deleting evidence',()=>{
  const base=root();expect(()=>prep.writePreparation('relative',assemble())).toThrow('OUTPUT_ABSOLUTE');
  const output=path.join(base,'bad');expect(()=>prep.writePreparation(output,{files:{'../escape':'bad'}})).toThrow('OUTPUT_SET');
  expect(fs.existsSync(path.join(base,'escape'))).toBe(false);
});

test('wrong HEAD and malformed CLI stop before creating output',()=>{
  const base=root(),output=path.join(base,'never');
  expect(()=>prep.prepareRuntimeCi({repoRoot:process.cwd(),revision:'0'.repeat(40),outputDirectory:output})).toThrow('HEAD_MISMATCH');
  expect(()=>prep.main(['--repo',process.cwd()])).toThrow('CLI');
  expect(fs.existsSync(output)).toBe(false);
});

test('no package execution or install command is present in the prep entrypoint',()=>{
  const source=fs.readFileSync(path.join(process.cwd(),'scripts/recovery/prepareLegacyRuntimeCi.cjs'),'utf8');
  expect(source).not.toMatch(/execFileSync\(['"](?:npm|npx|node|curl|powershell|bash)['"]/);
  expect(source).not.toContain('process.env');
});
