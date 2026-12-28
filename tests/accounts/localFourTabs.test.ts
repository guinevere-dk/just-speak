jest.mock('../../src/features/settings/AppUpdateSection',()=>({useAppUpdates:()=>({state:{phase:'idle',notify:false},service:{update:jest.fn(async()=>{}),check:jest.fn(async()=>{})}}),AppUpdateNotice:'AppUpdateNotice'}));
jest.mock('../../src/features/story/SubmissionRecoveryPanel',()=>({SubmissionRecoveryPanel:'SubmissionRecoveryPanel'}));
import {readFileSync,writeFileSync} from 'fs';
import {join} from 'path';
import {pathToFileURL} from 'url';
import {randomUUID} from 'crypto';
import React from 'react';
import {AppContent} from '../../AppMain';
import {TransferLearningApp} from '../../src/features/settings/TransferLearningApp';
import {getVaultSession} from '../../src/accounts/learningAccess';
import {vaultFixture,accountA} from './fixture';
const mockForbidden=jest.fn((..._args:any[])=>{throw Error('REMOTE_OR_LEGACY_STARTUP_FORBIDDEN');});
jest.mock('react',()=>({...jest.requireActual('react'),useState:jest.fn(),useRef:jest.fn(),useEffect:jest.fn(),useMemo:(fn:any)=>fn(),useCallback:(fn:any)=>fn}));
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{},StyleSheet:{create:(s:any)=>s},Text:'Text',View:'View',TouchableOpacity:'TouchableOpacity',StatusBar:'StatusBar',ActivityIndicator:'Spinner',BackHandler:{addEventListener:jest.fn(()=>({remove:jest.fn()})),exitApp:jest.fn()}}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('expo-font',()=>({useFonts:()=>[true,null]}));
jest.mock('@expo/vector-icons/Feather',()=>({font:{}}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',Icon:'Icon',SafeWindow:'SafeWindow',ui:{}}));
jest.mock('../../src/data/database',()=>({getDatabase:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/accounts/nativeVaultStorage',()=>({hasNativeVaultOwnershipMetadata:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/accounts/accountCanaryDevelopment',()=>({getDevelopmentAccountCanaryEndpoint:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/accounts/AccountAppBoundary',()=>({AccountAppBoundary:'AccountAppBoundary'}));
jest.mock('../../src/services/fileStorage',()=>({FileStorageService:{checkFileExists:(...args:any[])=>mockForbidden(...args)}}));
jest.mock('../../src/services/betaParticipationService',()=>({syncBetaCompletions:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/features/settings/useBetaActivation',()=>({useBetaActivation:jest.fn((enabled:boolean)=>{if(enabled)mockForbidden();return null;})}));
jest.mock('../../src/services/audioService',()=>({AudioService:{stopPlayback:jest.fn()}}));
jest.mock('../../src/services/questionSpeechService',()=>({QuestionSpeechService:{stopQuestionSpeech:jest.fn(async()=>{})}}));
jest.mock('../../src/features/story/InitialStoryScreen',()=>({InitialStoryScreen:'InitialStoryScreen'}));
jest.mock('../../src/features/exam/MockExamScreen',()=>({MockExamScreen:'MockExamScreen'}));
jest.mock('../../src/features/profile/CreditPackMembershipSection',()=>({CreditPackMembershipSection:'CreditPackMembershipSection'}));
jest.mock('../../src/features/story/SpeakingFeedbackRevealModal',()=>({SpeakingFeedbackRevealModal:'SpeakingFeedbackRevealModal'}));
jest.mock('../../src/features/notes/NotesListScreen',()=>({NotesListScreen:'NotesListScreen'}));
jest.mock('../../src/features/guide/CramBoostGuideScreen',()=>({CramBoostGuideScreen:'CramBoostGuideScreen'}));
jest.mock('../../src/features/notes/NoteDetailScreen',()=>({NoteDetailScreen:'NoteDetailScreen'}));
jest.mock('../../src/features/expressions/ExpressionsScreen',()=>({ExpressionsScreen:'ExpressionsScreen'}));
jest.mock('../../src/features/profile/ProfileScreen',()=>({ProfileScreen:'ProfileScreen'}));
jest.mock('../../src/features/profile/AccountStatusHeader',()=>({AccountStatusHeader:'AccountStatusHeader'}));
jest.mock('../../src/features/settings/SettingsScreen',()=>({SettingsScreen:'SettingsScreen'}));
jest.mock('expo-sqlite/kv-store',()=>({__esModule:true,default:{getItemAsync:jest.fn(async()=>null),setItemAsync:jest.fn(async()=>{})}}));
class Harness{
 slots:any[]=[];deps:any[][]=[];cleanup:((()=>void)|undefined)[]=[];effects:(()=>void)[]=[];cursor=0;effectCursor=0;tree:any;
 constructor(public component:()=>any){}
 render(){this.cursor=0;this.effectCursor=0;
  (React.useState as jest.Mock).mockImplementation((initial:any)=>{const i=this.cursor++;if(!(i in this.slots))this.slots[i]=initial;return [this.slots[i],(n:any)=>{this.slots[i]=typeof n==='function'?n(this.slots[i]):n;}];});
  (React.useRef as jest.Mock).mockImplementation((initial:any)=>{const i=this.cursor++;return this.slots[i]??(this.slots[i]={current:initial});});
  (React.useEffect as jest.Mock).mockImplementation((fn:()=>any,deps:any[])=>{const i=this.effectCursor++,old=this.deps[i];if(!old||deps.some((v,j)=>!Object.is(v,old[j]))){this.deps[i]=deps;this.effects.push(()=>{this.cleanup[i]?.();this.cleanup[i]=fn();});}});
  this.tree=this.component();this.effects.splice(0).forEach(fn=>fn());return this;
 }
 async settle(){for(let i=0;i<15;i++){await new Promise(r=>setImmediate(r));this.render();}return this;}
 nodes(n:any=this.tree):any[]{const walk=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(walk):[v,...walk(v.props?.children)];return walk(n);}
 type(type:any){return this.nodes().find(n=>n.type===type);}
 id(id:string){return this.nodes().find(n=>n.props?.testID===id);}
 close(){this.cleanup.forEach(fn=>fn?.());this.cleanup=[];}
}
let f:Awaited<ReturnType<typeof vaultFixture>>,apps:Harness[]=[];
beforeEach(async()=>{jest.clearAllMocks();f=await vaultFixture();await f.db.runAsync('UPDATE feedback_reveal_state SET feedback_reveal_completed_at=?',['2026-10-16T00:00:00Z']);});
afterEach(()=>{apps.forEach(a=>a.close());apps=[];f.close();expect(mockForbidden).not.toHaveBeenCalled();});
const app=(component:()=>any)=>{const h=new Harness(component);apps.push(h);return h;};
const selected=(h:Harness)=>h.nodes().filter(n=>n.props?.accessibilityRole==='tab'&&n.props?.accessibilityState?.selected).map(n=>n.props.testID);
test('same restored scope opens all four ordinary tabs with no legacy/global account bootstrap and no learning changes',async()=>{
 const vault=await f.claim(accountA),before=await f.snapshot(),hash=f.hash();const h=await app(()=>AppContent({vault,localOnly:true})).render().settle();
 expect(selected(h)).toEqual(['tab-notes']);
 for(const id of ['speaking','notes','cram','vocabulary','profile']){h.id('tab-'+id).props.onPress();await h.settle();expect(selected(h)).toEqual(['tab-'+id]);}
 h.type('ProfileScreen').props.onSettings();await h.settle();
 for(const type of ['InitialStoryScreen','NotesListScreen','ExpressionsScreen','SettingsScreen'])expect(getVaultSession(h.type(type).props.db)).toBe(vault);
 expect(h.type('InitialStoryScreen').props.localOnly).toBe(true);expect(h.type('SettingsScreen').props.localOnly).toBe(true);
 expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);expect(require('../../src/features/settings/useBetaActivation').useBetaActivation).toHaveBeenCalledWith(false);
});
test('restored answer opens normal note practice and vocabulary source back path without replacing records',async()=>{
 const vault=await f.claim(accountA),before=await f.snapshot();const h=await app(()=>AppContent({vault,localOnly:true})).render().settle();
 h.type('NotesListScreen').props.onSelectNote(f.f.note.id,'baseline');await h.settle();expect(h.type('NoteDetailScreen').props.localOnly).toBe(true);expect(h.type('NoteDetailScreen').props.learningRecordId).toBe('baseline');
 h.type('NoteDetailScreen').props.onBack();await h.settle();h.id('tab-vocabulary').props.onPress();await h.settle();
 h.type('ExpressionsScreen').props.onOpenSource({noteId:f.f.note.id,recordId:'baseline'});await h.settle();expect(h.type('NoteDetailScreen').props.backLabel).toBe('단어장으로 돌아가기');
 h.type('NoteDetailScreen').props.onBack();await h.settle();expect(selected(h)).toEqual(['tab-vocabulary']);expect(await f.snapshot()).toBe(before);
});
test('leaving ordinary tabs respects the recording guard and preserves the capability',async()=>{
 const vault=await f.claim(accountA),exit=jest.fn();const h=await app(()=>AppContent({vault,localOnly:true,onExit:exit})).render().settle();
 h.id('tab-speaking').props.onPress();await h.settle();let allow=false;h.type('InitialStoryScreen').props.registerLeaveGuard(async()=>allow);
 const back=require('react-native').BackHandler.addEventListener.mock.calls.at(-1)[1];back();await h.settle();expect(exit).not.toHaveBeenCalled();
 allow=true;back();await h.settle();expect(exit).toHaveBeenCalledTimes(1);expect(()=>vault.assertActive()).not.toThrow();
});
test('local mode without a capability fails closed before opening any database',async()=>{
 const h=await app(()=>AppContent({localOnly:true})).render().settle();expect(h.nodes().some(n=>n.props?.testID==='primary-navigation')).toBe(false);
 expect(h.nodes().some(n=>n.props?.children==='앱을 열지 못했어요')).toBe(true);
});
test('full app wrapper revokes all tabs when the selected identity changes',async()=>{
 const session=await f.claim(accountA),onBack=jest.fn();const h=app(()=>TransferLearningApp({session,onBack})).render();
 expect(h.type(AppContent).props.vault).toBe(session);expect(h.type(AppContent).props.localOnly).toBe(true);
 session.invalidate();h.render();expect(h.type(AppContent)).toBeUndefined();expect(require('../../src/services/audioService').AudioService.stopPlayback).toHaveBeenCalled();
});

test('a restored empty target reopens the ordinary tabs with regenerated IDs, preserving guest and restored rows',async()=>{
 const target=await vaultFixture();let h:Harness|undefined;
 try{
  await f.db.runAsync('UPDATE audio_assets SET file_size_bytes=?',[readFileSync(f.original).length]);
  const source=await f.claim(accountA),destination=await target.claim(accountA,'separate');const snapshot=await source.learning.captureTransfer();
  const files=snapshot.audio.map(audio=>{const file=join(target.recordings,'transfer-'+randomUUID()+'.m4a'),bytes=readFileSync(f.original);writeFileSync(file,bytes);return {id:audio.id,fileUri:pathToFileURL(file).href,size:bytes.length};});
  await destination.learning.restoreTransfer(snapshot.data,'b'.repeat(64),files,randomUUID);
  const reopened=await target.reopen(),vault=await reopened.login(accountA);const rows=await vault.learning.getAnswerItems();
  // Stored reveal progress is user data; only the explicit synthetic test setup completes it.
  await target.db.runAsync('UPDATE feedback_reveal_state SET feedback_reveal_completed_at=?',['2026-10-16T00:00:00Z']);
  const before=await target.snapshot(),originalHash=target.hash();h=await app(()=>AppContent({vault,localOnly:true})).render().settle();
  expect(rows).toHaveLength(1);expect(rows[0].id).not.toBe('baseline');expect(vault.snapshot.profileId).not.toBe(target.f.note.user_id);
  expect(getVaultSession(h.type('NotesListScreen').props.db)).toBe(vault);
  h.type('NotesListScreen').props.onSelectNote(rows[0].note_id,rows[0].id);await h.settle();expect(h.type('NoteDetailScreen').props.learningRecordId).toBe(rows[0].id);
  expect(await target.snapshot()).toBe(before);expect(target.hash()).toBe(originalHash);
 }finally{h?.close();target.close();}
});
test('already-revoked capability never renders the ordinary tabs',async()=>{
 const session=await f.claim(accountA);session.invalidate();const h=app(()=>TransferLearningApp({session,onBack:jest.fn()})).render();expect(h.type(AppContent)).toBeUndefined();
});

test('profile gear opens settings without login and Android back returns to profile before leaving the tab',async()=>{
 const vault=await f.claim(accountA),before=await f.snapshot(),hash=f.hash();const h=await app(()=>AppContent({vault,localOnly:true})).render().settle();
 h.id('tab-profile').props.onPress();await h.settle();expect(h.type('SettingsScreen')).toBeUndefined();
 h.type('ProfileScreen').props.onSettings();await h.settle();expect(selected(h)).toEqual(['tab-profile']);expect(getVaultSession(h.type('SettingsScreen').props.db)).toBe(vault);
 const back=require('react-native').BackHandler.addEventListener.mock.calls.at(-1)[1];expect(back()).toBe(true);await h.settle();
 expect(selected(h)).toEqual(['tab-profile']);expect(h.type('SettingsScreen')).toBeUndefined();expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});


test('failed feedback can defer to all tabs, preserves pending progress and resumes without allowing a new answer',async()=>{
 await f.db.runAsync('UPDATE feedback_reveal_state SET feedback_reveal_completed_at=NULL');
 const vault=await f.claim(accountA),before=await f.snapshot(),hash=f.hash();let h=await app(()=>AppContent({vault,localOnly:true})).render().settle();
 let modal=h.type('SpeakingFeedbackRevealModal');expect(modal).toBeDefined();h.id('tab-profile').props.onPress();await h.settle();expect(selected(h)).toEqual(['tab-notes']);
 modal.props.onDefer();await h.settle();expect(h.type('SpeakingFeedbackRevealModal')).toBeUndefined();expect(h.id('feedback-resume')).toBeDefined();
 for(const tab of ['profile','vocabulary','speaking','notes']){h.id('tab-'+tab).props.onPress();await h.settle();expect(selected(h)).toEqual(['tab-'+tab]);}
 expect(h.type('InitialStoryScreen')).toBeUndefined();h.id('feedback-resume').props.onPress();await h.settle();modal=h.type('SpeakingFeedbackRevealModal');expect(modal.props.pending.recordId).toBe('baseline');
 modal.props.onDefer();await h.settle();h.type('NotesListScreen').props.onSelectNote(f.f.note.id,'baseline');await h.settle();expect(h.type('SpeakingFeedbackRevealModal')).toBeDefined();
 expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
 h.close();h=await app(()=>AppContent({vault,localOnly:true})).render().settle();expect(h.type('SpeakingFeedbackRevealModal').props.pending.recordId).toBe('baseline');expect(await f.snapshot()).toBe(before);
});


test('an unreadable pending journal blocks new submission but keeps existing notes and other tabs accessible',async()=>{
 const vault=await f.claim(accountA),before=await f.snapshot(),hash=f.hash(),spy=jest.spyOn(vault.learning,'listSubmissions').mockRejectedValue(Error('SYNTHETIC_JOURNAL_READ_FAILURE'));
 const h=await app(()=>AppContent({vault,localOnly:true})).render().settle();expect(h.id('primary-navigation')).toBeDefined();expect(h.id('submission-load-retry')).toBeDefined();
 h.id('tab-speaking').props.onPress();await h.settle();expect(h.type('InitialStoryScreen')).toBeUndefined();
 h.id('tab-notes').props.onPress();await h.settle();h.type('NotesListScreen').props.onSelectNote(f.f.note.id,'baseline');await h.settle();expect(h.type('NoteDetailScreen')).toBeDefined();
 spy.mockRestore();h.id('submission-load-retry').props.onPress();await h.settle();expect(h.id('submission-load-retry')).toBeUndefined();expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});


test('startup leftover pending work auto-archives into Notes without blocking Speaking; failure redirects immediately to Notes',async()=>{
 const vault=await f.claim(accountA),asset=f.recording('root-pending'),reservation=await vault.learning.beginRecordingDraft(asset.file_uri);
 writeFileSync(new URL(asset.file_uri),'synthetic-root-pending',{flag:'wx'});asset.file_size_bytes=22;
 const recording=await vault.learning.finishRecordingDraft(reservation,asset),family=(await vault.learning.getQuestionFamilies()).find(item=>item.id===f.f.variant.family_id)!;
 const job=await vault.learning.prepareNewAnswer({family,variant:f.f.variant,recording}),before=await f.snapshot(),hash=f.hash();
 const h=await app(()=>AppContent({vault,localOnly:true})).render().settle();expect(h.id('submission-open-pending')).toBeUndefined();expect(h.type('InitialStoryScreen')).toBeDefined();
 const notes=h.type('NotesListScreen');expect(notes.props.storedSubmissions[0].jobId).toBe(job);expect(notes.props.storedSubmissions[0].archived).toBe(true);
 notes.props.onOpenSubmission(job);await h.settle();expect(selected(h)).toEqual(['tab-notes']);const panel=h.type('SubmissionRecoveryPanel');expect(panel.props.items[0].jobId).toBe(job);expect(panel.props.inNotes).toBe(true);expect(panel.props.registerLeaveGuard).toBeDefined();
 panel.props.onBack();await h.settle();h.id('tab-profile').props.onPress();await h.settle();h.type('ProfileScreen').props.onSettings();await h.settle();
 const archived=h.nodes(h.type('SettingsScreen').props.accountSection(jest.fn())).find(n=>n.props?.testID==='settings-submission-archive');expect(archived).toBeDefined();archived.props.onPress();await h.settle();expect(selected(h)).toEqual(['tab-notes']);expect(h.type('SubmissionRecoveryPanel').props.items[0].archived).toBe(true);
 h.type('SubmissionRecoveryPanel').props.onBack();await h.settle();h.id('tab-speaking').props.onPress();await h.settle();
 const failure=Error('SYNTHETIC_FAILURE');h.type('InitialStoryScreen').props.onSubmissionSettled(failure,job);await h.settle();
 expect(selected(h)).toEqual(['tab-notes']);const settledPanel=h.type('SubmissionRecoveryPanel');expect(settledPanel).toBeDefined();expect(settledPanel.props.inNotes).toBe(true);expect(settledPanel.props.items[0].jobId).toBe(job);expect(settledPanel.props.initialFailure).toBe(failure);
 expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});


test('notes root Back delegates to active folder navigation before changing tabs and double presses do not escape',async()=>{
 const vault=await f.claim(accountA),before=await f.snapshot();const h=await app(()=>AppContent({vault,localOnly:true})).render().settle();
 const folder=jest.fn(async()=>true);h.type('NotesListScreen').props.registerBackHandler(folder);
 let back=require('react-native').BackHandler.addEventListener.mock.calls.at(-1)[1];back();back();await h.settle();expect(folder).toHaveBeenCalledTimes(1);expect(selected(h)).toEqual(['tab-notes']);
 folder.mockResolvedValue(false);back=require('react-native').BackHandler.addEventListener.mock.calls.at(-1)[1];back();await h.settle();expect(selected(h)).toEqual(['tab-speaking']);expect(await f.snapshot()).toBe(before);
});


test('only explicit note action starts a same-question new answer; cancellation preserves source records and the discovery pool stays separate',async()=>{
 const vault=await f.claim(accountA),before=await f.snapshot(),hash=f.hash();const h=await app(()=>AppContent({vault,localOnly:true})).render().settle();h.type('NotesListScreen').props.onSelectNote(f.f.note.id,'baseline');await h.settle();
 const launch=h.type('NoteDetailScreen').props.onNewAnswer;launch('baseline');launch('baseline');await h.settle();expect(selected(h)).toEqual(['tab-speaking']);const entry=h.type('InitialStoryScreen');expect(entry.props.family.id).toBe(f.f.variant.family_id);expect(entry.props.variant.id).toBe(f.f.variant.id);expect(entry.props.hasAlternative).toBe(false);await entry.props.beforeRecord();
 entry.props.onCancelAdditional();await h.settle();expect(selected(h)).toEqual(['tab-notes']);expect(h.type('NoteDetailScreen').props.learningRecordId).toBe('baseline');expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});


test('same-question Android Back respects recording cancellation then returns to original note, never exits',async()=>{
 const vault=await f.claim(accountA),before=await f.snapshot(),hash=f.hash(),exit=jest.fn(),h=await app(()=>AppContent({vault,localOnly:true,onExit:exit})).render().settle();
 h.type('NotesListScreen').props.onSelectNote(f.f.note.id,'baseline');await h.settle();h.type('NoteDetailScreen').props.onNewAnswer('baseline');await h.settle();
 let allow=false;h.type('InitialStoryScreen').props.registerLeaveGuard(async()=>allow);let back=require('react-native').BackHandler.addEventListener.mock.calls.at(-1)[1];back();await h.settle();expect(selected(h)).toEqual(['tab-speaking']);
 allow=true;back=require('react-native').BackHandler.addEventListener.mock.calls.at(-1)[1];back();back();await h.settle();expect(selected(h)).toEqual(['tab-notes']);expect(h.type('NoteDetailScreen').props.learningRecordId).toBe('baseline');expect(exit).not.toHaveBeenCalled();expect(require('react-native').BackHandler.exitApp).not.toHaveBeenCalled();expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);
});

test('subscription navigation respects a retained recording guard and opens only in the visible profile, then tabs remain usable',async()=>{
 const vault=await f.claim(accountA),h=await app(()=>AppContent({vault,localOnly:true})).render().settle();h.id('tab-speaking').props.onPress();await h.settle();
 const entry=h.type('InitialStoryScreen'),request=h.type('ProfileScreen').props.subscriptionRequest;let allow=false;
 const leave=jest.fn(async()=>allow);entry.props.registerLeaveGuard(leave);entry.props.onOpenSubscription();await h.settle();
 expect(selected(h)).toEqual(['tab-speaking']);expect(h.type('ProfileScreen').props.subscriptionRequest).toBe(request);expect(leave).toHaveBeenCalledTimes(1);
 allow=true;h.type('InitialStoryScreen').props.onOpenSubscription();await h.settle();
 expect(selected(h)).toEqual(['tab-profile']);expect(h.type('ProfileScreen').props.active).toBe(true);expect(h.type('ProfileScreen').props.subscriptionRequest).toBe(request+1);
 expect(h.type('InitialStoryScreen').key).toBe(entry.key);h.id('tab-notes').props.onPress();await h.settle();expect(selected(h)).toEqual(['tab-notes']);
 h.id('tab-speaking').props.onPress();await h.settle();expect(selected(h)).toEqual(['tab-speaking']);
});

test('saved guest audio opens its note without an AI reveal and reopens through notes after restart',async()=>{
 const vault=await f.coordinator.guest(),asset=f.recording('guest-local-navigation'),reservation=await vault.learning.beginRecordingDraft(asset.file_uri);
 writeFileSync(new URL(asset.file_uri),'synthetic-local-navigation',{flag:'wx'});
 const recording=await vault.learning.finishRecordingDraft(reservation,asset);
 const result=await vault.learning.saveLocalSpokenAnswer({familyId:f.f.variant.family_id,variantId:f.f.variant.id,promptSnapshot:f.f.variant.prompt_en,variantVersion:f.f.variant.variant_version,recording});
 const h=await app(()=>AppContent({vault,localOnly:true})).render().settle();h.id('tab-speaking').props.onPress();await h.settle();
 h.type('InitialStoryScreen').props.onLocalRecordingSaved(result.note.id,result.learningRecord.id);await h.settle();
 expect(selected(h)).toEqual(['tab-notes']);expect(h.type('NoteDetailScreen').props.learningRecordId).toBe(result.learningRecord.id);expect(h.type('SpeakingFeedbackRevealModal')).toBeUndefined();h.id('tab-speaking').props.onPress();await h.settle();expect(h.type('InitialStoryScreen')?.props.variant.id).not.toBe(f.f.variant.id);h.close();
 await f.reopen();const again=await f.coordinator.guest(),reopened=await app(()=>AppContent({vault:again,localOnly:true})).render().settle();
 reopened.type('NotesListScreen').props.onSelectNote(result.note.id,result.learningRecord.id);await reopened.settle();expect(reopened.type('NoteDetailScreen').props.learningRecordId).toBe(result.learningRecord.id);expect(reopened.type('SpeakingFeedbackRevealModal')).toBeUndefined();expect((await again.learning.getAudioAssetById(asset.id)).state).toBe('verified');
});


test('speaking login uses the existing leave guard and never displays SDK identity in the guest vault',async()=>{
 const vault=await f.coordinator.guest(),login=jest.fn(),identity={displayName:'Synthetic learner',email:'synthetic@example.invalid'},h=await app(()=>AppContent({vault,localOnly:true,onRequestLogin:login,accountIdentity:identity})).render().settle();
 h.id('tab-speaking').props.onPress();await h.settle();expect(h.type('InitialStoryScreen').props.accountIdentity).toBeNull();
 let allow=false;h.type('InitialStoryScreen').props.registerLeaveGuard(async()=>allow);h.type('InitialStoryScreen').props.onRequestLogin();await h.settle();expect(selected(h)).toEqual(['tab-speaking']);expect(login).not.toHaveBeenCalled();
 allow=true;h.type('InitialStoryScreen').props.onRequestLogin();await h.settle();expect(selected(h)).toEqual(['tab-profile']);expect(login).toHaveBeenCalledTimes(1);h.close();
});


test('visible learning tabs share one fixed header, show AI badge only on speaking and profile, read status once and preserve original learning data',async()=>{
 const vault=await f.claim(accountA),before=await f.snapshot(),hash=f.hash(),identity={displayName:'Synthetic learner',email:'synthetic@example.invalid'};
 let state:any={phase:'idle',busy:false,allowance:null};const controller:any={connect:jest.fn(async()=>{state={phase:'ready',busy:false,allowance:{plan:'free',remaining:3,total:3,exhausted:false}};})};
 const h=await app(()=>AppContent({vault,localOnly:true,accountIdentity:identity,accountExperience:{controller,state}})).render().settle();expect(controller.connect).toHaveBeenCalledTimes(1);
 for(const tab of ['notes','cram','vocabulary','speaking','profile']){
   h.id('tab-'+tab).props.onPress();await h.settle();
   const headers=h.nodes().filter(n=>n.type==='AccountStatusHeader');
   expect(headers).toHaveLength(1);
   expect(headers[0].props.identity).toBe(identity);
   expect(headers[0].props.allowance.remaining).toBe(3);
   expect(headers[0].props.showAllowanceBadge).toBe(tab==='speaking'||tab==='profile');
   expect(h.tree.props.children.props.children.includes(headers[0])).toBe(true);
   expect(h.type('InitialStoryScreen').props.showAccountHeader).toBe(false);
 }
 expect(controller.connect).toHaveBeenCalledTimes(1);
 h.type('ProfileScreen').props.onSettings();await h.settle();expect(h.type('AccountStatusHeader')).toBeUndefined();expect(await f.snapshot()).toBe(before);expect(f.hash()).toBe(hash);h.close();
});

test('failed header status does not auto-retry, explicit retry recovers, and cached hidden callbacks are inert',async()=>{
 const vault=await f.claim(accountA),identity={email:'synthetic@example.invalid'};let state:any={phase:'idle',busy:false,allowance:null};
 const controller:any={connect:jest.fn().mockImplementationOnce(async()=>{state={phase:'error',busy:false,error:true,allowance:null};throw Error('EXPECTED_STATUS_FAILURE');}).mockImplementation(async()=>{state={phase:'ready',busy:false,allowance:{plan:'free',remaining:0,total:3,exhausted:true}};})};
 const h=await app(()=>AppContent({vault,localOnly:true,accountIdentity:identity,accountExperience:{controller,state}})).render().settle();expect(controller.connect).toHaveBeenCalledTimes(1);expect(h.type('AccountStatusHeader').props.error).toBe(true);await h.settle();expect(controller.connect).toHaveBeenCalledTimes(1);
 h.type('AccountStatusHeader').props.onRetry();await h.settle();expect(controller.connect).toHaveBeenCalledTimes(2);expect(h.type('AccountStatusHeader').props.allowance.remaining).toBe(0);
 const retry=h.type('AccountStatusHeader').props.onRetry;h.id('tab-profile').props.onPress();await h.settle();retry();await h.settle();expect(controller.connect).toHaveBeenCalledTimes(2);h.close();retry();await Promise.resolve();expect(controller.connect).toHaveBeenCalledTimes(2);
});

test('a local DEV guest never connects an authenticated account service for the common header',async()=>{
 const vault=await f.coordinator.guest(),connect=jest.fn(),h=await app(()=>AppContent({vault,localOnly:true,accountExperience:{controller:{connect},state:{phase:'idle',busy:false,allowance:null}} as any})).render().settle();
 expect(h.type('AccountStatusHeader').props.identity).toBeNull();for(const tab of ['speaking','notes','vocabulary']){h.id('tab-'+tab).props.onPress();await h.settle();}expect(connect).not.toHaveBeenCalled();h.close();
});
