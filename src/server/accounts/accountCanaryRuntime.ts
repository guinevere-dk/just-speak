import {createHash} from 'crypto';import {accessSync,constants} from 'fs';import {join,resolve} from 'path';
import {GatewayError} from '../../ai/contracts/gatewayError';
import type {BetaStore} from '../betaStore';import type {BetaSafetyConfig} from '../betaConfig';
import type {FirebaseTokenVerifier,VerifiedFirebaseIdentity} from './firebaseTokenVerifier';
import {firebaseTokenVerifierFromEnv} from './firebaseTokenVerifier';
import {SqliteAccountStore} from './sqliteAccountStore';import {AccountSessionService} from './accountSessionService';
import type {AccountInstallProof} from './contracts';import {SqliteAccountServiceParticipation} from './accountServiceParticipation';
import {SqliteAllowanceLedger} from '../billing/allowanceLedger';
import {createAccountGatewayComposition,CANDIDATE_ACCOUNT_POLICY_ID} from './accountGatewayComposition';
import {prepareAccountTestStoreDirectory} from './freeOnlyStagingRuntime';
export const CANARY_SERVICE_ID='srv-dapr62s9v7es739l8ejg';
export const CANARY_ROOT='/var/data/verory-account-canary';
export const canaryIdentityHash=(identity:Pick<VerifiedFirebaseIdentity,'issuer'|'subject'>)=>createHash('sha256').update(JSON.stringify([identity.issuer,identity.subject])).digest('hex');
export const canaryInstallHash=(proof:Pick<AccountInstallProof,'sessionId'>)=>createHash('sha256').update(proof.sessionId).digest('hex');
const hashes=(raw:string|undefined)=>{
  let list:unknown;try{list=JSON.parse(raw??'');}catch{throw Error('CANARY_CONFIGURATION_INVALID');}
  if(!Array.isArray(list)||list.length<1||list.length>2||list.some(v=>typeof v!=='string'||!/^([a-f0-9]{64})$/.test(v))||new Set(list).size!==list.length)throw Error('CANARY_CONFIGURATION_INVALID');
  return Object.freeze([...list]) as readonly string[];
};
/** Metadata only. Disabled means no credential/store/native/network work. */
export function readAccountCanaryConfig(env:Readonly<Record<string,string|undefined>>){
  if(env.VERORY_ACCOUNT_CANARY_ENABLED===undefined||env.VERORY_ACCOUNT_CANARY_ENABLED==='0')return undefined;
  if(env.VERORY_ACCOUNT_CANARY_ENABLED!=='1'||env.VERORY_ACCOUNT_CANARY_TARGET_SERVICE_ID!==CANARY_SERVICE_ID||env.RENDER_SERVICE_ID!==CANARY_SERVICE_ID
    ||env.VERORY_ACCOUNT_CANARY_PERSISTENT_ROOT!==CANARY_ROOT||env.BETA_PERSISTENT_ROOT!=='/var/data'
    ||env.OPENAI_UPSTREAM_MODE!=='live'||env.OPENAI_LIVE_AUTHORIZED!=='1'||env.VERORY_ACCOUNT_AUTH_ENABLED==='1'
    ||env.FIREBASE_AUTH_EMULATOR_HOST!==undefined||!/^\/etc\/secrets\/[A-Za-z0-9._-]+$/.test(env.GOOGLE_APPLICATION_CREDENTIALS??'')
    ||env.GOOGLE_APPLICATION_CREDENTIALS!.includes('..'))throw Error('CANARY_CONFIGURATION_INVALID');
  return {root:CANARY_ROOT,identities:hashes(env.VERORY_ACCOUNT_CANARY_IDENTITIES_SHA256_JSON),installs:hashes(env.VERORY_ACCOUNT_CANARY_INSTALLS_SHA256_JSON)};
}
/** Use existing verified install proof read-only; separate account state never
 * rotates/revokes the operating install token or opens its account/paid ledger.
 * Only SDK-verified issuer/UID and approved install hashes can receive rights. */
export function createAccountCanaryComposition(deps:{store:SqliteAccountStore;verifier:FirebaseTokenVerifier;installProof:(header?:string)=>AccountInstallProof;
  participation:SqliteAccountServiceParticipation;allowances:SqliteAllowanceLedger;identities:readonly string[];installs:readonly string[];now?:()=>number}){
  const identities=new Set(deps.identities),installs=new Set(deps.installs);
  if(!identities.size||identities.size>2||!installs.size||installs.size>2)throw Error('CANARY_CONFIGURATION_INVALID');
  const verify:FirebaseTokenVerifier={verify:async raw=>{const identity=await deps.verifier.verify(raw);
    if(identity.issuer!=='https://securetoken.google.com/verory'||!identities.has(canaryIdentityHash(identity)))throw new GatewayError('AUTH_INVALID');return identity;}};
  const installProof=(header?:string)=>{const proof=deps.installProof(header);
    if(!installs.has(canaryInstallHash(proof)))throw new GatewayError('AUTH_INVALID');return proof;};
  const accounts=new AccountSessionService(deps.store,verify,installProof,deps.now);
  return {...createAccountGatewayComposition({accounts,participation:deps.participation,allowances:deps.allowances,candidatePolicyId:CANDIDATE_ACCOUNT_POLICY_ID,now:deps.now}),
    accountInstallAdmission:(header?:string)=>{installProof(header);},accountRequestBudget:{maximumActive:1,reservedGlobalSlots:1,maximumRequestsPerMinute:12}};
}

export function accountCanaryRuntimeFromEnv(env:Readonly<Record<string,string|undefined>>,beta:BetaStore|undefined,safety:BetaSafetyConfig|undefined){
  const config=readAccountCanaryConfig(env);if(!config)return undefined;
  if(process.platform==='win32')throw Error('CANARY_PLATFORM_UNSUPPORTED');
  if(!beta||!safety||safety.globalConcurrency<2||beta.path!==resolve(safety.storePath)||!beta.ready())throw Error('CANARY_INSTALL_STORE_UNAVAILABLE');
  accessSync(env.GOOGLE_APPLICATION_CREDENTIALS!,constants.R_OK);
  // Independent verifier opt-in; existing general account/runtime settings
  // and Integrity/AI authorization are not expanded or overwritten.
  const verifier=firebaseTokenVerifierFromEnv({...env,VERORY_ACCOUNT_AUTH_ENABLED:'1',VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED:'1',FIREBASE_PROJECT_ID:'verory'});
  if(!verifier)throw Error('CANARY_AUTH_CONFIGURATION_INVALID');
  process.umask(0o077);const root=prepareAccountTestStoreDirectory('/var/data','verory-account-canary');
  const opened:{close():void}[]=[];let closed=false;
  const close=()=>{if(closed)return;closed=true;for(const store of opened.reverse())store.close();};
  try{
    const store=new SqliteAccountStore(join(root,'accounts.sqlite'),root);opened.push(store);
    const participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root);opened.push(participation);
    const allowances=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root);opened.push(allowances);
    const composition=createAccountCanaryComposition({store,verifier,installProof:h=>beta.accountInstallProof(h),participation,allowances,identities:config.identities,installs:config.installs});
    return {...composition,close,ready:()=>!closed&&beta.ready()};
  }catch(error){close();throw error;}
}
