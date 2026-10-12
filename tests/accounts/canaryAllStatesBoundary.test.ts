let mockNative:Record<string,unknown>={};
const mockInstall={getInstallId:jest.fn(),requestToken:jest.fn()};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get AppBuildInfo(){return mockNative;},get PlayIntegrity(){return mockInstall;}}}));
jest.mock('../../src/services/betaCredentialStore',()=>({betaCredentialStore:{getStatus:jest.fn(),getToken:jest.fn(),saveToken:jest.fn(),markInvalid:jest.fn()}}));
jest.mock('../../src/services/aiDataDisclosure',()=>({requireCurrentDisclosure:jest.fn(async()=>{})}));
import {GatewayTransport} from '../../src/ai/adapters/gatewayTransport';
import {getSpeakingAllowance,ensureSpeakingAllowance} from '../../src/services/speakingAllowanceService';
import {bootstrapPlayAccess,getOrBootstrapBetaAccess,createStagingPlayAccess} from '../../src/services/playAccessService';
import {betaCredentialStore} from '../../src/services/betaCredentialStore';
import {requireCurrentDisclosure} from '../../src/services/aiDataDisclosure';
import {vaultFixture} from './fixture';
import {VaultAccountController} from '../../src/accounts/vaultAccountController';
import type {AuthProvider,AuthenticatedAccount} from '../../src/accounts/authProvider';
import {activateGatewaySession} from '../../src/accounts/gatewaySession';
const a:AuthenticatedAccount={issuer:'synthetic-project',subject:'synthetic-A',email:null,emailVerified:true,providers:['google.com']};
let f:Awaited<ReturnType<typeof vaultFixture>>,controller:VaultAccountController|undefined;
let current:AuthenticatedAccount|null,auth:AuthProvider,request:jest.SpyInstance;
beforeEach(async()=>{
  mockNative={isDebugBuild:true,developmentAccountVaultEnabled:true,developmentAccountCanaryEnabled:true};
  jest.clearAllMocks();activateGatewaySession(null);current=null;f=await vaultFixture();
  auth={configured:async()=>true,current:async()=>current,signInGoogle:async()=>current=a,signInEmail:async()=>current=a,
    signUpEmail:async()=>current=a,signOut:async()=>{current=null;},reloadCurrent:async()=>current,
    sendEmailVerification:async()=>{},sendPasswordResetEmail:async()=>{},reauthenticateEmail:async()=>current=a,
    linkGoogle:async()=>current=a,getIdToken:async()=>'synthetic-id-token',onAuthChanged:()=>()=>{}};
  request=jest.spyOn(global,'fetch').mockImplementation(async()=>{throw Error('unexpected network');});
});
afterEach(()=>{controller?.dispose();controller=undefined;activateGatewaySession(null);f.close();request.mockRestore();});
async function blocked(){
  const getToken=jest.fn(),disclosure=jest.fn(),transport=new GatewayTransport({gatewayBaseUrl:'https://gateway.example.invalid',getAccessToken:getToken,getAcknowledgedDisclosureVersion:disclosure});
  for(const operation of [()=>transport.headers(),()=>transport.json('/api/v1/answer',{synthetic:true}),
    ()=>transport.upload('/api/v1/transcribe','file:///synthetic.m4a',{},'audio/mp4'),()=>getSpeakingAllowance(),
    ()=>ensureSpeakingAllowance(),()=>bootstrapPlayAccess(),()=>getOrBootstrapBetaAccess(),
    ()=>createStagingPlayAccess('https://staging.example.invalid')()])
    await expect(operation()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
  expect(getToken).not.toHaveBeenCalled();expect(disclosure).not.toHaveBeenCalled();
  expect(requireCurrentDisclosure).not.toHaveBeenCalled();expect(betaCredentialStore.getStatus).not.toHaveBeenCalled();
  expect(betaCredentialStore.getToken).not.toHaveBeenCalled();expect(betaCredentialStore.saveToken).not.toHaveBeenCalled();
  expect(mockInstall.getInstallId).not.toHaveBeenCalled();expect(mockInstall.requestToken).not.toHaveBeenCalled();expect(request).not.toHaveBeenCalled();
}
const internalNative={isDebugBuild:false,internalPlayAccountCanaryEnabled:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true};
test.each(['debug','internal-play'])('%s canary blocks before identity restoration, guest, signed-in and actual logout; ordinary guest still dispatches',async mode=>{
  if(mode==='internal-play')mockNative=internalNative;
  const before=await f.snapshot(),audio=f.hash();await blocked();
  controller=new VaultAccountController(f.storage.registry,f.coordinator,auth);await controller.restore();
  expect(controller.snapshot().session!.snapshot.ownerKey).toBe('guest');await blocked();
  await controller.signInGoogle();await blocked();await controller.logout();
  expect(controller.snapshot().session!.snapshot.ownerKey).toBe('guest');await blocked();
  expect(f.hash()).toBe(audio);expect(await f.snapshot()).toEqual(before);
  mockNative={};(betaCredentialStore.getStatus as jest.Mock).mockResolvedValue('configured');
  (betaCredentialStore.getToken as jest.Mock).mockResolvedValue('jmb_'+'s'.repeat(43));
  request.mockResolvedValue(new Response(JSON.stringify({mode:'mock'}),{status:200}));
  await expect(new GatewayTransport({gatewayBaseUrl:'https://gateway.example.invalid'}).json('/api/v1/access')).resolves.toEqual({mode:'mock'});
  expect(request).toHaveBeenCalledTimes(1);expect(betaCredentialStore.getToken).toHaveBeenCalledTimes(1);
});
test.each(['debug','internal-play'])('%s guest cold restart and in-flight restoration remain closed without fetch, token or audio work',async mode=>{
  if(mode==='internal-play')mockNative=internalNative;
  controller=new VaultAccountController(f.storage.registry,f.coordinator,auth);await controller.restore();await controller.signInGoogle();await controller.logout();
  controller.dispose();const coordinator=await f.reopen();
  controller=new VaultAccountController(f.storage.registry,coordinator,auth);await controller.restore();
  expect(controller.snapshot().session!.snapshot.ownerKey).toBe('guest');await blocked();
  let finish!:(value:AuthenticatedAccount|null)=>void;
  auth.current=()=>new Promise(resolve=>{finish=resolve;});const restoring=controller.restore();
  while(!finish)await Promise.resolve();expect(controller.snapshot().phase).toBe('loading');await blocked();
  finish(null);await restoring;await blocked();
});
test.each([
  {isDebugBuild:true,developmentAccountCanaryEnabled:true,developmentAccountVaultEnabled:false},
  {isDebugBuild:false,internalPlayAccountCanaryEnabled:true,developmentAccountVaultEnabled:false,developmentGoogleAuthEnabled:false},
])('canary build marker blocks AI even when auth/vault resources are unavailable: %j',async native=>{
  mockNative=native;await blocked();
});
