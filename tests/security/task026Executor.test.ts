const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {checkEntries,cleanEnvironment,debugPlan,fixture}=require('../../scripts/task026Executor.cjs');
const fixtures=path.resolve(__dirname,'../../artifacts/task-026-executor-fixtures');
beforeAll(()=>fs.mkdirSync(fixtures,{recursive:true}));
const entry=(name='App.tsx',content='synthetic')=>({path:name,kind:'source',bytes:Buffer.byteLength(content),sha256:crypto.createHash('sha256').update(content).digest('hex'),content});
const fresh=(entries:any[])=>fixture('t-'+crypto.randomBytes(12).toString('hex'),entries);
test('shared real copier creates independent physical files with exact hash',()=>{
  const f=fresh([entry()]),r=f.run();expect(r.status).toBe('PUBLIC_STAGE_PASS');expect(r.copiedFiles).toBe(1);expect(r.files[0].sourceIdentity).not.toBe(r.files[0].destinationIdentity);
  expect(fs.readFileSync(path.join(f.dest,'App.tsx'),'utf8')).toBe('synthetic');
});
test('an existing destination is never overwritten and partial files persist',()=>{
  const f=fresh([entry(),entry('index.ts')]);fs.writeFileSync(path.join(f.dest,'index.ts'),'existing');
  const r=f.run();expect(r.status).toBe('PUBLIC_STAGE_FAILED');expect(r.copiedFiles).toBe(1);expect(fs.readFileSync(path.join(f.dest,'index.ts'),'utf8')).toBe('existing');expect(fs.existsSync(path.join(f.dest,'App.tsx'))).toBe(true);
});
test('source hash drift blocks without destination bytes',()=>{
  const f=fresh([entry()]);fs.writeFileSync(path.join(f.source,'App.tsx'),'different');expect(f.run()).toMatchObject({status:'PUBLIC_STAGE_FAILED',copiedFiles:0});
});
test('repeat copy is not resumed',()=>{const f=fresh([entry()]);expect(f.run().status).toBe('PUBLIC_STAGE_PASS');expect(f.run()).toMatchObject({status:'PUBLIC_STAGE_FAILED',copiedFiles:0});});
test.each(['../App.tsx','/App.tsx','App.tsx:stream','.env','private/key.pem','android/google-services.json','node_modules/x/file.db'])('secret or escaped path rejected before fixture creation: %s',(name)=>{
  expect(()=>checkEntries([entry(name)],fixtures)).toThrow();
});
test('oversize, invalid hash and case collision are rejected before copy',()=>{
  expect(()=>checkEntries([{...entry(),bytes:17*1024**2}],fixtures)).toThrow();
  expect(()=>checkEntries([{...entry(),sha256:'bad'}],fixtures)).toThrow();
  expect(()=>checkEntries([entry(),entry('app.tsx')],fixtures)).toThrow();
});
const tools={java:path.resolve('synthetic-tools/java.exe'),gradle:path.resolve('synthetic-tools/gradle.jar'),node:process.execPath,sdk:path.resolve('synthetic-tools/sdk')};
test('child env inherits no secret, NODE_OPTIONS, Gradle init or original profile',()=>{
  const env=cleanEnvironment(fixtures,tools);expect(env).not.toHaveProperty('NODE_OPTIONS');expect(env).not.toHaveProperty('JAVA_TOOL_OPTIONS');expect(env).not.toHaveProperty('PLAY_UPLOAD_KEY');
  for(const k of ['TEMP','TMP','HOME','USERPROFILE','GRADLE_USER_HOME','ANDROID_USER_HOME','npm_config_cache','METRO_CACHE'])expect(env[k].startsWith(fixtures+path.sep)).toBe(true);
});
test('stage failure and missing offline inputs prohibit Gradle planning',()=>{
  expect(()=>debugPlan(fixtures,tools,'PUBLIC_STAGE_FAILED',()=>true)).toThrow('STAGE_REQUIRED');
  expect(()=>debugPlan(fixtures,tools,'PUBLIC_STAGE_PASS',()=>false)).toThrow('DEBUG_BLOCKED_MISSING_OFFLINE_TOOL_DEPS');
});
test('only one offline Debug task, never wrapper/download/Release',()=>{
  const p=debugPlan(fixtures,tools,'PUBLIC_STAGE_PASS',()=>true);expect(p.args.filter((x:string)=>x.startsWith(':'))).toEqual([':app:bundleDebug']);expect(p.args).toContain('--offline');expect(p.args.join(' ')).not.toMatch(/Release|dry-run|wrapper/);
});
test('relative executable paths cannot reach child execution',()=>{expect(()=>cleanEnvironment(fixtures,{...tools,java:'java.exe'})).toThrow('TOOL_PATH');});
test('fixture scope is fixed inside ignored artifacts',()=>{expect(()=>fixture('../outside',[entry()])).toThrow('FIXTURE_REJECTED');});
test('production CLI rejects root/manifest/execution overrides without external writes',()=>{
  const {spawnSync}=require('node:child_process');
  const r=spawnSync(process.execPath,[path.resolve(__dirname,'../../scripts/task026Executor.cjs'),'--root','elsewhere'],{encoding:'utf8'});
  expect(r.status).toBe(1);expect(r.stderr).toContain('TASK026_EXECUTOR_STOP');
});
test('unqualified native fixture cannot enter production ACL mutation',()=>{
  const script=fs.readFileSync(path.resolve(__dirname,'../../scripts/task026Run.ps1'),'utf8');
  const missing=script.indexOf("throw 'NATIVE_EXECUTOR_NOT_QUALIFIED'"),write=script.indexOf('Set-Acl -LiteralPath $parentPath');
  expect(missing).toBeGreaterThan(0);expect(write).toBeGreaterThan(missing);
  expect(script).toContain("throw 'NATIVE_QUALIFICATION_CODE_DRIFT'");
});
