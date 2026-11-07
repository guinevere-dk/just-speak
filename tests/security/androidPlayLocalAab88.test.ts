import fs from 'node:fs';
import path from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
const candidate=require('../../scripts/androidPlayLocalAab88/launcher.cjs');
const preflight=require('../../scripts/androidPlayPreflight.cjs');
const root=path.resolve(__dirname,'../..');
const records:any[]=[];
const evidence=fs.mkdtempSync(path.join(root,'artifacts/local-aab88-path01-evidence-'));
function fixture(scenario='success',linkSelected=false) {
 const fixtureRoot=fs.mkdtempSync(path.join(root,'artifacts/task-020-local-aab88-'));
 for (const [name,bytes] of Object.entries(candidate.literals)) {
  const p=path.join(fixtureRoot,'input',name);fs.mkdirSync(path.dirname(p),{recursive:true});if(linkSelected && name==='src/fixture.ts'){const target=path.join(fixtureRoot,'synthetic-target.ts');fs.writeFileSync(target,bytes as string,{flag:'wx'});fs.symlinkSync(target,p,'file');}else fs.writeFileSync(p,bytes as string,{flag:'wx'});
 }
 const options={mode:'fixture',fixtureRoot,scenario,preflightOptions:{sourceSha:candidate.APP_SHA,
  outputRoot:path.join(root,'.local-beta/play-candidates',randomUUID().replaceAll('-','')),variant:'internalPlayRelease',
  abi:'arm64-v8a',versionName:'1.1.9',versionCode:88,packageName:'com.justspeak.app',
  flags:Object.fromEntries(preflight.REQUIRED_FLAGS.map((k:string)=>[k,true]))}};
 // Explicit synthetic Git observations; real Preflight/ReleasePlan read public contracts.
 const deps={repository:root,environment:{},git:(action:string)=>{
  if(action==='head')return candidate.APP_SHA;if(action==='branch')return preflight.APPROVED_BRANCH;
  if(action==='dirty')return false;if(['tracked','ignored'].includes(action))return true;throw Error('UNEXPECTED');}};
 return {options,deps,run:()=>candidate.run(options,deps)};
}
function save(label:string,f:any,result:any) {records.push({label,fixture:path.relative(root,f.options.fixtureRoot).replaceAll('\\','/'),result});}
afterAll(()=>fs.writeFileSync(path.join(evidence,'fixture-evidence.json'),JSON.stringify({scope:'SYNTHETIC_ONLY',gitObservations:'MOCKED',records},null,2)+'\n',{flag:'wx'}));
test('actual physical copy and child process environment; duplicate claim refused',()=>{
 const f=fixture(),before=fs.statSync(path.join(f.options.fixtureRoot,'input/src/fixture.ts'));
 const r=f.run();save('physical-success',f,r);expect(r.status).toBe('FIXTURE_VERIFIED');expect(r.buildAllowed).toBe(false);expect(r.AAB_READY).toBe(false);
 const after=fs.statSync(path.join(f.options.fixtureRoot,'input/src/fixture.ts'));
 expect(after.mtimeMs).toBe(before.mtimeMs);expect(after.ino).toBe(before.ino);
 const clone=fs.statSync(path.join(f.options.fixtureRoot,'stage/src/fixture.ts'));expect(clone.ino).not.toBe(before.ino);expect(clone.nlink).toBe(1);
 const child=JSON.parse(fs.readFileSync(path.join(f.options.fixtureRoot,'stage/evidence/child-observation.json'),'utf8'));
 expect(child.allEnvironmentPathsMatch).toBe(true);expect(child.inheritedCredentialNames).toBe(false);
 const duplicate=f.run();save('duplicate',f,duplicate);expect(duplicate.status).toBe('STAGE_STOP');expect(duplicate.stage.error).toBe('EEXIST');
});
test('source tamper produces preserved partial claim without a child',()=>{
 const f=fixture();fs.writeFileSync(path.join(f.options.fixtureRoot,'input/src/fixture.ts'),'TAMPER');
 const r=f.run();save('source-tamper',f,r);expect(r.status).toBe('STAGE_STOP');expect(r.stage.claimed).toBe(true);
 expect(fs.existsSync(path.join(f.options.fixtureRoot,'stage/stage-result.json'))).toBe(true);expect(fs.existsSync(path.join(f.options.fixtureRoot,'stage/execution-claim.json'))).toBe(false);
});
test('child interruption preserves copies and rejects retry',()=>{
 const f=fixture('interrupt'),r=f.run();save('interrupt',f,r);expect(r.status).toBe('CHILD_STOP');expect(r.childExitCode).toBe(23);
 expect(fs.existsSync(path.join(f.options.fixtureRoot,'stage/execution-claim.json'))).toBe(true);expect(f.run().status).toBe('STAGE_STOP');
});
test('post-copy mutation is rejected by real verifier',()=>{
 const f=fixture();expect(f.run().status).toBe('FIXTURE_VERIFIED');fs.appendFileSync(path.join(f.options.fixtureRoot,'stage/src/fixture.ts'),'x');
 expect(()=>candidate.verifyFixture(f.options.fixtureRoot)).toThrow('LOCAL_CANDIDATE_REJECTED');save('post-copy-tamper',f,{status:'VERIFICATION_REJECTED'});
});
test('Build is NO_GO before secret getter/environment or IO',()=>{
 const options=Object.defineProperty({mode:'Build'},'password',{enumerable:true,get(){throw Error('SECRET_READ');}});
 expect(candidate.run(options).status).toBe('NO_GO');expect(candidate.run({mode:'Build',execute:true}).buildAllowed).toBe(false);
});
test('arbitrary roots, SHA/selector drift, getters and executable modes reject',()=>{
 const f=fixture();expect(candidate.run({...f.options,fixtureRoot:root},f.deps).status).toBe('CANDIDATE_STOP');
 expect(candidate.run({...f.options,mode:'execute'},f.deps).status).toBe('CANDIDATE_STOP');
 expect(candidate.run({...f.options,preflightOptions:{...f.options.preflightOptions,sourceSha:'a'.repeat(40)}},f.deps).status).toBe('CANDIDATE_STOP');
 expect(candidate.run({...f.options,preflightOptions:{...f.options.preflightOptions,variant:'debug'}},f.deps).status).toBe('CANDIDATE_STOP');
 const opts=Object.defineProperty({...f.options},'fixtureRoot',{get(){throw Error('SECRET_READ');},enumerable:true});expect(candidate.run(opts,f.deps).status).toBe('CANDIDATE_STOP');
 expect(()=>candidate.verifyFixture(root)).toThrow('LOCAL_CANDIDATE_REJECTED');
});
test('inspect composes the existing plan without stage or child',()=>{
 const f=fixture(),r=candidate.run({mode:'inspect',preflightOptions:f.options.preflightOptions},f.deps);
 expect(r.status).toBe('INSPECT_ONLY');expect(r.taskIntent).toBe(':app:bundleInternalPlayRelease');expect(fs.existsSync(path.join(f.options.fixtureRoot,'stage'))).toBe(false);
});
const caps:any={};for(const kind of ['file','junction','hardlink']) {
 const area=fs.mkdtempSync(path.join(root,'artifacts/task-020-local-aab88-linkprobe-'));
 try {const target=path.join(area,'target'),alias=path.join(area,'alias');
  if(kind==='junction'){fs.mkdirSync(target);fs.symlinkSync(target,alias,'junction');}
  else {fs.writeFileSync(target,'SYNTHETIC');if(kind==='hardlink')fs.linkSync(target,alias);else fs.symlinkSync(target,alias,'file');}
  caps[kind]=true;
 }catch{caps[kind]=false;}
}
for(const kind of ['file','junction','hardlink']) (caps[kind]?test:test.skip)(`real ${kind} boundary rejects without escaping`,()=>{
 const f=fixture();
 if(kind==='junction') {
  const selected=path.join(f.options.fixtureRoot,'input/src'),target=path.join(f.options.fixtureRoot,'synthetic-src');
  fs.renameSync(selected,target);fs.symlinkSync(target,selected,'junction');
  const r=f.run();expect(r.status).toBe('STAGE_STOP');expect(r.stage.error).toBe('ANCESTRY_UNSAFE');save('junction',f,r);
 }else {
  const source=path.join(f.options.fixtureRoot,'input/src/fixture.ts');
  if(kind==='hardlink')fs.linkSync(source,path.join(f.options.fixtureRoot,'alias.ts'));
  else {const linked=fixture('success',true),r=linked.run();expect(r.status).toBe('STAGE_STOP');save('file-link-rejected',linked,r);return;}
  const r=f.run();expect(r.status).toBe('STAGE_STOP');save(kind,f,r);
 }
});
afterAll(()=>{fs.writeFileSync(path.join(evidence,'link-capabilities.json'),JSON.stringify(caps),{flag:'wx'});});
