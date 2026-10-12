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

async function post(path:string,body:unknown,request:typeof fetch,baseUrl=GATEWAY_BASE_URL){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30_000);
  try{
    const response=await request(baseUrl+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal,redirect:'error'});
    const data:any=await response.json().catch(()=>({}));
    if(!response.ok)throw new GatewayError(isGatewayErrorCode(data?.error_code)?data.error_code:'PLAY_VERIFICATION_FAILED');
    return data;
  }catch(error){if(error instanceof GatewayError)throw error;throw new GatewayError(controller.signal.aborted?'REQUEST_TIMEOUT':'CONNECTION_ERROR');}
  finally{clearTimeout(timer);}
}

async function acquirePlayAccess(dependencies:Omit<Dependencies,'save'>,baseUrl:string){
  const installId=await dependencies.getInstallId();
  if(!/^jmi_[A-Za-z0-9_-]{43}$/.test(installId))throw new GatewayError('PLAY_VERIFICATION_FAILED');
  const challenge=await post('/api/v1/play-bootstrap/challenge',{install_id:installId},dependencies.request,baseUrl);
  if(!/^pic_[a-f0-9-]{36}$/.test(challenge?.challenge_id||'')||!/^[A-Za-z0-9_-]{43}$/.test(challenge?.nonce||'')||Date.parse(challenge?.expires_at||'')<=Date.now())throw new GatewayError('PLAY_VERIFICATION_FAILED');
  let integrityToken:string;try{integrityToken=await dependencies.requestToken(challenge.nonce);}catch{throw new GatewayError('PLAY_VERIFICATION_FAILED');}
  const session=await post('/api/v1/play-bootstrap/verify',{challenge_id:challenge.challenge_id,install_id:installId,nonce:challenge.nonce,integrity_token:integrityToken},dependencies.request,baseUrl);
  if(!/^jmb_[A-Za-z0-9_-]{43}$/.test(session?.credential||'')||!/^install_[a-f0-9-]{36}$/.test(session?.session_id||'')||Date.parse(session?.expires_at||'')<=Date.now())throw new GatewayError('PLAY_VERIFICATION_FAILED');
  return {token:session.credential as string,expiresAtMs:Date.parse(session.expires_at)};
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
  if(!getInternalPlayAccountCanaryEnabled())throw new GatewayError('SERVICE_NOT_READY');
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
