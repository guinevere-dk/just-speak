jest.mock('expo-file-system/legacy',()=>({createUploadTask:jest.fn()}));
import { vaultFixture, accountA, accountB } from './fixture';
import { createVaultDatabase } from '../../src/accounts/learningAccess';
import { VaultAccountController } from '../../src/accounts/vaultAccountController';
import type { AuthProvider, AuthenticatedAccount } from '../../src/accounts/authProvider';
import {AccountAuthError} from '../../src/accounts/authProvider';
import { getAnswerItems, getDefaultPracticeScript } from '../../src/data/answerLearning';
import { getAudioAssetById, getLearningRecordById } from '../../src/data/repository';
import { getFeedbackRevealState } from '../../src/services/feedbackRevealService';
import { getQualityConsent, uploadQualityCaseIfConsented } from '../../src/services/qualitySignalService';
import { syncBetaCompletions } from '../../src/services/betaParticipationService';
import { GatewayTransport } from '../../src/ai/adapters/gatewayTransport';
import { restoreInitialAccountState } from '../../src/accounts/accountRestoration';

let f:Awaited<ReturnType<typeof vaultFixture>>;
let controller:VaultAccountController;
const a={...accountA,email:'synthetic-a@example.invalid',emailVerified:true,providers:['password']},b={...accountB,email:'synthetic-b@example.invalid',emailVerified:true,providers:['password']};
function authFixture(configured=true) {
  let account:AuthenticatedAccount|null=null;let next:AuthenticatedAccount=a;
  const listeners=new Set<(account:AuthenticatedAccount|null)=>void>();
  const auth:AuthProvider={configured:jest.fn(async()=>configured),current:jest.fn(async()=>account),
    signInEmail:jest.fn(async()=>account=next),signInGoogle:jest.fn(async()=>account=next),signOut:jest.fn(async()=>{account=null;}),
    signUpEmail:jest.fn(async()=>account=next),sendEmailVerification:jest.fn(async()=>{}),reloadCurrent:jest.fn(async()=>account),sendPasswordResetEmail:jest.fn(async()=>{}),
    reauthenticateEmail:jest.fn(async()=>account=next),linkGoogle:jest.fn(async()=>account=next),
    getIdToken:jest.fn(async()=> 'synthetic-token'),onAuthChanged:listener=>{listeners.add(listener);return()=>{listeners.delete(listener);};}};
  return {auth,choose:(value:AuthenticatedAccount)=>{next=value;},emit:(value:AuthenticatedAccount|null)=>{account=value;listeners.forEach(l=>l(value));}};
}
beforeEach(async()=>{f=await vaultFixture();});
afterEach(async()=>{controller?.dispose();f.close();});
function start(auth:AuthProvider,cleanup=async()=>{}) {return controller=new VaultAccountController(f.storage.registry,f.coordinator,auth,cleanup);}

test('initial persisted SDK-user event supersedes startup restoration and automatically claims once',async()=>{
  const provider=authFixture();start(provider.auth);const before=await f.snapshot(),hash=f.hash();let first=true;
  provider.auth.current=jest.fn(async()=>{if(first){first=false;provider.emit(a);}return a;});
  const ready=new Promise<void>(resolve=>{const remove=controller.subscribe(()=>{if(controller.snapshot().phase==='ready'){remove();resolve();}});});
  await restoreInitialAccountState(controller);await ready;
  expect(controller.snapshot().account?.emailVerified).toBe(true);expect(controller.snapshot().session).not.toBeNull();
  expect((await f.storage.registry.account(a))?.profileId).toBe(f.f.note.user_id);expect(provider.auth.signOut).not.toHaveBeenCalled();
  expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});
test.each([Error('VAULT_INITIALIZATION_MARKER_MISMATCH'),new AccountAuthError('AUTH_REQUIRED'),{message:'VAULT_SESSION_STALE'}])
 ('initial restoration never suppresses a real failure or untyped error',async(error)=>{
  await expect(restoreInitialAccountState({restore:async()=>{throw error;}})).rejects.toBe(error);
});

test('unverified signup cannot claim guest records or issue AI credentials; verified refresh automatically continues',async()=>{
  const provider=authFixture();provider.choose({...a,emailVerified:false});start(provider.auth);await controller.restore();const before=await f.snapshot(),hash=f.hash();
  await controller.signUpEmail('synthetic@example.invalid','synthetic-input');expect(controller.snapshot().phase).toBe('verification');expect(controller.snapshot().session).toBeNull();
  expect(await f.storage.registry.account(a)).toBeNull();await expect(controller.getIdToken()).rejects.toThrow('AUTH_REQUIRED');expect(provider.auth.getIdToken).not.toHaveBeenCalled();
  await controller.sendEmailVerification();expect(provider.auth.sendEmailVerification).toHaveBeenCalledTimes(1);
  provider.auth.reloadCurrent=jest.fn(async()=>{provider.emit(a);return a;});await controller.reloadVerification();
  expect(controller.snapshot().phase).toBe('ready');expect((await f.storage.registry.account(a))?.profileId).toBe(f.f.note.user_id);
  await controller.logout();expect(await controller.snapshot().session!.learning.getAnswerItems()).toEqual([]);expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});
test('cancelled Google sign-in recovers the same guest scope; password reset never claims data',async()=>{
  const provider=authFixture();start(provider.auth);await controller.restore();const hash=f.hash();
  provider.auth.signInGoogle=jest.fn(async()=>{throw new AccountAuthError('AUTH_CANCELLED');});
  await expect(controller.signInGoogle()).rejects.toMatchObject({code:'AUTH_CANCELLED'});expect(controller.snapshot()).toMatchObject({phase:'ready',account:null,authError:'AUTH_CANCELLED'});
  await controller.sendPasswordResetEmail('synthetic@example.invalid');expect(await f.storage.registry.account(a)).toBeNull();expect(f.hash()).toBe(hash);
});

test('unconfigured provider preserves guest practice and scoped UI rejects all arbitrary SQL',async()=>{
  const provider=authFixture(false);start(provider.auth);await controller.restore();
  expect(provider.auth.current).not.toHaveBeenCalled();expect(controller.snapshot().account).toBeNull();
  const db=createVaultDatabase(controller.snapshot().session!);
  expect((await getAnswerItems(db,f.f.note.user_id))[0].id).toBe('baseline');
  await expect(db.getAllAsync('SELECT * FROM user_question_notes')).rejects.toThrow('VAULT_RAW_DATABASE_DENIED');
  await expect(db.runAsync('DELETE FROM user_question_notes')).rejects.toThrow('VAULT_RAW_DATABASE_DENIED');
  await expect(getAnswerItems(db,'foreign-profile')).rejects.toThrow('VAULT_ACCESS_DENIED');
});
test('first real-provider identity automatically owns unbound records; logout hides, B stays separate and A returns',async()=>{
  const provider=authFixture();start(provider.auth);await controller.restore();const before=await f.snapshot(),hash=f.hash();
  const old=createVaultDatabase(controller.snapshot().session!);await controller.signInGoogle();
  expect(controller.snapshot().phase).toBe('ready');expect((await f.storage.registry.account(a))?.profileId).toBe(f.f.note.user_id);
  await expect(getLearningRecordById(old,'baseline')).rejects.toThrow('VAULT_SESSION_STALE');
  const aDb=createVaultDatabase(controller.snapshot().session!);
  expect((await getLearningRecordById(aDb,'baseline'))!.note_id).toBe(f.f.note.id);
  expect(await getAudioAssetById(aDb,f.f.audio.id)).toMatchObject({file_uri:f.f.audio.file_uri});
  expect((await getFeedbackRevealState(aDb,'baseline'))!.progress_index).toBe(2);
  const record=(await getLearningRecordById(aDb,'baseline'))!;expect((await getDefaultPracticeScript(aDb,record))!.id).toBe(f.f.answer.id);
  await controller.logout();expect(await getAnswerItems(createVaultDatabase(controller.snapshot().session!),controller.snapshot().session!.snapshot.profileId)).toEqual([]);
  provider.choose(b);await controller.signInGoogle();expect(controller.snapshot().account?.subject).toBe(b.subject);
  const bDb=createVaultDatabase(controller.snapshot().session!);await expect(getLearningRecordById(bDb,'baseline')).rejects.toThrow('VAULT_ACCESS_DENIED');
  await expect(getAudioAssetById(bDb,f.f.audio.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
  await expect(uploadQualityCaseIfConsented(bDb,controller.snapshot().session!.snapshot.profileId,'baseline')).rejects.toThrow('VAULT_ACCESS_DENIED');
  provider.choose(a);await controller.signInGoogle();expect((await getAnswerItems(createVaultDatabase(controller.snapshot().session!),f.f.note.user_id))[0].id).toBe('baseline');
  expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});
test('a later new account never imports remaining guest data from an installation already bound to A',async()=>{
  await f.claim(accountA,'separate');
  const provider=authFixture();provider.choose(b);start(provider.auth);await controller.restore();await controller.signInGoogle();
  expect(controller.snapshot().phase).toBe('ready');expect(await controller.snapshot().session!.learning.getAnswerItems()).toEqual([]);
  await controller.logout();expect((await controller.snapshot().session!.learning.getAnswerItems())[0].id).toBe('baseline');
});
test('cancelled provider login cannot auto-claim an unbound restored SDK identity',async()=>{
  const provider=authFixture();start(provider.auth);await controller.restore();
  provider.auth.signInGoogle=jest.fn(async()=>{provider.auth.current=jest.fn(async()=>a);throw new AccountAuthError('AUTH_CANCELLED');});
  await expect(controller.signInGoogle()).rejects.toMatchObject({code:'AUTH_CANCELLED'});
  expect(await f.storage.registry.account(a)).toBeNull();expect(controller.snapshot().session).toBeNull();
});
test('automatic ownership storage failure remains a visible retry gate and later restore succeeds once',async()=>{
  const provider=authFixture();start(provider.auth);await controller.restore();
  const spy=jest.spyOn(f.storage.registry,'establishAccountAutomatically').mockRejectedValueOnce(Error('synthetic storage failure'));
  await expect(controller.signInGoogle()).rejects.toThrow('synthetic storage failure');expect(controller.snapshot().phase).toBe('error');
  expect(await f.storage.registry.account(a)).toBeNull();await controller.restore();expect(controller.snapshot().phase).toBe('ready');
  const binding=await f.storage.registry.account(a);await controller.restore();expect(await f.storage.registry.account(a)).toEqual(binding);spy.mockRestore();
});
test('an empty guest install proceeds directly to the verified account without a connection phase',async()=>{
  // Only this disposable fixture is cleared. No device storage is accessed.
  f.db.db.pragma('foreign_keys=OFF');
  for(const table of await f.db.getAllAsync<{name:string}>("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name!='local_profiles'"))await f.db.runAsync(`DELETE FROM ${table.name}`);
  f.db.db.pragma('foreign_keys=ON');const provider=authFixture();start(provider.auth);await controller.restore();
  expect(await f.storage.registry.guestRecordCount()).toBe(0);await controller.signInGoogle();
  expect(controller.snapshot().phase).toBe('ready');expect(await controller.snapshot().session!.learning.getAnswerItems()).toEqual([]);
});
test.each([false,true])('SDK switch during a waiting claim (back to existing=%s) prevents stale binding',async backToExisting=>{
  const provider=authFixture();start(provider.auth);await controller.restore();let started!:()=>void,release!:()=>void;
  if(backToExisting){await controller.signInGoogle();provider.choose(b);}
  const attempted=backToExisting?b:a,target=backToExisting?a:b;
  const entered=new Promise<void>(resolve=>{started=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
  const establish=f.storage.registry.establishAccountAutomatically.bind(f.storage.registry);
  const spy=jest.spyOn(f.storage.registry,'establishAccountAutomatically').mockImplementationOnce(async(account,assert)=>{started();await gate;return establish(account,assert);});
  const login=controller.signInGoogle(),denied=expect(login).rejects.toThrow('VAULT_SESSION_STALE');await entered;
  provider.emit(target);release();await denied;await new Promise(resolve=>setTimeout(resolve,25));spy.mockRestore();
  expect(await f.storage.registry.account(attempted)).toBeNull();expect(controller.snapshot().account?.subject).toBe(target.subject);
});
test('SDK auth changes invalidate UI synchronously before asynchronous cleanup or restore',async()=>{
  const provider=authFixture();let release!:()=>void,block=false;const gate=new Promise<void>(resolve=>{release=resolve;});
  start(provider.auth,async()=>{if(block)await gate;});await controller.restore();await controller.signInGoogle();
  const old=controller.snapshot().session!;block=true;provider.emit(null);
  expect(controller.snapshot().session).toBeNull();expect(()=>old.assertActive()).toThrow('VAULT_SESSION_STALE');
  release();await new Promise(resolve=>setTimeout(resolve,20));expect(controller.snapshot().account).toBeNull();
});
test('logout cancels held account-token work and suppresses its late success',async()=>{
  const provider=authFixture();start(provider.auth);await controller.restore();await controller.signInGoogle();
  let release!:(token:string)=>void;provider.auth.getIdToken=jest.fn(()=>new Promise<string>(resolve=>{release=resolve;}));
  const token=controller.getIdToken(),denied=expect(token).rejects.toThrow('VAULT_SESSION_STALE');
  await new Promise(resolve=>setTimeout(resolve,0));await controller.logout();release('synthetic-late-token');await denied;
});
test('account requests cannot dispatch through installation-only gateway; scoped beta reads do not scan foreign data',async()=>{
  const provider=authFixture();start(provider.auth);await controller.restore();await controller.signInGoogle();
  const fetchSpy=jest.spyOn(global,'fetch');
  try{await expect(new GatewayTransport({gatewayBaseUrl:'https://example.invalid',getAccessToken:async()=>null}).json('/api/v1/access')).rejects.toMatchObject({code:'SERVICE_NOT_READY'});expect(fetchSpy).not.toHaveBeenCalled();
    await syncBetaCompletions(createVaultDatabase(controller.snapshot().session!));
    expect(fetchSpy).not.toHaveBeenCalled();expect((await getQualityConsent(createVaultDatabase(controller.snapshot().session!),f.f.note.user_id)).text_allowed).toBe(0);
  }finally{fetchSpy.mockRestore();}
});

test('SDK switch during registry restore cannot publish A after the provider has become B',async()=>{
  const provider=authFixture();start(provider.auth);await controller.restore();await controller.signInGoogle();
  let started!:()=>void,release!:()=>void;
  const ready=new Promise<void>(resolve=>{started=resolve;}),gate=new Promise<void>(resolve=>{release=resolve;});
  const original=f.storage.registry.account.bind(f.storage.registry);
  const spy=jest.spyOn(f.storage.registry,'account').mockImplementationOnce(async value=>{const result=await original(value);started();await gate;return result;});
  const restoring=controller.restore(),denied=expect(restoring).rejects.toThrow('VAULT_SESSION_STALE');
  await ready;provider.emit(b);expect(controller.snapshot().session).toBeNull();release();await denied;
  await new Promise(resolve=>setTimeout(resolve,20));spy.mockRestore();
  expect(controller.snapshot().account?.subject).toBe(b.subject);
  expect(await controller.snapshot().session!.learning.getAnswerItems()).toEqual([]);
});

test('a transport retained from before account activation cannot become an unscoped bypass',async()=>{
  const old=new GatewayTransport({gatewayBaseUrl:'https://example.invalid',getAccessToken:async()=>null});
  const provider=authFixture();start(provider.auth);await controller.restore();await controller.signInGoogle();
  await expect(old.json('/api/v1/access')).rejects.toThrow('VAULT_SESSION_STALE');
});
test('guest JSON requests abort and cannot publish a late response after logout',async()=>{
  const provider=authFixture(false);start(provider.auth);await controller.restore();
  let release!:(value:Response)=>void,signal!:AbortSignal;
  const fetchSpy=jest.spyOn(global,'fetch').mockImplementation((_url,options)=>{signal=options!.signal as AbortSignal;return new Promise<Response>(resolve=>{release=resolve;});});
  try{
    const transport=new GatewayTransport({gatewayBaseUrl:'https://example.invalid',getAccessToken:async()=> 'jmb_'+'s'.repeat(43)});
    const request=transport.json('/api/v1/access'),denied=expect(request).rejects.toThrow('VAULT_SESSION_STALE');
    await new Promise(resolve=>setTimeout(resolve,0));await controller.logout();expect(signal.aborted).toBe(true);
    release({status:200,text:async()=>JSON.stringify({synthetic:true})} as Response);await denied;
  }finally{fetchSpy.mockRestore();}
});

test('guest uploads cannot open audio claimed by another account',async()=>{
  const provider=authFixture();start(provider.auth);await controller.restore();await controller.signInGoogle();await controller.logout();
  const native=require('expo-file-system/legacy');
  const transport=new GatewayTransport({gatewayBaseUrl:'https://example.invalid',getAccessToken:async()=> 'jmb_'+'s'.repeat(43),getAcknowledgedDisclosureVersion:async()=>2});
  await expect(transport.upload('/api/v1/transcription',f.f.audio.file_uri,{},'audio/m4a')).rejects.toMatchObject({code:'CONNECTION_ERROR'});
  expect(native.createUploadTask).not.toHaveBeenCalled();
});
