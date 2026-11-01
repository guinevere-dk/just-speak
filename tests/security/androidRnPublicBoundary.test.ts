import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const {publicPath,validatePublicPaths,stageFixture}=require('../../scripts/androidPlayIsolatedStage.cjs');
const {generate}=require('../../scripts/androidPlayPublicManifest.cjs');
const policy=require('../../scripts/androidRnPublicFiles.json');
const prefix='node_modules/react-native/src/private/';
const known=prefix+'utilities/toExtendedError.js';
const sha=(b:string)=>crypto.createHash('sha256').update(b).digest('hex');
test('reviewed root and Debug literal targets are permitted as dependency code only',()=>{
 for(const tail of ['setup/setUpDefaultReactNativeEnvironment.js','utilities/toExtendedError.js','devsupport/rndevtools/setUpFuseboxReactDevToolsDispatcher.js']){
  expect(()=>publicPath({path:prefix+tail,kind:'dependency'})).not.toThrow();
  expect(()=>publicPath({path:prefix+tail,kind:'source'})).toThrow('INPUT_REJECTED');
 }
 expect(Object.keys(policy.files)).toHaveLength(45);expect(policy.reactNativeVersion).toBe('0.86.3');
});
test.each([known.replace('react-native/','other/'),known.replace('react-native/','react-native-0.85/'),known.replace('private/','PRIVATE/'),
 prefix+'unknown.js',prefix+'private.json',prefix+'.env',prefix+'.npmrc',prefix+'credentials.json',prefix+'utilities/../toExtendedError.js',
 '../'+known,'C:/'+known,prefix+'con.js',known.replace('.js','.json'),prefix+'x'.repeat(181)+'.js'])
 ('private/alias/secret escape denied: %s',name=>expect(()=>publicPath({path:name,kind:'dependency'})).toThrow());
test('shared case-fold and prefix collision checks still reject valid public aliases',()=>{
 expect(()=>validatePublicPaths([{path:known,kind:'dependency'},{path:known,kind:'dependency'}])).toThrow('PATH_COLLISION');
 for(const names of [['src/a.ts','src/A.ts'],['src/a.ts','src/a.ts/b.ts']])expect(()=>validatePublicPaths(names.map(path=>({path,kind:'source'})))).toThrow('PATH_COLLISION');
});
const full=require('../../coordination/reports/TASK-019-PLAN.json');
const plan=Object.fromEntries(['mode','status','sourceSha','applicationId','versionName','versionCode','variant','abi','selectors','taskIntent','buildAllowed','signedBuildReady','signingWrapper'].map(k=>[k,full[k]]));
const selection=(metaHash:string,contentHash:string)=>({fixtureRoot:'NOT_PROBED',plan,
 manifest:{sourceSha:plan.sourceSha,files:[{path:'node_modules/react-native/package.json',kind:'dependency',bytes:policy.packageJsonBytes,sha256:metaHash},{path:known,kind:'dependency',bytes:policy.files[known].bytes,sha256:contentHash}]},
 manifestSha256:'0'.repeat(64),limits:{maxFiles:2,maxBytes:1024**3,minFreeBytes:8*1024**3}});
test('copier rejects unpinned RN version metadata and altered internal bytes before filesystem probing',()=>{
 expect(stageFixture(selection('0'.repeat(64),policy.files[known].sha256),{})).toMatchObject({claimed:false,error:'RN_PUBLIC_PROVENANCE'});
 expect(stageFixture(selection(policy.packageJsonSha256,'0'.repeat(64)),{})).toMatchObject({claimed:false,error:'RN_PUBLIC_BYTES_PIN'});
 expect(stageFixture(selection(policy.packageJsonSha256,policy.files[known].sha256),{})).toMatchObject({claimed:false,error:'MANIFEST_HASH_MISMATCH'});
});
test('manifest builder rejects another installed RN version without reading its private implementation',()=>{
 const root=fs.mkdtempSync(path.resolve('artifacts/task-023-rn-version-'));
 fs.mkdirSync(path.join(root,'node_modules/react-native'),{recursive:true});
 fs.writeFileSync(path.join(root,'node_modules/react-native/package.json'),'{"name":"react-native","version":"0.85.0"}');
 const lock=JSON.stringify({packages:{'node_modules/react-native':{version:'0.85.0',integrity:policy.lockIntegrity}}});fs.writeFileSync(path.join(root,'package-lock.json'),lock);
 const r=generate(root,JSON.stringify({sourceSha:'a'.repeat(40),lockSha256:sha(lock),entries:[{path:known,kind:'dependency'}]}));
 expect(r).toMatchObject({manifest:null,error:'RN_PUBLIC_PROVENANCE',phase:'PRECHECK'});
});
test('manifest builder rejects altered internal bytes even with the pinned public package metadata',()=>{
 const root=fs.mkdtempSync(path.resolve('artifacts/task-023-rn-bytes-'));
 const target=path.join(root,known);fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,'SYNTHETIC_TAMPER');
 fs.copyFileSync(path.resolve('node_modules/react-native/package.json'),path.join(root,'node_modules/react-native/package.json'),fs.constants.COPYFILE_EXCL);
 const lock=JSON.stringify({packages:{'node_modules/react-native':{version:policy.reactNativeVersion,integrity:policy.lockIntegrity}}});fs.writeFileSync(path.join(root,'package-lock.json'),lock);
 const r=generate(root,JSON.stringify({sourceSha:'a'.repeat(40),lockSha256:sha(lock),entries:[{path:known,kind:'dependency'}]}));
 expect(r).toMatchObject({manifest:null,error:'RN_PUBLIC_BYTES_PIN',phase:'HASH'});
});
