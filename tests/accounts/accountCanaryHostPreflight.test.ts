const {inspect}=require('../../scripts/accountCanaryHostPreflight.cjs');
const source='a'.repeat(40),path='/etc/secrets/verory-auth-verifier.json';
function fixture(){const calls:string[]=[];return {calls,env:{RENDER_SERVICE_ID:'srv-dapr62s9v7es739l8ejg',GOOGLE_APPLICATION_CREDENTIALS:path,OPENAI_UPSTREAM_MODE:'live',OPENAI_LIVE_AUTHORIZED:'1',BETA_GLOBAL_CONCURRENCY:'3',
  VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON:JSON.stringify(['b'.repeat(64)]),VERORY_ACCOUNT_CANARY_INSTALLS_SHA256_JSON:JSON.stringify(['c'.repeat(64)]),UNRELATED_PRIVATE_TOKEN:'must-not-be-read'},
  fs:{constants:{R_OK:4},accessSync:(p:string)=>calls.push('access:'+p),statSync:(p:string)=>{calls.push('stat:'+p);return {isFile:()=>true};},
    readFileSync:(p:string)=>{calls.push('read:'+p);if(p!=='/proc/self/mountinfo')throw Error('credential-read-forbidden');return '1 2 0:1 / /var/data rw - ext4 /dev/disk rw';},
    statfsSync:(p:string)=>{calls.push('statfs:'+p);return {blocks:262144,bavail:200000,bsize:4096};}}};}
const run=(f:any)=>inspect({env:f.env,fs:f.fs,platform:'linux',nodeMajor:24,source,expectedSource:source});
test('one read-only host check returns disk/credential metadata without bytes, DBs, tokens or networks',()=>{
  const f=fixture(),r=run(f);expect(r.hostReady).toBe(true);expect(r.singleTargetAllowlistFormat).toBe(true);
  expect(r.ownedIdentityAndStrictInstallProofVerified).toBe(false);expect(r.credentialBytesRead).toBe(false);expect(r.databaseOpened).toBe(false);
  expect(f.calls.filter((v:string)=>v.startsWith('read:'))).toEqual(['read:/proc/self/mountinfo']);
  expect(JSON.stringify(r)).not.toContain('must-not-be-read');expect(JSON.stringify(r)).not.toContain('b'.repeat(64));
  Object.defineProperty(f.env,'OPENAI_API_KEY',{get:()=>{throw Error('secret-env-read-forbidden');}});expect(run(f).hostReady).toBe(true);
});
test('wrong service or pointer is rejected before any filesystem inspection',()=>{
  for(const field of ['RENDER_SERVICE_ID','GOOGLE_APPLICATION_CREDENTIALS']){const f=fixture();(f.env as any)[field]='wrong';expect(run(f).hostReady).toBe(false);expect(f.calls).toEqual([]);}
});
test('credential access refusal is not retried through a contents read or another path',()=>{
  const f=fixture();f.fs.accessSync=()=>{f.calls.push('denied');throw Error('denied');};const r=run(f);
  expect(r.checks.credentialReadable).toBe(false);expect(f.calls.filter(v=>v==='denied')).toHaveLength(1);expect(f.calls).not.toContain('stat:'+path);
});
test('missing/zero disk, source mismatch, emulator and widened targets cannot be called ready',()=>{
  const f=fixture();f.fs.statfsSync=()=>({blocks:262144,bavail:0,bsize:4096});expect(run(f).hostReady).toBe(false);
  expect(inspect({env:f.env,fs:f.fs,platform:'linux',nodeMajor:24,source:'wrong',expectedSource:source}).checks.exactSource).toBe(false);
  (f.env as any).FIREBASE_AUTH_EMULATOR_HOST='local';expect(run(f).checks.emulatorAbsent).toBe(false);
  f.env.VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON=JSON.stringify(['b'.repeat(64),'d'.repeat(64)]);expect(run(f).singleTargetAllowlistFormat).toBe(false);
});
