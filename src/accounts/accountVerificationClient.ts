import {ACCOUNT_VERIFICATION_ORIGIN,getAccountVerificationClientEnabled} from '../config/accountVerificationClient';
import {getAccountRequestId,getAccountVerificationDigest} from '../config/platformBuildInfo';
import {isIosPlatform} from '../config/storePlatformCopy';
import {createVerificationAppleAccess,createVerificationPlayAccess} from '../services/playAccessService';
import type {AccountServerEndpoint} from '../features/settings/AccountCommerceSection';
import type {AuthenticatedAccount} from './authProvider';
import type {VaultAccountController} from './vaultAccountController';
let access:ReturnType<typeof createVerificationPlayAccess>|undefined;
let appleAccess:ReturnType<typeof createVerificationAppleAccess>|undefined;
const proof=()=>isIosPlatform()?(appleAccess??(appleAccess=createVerificationAppleAccess())):(access??(access=createVerificationPlayAccess()));
export function createAccountVerificationEndpoint():AccountServerEndpoint{
 if(!getAccountVerificationClientEnabled())throw Error('VERIFICATION_CLIENT_DISABLED');
 return Object.freeze({mode:'connection-canary' as const,baseUrl:ACCOUNT_VERIFICATION_ORIGIN,
  getInstallToken:()=>proof().getInstallToken(),refreshInstallToken:(rejected:string)=>proof().refreshInstallToken(rejected),newRequestId:()=>getAccountRequestId()});
}
export type VerificationRegistration={identitySha256:string;installationSha256:string};
type Dependencies={current:()=>AuthenticatedAccount|null;refresh:()=>Promise<unknown>;sessionId:()=>Promise<string>;digest:(kind:'identity'|'installation',value:string)=>Promise<string>};
/** Hashes are enrollment references only. The server still verifies every SDK
 * token (including revocation) and strict installation proof before access.
 * No bearer, email, UID or recording is stored or exposed by this function. */
export async function prepareVerificationRegistration(deps:Dependencies):Promise<VerificationRegistration>{
 if(!getAccountVerificationClientEnabled())throw Error('VERIFICATION_CLIENT_DISABLED');
 const captured=deps.current();
 if(!captured||captured.issuer!=='https://securetoken.google.com/verory'||captured.emailVerified!==true||!captured.subject||captured.subject.length>128)throw Error('VERIFICATION_IDENTITY_REQUIRED');
 const expected=JSON.stringify([captured.issuer,captured.subject]);
 const current=()=>{const now=deps.current();if(!getAccountVerificationClientEnabled()||!now||now.emailVerified!==true||JSON.stringify([now.issuer,now.subject])!==expected)throw Error('VERIFICATION_IDENTITY_CHANGED');};
 await deps.refresh();current();
 const session=await deps.sessionId();current();if(!/^install_[a-f0-9-]{36}$/.test(session))throw Error('VERIFICATION_INSTALLATION_REQUIRED');
 const identitySha256=await deps.digest('identity',expected);current();
 const installationSha256=await deps.digest('installation',session);current();
 if(![identitySha256,installationSha256].every(v=>/^[a-f0-9]{64}$/.test(v)))throw Error('VERIFICATION_DIGEST_INVALID');
 return Object.freeze({identitySha256,installationSha256});
}
export function prepareNativeVerificationRegistration(controller:VaultAccountController){
 const initial=controller.snapshot(),session=initial.session;if(initial.phase!=='ready'||!session)throw Error('VERIFICATION_IDENTITY_REQUIRED');
 return prepareVerificationRegistration({current:()=>{session.assertActive();const now=controller.snapshot();return now.generation===initial.generation&&now.session===session?now.account:null;},
  refresh:()=>controller.getIdToken(true),sessionId:()=>proof().getSessionId(),
  digest:(kind,value)=>getAccountVerificationDigest(kind,value)});
}
