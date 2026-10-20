import {accessSync,constants,lstatSync,mkdirSync,openSync,closeSync,realpathSync} from 'fs';
import {join,resolve,parse} from 'path';
import type {IncomingMessage,ServerResponse} from 'http';
import {BetaStore} from '../betaStore';
import {safetyConfigFromEnv,validSafetyConfig,BetaSafetyConfig} from '../betaConfig';
import {createGatewayServer} from '../gatewayServer';
import {playIntegrityVerifierFromEnv,PlayIntegrityVerifier} from '../playIntegrity';
import {firebaseTokenVerifierFromEnv} from './firebaseTokenVerifier';
import {SqliteAccountStore} from './sqliteAccountStore';
import {AccountSessionService} from './accountSessionService';
import {SqliteAccountServiceParticipation} from './accountServiceParticipation';
import {SqliteAllowanceLedger} from '../billing/allowanceLedger';
import {createAccountGatewayComposition,CANDIDATE_ACCOUNT_POLICY_ID} from './accountGatewayComposition';

const routes:Readonly<Record<string,readonly string[]>>={
  '/health':['GET'],'/readiness':['GET'],
  '/api/v1/play-bootstrap/challenge':['POST'],'/api/v1/play-bootstrap/verify':['POST'],
  '/api/v1/account/challenge':['POST'],'/api/v1/account/session':['POST'],'/api/v1/account/status':['POST'],'/api/v1/account/logout':['POST'],
  '/api/v1/account/service/status':['GET'],'/api/v1/account/service/consent':['POST'],'/api/v1/account/service/age':['POST'],
  '/api/v1/billing/status':['GET'],'/api/v1/billing/allowance':['GET'],'/api/v1/billing/verify':['POST'],
};
/** Separate staging listener only. Keep original install/rate/concurrency
 * admission; expose no AI, learning collection, activation/admin or RTDN route.
 * No Publisher/results/key/retention lifecycle is mounted here. */
export function createStagingFreeOnlyServer(deps:{store:BetaStore;safety:BetaSafetyConfig;accounts:AccountSessionService;
  participation:SqliteAccountServiceParticipation;allowances:SqliteAllowanceLedger;playIntegrityVerifier:PlayIntegrityVerifier;
  now?:()=>number;isReady?:()=>boolean;onLog?:(entry:string)=>void}){
  if(!validSafetyConfig(deps.safety)||!deps.store.ready()||!deps.playIntegrityVerifier)throw Error('STAGING_NOT_READY');
  const server=createGatewayServer({upstreamMode:'mock',store:deps.store,safety:deps.safety,playIntegrityVerifier:deps.playIntegrityVerifier,onLog:deps.onLog,
    ...createAccountGatewayComposition({...deps,candidatePolicyId:CANDIDATE_ACCOUNT_POLICY_ID})});
  for(const event of ['request','checkContinue'] as const){
    const original=server.listeners(event);server.removeAllListeners(event);
    server.on(event,(req:IncomingMessage,res:ServerResponse)=>{
      const methods=Object.prototype.hasOwnProperty.call(routes,req.url??'')?routes[req.url!]:undefined;const ready=deps.isReady?.()??true;
      if(!methods||!methods.includes(req.method??'')||(!ready&&req.url!=='/health')){
        const status=!methods?404:!methods.includes(req.method??'')?405:503;
        res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','Connection':'close','X-Content-Type-Options':'nosniff'});
        res.once('finish',()=>{if(!req.complete)req.destroy();});res.end(JSON.stringify({error_code:status===503?'SERVICE_NOT_READY':'NOT_FOUND'}));return;
      }
      for(const listener of original)listener.call(server,req,res);
    });
  }
  return server;
}

/** Public config validation only; never loads credential bytes or creates files.
 * Fixed staging paths prevent accidental selection of existing LIVE databases.
 * Explicit test-policy opt-in records staging authorization, not product launch. */
export function readStagingFreeOnlyConfig(env:Readonly<Record<string,string|undefined>>){
  const root='/var/data/verory-staging';
  if(env.VERORY_STAGING_FREE_ONLY_AUTHORIZED!=='1'||env.BETA_ENV!=='test'||env.OPENAI_UPSTREAM_MODE!=='mock'||env.OPENAI_LIVE_AUTHORIZED!=='0'
    ||env.OPENAI_API_KEY!==undefined||env.FIREBASE_AUTH_EMULATOR_HOST!==undefined||env.FIREBASE_PROJECT_ID!=='verory'
    ||env.VERORY_ACCOUNT_AUTH_ENABLED!=='1'||env.VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED!=='1'||env.BETA_BIND_HOST!=='0.0.0.0'
    ||env.BETA_PERSISTENT_ROOT!=='/var/data'||env.VERORY_ACCOUNT_PERSISTENT_ROOT!==root
    ||env.BETA_STORE_PATH!==join(root,'gateway.sqlite').replace(/\\/g,'/')||env.VERORY_ACCOUNT_STORE_PATH!==join(root,'accounts.sqlite').replace(/\\/g,'/')
    ||!/^\/etc\/secrets\/[A-Za-z0-9._-]+$/.test(env.GOOGLE_APPLICATION_CREDENTIALS??'')||env.GOOGLE_APPLICATION_CREDENTIALS!.includes('..')
    ||!env.GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON)throw Error('STAGING_CONFIGURATION_INVALID');
  const safety=safetyConfigFromEnv({...env},'mock'),port=Number(env.PORT??10000);
  if(!safety||!Number.isInteger(port)||port<1||port>65535)throw Error('STAGING_CONFIGURATION_INVALID');
  return {root,safety,port,host:'0.0.0.0' as const};
}

/** Creates only a dedicated staging child; never repairs/replaces an existing
 * directory, database or ACL. Direct helper is cross-platform testable; real
 * runtime below rejects Windows before directory/credential operations. */
export function prepareAccountTestStoreDirectory(mountRoot:string,leaf:'verory-staging'|'verory-account-canary'|'verory-account-verification'){
  if(!['verory-staging','verory-account-canary','verory-account-verification'].includes(leaf))throw Error('STAGING_STORAGE_INVALID');
  const mount=resolve(mountRoot),root=join(mount,leaf);
  if(mount===parse(mount).root||realpathSync(mount)!==mount||!lstatSync(mount).isDirectory())throw Error('STAGING_STORAGE_INVALID');
  try{mkdirSync(root,{mode:0o700});}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
  const privateEntry=(path:string,directory:boolean)=>{
    const stat=lstatSync(path);if(stat.isSymbolicLink()||(directory?!stat.isDirectory():!stat.isFile()||stat.nlink!==1)
      ||(process.platform!=='win32'&&((stat.mode&0o777)!==(directory?0o700:0o600)||(typeof process.getuid==='function'&&stat.uid!==process.getuid()))))throw Error('STAGING_STORAGE_INVALID');
  };
  if(realpathSync(root)!==root)throw Error('STAGING_STORAGE_INVALID');privateEntry(root,true);
  for(const name of [...(leaf!=='verory-account-canary'?['gateway.sqlite']:[]),'accounts.sqlite','account-service.sqlite','allowances.sqlite',...(leaf==='verory-account-verification'?['subscriptions.sqlite','account-ai.sqlite','account-deletions.sqlite']:[])]){
    const file=join(root,name);
    try{const fd=openSync(file,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_NOFOLLOW,0o600);closeSync(fd);}
    catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
    privateEntry(file,false);
    for(const suffix of ['-wal','-shm','-journal']){try{privateEntry(file+suffix,false);}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}}
  }
  return root;
}
export const prepareStagingStoreDirectory=(mountRoot:string)=>prepareAccountTestStoreDirectory(mountRoot,'verory-staging');

export function openStagingFreeOnlyRuntime(env:Readonly<Record<string,string|undefined>>){
  if(process.platform==='win32')throw Error('STAGING_PLATFORM_UNSUPPORTED');
  const config=readStagingFreeOnlyConfig(env),verify=firebaseTokenVerifierFromEnv(env),integrity=playIntegrityVerifierFromEnv({...env});
  if(!verify||!integrity)throw Error('STAGING_AUTH_CONFIGURATION_INVALID');
  accessSync(env.GOOGLE_APPLICATION_CREDENTIALS!,constants.R_OK);
  process.umask(0o077);prepareStagingStoreDirectory('/var/data');
  const opened:{close():void}[]=[];let closed=false;
  const close=()=>{if(closed)return;closed=true;for(const store of opened.reverse())store.close();};
  try{
    const beta=new BetaStore(config.safety.storePath);opened.push(beta);
    const accounts=new SqliteAccountStore(env.VERORY_ACCOUNT_STORE_PATH!,config.root);opened.push(accounts);
    const participation=new SqliteAccountServiceParticipation(join(config.root,'account-service.sqlite'),config.root);opened.push(participation);
    const allowances=new SqliteAllowanceLedger(join(config.root,'allowances.sqlite'),config.root);opened.push(allowances);
    const service=new AccountSessionService(accounts,verify,header=>beta.accountInstallProof(header));
    const server=createStagingFreeOnlyServer({store:beta,safety:config.safety,accounts:service,participation,allowances,playIntegrityVerifier:integrity,
      isReady:()=>!closed&&beta.ready()});
    return {server,close,port:config.port,host:config.host};
  }catch(error){close();throw error;}
}
