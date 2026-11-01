import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {Worker} from 'node:worker_threads';
import vm from 'node:vm';
const {stageFixture} = require('../../scripts/androidPlayIsolatedStage.cjs');
const root = path.resolve(__dirname, '../..');
const modulePath = path.join(root, 'scripts/androidPlayIsolatedStage.cjs');
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const records: any[] = [];
const evidence = fs.mkdtempSync(path.join(root, 'artifacts/task-020-evidence-'));
const keys = ['mode', 'status', 'sourceSha', 'applicationId', 'versionName', 'versionCode', 'variant', 'abi',
  'selectors', 'taskIntent', 'buildAllowed', 'signedBuildReady', 'signingWrapper'];
const reviewed = JSON.parse(fs.readFileSync(path.join(root, 'coordination/reports/TASK-019-PLAN.json'), 'utf8'));
const literals: Record<string, string> = {
  'src/sample.ts': 'export const synthetic = true;\n',
  'node_modules/demo/package.json': '{"name":"demo","version":"1.0.0"}\n',
  'node_modules/expo-sqlite/local-maven-repo/expo.modules.sqlite/demo/1/demo-1.pom': '<project>synthetic-public-maven</project>\n',
};
function fixture() {
  const fixtureRoot = fs.mkdtempSync(path.join(root, 'artifacts/task-020-fixture-'));
  const plan = Object.fromEntries(keys.map(key => [key, reviewed[key]]));
  const manifest = {sourceSha: plan.sourceSha, files: Object.entries(literals).map(([name, bytes]) => {
    const target = path.join(fixtureRoot, 'input', name);
    fs.mkdirSync(path.dirname(target), {recursive: true}); fs.writeFileSync(target, bytes, {flag: 'wx'});
    return {path: name, kind: name.startsWith('node_modules/') ? 'dependency' : 'source', bytes: Buffer.byteLength(bytes), sha256: hash(bytes)};
  })};
  const options: any = {fixtureRoot, plan, manifest, manifestSha256: hash(JSON.stringify(manifest)),
    limits: {maxFiles: 3, maxBytes: 4096, minFreeBytes: 8 * 1024 ** 3}};
  return {options, input: path.join(fixtureRoot, 'input'), destination: path.join(fixtureRoot, 'stage')};
}
function pin(f: ReturnType<typeof fixture>) {f.options.manifestSha256 = hash(JSON.stringify(f.options.manifest));}
function snapshot(base: string) {
  const output: any = {};
  const visit = (folder: string) => { for (const name of fs.readdirSync(folder)) {
    const file = path.join(folder, name), stat = fs.lstatSync(file), relative = path.relative(base, file).replaceAll('\\', '/');
    if (stat.isSymbolicLink()) output[relative] = {link: true};
    else if (stat.isDirectory()) visit(file);
    else output[relative] = {sha256: hash(fs.readFileSync(file)), bytes: stat.size, mtimeMs: stat.mtimeMs, nlink: stat.nlink, identity: `${stat.dev}:${stat.ino}`};
  }}; visit(base); return output;
}
function save(label: string, f: ReturnType<typeof fixture>, result: any, extra: any = {}) {
  records.push({label,fixture:path.relative(root, f.options.fixtureRoot).replaceAll('\\','/'),result,...extra});
}
// Probe only new synthetic paths. EPERM is a genuine SKIP, never a mocked pass.
const links = Object.fromEntries(['junction', 'file', 'hardlink'].map(kind => {
  const target = path.join(evidence, 'target-' + kind), alias = path.join(evidence, 'alias-' + kind);
  try {
    if (kind === 'junction') {fs.mkdirSync(target); fs.symlinkSync(target, alias, 'junction');}
    else {fs.writeFileSync(target, 'SYNTHETIC'); if (kind === 'hardlink') fs.linkSync(target, alias); else fs.symlinkSync(target, alias, 'file');}
    return [kind, {available: true}];
  } catch (error) {return [kind, {available: false, code: (error as NodeJS.ErrnoException).code}];}
}));
afterAll(() => fs.writeFileSync(path.join(evidence, 'evidence.json'), JSON.stringify({scope:'SYNTHETIC_ONLY',links,records},null,2)+'\n',{flag:'wx'}));

test('one actual success binds reviewed plan/manifest, uses exclusive physical files, and rejects retry', () => {
  const f = fixture(), before = snapshot(f.input);
  const fixtureModule = {exports: {} as any};
  const writes: string[] = [];
  const wrappedFs = new Proxy(fs, {get(target, key) {
    if (['mkdirSync', 'openSync'].includes(String(key))) return (...args: any[]) => {
      const writing = key === 'mkdirSync' || (Number(args[1]) & (fs.constants.O_WRONLY | fs.constants.O_CREAT)) !== 0;
      if (writing) {expect(args[0].startsWith(f.destination)).toBe(true); writes.push(path.relative(f.destination,args[0]));}
      return (target as any)[key](...args);
    };
    return (target as any)[key];
  }});
  const requireFixture = (name: string) => {
    if (name === 'node:fs') return wrappedFs;
    if (name === 'node:path') return path;
    if (name === 'node:crypto') return {createHash};
    if (name === './androidRnPublicFiles.json') return require('../../scripts/androidRnPublicFiles.json');
    throw Error('FORBIDDEN_CAPABILITY');
  };
  // Use this context's intrinsics so cross-context plain-data prototype identity agrees.
  vm.runInNewContext(fs.readFileSync(modulePath,'utf8'), {module:fixtureModule,require:requireFixture,
    __dirname:path.join(root,'scripts'),Object,Array,Set,Buffer,Reflect,JSON}, {timeout:2000});
  const result = fixtureModule.exports.stageFixture(f.options, {});
  expect(result.status).toBe('STAGE_FIXTURE_PASS'); expect(result.copiedFiles).toBe(3);
  expect(result.copiedBytes).toBe(Object.values(literals).reduce((n,s)=>n+Buffer.byteLength(s),0));
  expect(result.evidenceWritten).toBe(true); expect(result.externalStageAllowed).toBe(false);
  const after = snapshot(f.input), staged = snapshot(f.destination);
  expect(after).toEqual(before);
  for(const [name, prior] of Object.entries(before) as [string,any][]) {
    expect(staged[name]).toMatchObject({sha256:prior.sha256,bytes:prior.bytes,nlink:1});
    expect(staged[name].identity).not.toBe(prior.identity);
  }
  expect(stageFixture(f.options,{})).toMatchObject({status:'BLOCKED_STAGING_ISOLATION',error:'EEXIST',claimed:false});
  expect(snapshot(f.destination)).toEqual(staged);
  save('single-success-and-retry',f,result,{before,after,staged,writes});
});

test('preexisting empty root and sentinel are not reused or modified', () => {
  const f=fixture();fs.mkdirSync(f.destination);
  expect(stageFixture(f.options,{})).toMatchObject({error:'EEXIST',claimed:false});
  const sentinel=path.join(f.destination,'sentinel.txt');fs.writeFileSync(sentinel,'SYNTHETIC_EXISTING');
  const before=snapshot(f.destination),sourceBefore=snapshot(f.input),result=stageFixture(f.options,{});
  expect(result).toMatchObject({error:'EEXIST',claimed:false});expect(snapshot(f.destination)).toEqual(before);
  expect(snapshot(f.input)).toEqual(sourceBefore);save('existing-sentinel',f,result,{before,after:snapshot(f.destination)});
});

test('hash failure preserves verified partial files, source metadata and blocks reuse', () => {
  const f=fixture();f.options.manifest.files[1].sha256='0'.repeat(64);pin(f);
  const before=snapshot(f.input),result=stageFixture(f.options,{});
  expect(result).toMatchObject({status:'BLOCKED_STAGING_ISOLATION',failedPhase:'SOURCE',error:'SOURCE_HASH_MISMATCH',copiedFiles:1,claimed:true,evidenceWritten:true});
  const partial=snapshot(f.destination);expect(partial['src/sample.ts']).toBeDefined();
  expect(snapshot(f.input)).toEqual(before);expect(stageFixture(f.options,{}).error).toBe('EEXIST');
  expect(snapshot(f.destination)).toEqual(partial);save('hash-failure-partial',f,result,{sourceUnchanged:true,partial});
});

test('write interruption keeps zero-byte partial file and failure record without cleanup', () => {
  const f=fixture(),before=snapshot(f.input),original=fs.writeFileSync;
  const spy=jest.spyOn(fs,'writeFileSync').mockImplementation(((fd:any,data:any,...args:any[])=>{
    if(Buffer.isBuffer(data)&&data.toString()===literals['src/sample.ts'])throw Object.assign(Error('not logged'),{code:'ENOSPC'});
    return (original as any)(fd,data,...args);
  }) as any);
  let result:any;try{result=stageFixture(f.options,{});}finally{spy.mockRestore();}
  expect(result).toMatchObject({error:'ENOSPC',failedPhase:'COPY',claimed:true,evidenceWritten:true,copiedFiles:0});
  expect(fs.statSync(path.join(f.destination,'src/sample.ts')).size).toBe(0);
  expect(snapshot(f.input)).toEqual(before);save('write-interruption',f,result,{partial:snapshot(f.destination),sourceUnchanged:true});
});

test('manifest/plan drift, count/bytes/disk limits, missing source and source size reject', () => {
  const f=fixture();
  for(const patch of [{manifestSha256:'0'.repeat(64)}, {plan:{...f.options.plan,sourceSha:'f'.repeat(40)}},
    {plan:{...f.options.plan,variant:'debug'}},{limits:{...f.options.limits,maxFiles:2}},
    {limits:{...f.options.limits,maxBytes:1}},{limits:{...f.options.limits,minFreeBytes:Number.MAX_SAFE_INTEGER}}]) {
    expect(stageFixture({...f.options,...patch},{}).status).toBe('BLOCKED_STAGING_ISOLATION');
    expect(fs.existsSync(f.destination)).toBe(false);
  }
  const missing=fixture();missing.options.manifest.files[0].path='src/missing.ts';pin(missing);
  const missingResult=stageFixture(missing.options,{});expect(missingResult.error).toBe('ENOENT');save('missing-source',missing,missingResult);
  const size=fixture();size.options.manifest.files[0].bytes++;pin(size);
  const sizeResult=stageFixture(size.options,{});expect(sizeResult.error).toBe('SOURCE_UNSAFE');save('size-mismatch',size,sizeResult);
});

test('private/unknown paths, traversal, absolute paths, case duplicates and source/destination escape reject before probing', () => {
  const f=fixture();
  const paths=['../outside.ts','/absolute.ts','C:/outside.ts','src\\sample.ts','src/.env','node_modules/demo/.npmrc',
    'android/google-services.json','android/firebase-private.json','android/credentials.json','android/upload.p12',
    'src/customer.sqlite','assets/voice.wav','android/app/build/outputs/app.aab','src/unknown.bin'];
  for(const name of paths){const manifest={...f.options.manifest,files:[{...f.options.manifest.files[0],path:name}]};
    const result=stageFixture({...f.options,manifest,manifestSha256:hash(JSON.stringify(manifest))},{});
    expect(result.status).toBe('BLOCKED_STAGING_ISOLATION');expect(result.claimed).toBe(false);}
  const manifest={...f.options.manifest,files:[f.options.manifest.files[0],{...f.options.manifest.files[0],path:'src/SAMPLE.ts'}]};
  expect(stageFixture({...f.options,manifest,manifestSha256:hash(JSON.stringify(manifest))},{}).error).toBe('PATH_COLLISION');
  const spy=jest.spyOn(fs,'lstatSync').mockImplementation(()=>{throw Error('UNEXPECTED_PROBE');});
  try{for(const fixtureRoot of ['relative',root,path.join(root,'node_modules'),f.input,f.destination,'C:\\b\\not-authorized'])
    expect(stageFixture({...f.options,fixtureRoot},{}).error).toBe('FIXTURE_SCOPE_REQUIRED');}
  finally{spy.mockRestore();}
});

test('secret/execute argument and environment getters never run; stage has no child/network capabilities', () => {
  const f=fixture();let reads=0;
  const secret=()=>{reads++;throw Error('PRIVATE_VALUE');};
  for(const name of ['signing','firebase','execute','bundleInternalPlayRelease','privatePath']){
    expect(stageFixture(Object.defineProperty({...f.options},name,{enumerable:true,get:secret}),{}).error).toBe('ARGUMENT_REJECTED');
    const plan=Object.defineProperty({...f.options.plan},name,{enumerable:true,get:secret});
    expect(stageFixture({...f.options,plan},{}).error).toBe('ARGUMENT_REJECTED');
  }
  for(const name of ['PLAY_UPLOAD_SIGNING_STORE_FILE','FIREBASE_CONFIG','SIGNING','KEYSTORE_PATH','PRIVATE_FILE','EXECUTE','bundleInternalPlayRelease','NODE_OPTIONS'])
    expect(stageFixture(f.options,Object.defineProperty({},name,{enumerable:true,get:secret})).error).toBe('ENVIRONMENT_REJECTED');
  expect(reads).toBe(0);expect(fs.existsSync(f.destination)).toBe(false);
});

test('two actual workers race for one unused root: exactly one claim, both stop on deliberate manifest fault', async () => {
  const f=fixture();f.options.manifest.files[1].sha256='0'.repeat(64);pin(f);
  const before=snapshot(f.input),barrier=new SharedArrayBuffer(4),workers:Worker[]=[];
  const workerCode=`const {parentPort,workerData}=require('node:worker_threads'); const stage=require(workerData.modulePath); parentPort.postMessage('ready'); Atomics.wait(new Int32Array(workerData.barrier),0,0); parentPort.postMessage(stage.stageFixture(workerData.options,{}));`;
  const ready:Promise<void>[]=[],done:Promise<any>[]=[];
  for(let i=0;i<2;i++){
    const w=new Worker(workerCode,{eval:true,workerData:{modulePath,options:f.options,barrier},env:{}});workers.push(w);
    ready.push(new Promise((resolve,reject)=>{w.on('message',m=>{if(m==='ready')resolve();});w.once('error',reject);}));
    done.push(new Promise((resolve,reject)=>{let result:any;w.on('message',m=>{if(m!=='ready')result=m;});w.once('error',reject);w.once('exit',code=>code===0?resolve(result):reject(Error('WORKER_FAILED')));}));
  }
  try{await Promise.all(ready);Atomics.store(new Int32Array(barrier),0,1);Atomics.notify(new Int32Array(barrier),0,2);
    const results=await Promise.all(done);expect(results.filter(r=>r.claimed)).toHaveLength(1);
    expect(results.map(r=>r.error).sort()).toEqual(['EEXIST','SOURCE_HASH_MISMATCH']);
    expect(snapshot(f.input)).toEqual(before);save('parallel-claim',f,results,{sourceUnchanged:true,partial:snapshot(f.destination)});
  }finally{await Promise.all(workers.map(w=>w.terminate()));}
});

for(const kind of ['junction','file','hardlink']) (links[kind].available?test:test.skip)(`actual ${kind} cannot redirect source`,()=>{
  const f=fixture(),source=path.join(f.input,'src/sample.ts');
  if(kind==='junction'){
    fs.renameSync(path.join(f.input,'src'),path.join(f.options.fixtureRoot,'redirect'));
    fs.symlinkSync(path.join(f.options.fixtureRoot,'redirect'),path.join(f.input,'src'),'junction');
  }else{
    const target=path.join(f.options.fixtureRoot,'public-target.ts');fs.renameSync(source,target);
    if(kind==='file')fs.symlinkSync(target,source,'file');else fs.linkSync(target,source);
  }
  const result=stageFixture(f.options,{});expect(result.status).toBe('BLOCKED_STAGING_ISOLATION');
  expect(result.copiedFiles).toBe(0);save('actual-link-'+kind,f,result);
});
