import {readAccountCanaryConfig,accountCanaryRuntimeFromEnv,createAccountCanaryComposition,CANARY_ROOT,CANARY_SERVICE_ID} from '../../src/server/accounts/accountCanaryRuntime';
const env:Record<string,string>={VERORY_ACCOUNT_CANARY_ENABLED:'1',VERORY_ACCOUNT_CANARY_TARGET_SERVICE_ID:CANARY_SERVICE_ID,VERORY_ACCOUNT_CANARY_PERSISTENT_ROOT:CANARY_ROOT,
  RENDER_SERVICE_ID:CANARY_SERVICE_ID,BETA_PERSISTENT_ROOT:'/var/data',OPENAI_UPSTREAM_MODE:'live',OPENAI_LIVE_AUTHORIZED:'1',VERORY_ACCOUNT_AUTH_ENABLED:'0',GOOGLE_APPLICATION_CREDENTIALS:'/etc/secrets/synthetic.json',
  VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON:JSON.stringify(['a'.repeat(64)]),VERORY_ACCOUNT_CANARY_INSTALLS_SHA256_JSON:JSON.stringify(['b'.repeat(64)])};
test('disabled canary performs no resource/credential work even with invalid other settings',()=>{
  expect(readAccountCanaryConfig({})).toBeUndefined();expect(accountCanaryRuntimeFromEnv({GOOGLE_APPLICATION_CREDENTIALS:'synthetic-unread'},undefined,undefined)).toBeUndefined();
  expect(readAccountCanaryConfig({...env,VERORY_ACCOUNT_CANARY_ENABLED:'0',VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON:'bad'})).toBeUndefined();
});
test('activation requires the exact target/root, an inactive general account runtime and bounded non-secret hashed allowlists',()=>{
  expect(readAccountCanaryConfig(env)).toMatchObject({root:CANARY_ROOT,identities:['a'.repeat(64)],installs:['b'.repeat(64)]});
  for(const change of [{VERORY_ACCOUNT_CANARY_ENABLED:'true'},{VERORY_ACCOUNT_CANARY_TARGET_SERVICE_ID:'another-service'},{RENDER_SERVICE_ID:'another-host'},
    {VERORY_ACCOUNT_CANARY_PERSISTENT_ROOT:'/var/data/just-speak'},{VERORY_ACCOUNT_AUTH_ENABLED:'1'},
    {OPENAI_UPSTREAM_MODE:'mock'},{OPENAI_LIVE_AUTHORIZED:'0'},{FIREBASE_AUTH_EMULATOR_HOST:'localhost:9099'},
    {GOOGLE_APPLICATION_CREDENTIALS:'/etc/secrets/../synthetic.json'},{VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON:'["unverified-uid"]'},
    {VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON:JSON.stringify(['a'.repeat(64),'b'.repeat(64)])},
    {VERORY_ACCOUNT_CANARY_INSTALLS_SHA256_JSON:JSON.stringify(['a'.repeat(64),'b'.repeat(64)])},
    {VERORY_ACCOUNT_CANARY_INSTALLS_SHA256_JSON:'[]'},{VERORY_ACCOUNT_CANARY_INSTALLS_SHA256_JSON:JSON.stringify(['a'.repeat(64),'b'.repeat(64),'c'.repeat(64)])}]){
    expect(()=>readAccountCanaryConfig({...env,...change})).toThrow('CANARY_CONFIGURATION_INVALID');
  }
});
test('composition refuses a second account/device or duplicate entries before touching dependencies',()=>{
  for(const lists of [{identities:['a','b'],installs:['c']},{identities:['a'],installs:['b','c']},{identities:['a','a'],installs:['b']}])
    expect(()=>createAccountCanaryComposition({...lists} as any)).toThrow('CANARY_CONFIGURATION_INVALID');
});
test('unsupported host or absent operating installation store fails before opening canary databases',()=>{
  expect(()=>accountCanaryRuntimeFromEnv(env,undefined,undefined)).toThrow(process.platform==='win32'?'CANARY_PLATFORM_UNSUPPORTED':'CANARY_INSTALL_STORE_UNAVAILABLE');
});
