import {AccountOnboardingStore} from '../../src/accounts/accountOnboarding';
import {VaultAccountController} from '../../src/accounts/vaultAccountController';
import {vaultFixture,accountA,accountB} from './fixture';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
const adult={band:'19_plus' as const,guardianPermission:false},teen={band:'16_18' as const,guardianPermission:true};
const storage=()=>{const values=new Map<string,string>();return {values,getItemAsync:async(key:string)=>values.get(key)??null,setItemAsync:async(key:string,value:string)=>{values.set(key,value);}};};
test('signup declarations survive restart and uncertain delivery but never transfer by email or between accounts',async()=>{
 const kv=storage(),first=new AccountOnboardingStore(kv,()=>10000,()=> 'fixture'),draft=await first.stage(accountA,teen);
 const restarted=new AccountOnboardingStore(kv,()=>10000);expect((await restarted.load(accountA)).draft).toEqual(draft);expect((await restarted.load(accountB)).draft).toBeNull();
 await restarted.begin(accountA,draft.id);expect((await new AccountOnboardingStore(kv,()=>10000).load(accountA)).draft?.attempted).toBe(true);
 await expect(restarted.begin(accountB,draft.id)).rejects.toThrow('ONBOARDING_CHANGED');
 expect([...kv.values.keys()].join('')).not.toContain('@');expect([...kv.values.values()].join('')).not.toContain('password');
});
test('only a valid server receipt completes pending onboarding; malformed records grant no local completion',async()=>{
 const kv=storage(),store=new AccountOnboardingStore(kv,()=>10000);await store.stage(accountA,adult);
 await expect(store.remember(accountA,{version:ACCOUNT_SERVICE_VERSION,accepted:false,acceptedAtMs:null,researchRequired:false})).rejects.toThrow('ONBOARDING_UNCONFIRMED');
 const receipt={...adult,assurance:'self_declared' as const,policyVersion:1,recordedAtMs:10000};
 await store.remember(accountA,{version:ACCOUNT_SERVICE_VERSION,accepted:true,acceptedAtMs:10000,researchRequired:false,ageDeclaration:receipt});
 expect(await store.load(accountA)).toEqual({draft:null,confirmed:receipt});expect((await store.load(accountB)).confirmed).toBeNull();
 for(const key of kv.values.keys())kv.values.set(key,'{"confirmed":{"band":"19_plus"}}');expect(await store.load(accountA)).toEqual({draft:null,confirmed:null});
});
test.each([undefined,{band:'under16',guardianPermission:false},{band:'16_18',guardianPermission:false}])('production email signup rejects missing/child/unconfirmed teen age before the SDK: %j',async age=>{
 const f=await vaultFixture(),signup=jest.fn(),auth:any={onAuthChanged:()=>()=>{},signUpEmail:signup},controller=new VaultAccountController(f.storage.registry,f.coordinator,auth,async()=>{},{onboarding:new AccountOnboardingStore(storage())});
 try{await expect(controller.signUpEmail('synthetic@example.invalid','synthetic-secret',true,age as any)).rejects.toThrow('ACCOUNT_AGE_REQUIRED');expect(signup).not.toHaveBeenCalled();}finally{controller.dispose();f.close();}
});
test('email age is persisted under the newly created UID before verification, then survives a controller restart',async()=>{
 const f=await vaultFixture(),kv=storage(),onboarding=new AccountOnboardingStore(kv),unverified={...accountA,email:'synthetic@example.invalid',emailVerified:false};let identity:any=null;
 const auth:any={configured:async()=>true,onAuthChanged:()=>()=>{},current:async()=>identity,signUpEmail:jest.fn(async()=>identity=unverified),sendEmailVerification:jest.fn(async()=>{}),reloadCurrent:async()=>identity,signOut:async()=>{identity=null;}};
 let controller=new VaultAccountController(f.storage.registry,f.coordinator,auth,async()=>{},{onboarding});
 try{await controller.restore();const before=await f.snapshot(),hash=f.hash();await controller.signUpEmail('synthetic@example.invalid','synthetic-secret',true,teen);
  expect(controller.snapshot().phase).toBe('verification');expect((await controller.onboardingRecord()).draft?.age).toEqual(teen);expect(await f.storage.registry.account(accountA)).toBeNull();
  controller.dispose();controller=new VaultAccountController(f.storage.registry,f.coordinator,auth,async()=>{},{onboarding:new AccountOnboardingStore(kv)});await controller.restore();expect((await controller.onboardingRecord()).draft?.age).toEqual(teen);
  identity={...unverified,emailVerified:true};await controller.reloadVerification();expect(controller.snapshot().phase).toBe('ready');expect((await controller.onboardingRecord()).draft?.age).toEqual(teen);
  expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);expect(auth.signUpEmail).toHaveBeenCalledTimes(1);
 }finally{controller.dispose();f.close();}
});

test('old broad teen drafts and confirmations never authorize 16+ onboarding after restart',async()=>{
 const kv=storage(),store=new AccountOnboardingStore(kv,()=>10000);await store.stage(accountA,adult);
 const key=[...kv.values.keys()][0];
 kv.values.set(key,JSON.stringify({version:ACCOUNT_SERVICE_VERSION,draft:{id:'legacy',version:ACCOUNT_SERVICE_VERSION,age:{band:'14_18',guardianPermission:true},attempted:false},confirmed:{band:'14_18',guardianPermission:true,assurance:'self_declared',policyVersion:1,recordedAtMs:6000}}));
 expect(await store.load(accountA)).toEqual({draft:null,confirmed:null});
 await expect(store.stage(accountA,{band:'14_18',guardianPermission:true} as any)).rejects.toThrow('ACCOUNT_AGE_REQUIRED');
 await expect(store.stage(accountA,{band:'under16',guardianPermission:true} as any)).rejects.toThrow('ACCOUNT_AGE_REQUIRED');
});
