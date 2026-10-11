import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,lstatSync,rmSync,readdirSync} from 'fs';
import {tmpdir} from 'os';import {join,basename} from 'path';
import {isStrictDescendant} from '../helpers/tempPath';
import {readStagingFreeOnlyConfig,prepareStagingStoreDirectory,openStagingFreeOnlyRuntime} from '../../src/server/accounts/freeOnlyStagingRuntime';
import {runAccountStaging} from '../../src/server/runAccountStaging';
const env:Record<string,string>={VERORY_STAGING_FREE_ONLY_AUTHORIZED:'1',BETA_ENV:'test',OPENAI_UPSTREAM_MODE:'mock',OPENAI_LIVE_AUTHORIZED:'0',
  VERORY_ACCOUNT_AUTH_ENABLED:'1',VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED:'1',FIREBASE_PROJECT_ID:'verory',BETA_BIND_HOST:'0.0.0.0',BETA_AUTH_ENABLED:'1',
  BETA_PERSISTENT_ROOT:'/var/data',BETA_STORE_PATH:'/var/data/verory-staging/gateway.sqlite',VERORY_ACCOUNT_PERSISTENT_ROOT:'/var/data/verory-staging',
  VERORY_ACCOUNT_STORE_PATH:'/var/data/verory-staging/accounts.sqlite',GOOGLE_APPLICATION_CREDENTIALS:'/etc/secrets/synthetic.json',
  GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON:'synthetic-placeholder-only'};
const cleanup=(mount:string)=>{if(!isStrictDescendant(tmpdir(),mount)||!basename(mount).startsWith('verory-stage-config-'))throw Error('INVALID_TEST_CLEANUP');rmSync(mount,{recursive:true,force:true});};
test('staging public config requires explicit authorization, fixed isolated paths and mock-only provider gates',()=>{
  expect(readStagingFreeOnlyConfig(env)).toMatchObject({root:'/var/data/verory-staging',host:'0.0.0.0',port:10000});
  for(const change of [{VERORY_STAGING_FREE_ONLY_AUTHORIZED:'0'},{BETA_ENV:'production'},{OPENAI_UPSTREAM_MODE:'live'},
    {OPENAI_LIVE_AUTHORIZED:'1'},{OPENAI_API_KEY:'synthetic-forbidden'},{FIREBASE_AUTH_EMULATOR_HOST:'localhost:9099'},
    {FIREBASE_PROJECT_ID:'another-project'},{BETA_STORE_PATH:'/var/data/just-speak/gateway.sqlite'},{VERORY_ACCOUNT_PERSISTENT_ROOT:'/var/data'},
    {VERORY_ACCOUNT_STORE_PATH:'/var/data/just-speak/accounts.sqlite'},{GOOGLE_APPLICATION_CREDENTIALS:'/etc/secrets/../key.json'},
    {GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON:''},{BETA_AUTH_ENABLED:'0'},{PORT:'0'}])expect(()=>readStagingFreeOnlyConfig({...env,...change})).toThrow('STAGING_CONFIGURATION_INVALID');
});
test('dedicated staging files are private, existing bytes are preserved, and no purge/copy occurs',()=>{
  const mount=mkdtempSync(join(tmpdir(),'verory-stage-config-'));
  try{const root=prepareStagingStoreDirectory(mount),path=join(root,'allowances.sqlite');writeFileSync(path,'synthetic-preserve');
    expect(prepareStagingStoreDirectory(mount)).toBe(root);expect(readFileSync(path,'utf8')).toBe('synthetic-preserve');
    expect(readdirSync(root).sort()).toEqual(['account-service.sqlite','accounts.sqlite','allowances.sqlite','gateway.sqlite']);
    if(process.platform!=='win32'){expect(lstatSync(root).mode&0o777).toBe(0o700);expect(lstatSync(path).mode&0o777).toBe(0o600);}
  }finally{cleanup(mount);}
});
test('an existing unrelated directory/file is never repaired or overwritten as a staging database',()=>{
  const mount=mkdtempSync(join(tmpdir(),'verory-stage-config-'));
  try{mkdirSync(join(mount,'verory-staging'),{mode:0o700});mkdirSync(join(mount,'verory-staging','gateway.sqlite'));
    expect(()=>prepareStagingStoreDirectory(mount)).toThrow('STAGING_STORAGE_INVALID');expect(lstatSync(join(mount,'verory-staging','gateway.sqlite')).isDirectory()).toBe(true);
  }finally{cleanup(mount);}
});
test('importing the entrypoint is inert and incomplete/unsupported runtime fails before credential or storage creation',()=>{
  expect(typeof runAccountStaging).toBe('function');expect(()=>openStagingFreeOnlyRuntime({})).toThrow(process.platform==='win32'?'STAGING_PLATFORM_UNSUPPORTED':'STAGING_CONFIGURATION_INVALID');
});
