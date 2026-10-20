import {TransferWorkspaceController} from '../../src/accounts/transferWorkspaceController';
import {vaultFixture,accountA,accountB} from './fixture';
import type {AuthProvider,AuthenticatedAccount} from '../../src/accounts/authProvider';
let f:Awaited<ReturnType<typeof vaultFixture>>,current:AuthenticatedAccount,changed:()=>void,auth:any,deps:any,c:TransferWorkspaceController;
const identity=(a=accountA):AuthenticatedAccount=>({...a,email:'synthetic@example.invalid',emailVerified:true});
beforeEach(async()=>{
  f=await vaultFixture();current=identity();auth={configured:jest.fn(async()=>true),current:jest.fn(async()=>current),signInEmail:jest.fn(async()=>current),signInGoogle:jest.fn(),getIdToken:jest.fn(async()=>'synthetic-token'),onAuthChanged:jest.fn()};
  deps={auth:jest.fn(()=>auth as AuthProvider),storage:jest.fn(async()=>({registry:f.storage.registry,coordinator:f.coordinator,close:jest.fn(async()=>{})})),observe:jest.fn(async(fn:()=>void)=>{changed=fn;return jest.fn();})};c=new TransferWorkspaceController(deps,'backup');
});
afterEach(()=>{c.dispose();f.close();});
test('creation/view/subscribe are inert; every auth/local/binding transition requires its explicit consent',async()=>{
  const off=c.subscribe(()=>{});c.view();c.snapshot();off();expect(deps.auth).not.toHaveBeenCalled();expect(deps.storage).not.toHaveBeenCalled();
  await expect(c.authenticate('email',false,'fixture','secret')).rejects.toThrow('CONSENT');expect(deps.auth).not.toHaveBeenCalled();
  await c.authenticate('email',true,'fixture','secret');expect(c.view().step).toBe('authenticated');expect(deps.storage).not.toHaveBeenCalled();expect(await f.storage.registry.account(accountA)).toBeNull();
  await expect(c.prepareLocal(false)).rejects.toThrow('CONSENT');await c.prepareLocal(true);expect(c.view().guestCount).toBe(1);expect(c.view().step).toBe('choice');expect(await f.storage.registry.account(accountA)).toBeNull();
  await expect(c.chooseLocal('connect',false)).rejects.toThrow('CONSENT');await c.chooseLocal('connect',true);expect(c.view()).toMatchObject({step:'ready',notes:1,references:1});expect(c.snapshot().session!.snapshot.profileId).toBe(f.f.note.user_id);expect(auth.onAuthChanged).not.toHaveBeenCalled();expect(auth.signInGoogle).not.toHaveBeenCalled();
});
test('explicit separate target preserves guest data; restore never connects existing guest or overwrites nonempty account',async()=>{
  c.dispose();c=new TransferWorkspaceController(deps,'restore');await c.authenticate('current',true);await c.prepareLocal(true);await expect(c.chooseLocal('connect',true)).rejects.toThrow();
  c.dispose();c=new TransferWorkspaceController(deps,'restore');await c.authenticate('current',true);await c.prepareLocal(true);const before=await f.snapshot();await c.chooseLocal('separate',true);expect(c.view()).toMatchObject({step:'ready',notes:0,references:0});expect(await f.snapshot()).toBe(before);
  c.dispose();c=new TransferWorkspaceController(deps,'backup');current=identity(accountB);await c.authenticate('current',true);await c.prepareLocal(true);await c.chooseLocal('connect',true);
  c.dispose();c=new TransferWorkspaceController(deps,'restore');await c.authenticate('current',true);await c.prepareLocal(true);await expect(c.chooseLocal('existing',true)).rejects.toThrow();expect(c.snapshot().session).toBeNull();
});
test('identity change immediately revokes capability and performs no automatic SDK current/refresh/storage work',async()=>{
  await c.authenticate('current',true);await c.prepareLocal(true);await c.chooseLocal('connect',true);const session=c.snapshot().session!;const calls=auth.current.mock.calls.length;
  current=identity(accountB);changed();expect(c.view().step).toBe('error');expect(c.snapshot().session).toBeNull();expect(()=>session.assertActive()).toThrow();await Promise.resolve();expect(auth.current).toHaveBeenCalledTimes(calls);expect(auth.getIdToken).not.toHaveBeenCalled();
});
test('explicit transfer token freshness detects switched SDK identity before records can be captured',async()=>{
  await c.authenticate('current',true);await c.prepareLocal(true);await c.chooseLocal('connect',true);current=identity(accountB);await expect(c.getIdToken(true)).rejects.toThrow('AUTH_SESSION_STALE');expect(c.snapshot().session).toBeNull();expect(auth.getIdToken).not.toHaveBeenCalled();
});
test('dispose during storage preparation closes late opened store and never creates a usable session',async()=>{
  await c.authenticate('current',true);let done!:(v:any)=>void;const close=jest.fn(async()=>{});deps.storage.mockReturnValue(new Promise(r=>done=r));const pending=c.prepareLocal(true);for(let i=0;i<5;i++)await Promise.resolve();c.dispose();done({registry:f.storage.registry,coordinator:f.coordinator,close});await expect(pending).rejects.toThrow();expect(close).toHaveBeenCalledTimes(1);expect(c.snapshot().session).toBeNull();
});
test('cached consent from an older account generation cannot prepare storage or claim guest data',async()=>{
  await c.authenticate('current',true);const old=c.view().generation;await c.authenticate('current',true);await expect(c.prepareLocal(true,old)).rejects.toThrow('STALE');expect(deps.storage).not.toHaveBeenCalled();
  await c.prepareLocal(true);const choice=c.view().generation;changed();await expect(c.chooseLocal('connect',true,choice)).rejects.toThrow('STALE');expect(await f.storage.registry.account(accountA)).toBeNull();
});
test('Google-only authentication requires separate influence consent and authorized SDK method without touching storage',async()=>{
 auth.signInGoogleAuthorized=jest.fn(async()=>({...current,providers:['google.com']}));
 await expect(c.authenticate('google',true)).rejects.toThrow('CONSENT');expect(deps.auth).not.toHaveBeenCalled();
 await c.authenticate('google',true,'','',true);expect(auth.signInGoogleAuthorized).toHaveBeenCalledTimes(1);expect(auth.signInGoogle).not.toHaveBeenCalled();expect(c.view().step).toBe('authenticated');expect(deps.storage).not.toHaveBeenCalled();
});
test('cached identity checks leave one fresh SDK current at explicit selection and one token request at transfer boundary',async()=>{
 auth.currentIdentity=jest.fn(async()=>current);await c.authenticate('current',true);await c.prepareLocal(true);await c.chooseLocal('connect',true);
 expect(auth.current).toHaveBeenCalledTimes(1);expect(auth.getIdToken).not.toHaveBeenCalled();expect(await c.getIdToken(true)).toBe('synthetic-token');expect(auth.getIdToken).toHaveBeenCalledTimes(1);expect(auth.current).toHaveBeenCalledTimes(1);
});
test('failed or unverified Google response leaves no binding and never switches to general Google sign-in',async()=>{
 auth.signInGoogleAuthorized=jest.fn(async()=>({...current,emailVerified:false,providers:['google.com']}));await expect(c.authenticate('google',true,'','',true)).rejects.toThrow();expect(c.snapshot().session).toBeNull();expect(deps.storage).not.toHaveBeenCalled();expect(auth.signInGoogle).not.toHaveBeenCalled();
});
test('selecting another account clears old scoped aggregate counts before local preparation',async()=>{
 await c.authenticate('current',true);await c.prepareLocal(true);await c.chooseLocal('connect',true);expect(c.view().notes).toBe(1);
 current=identity(accountB);await c.authenticate('current',true);expect(c.view()).toMatchObject({step:'authenticated',notes:0,references:0,guestCount:0});expect(c.snapshot().session).toBeNull();
});

test('returning from local practice refreshes scoped counts without recreating or mutating the selected vault',async()=>{
 await c.authenticate('current',true);await c.prepareLocal(true);await c.chooseLocal('connect',true);const session=c.snapshot().session!,generation=c.view().generation,hash=f.hash();
 await f.db.runAsync('UPDATE initial_stories SET audio_asset_id=NULL');await f.db.runAsync('UPDATE practice_attempts SET audio_asset_id=NULL');await f.db.runAsync('UPDATE question_learning_records SET audio_asset_id=NULL');
 const before=await f.snapshot();await c.refreshLocalSummary(generation);expect(c.view()).toMatchObject({step:'ready',notes:1,references:0,busy:false});
 expect(c.snapshot().session).toBe(session);expect(()=>session.assertActive()).not.toThrow();expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);expect(auth.getIdToken).not.toHaveBeenCalled();
 await expect(c.refreshLocalSummary(generation)).rejects.toThrow('STALE');
 current=identity(accountB);await expect(c.refreshLocalSummary()).rejects.toThrow();expect(c.snapshot().session).toBeNull();
});
