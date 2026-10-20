import {randomUUID} from 'crypto';
import {vaultFixture,accountA} from './fixture';import {AccountExperience} from '../../src/accounts/accountExperience';
let f:Awaited<ReturnType<typeof vaultFixture>>,experience:AccountExperience|undefined;
const origin='https://synthetic-deletion.example.invalid',install='jmb_'+'s'.repeat(43),bearer='vas_'+'b'.repeat(43);
beforeEach(async()=>{f=await vaultFixture();});afterEach(()=>{experience?.dispose();experience=undefined;f.close();});
async function setup(enabled=true){
 const guest=await f.storage.registry.guest(),vault=await f.coordinator.login(accountA,{kind:'separate',expectedGuestProfileId:guest.profileId,expectedRevision:guest.revision,expectedRecordCount:await f.storage.registry.guestRecordCount()});
 const principal={account:{kind:'signed_in',identity:{...accountA,provider:'firebase',accountId:'va_synthetic'},session:{sessionId:'vasn_synthetic',accountId:'va_synthetic',expiresAtMs:Date.now()+900000,revoked:false}},obfuscatedAccountId:'b'.repeat(64)};
 const result={request:{requestId:'adr_11111111-1111-1111-1111-111111111111',status:'requested',requestedAtMs:Date.now()}};
 const fetcher:jest.Mock=jest.fn(async(url:string,options:RequestInit)=>{
  const body=options.body?JSON.parse(String(options.body)):{};
  if(url.endsWith('/challenge'))return new Response(JSON.stringify({requestId:body.request_id,revision:0,installSessionId:'synthetic-install'}));
  if(url.endsWith('/session'))return new Response(JSON.stringify({principal,requestId:body.request_id,sessionToken:bearer}));
  if(url.endsWith('/deletion/request'))return new Response(JSON.stringify(result),{status:202});
  if(url.endsWith('/logout'))return new Response('{}');throw Error('UNEXPECTED_COMMERCE_OR_AI_REQUEST');
 });
 experience=new AccountExperience(vault,{...accountA,email:null,emailVerified:true},async()=>'synthetic-id-token',{endpoint:{baseUrl:origin+'/',getInstallToken:async()=>install,newRequestId:()=> 'areq_'+randomUUID(),fetch:fetcher},deletionRequestsEnabled:enabled,aiEnabled:true,billingEnabled:true,createStore:()=>{throw Error('PLAY_MUST_NOT_OPEN');}});
 return {vault,fetcher,result};
}
test('construction and default-disabled capability do not authenticate, contact a server or start checkout',async()=>{
 const {fetcher}=await setup(false);expect(experience!.deletionRequestsAvailable()).toBe(false);expect(fetcher).not.toHaveBeenCalled();await expect(experience!.requestDeletion()).rejects.toThrow('ACCOUNT_DELETION_UNAVAILABLE');expect(fetcher).not.toHaveBeenCalled();
});
test('explicit request authenticates only the owner, sends confirmation only, shares duplicates and preserves local data',async()=>{
 const {fetcher,result}=await setup(),before=await f.snapshot(),audioHash=f.hash();const a=experience!.requestDeletion(),b=experience!.requestDeletion();expect(a).toBe(b);expect(await a).toEqual(result.request);expect(await b).toEqual(result.request);
 const call=fetcher.mock.calls.find(([url])=>url.endsWith('/deletion/request'))!;expect(JSON.parse(String(call[1].body))).toEqual({confirmed:true});expect(call[1].headers).toMatchObject({'X-Verory-Firebase-Token':'synthetic-id-token','X-Verory-Account-Session':bearer});
 expect(fetcher.mock.calls.map(([url])=>url)).toEqual([origin+'/api/v1/account/challenge',origin+'/api/v1/account/session',origin+'/api/v1/account/deletion/request']);expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(audioHash);
});
test('malformed receipt and account invalidation never publish deletion success',async()=>{
 const {fetcher,result,vault}=await setup();result.request.requestId='not-a-receipt';await expect(experience!.requestDeletion()).rejects.toThrow('ACCOUNT_DELETION_STATUS_UNCONFIRMED');
 vault.invalidate();const afterInvalidation=fetcher.mock.calls.length;expect(()=>experience!.requestDeletion()).toThrow();expect(fetcher.mock.calls.length).toBe(afterInvalidation);
});
