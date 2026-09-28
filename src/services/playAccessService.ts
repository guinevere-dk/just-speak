import { GatewayError, isGatewayErrorCode } from '../ai/contracts/gatewayError';
import { GATEWAY_BASE_URL } from '../config/gateway';
import { betaCredentialStore } from './betaCredentialStore';
import { notifyBetaChange } from './betaParticipationService';

interface NativePlayIntegrity { getInstallId():Promise<string>; requestToken(nonce:string):Promise<string> }
const native=():NativePlayIntegrity|undefined=>require('react-native').NativeModules?.PlayIntegrity;
type Dependencies={request:typeof fetch;getInstallId:()=>Promise<string>;requestToken:(nonce:string)=>Promise<string>;save:(token:string)=>Promise<void>};
const defaults=():Dependencies=>({request:fetch,getInstallId:async()=>{
  const module=native();if(!module)throw new GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');return module.getInstallId();
},requestToken:async nonce=>{const module=native();if(!module)throw new GatewayError('PLAY_BOOTSTRAP_UNAVAILABLE');return module.requestToken(nonce);},save:betaCredentialStore.saveToken});

async function post(path:string,body:unknown,request:typeof fetch){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30_000);
  try{
    const response=await request(GATEWAY_BASE_URL+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal,redirect:'error'});
    const data:any=await response.json().catch(()=>({}));
    if(!response.ok)throw new GatewayError(isGatewayErrorCode(data?.error_code)?data.error_code:'PLAY_VERIFICATION_FAILED');
    return data;
  }catch(error){if(error instanceof GatewayError)throw error;throw new GatewayError(controller.signal.aborted?'REQUEST_TIMEOUT':'CONNECTION_ERROR');}
  finally{clearTimeout(timer);}
}

export async function bootstrapPlayAccess(dependencies:Dependencies=defaults()):Promise<string>{
  const installId=await dependencies.getInstallId();
  if(!/^jmi_[A-Za-z0-9_-]{43}$/.test(installId))throw new GatewayError('PLAY_VERIFICATION_FAILED');
  const challenge=await post('/api/v1/play-bootstrap/challenge',{install_id:installId},dependencies.request);
  if(!/^pic_[a-f0-9-]{36}$/.test(challenge?.challenge_id||'')||!/^[A-Za-z0-9_-]{43}$/.test(challenge?.nonce||'')||Date.parse(challenge?.expires_at||'')<=Date.now())throw new GatewayError('PLAY_VERIFICATION_FAILED');
  let integrityToken:string;try{integrityToken=await dependencies.requestToken(challenge.nonce);}catch{throw new GatewayError('PLAY_VERIFICATION_FAILED');}
  const session=await post('/api/v1/play-bootstrap/verify',{challenge_id:challenge.challenge_id,install_id:installId,nonce:challenge.nonce,integrity_token:integrityToken},dependencies.request);
  if(!/^jmb_[A-Za-z0-9_-]{43}$/.test(session?.credential||'')||!/^install_[a-f0-9-]{36}$/.test(session?.session_id||'')||Date.parse(session?.expires_at||'')<=Date.now())throw new GatewayError('PLAY_VERIFICATION_FAILED');
  await dependencies.save(session.credential);notifyBetaChange();return session.credential;
}

let pending:Promise<string>|undefined;
export async function getOrBootstrapBetaAccess():Promise<string>{
  const status=await betaCredentialStore.getStatus();
  if(status==='revoked')throw new GatewayError('AUTH_REVOKED');
  if(status==='configured'){
    const token=await betaCredentialStore.getToken();if(token)return token;
  }
  if(!pending)pending=bootstrapPlayAccess().finally(()=>{pending=undefined;});
  return pending;
}
