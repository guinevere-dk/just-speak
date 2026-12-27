import {ACCOUNT_VERIFICATION_ORIGIN,getAccountVerificationClientEnabled} from '../config/accountVerificationClient';
import { GatewayError, isGatewayErrorCode } from '../ai/contracts/gatewayError';
import { GATEWAY_BASE_URL,PRODUCTION_GATEWAY_ORIGIN,resolveGatewayBaseUrl } from '../config/gateway';
import { betaCredentialStore } from './betaCredentialStore';
import { notifyBetaChange } from './betaParticipationService';
import {assertCanaryAiUnavailable} from '../config/accountCanaryBoundary';
import {getInternalPlayAccountCanaryEnabled} from '../config/accountDevelopment';

interface NativePlayIntegrity { getInstallId():Promise<string>; requestToken(nonce:string):Promise<string> }
const native=():NativePlayIntegrity|undefined=>require('react-native').NativeModules?.PlayIntegrity;
type Dependencies={request:typeof fetch;getInstallId:()=>Promise<string>;requestToken:(nonce:string)=>Promise<string>;save:(token:string)=>Promise<void>};
const defaults=():Dependencies=>({request:fetch,getInstallId:async()=>{
  const module=native();if(!module)throw new GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');return module.getInstallId();
},requestToken:async nonce=>{const module=native();if(!module)throw new GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');return module.requestToken(nonce);},save:betaCredentialStore.saveToken});

async function abortable<T>(work:()=>Promise<T>,signal?:AbortSignal):Promise<T>{
 if(signal?.aborted)throw new GatewayError('REQUEST_TIMEOUT');
 if(!signal)return work();
 let cancel!:()=>void;const stopped=new Promise<never>((_,reject)=>{cancel=()=>reject(new GatewayError('REQUEST_TIMEOUT'));});
 signal.addEventListener('abort',cancel,{once:true});
 try{return await Promise.race([stopped,work()]);}finally{signal.removeEventListener('abort',cancel);}
}
async function post(path:string,body:unknown,request:typeof fetch,baseUrl=GATEWAY_BASE_URL,signal?:AbortSignal){
  if(signal?.aborted)throw new GatewayError('REQUEST_TIMEOUT');
  const controller=new AbortController(),cancel=()=>controller.abort(),timer=setTimeout(cancel,30_000);
  signal?.addEventListener('abort',cancel,{once:true});
  try{
    return await abortable(async()=>{
     const response=await request(baseUrl+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal,redirect:'error'});
     const data:any=await response.json().catch(()=>({}));
     if(!response.ok)throw new GatewayError(isGatewayErrorCode(data?.error_code)?data.error_code:'PLAY_VERIFICATION_FAILED');
     return data;
    },controller.signal);
  }catch(error){if(error instanceof GatewayError)throw error;throw new GatewayError(controller.signal.aborted?'REQUEST_TIMEOUT':'CONNECTION_ERROR');}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel);}
}

async function acquirePlayAccess(dependencies:Omit<Dependencies,'save'>,baseUrl:string,signal?:AbortSignal){
  const installId=await abortable(()=>dependencies.getInstallId(),signal);
  if(!/^jmi_[A-Za-z0-9_-]{43}$/.test(installId))throw new GatewayError('PLAY_VERIFICATION_FAILED');
  const challenge=await post('/api/v1/play-bootstrap/challenge',{install_id:installId},dependencies.request,baseUrl,signal);
  if(!/^pic_[a-f0-9-]{36}$/.test(challenge?.challenge_id||'')||!/^[A-Za-z0-9_-]{43}$/.test(challenge?.nonce||'')||(!Number.isFinite(Date.parse(challenge?.expires_at||''))||Date.parse(challenge.expires_at)<=Date.now()))throw new GatewayError('PLAY_VERIFICATION_FAILED');
  let integrityToken:string;try{integrityToken=await abortable(()=>dependencies.requestToken(challenge.nonce),signal);}catch(error){if(signal?.aborted)throw new GatewayError('REQUEST_TIMEOUT');throw new GatewayError('PLAY_VERIFICATION_FAILED');}
  const session=await post('/api/v1/play-bootstrap/verify',{challenge_id:challenge.challenge_id,install_id:installId,nonce:challenge.nonce,integrity_token:integrityToken},dependencies.request,baseUrl,signal);
  if(!/^jmb_[A-Za-z0-9_-]{43}$/.test(session?.credential||'')||!/^install_[a-f0-9-]{36}$/.test(session?.session_id||'')||(!Number.isFinite(Date.parse(session?.expires_at||''))||Date.parse(session.expires_at)<=Date.now()))throw new GatewayError('PLAY_VERIFICATION_FAILED');
  return {token:session.credential as string,expiresAtMs:Date.parse(session.expires_at),sessionId:session.session_id as string};
}
export async function bootstrapPlayAccess(dependencies:Dependencies=defaults()):Promise<string>{
  assertCanaryAiUnavailable();
  const granted=await acquirePlayAccess(dependencies,GATEWAY_BASE_URL);
  await dependencies.save(granted.token);notifyBetaChange();return granted.token;
}
/** Explicit non-LIVE origin only. Construction performs no native/network work.
 * Staging credentials are memory-only and never read/write the LIVE credential
 * store. Native Integrity verification and all server verdict requirements remain.
 */
export function createStagingPlayAccess(origin:string,dependencies?:Omit<Dependencies,'save'>){
  const base=resolveGatewayBaseUrl(false,origin);if(base===PRODUCTION_GATEWAY_ORIGIN)throw new GatewayError('SERVICE_NOT_READY');
  let granted:{token:string;expiresAtMs:number}|null=null,pending:Promise<string>|null=null;
  return async()=>{
    assertCanaryAiUnavailable();
    if(granted&&granted.expiresAtMs>Date.now())return granted.token;
    if(!pending)pending=acquirePlayAccess(dependencies??defaults(),base).then(value=>{granted=value;return value.token;}).finally(()=>{pending=null;});
    return pending;
  };
}

let pending:Promise<string>|undefined;
let internalPending:Promise<string>|undefined;
/** Account connection only in the explicit internal-Play variant. Fresh proof
 * still goes through the existing strict server verifier; no AI/consent calls.
 * Existing credentials are reused, never forcibly rotated or cleared. */
export async function getInternalPlayCanaryInstallAccess():Promise<string>{
  if(!getInternalPlayAccountCanaryEnabled()||getAccountVerificationClientEnabled())throw new GatewayError('SERVICE_NOT_READY');
  const status=await betaCredentialStore.getStatus();
  if(status==='revoked')throw new GatewayError('AUTH_REVOKED');
  if(status==='invalid')throw new GatewayError('AUTH_INVALID');
  if(status==='configured'){
    const token=await betaCredentialStore.getToken();
    if(!token||!/^jmb_[A-Za-z0-9_-]{43}$/.test(token))throw new GatewayError('AUTH_INVALID');return token;
  }
  if(!internalPending)internalPending=(async()=>{
    const granted=await acquirePlayAccess(defaults(),PRODUCTION_GATEWAY_ORIGIN);
    await betaCredentialStore.saveToken(granted.token);return granted.token;
  })().finally(()=>{internalPending=undefined;});
  return internalPending;
}
export async function getOrBootstrapBetaAccess():Promise<string>{
  assertCanaryAiUnavailable();
  const status=await betaCredentialStore.getStatus();
  if(status==='revoked')throw new GatewayError('AUTH_REVOKED');
  if(status==='configured'){
    const token=await betaCredentialStore.getToken();if(token)return token;
  }
  if(!pending)pending=bootstrapPlayAccess().finally(()=>{pending=undefined;});
  return pending;
}

/** Exact isolated internal-Play client only. Fresh strict proof, memory-only
 * credential and dedicated native install namespace; no LIVE storage/fallback.
 * This narrow bootstrap path never changes the universal canary AI guard. */
export function createVerificationPlayAccess(dependencies?:Omit<Dependencies,'save'>,attemptTimeoutMs=30000){
 if(!Number.isInteger(attemptTimeoutMs)||attemptTimeoutMs<1||attemptTimeoutMs>30000)throw new GatewayError('SERVICE_NOT_READY');
 let granted:Awaited<ReturnType<typeof acquirePlayAccess>>|null=null,pending:Promise<Awaited<ReturnType<typeof acquirePlayAccess>>>|null=null;
 const acquire=async()=>{
  if(!getAccountVerificationClientEnabled())throw new GatewayError('SERVICE_NOT_READY');
  if(granted&&granted.expiresAtMs>Date.now())return granted;
  if(!pending){
   const deps=dependencies??{...defaults(),getInstallId:async()=>{
    const module=require('react-native').NativeModules?.PlayIntegrity;
    if(typeof module?.getVerificationInstallId!=='function')throw new GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');
    return module.getVerificationInstallId();
   }};
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),attemptTimeoutMs);
   pending=acquirePlayAccess(deps,ACCOUNT_VERIFICATION_ORIGIN,controller.signal).then(value=>{if(controller.signal.aborted)throw new GatewayError('REQUEST_TIMEOUT');granted=value;return value;}).finally(()=>{clearTimeout(timer);pending=null;});
  }
  const value=await pending;
  if(!getAccountVerificationClientEnabled())throw new GatewayError('SERVICE_NOT_READY');
  return value;
 };
 return Object.freeze({getInstallToken:async()=>(await acquire()).token,getSessionId:async()=>(await acquire()).sessionId,
  // A late rejection must not discard a newer successful proof. Concurrent
  // refreshes share one strict attestation; revoked installs remain rejected.
  refreshInstallToken:async(rejected:string)=>{
   if(granted?.token===rejected)granted=null;
   return (await acquire()).token;
  }});
}

export type AppleAccessDependencies = {
  request: typeof fetch;
  getInstallId: () => Promise<string>;
  attestKey: (nonce: string) => Promise<{ keyId: string; attestation: string }>;
};

async function acquireAppleAccess(dependencies: AppleAccessDependencies, baseUrl: string, signal?: AbortSignal) {
  const installId = await abortable(() => dependencies.getInstallId(), signal);
  if (!/^jmi_[A-Za-z0-9_-]{43}$/.test(installId)) throw new GatewayError('PLAY_VERIFICATION_FAILED');
  const challenge = await post('/api/v1/apple-bootstrap/challenge', { install_id: installId }, dependencies.request, baseUrl, signal);
  if (!/^aac_[a-f0-9-]{36}$/.test(challenge?.challenge_id || '') || !/^[A-Za-z0-9_-]{43}$/.test(challenge?.nonce || '') || (!Number.isFinite(Date.parse(challenge?.expires_at || '')) || Date.parse(challenge.expires_at) <= Date.now())) {
    throw new GatewayError('PLAY_VERIFICATION_FAILED');
  }
  let attested: { keyId: string; attestation: string };
  try {
    attested = await abortable(() => dependencies.attestKey(challenge.nonce), signal);
  } catch (error) {
    if (signal?.aborted) throw new GatewayError('REQUEST_TIMEOUT');
    throw new GatewayError('PLAY_VERIFICATION_FAILED');
  }
  const session = await post('/api/v1/apple-bootstrap/verify', {
    challenge_id: challenge.challenge_id,
    install_id: installId,
    nonce: challenge.nonce,
    key_id: attested.keyId,
    attestation: attested.attestation,
  }, dependencies.request, baseUrl, signal);
  if (!/^jmb_[A-Za-z0-9_-]{43}$/.test(session?.credential || '') || !/^install_[a-f0-9-]{36}$/.test(session?.session_id || '') || (!Number.isFinite(Date.parse(session?.expires_at || '')) || Date.parse(session.expires_at) <= Date.now())) {
    throw new GatewayError('PLAY_VERIFICATION_FAILED');
  }
  return { token: session.credential as string, expiresAtMs: Date.parse(session.expires_at), sessionId: session.session_id as string };
}

/** iOS App Attest verification access (memory-only, strict server verification). */
export function createVerificationAppleAccess(dependencies?: AppleAccessDependencies, attemptTimeoutMs = 30000) {
  if (!Number.isInteger(attemptTimeoutMs) || attemptTimeoutMs < 1 || attemptTimeoutMs > 30000) throw new GatewayError('SERVICE_NOT_READY');
  let granted: Awaited<ReturnType<typeof acquireAppleAccess>> | null = null;
  let pendingApple: Promise<Awaited<ReturnType<typeof acquireAppleAccess>>> | null = null;
  const acquire = async () => {
    if (!getAccountVerificationClientEnabled()) throw new GatewayError('SERVICE_NOT_READY');
    if (granted && granted.expiresAtMs > Date.now()) return granted;
    if (!pendingApple) {
      const deps: AppleAccessDependencies = dependencies ?? {
        request: fetch,
        getInstallId: async () => {
          const { getVeroryAppAttest } = require('../../modules/verory-ios-native/src') as typeof import('../../modules/verory-ios-native/src');
          const mod = getVeroryAppAttest();
          if (!mod) throw new GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');
          return mod.getVerificationInstallId();
        },
        attestKey: async nonce => {
          const { getVeroryAppAttest } = require('../../modules/verory-ios-native/src') as typeof import('../../modules/verory-ios-native/src');
          const mod = getVeroryAppAttest();
          if (!mod) throw new GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');
          return mod.attestKey(nonce);
        },
      };
      const controller = new AbortController(), timer = setTimeout(() => controller.abort(), attemptTimeoutMs);
      pendingApple = acquireAppleAccess(deps, ACCOUNT_VERIFICATION_ORIGIN, controller.signal)
        .then(value => { if (controller.signal.aborted) throw new GatewayError('REQUEST_TIMEOUT'); granted = value; return value; })
        .finally(() => { clearTimeout(timer); pendingApple = null; });
    }
    const value = await pendingApple;
    if (!getAccountVerificationClientEnabled()) throw new GatewayError('SERVICE_NOT_READY');
    return value;
  };
  return Object.freeze({
    getInstallToken: async () => (await acquire()).token,
    getSessionId: async () => (await acquire()).sessionId,
    refreshInstallToken: async (rejected: string) => {
      if (granted?.token === rejected) granted = null;
      return (await acquire()).token;
    },
  });
}
