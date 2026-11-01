import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
const planner=require('../../scripts/androidPlayShortWorkspacePlan.cjs');
const fx=require('../helpers/task016Fixture.cjs');
const records:any[]=[];
afterAll(()=>{const root=fs.mkdtempSync(path.resolve('artifacts/task-016-evidence-'));fs.writeFileSync(path.join(root,'cases.json'),JSON.stringify(records,null,2));});
test('default and explicit CLI are planning only',()=>{
 expect(planner.parseArgs([])).toBe('C:\\b\\t16');
 expect(planner.pathModel('C:\\b\\t16')).toMatchObject({nodeModulesPrefixLength:21,relativeLengthLimit:218,savedCharacters:106,existence:'NOT_CHECKED'});
 expect(planner.base()).toMatchObject({candidatePathCreated:false,candidateReserved:false,fileCopyCount:0,buildAllowed:false,SIGNED_AAB:false,PLAY_UPLOAD:false,PRODUCTION_GO:false});
});
test.each(['--execute','--create','--copy','--build','--sign','--resume','--cleanup','--force','--approve','--candidate','--unknown'])('reject %s',arg=>expect(()=>planner.parseArgs([arg])).toThrow());
test.each(['c:\\b\\t16','C:\\B\\t16','C:\\b\\..\\t16','C:\\con\\x','C:\\b\\nul','C:\\b\\t16.','C:/b/t16','\\\\host\\share','C:\\','C:relative','C:\\b\\x:stream','C:\\b\\x '])('reject noncanonical string %s',candidate=>expect(()=>planner.pathModel(candidate)).toThrow());
test('path planning performs no filesystem lookup, including nonexistent or aliased targets',()=>{
 const spies=['statSync','lstatSync','realpathSync','accessSync','mkdirSync','writeFileSync'].map(name=>jest.spyOn(fs,name as any).mockImplementation(()=>{throw Error('UNEXPECTED_IO');}));
 try{expect(planner.pathModel('Z:\\fake\\t16').aliasesLinksJunctionsAcl).toBe('NOT_VERIFIED');}finally{spies.forEach(s=>s.mockRestore());}
});
test('long path bound is arithmetic and never native compatibility',()=>{
 const p=planner.pathModel('C:\\'+ 'x'.repeat(70));expect(p.relativeLengthLimit).toBeLessThan(180);expect(p.remainingLongPaths.max).toBe(33733);
 expect(()=>planner.pathModel('C:\\'+'x'.repeat(90))).toThrow();
});
test('independent exclusive byte copy preserves source hash and mtime; token cannot be reused',()=>{
 const f=fx.fixture(),before=fx.snapshot(f);expect(fx.copy(f,before).files).toBe(4);
 expect(fx.snapshot(f)).toEqual(before);expect(()=>fx.copy(f,before)).toThrow();
 records.push({case:'physical-independent',before,after:fx.snapshot(f),result:'PASS',files:4});
});
test.each(['cancel','permission','mutation'])('partial %s is preserved and cannot resume',kind=>{
 const f=fx.fixture(),before=fx.snapshot(f);
 expect(()=>fx.copy(f,before,(n:number)=>{if(n===1){if(kind==='mutation')fs.appendFileSync(path.join(f.source,'public.txt'),'CHANGED');else throw Object.assign(Error(kind),{code:kind==='permission'?'EACCES':'CANCELLED'});}})).toThrow();
 expect(fs.existsSync(path.join(f.target,'package.json'))).toBe(true);
 expect(()=>fx.copy(f,fx.snapshot(f))).toThrow();
 if(kind!=='mutation')expect(fx.snapshot(f)).toEqual(before);
 records.push({case:kind,permissionFault:kind==='permission'?'INJECTED_NOT_REAL_ACL':null,before,after:fx.snapshot(f),partialPreserved:true});
});
test('immutable source snapshot rejects prior mutation before claim',()=>{
 const f=fx.fixture(),before=fx.snapshot(f);fs.appendFileSync(path.join(f.source,'public.txt'),'x');
 expect(()=>fx.copy(f,before)).toThrow('SOURCE_DRIFT');expect(fs.existsSync(f.target)).toBe(false);
});
test.each(['hardlink','symlink','junction'])('reject %s without modifying target/source',kind=>{
 const f=fx.fixture();
 if(kind==='hardlink')fs.linkSync(path.join(f.source,'public.txt'),path.join(f.base,'linked'));
 else if(kind==='symlink'){const link=path.join(f.source,'linked.txt');fs.symlinkSync(path.join(f.source,'public.txt'),link,'file');f.files.push('linked.txt');}
 else {const link=path.join(f.source,'linked');fs.symlinkSync(path.join(f.source,'node_modules'),link,'junction');f.files.push('linked/@task016/rn/package.json');}
 const before=fx.snapshot(f);expect(()=>fx.copy(f,before)).toThrow('LINK');expect(fx.snapshot(f)).toEqual(before);expect(fs.existsSync(f.target)).toBe(false);
 records.push({case:kind,before,after:fx.snapshot(f)});
});
test('standard Node nested resolution succeeds inside independent clone and exposes parent fallback',()=>{
 const f=fx.fixture(),before=fx.snapshot(f);fx.copy(f,before);
 // Only synthetic package names can resolve; no real RN/Expo package execution.
 const temp=path.join(f.base,'temp');fs.mkdirSync(temp);
 const env={NODE_ENV:'test' as const,PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,WINDIR:process.env.WINDIR,TEMP:temp,TMP:temp};
 const code="const r=require('node:module').createRequire(process.cwd()+'/package.json');console.log(JSON.stringify([r.resolve('@task016/rn/package.json'),r.resolve('@task016/plugin/package.json',{paths:[r.resolve('@task016/rn/package.json')]} )]));";
 function resolveAt(cwd:string){const r=spawnSync(process.execPath,['-e',code],{cwd,env,encoding:'utf8',windowsHide:true,timeout:10000});expect(r.status).toBe(0);return JSON.parse(r.stdout);}
 const local=resolveAt(f.target);expect(local.every((p:string)=>p.startsWith(f.target+path.sep))).toBe(true);
 fx.put(path.join(f.base,'node_modules/@task016/rn/package.json'),'{}');fx.put(path.join(f.base,'node_modules/@task016/plugin/package.json'),'{}');
 const incomplete=path.join(f.base,'incomplete');fs.mkdirSync(incomplete);fx.put(path.join(incomplete,'package.json'),'{}');
 const fallback=resolveAt(incomplete);expect(fallback.every((p:string)=>!p.startsWith(incomplete+path.sep))).toBe(true);
 expect(fx.snapshot(f)).toEqual(before);
 records.push({case:'standard-node',local:local.map((p:string)=>path.relative(f.base,p)),fallback:fallback.map((p:string)=>path.relative(f.base,p)),fallbackAdmission:'REJECTED',environmentNames:Object.keys(env),before,after:fx.snapshot(f)});
});
