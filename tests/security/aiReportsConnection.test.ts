import {randomUUID} from 'crypto';
import {AccountExperience} from '../../src/accounts/accountExperience';
import {ACCOUNT_VERIFICATION_ORIGIN} from '../../src/config/accountVerificationClient';
import {vaultFixture,accountA} from '../accounts/fixture';
let mockNative:any={};
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{get AppBuildInfo(){return mockNative;}}}));
const flags={isDebugBuild:false,internalPlayAccountCanaryEnabled:true,developmentAccountVaultEnabled:true,developmentGoogleAuthEnabled:true,transferWorkspaceEnabled:true,accountVerificationClientEnabled:true};
let f:Awaited<ReturnType<typeof vaultFixture>>,e:AccountExperience|undefined;
const input={requestId:'airq_'+'1'.repeat(32),kind:'feedback' as const,reason:'other' as const,excerpt:''};
beforeEach(async()=>{mockNative={};f=await vaultFixture();await f.claim();});
afterEach(()=>{e?.dispose();e=undefined;f.close();});
function setup(origin=ACCOUNT_VERIFICATION_ORIGIN,enabled=true,canary=true){
 const getInstallToken=jest.fn(async()=>null),getIdToken=jest.fn(async()=>''),network=jest.fn();
 e=new AccountExperience(f.coordinator.current,{...accountA,email:null,emailVerified:true},getIdToken,{
  endpoint:{baseUrl:origin,getInstallToken,newRequestId:()=> 'areq_'+randomUUID(),fetch:network,...(canary?{mode:'connection-canary' as const}:{})},
  aiReportsEnabled:enabled,aiEnabled:true,billingEnabled:true,createStore:jest.fn(()=>{throw Error('CHECKOUT_MUST_STAY_CLOSED');})});
 return {value:e,getInstallToken,getIdToken,network};
}
test('dedicated reporting capability is inert and leaves AI, checkout and deletion blocked',async()=>{
 mockNative=flags;const {value,getInstallToken,getIdToken,network}=setup(),before=await f.snapshot(),audio=f.hash();
 expect(value.aiReportsAvailable()).toBe(true);expect(network).not.toHaveBeenCalled();
 await expect(value.beforeAnswer()).rejects.toMatchObject({code:'SERVICE_NOT_READY'});
 await expect(value.restore()).rejects.toThrow('BILLING_UNAVAILABLE');
 await expect(value.requestDeletion()).rejects.toThrow('ACCOUNT_DELETION_UNAVAILABLE');
 expect(getInstallToken).not.toHaveBeenCalled();expect(getIdToken).not.toHaveBeenCalled();expect(network).not.toHaveBeenCalled();
 expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(audio);
});
test.each(['off','debug','native-missing','old-live','wrong-origin','path','full-endpoint'])(
 'unapproved canary reporting remains closed before token lookup: %s',async kind=>{
  mockNative={...flags};if(kind==='debug')mockNative.isDebugBuild=true;if(kind==='native-missing')delete mockNative.accountVerificationClientEnabled;
  const origin=kind==='old-live'?'https://just-speak-beta-gateway.onrender.com':kind==='wrong-origin'?'https://example.invalid':kind==='path'?ACCOUNT_VERIFICATION_ORIGIN+'/':ACCOUNT_VERIFICATION_ORIGIN;
  const {value,getInstallToken,getIdToken,network}=setup(origin,kind!=='off',kind!=='full-endpoint');
  expect(value.aiReportsAvailable()).toBe(false);await expect(value.submitAiReport(input)).rejects.toThrow('AI_REPORT_UNAVAILABLE');
  expect(getInstallToken).not.toHaveBeenCalled();expect(getIdToken).not.toHaveBeenCalled();expect(network).not.toHaveBeenCalled();
 });
test('connection completion rechecks live capability and refuses a late send after logout',async()=>{
 mockNative=flags;const {value}=setup(),client=value.connection.client;
 jest.spyOn(client,'sessionKey').mockReturnValue(null);const send=jest.spyOn(client,'submitAiReport');
 jest.spyOn(client,'connect').mockImplementation(async()=>{mockNative={};return {} as any;});
 await expect(value.submitAiReport(input)).rejects.toThrow('AI_REPORT_UNAVAILABLE');expect(send).not.toHaveBeenCalled();
 mockNative=flags;value.dispose();expect(value.aiReportsAvailable()).toBe(false);await expect(value.submitAiReport(input)).rejects.toThrow();expect(send).not.toHaveBeenCalled();
});
test('approved reporting uses the authenticated client and only returns a correlated confirmed receipt',async()=>{
 mockNative=flags;const {value}=setup(),client=value.connection.client;
 const receipt={requestId:input.requestId,receiptId:'air_'+'a'.repeat(64),status:'received' as const,receivedAtMs:Date.now()};
 jest.spyOn(client,'sessionKey').mockReturnValue('synthetic-session');const connect=jest.spyOn(client,'connect'),send=jest.spyOn(client,'submitAiReport').mockResolvedValue(receipt);
 await expect(value.submitAiReport(input)).resolves.toBe(receipt);expect(send).toHaveBeenCalledWith(input);expect(connect).not.toHaveBeenCalled();
});
