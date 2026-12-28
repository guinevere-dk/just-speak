const mockUpdateInstall=jest.fn(async()=>{});
const mockUpdateBeginUse=jest.fn();
jest.mock('../../src/features/settings/AppUpdateSection',()=>({useAppUpdates:()=>({state:{phase:'idle',notify:false},service:{update:mockUpdateInstall,beginUse:mockUpdateBeginUse,check:jest.fn(async()=>{})}}),AppUpdateNotice:'AppUpdateNotice'}));
jest.mock('../../src/features/story/SubmissionRecoveryPanel',()=>({SubmissionRecoveryPanel:'SubmissionRecoveryPanel'}));
import React from 'react';
import App,{AppContent} from '../../AppMain';
import {AppUpdateBoundary} from '../../src/features/settings/AppUpdateBoundary';
import {Keyboard} from 'react-native';
import {SafeWindow,Screen,PageScroll} from '../../src/ui/primitives';
import {QuestionSpeechService} from '../../src/services/questionSpeechService';
import {AudioService} from '../../src/services/audioService';

let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>any)[]=[],mockRootEffects:(()=>any)[]=[],mockScope='app';
let mockWindow={width:320,height:640,fontScale:1},mockKeyboard=false;
let mockKeyboardListeners:Record<string,()=>void>={},mockRemoved:string[]=[];
const mockForbidden=jest.fn((..._args:any[])=>{throw Error('REAL_DATA_OR_AUTH_FORBIDDEN');});
jest.mock('react',()=>({...jest.requireActual('react'),
 useState:(initial:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=initial;return [mockSlots[i],(next:any)=>{mockSlots[i]=typeof next==='function'?next(mockSlots[i]):next;}];},
 useRef:(initial:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:initial});},
 useMemo:(f:()=>any)=>f(),useCallback:(f:any)=>f,
 useEffect:(effect:()=>any)=>{(mockScope==='root'?mockRootEffects:mockEffects).push(effect);},
}));
jest.mock('react-native',()=>({Platform:{OS:'android'},NativeModules:{},useWindowDimensions:()=>mockWindow,
 Keyboard:{isVisible:()=>mockKeyboard,addListener:jest.fn((event:string,fn:()=>void)=>{mockKeyboardListeners[event]=fn;return {remove:()=>{mockRemoved.push(event);delete mockKeyboardListeners[event];}};})},
 BackHandler:{addEventListener:jest.fn(()=>({remove:jest.fn()})),exitApp:jest.fn()},
 StyleSheet:{create:(s:any)=>s,hairlineWidth:.5},View:'View',Text:'Text',TouchableOpacity:'TouchableOpacity',ScrollView:'ScrollView',KeyboardAvoidingView:'KeyboardAvoidingView',ActivityIndicator:'ActivityIndicator',StatusBar:'StatusBar',
}));
jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider',SafeAreaView:'SafeAreaView',initialWindowMetrics:{}}));
jest.mock('expo-font',()=>({useFonts:()=>[true,null]}));
jest.mock('@expo/vector-icons/Feather',()=>({__esModule:true,default:Object.assign('Feather',{font:{}})}));
jest.mock('../../src/accounts/nativeVaultStorage',()=>({hasNativeVaultOwnershipMetadata:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/accounts/contracts',()=>({ACCOUNT_VAULT_ENABLED:false}));
jest.mock('../../src/config/accountDevelopment',()=>({getAccountDevelopmentFlags:()=>({vaultEnabled:false})}));
jest.mock('../../src/accounts/accountCanaryDevelopment',()=>({getDevelopmentAccountCanaryEndpoint:()=>undefined}));
jest.mock('../../src/accounts/AccountAppBoundary',()=>({AccountAppBoundary:'AccountAppBoundary'}));
jest.mock('../../src/accounts/learningAccess',()=>({createVaultDatabase:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/data/answerLearning',()=>({getAnswerItems:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/data/database',()=>({getDatabase:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/data/repository',()=>({getOrCreateLocalProfile:(...args:any[])=>mockForbidden(...args),getLearningRecordForNote:(...args:any[])=>mockForbidden(...args),reconcileAudioAssets:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/services/fileStorage',()=>({FileStorageService:{checkFileExists:(...args:any[])=>mockForbidden(...args)}}));
jest.mock('../../src/data/seedData',()=>({ACTIVE_QUESTION_FAMILIES:[],QUESTION_CATALOG:{}}));
jest.mock('../../src/data/topicPreferences',()=>({loadTopicPreferences:(...args:any[])=>mockForbidden(...args),saveTopicPreferences:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/services/questionDiscoveryState',()=>({QuestionDiscoverySession:class{constructor(){mockForbidden();}}}));
jest.mock('../../src/services/questionSpeechService',()=>({QuestionSpeechService:{stopQuestionSpeech:jest.fn(async()=>{})}}));
jest.mock('../../src/services/audioService',()=>({AudioService:{stopPlayback:jest.fn()}}));
jest.mock('../../src/services/betaParticipationService',()=>({syncBetaCompletions:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/features/settings/useBetaActivation',()=>({useBetaActivation:()=>null}));
jest.mock('../../src/services/feedbackRevealService',()=>({getFeedbackRevealState:(...args:any[])=>mockForbidden(...args),getPendingFeedbackRevealAnswer:(...args:any[])=>mockForbidden(...args)}));
jest.mock('../../src/features/story/InitialStoryScreen',()=>({InitialStoryScreen:'InitialStoryScreen'}));
jest.mock('../../src/features/story/SpeakingFeedbackRevealModal',()=>({SpeakingFeedbackRevealModal:'SpeakingFeedbackRevealModal'}));
jest.mock('../../src/features/guide/CramBoostGuideScreen',()=>({CramBoostGuideScreen:'CramBoostGuideScreen'}));
jest.mock('../../src/features/exam/MockExamScreen',()=>({MockExamScreen:'MockExamScreen'}));
jest.mock('../../src/features/profile/CreditPackMembershipSection',()=>({CreditPackMembershipSection:'CreditPackMembershipSection'}));
jest.mock('../../src/features/profile/AccountStatusHeader',()=>({AccountStatusHeader:'AccountStatusHeader'}));
jest.mock('../../src/features/notes/NotesListScreen',()=>({NotesListScreen:'NotesListScreen'}));
jest.mock('../../src/features/notes/NoteDetailScreen',()=>({NoteDetailScreen:'NoteDetailScreen'}));
jest.mock('../../src/features/expressions/ExpressionsScreen',()=>({ExpressionsScreen:'ExpressionsScreen'}));
jest.mock('../../src/features/profile/ProfileScreen',()=>({ProfileScreen:'ProfileScreen'}));
jest.mock('../../src/features/settings/SettingsScreen',()=>({SettingsScreen:'SettingsScreen'}));

const flatten=(s:any):any=>Array.isArray(s)?Object.assign({},...s.filter(Boolean).map(flatten)):s||{};
const nodes=(n:any):any[]=>!n||typeof n!=='object'?[]:Array.isArray(n)?n.flatMap(nodes):[n,...nodes(n.props?.children)];
let tree:any;
const render=()=>{mockScope='app';mockCursor=0;mockEffects=[];tree=AppContent();return tree;};
const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);
const type=(name:string)=>nodes(tree).find(n=>n.type===name);
const selected=()=>nodes(find('primary-navigation')).filter(n=>n.props?.accessibilityState?.selected).map(n=>n.props.testID);
const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();render();};
const root=(child:any)=>{mockScope='root';mockCursor=0;mockRootEffects=[];return SafeWindow({children:child});};
beforeEach(()=>{
 mockSlots=[];mockCursor=0;mockEffects=[];mockRootEffects=[];mockKeyboardListeners={};mockRemoved=[];mockKeyboard=false;mockWindow={width:320,height:640,fontScale:1};jest.clearAllMocks();
 // Only synthetic preloaded readiness. App initialization effects are deliberately never run.
 mockSlots[0]={syntheticDatabase:true};mockSlots[1]={id:'synthetic-profile'};
 mockSlots[12]={kind:'selected',family:{id:'synthetic-family'},variant:{id:'synthetic-variant'},hasAlternative:false};
});
afterEach(()=>expect(mockForbidden).not.toHaveBeenCalled());

test.each([[320,640,1],[360,690,1],[840,690,1],[320,260,2],[360,640,2]] as const)('current five tabs at %s×%s scale%s have equal targets, bounded labels and selected semantics',(width,height,fontScale)=>{
 mockWindow={width,height,fontScale};render();
 const bar=find('primary-navigation'),tabs=nodes(bar).filter(n=>n.props?.accessibilityRole==='tab');
 expect(tabs.map(n=>n.props.testID)).toEqual(['tab-speaking','tab-notes','tab-cram','tab-vocabulary','tab-profile']);
 expect(tabs.map(n=>n.props.accessibilityLabel)).toEqual(['말하기 탭','답변노트 탭','벼락치기 탭','단어장 탭','내 정보 탭']);
 expect(selected()).toEqual(['tab-speaking']);
 expect(flatten(bar.props.style)).toMatchObject({width:'100%',maxWidth:680,alignSelf:'center',flexDirection:'row'});
 expect(flatten(bar.props.style).height).toBeUndefined();expect(flatten(bar.props.style).minHeight).toBeGreaterThanOrEqual(60);
 for(const tab of tabs){
   expect(flatten(tab.props.style)).toMatchObject({flex:1,minHeight:46});expect(flatten(tab.props.style).height).toBeUndefined();
   const label=nodes(tab).find(n=>n.type==='Text');
   expect(label.props.numberOfLines).toBeUndefined();expect(label.props.allowFontScaling).not.toBe(false);expect(label.props.maxFontSizeMultiplier).toBeUndefined();
   // Enforce the actual measured-tab boundary even when the Korean label becomes multiline.
   expect(flatten(tab.props.style).minWidth).toBe(0);
   expect(flatten(label.props.style)).toMatchObject({maxWidth:'100%',textAlign:'center',flexShrink:1});
 }
 const content=Screen({children:PageScroll({children:null})});
 expect(flatten(content.props.style).maxWidth).toBe(flatten(bar.props.style).maxWidth);
 expect(flatten(content.props.children.props.contentContainerStyle).paddingHorizontal).toBe(width<360?16:24);
});

test('all five tab presses select exactly one tab and window/font changes preserve the selected panel',async()=>{
 render();find('tab-speaking').props.onPress();expect(QuestionSpeechService.stopQuestionSpeech).not.toHaveBeenCalled();
 for(const id of ['notes','cram','vocabulary','profile','speaking']){
   find('tab-'+id).props.onPress();await settle();expect(selected()).toEqual(['tab-'+id]);
 }
 expect(QuestionSpeechService.stopQuestionSpeech).toHaveBeenCalledTimes(5);expect(AudioService.stopPlayback).toHaveBeenCalledTimes(5);
 find('tab-profile').props.onPress();await settle();type('ProfileScreen').props.onSettings();render();const originalDb=type('SettingsScreen').props.db;
 for(const dimensions of [{width:840,height:690,fontScale:1},{width:320,height:260,fontScale:2},{width:360,height:640,fontScale:1}]){
   mockWindow=dimensions;render();expect(selected()).toEqual(['tab-profile']);expect(type('SettingsScreen').props.db).toBe(originalDb);expect(type('SettingsScreen').props.active).toBe(true);
 }
});

test('pending leave guard rejects duplicate presses and denied leave retains the active tab',async()=>{
 render();let decide!:(allowed:boolean)=>void;const guard=jest.fn(()=>new Promise<boolean>(resolve=>decide=resolve));
 type('InitialStoryScreen').props.registerLeaveGuard(guard);
 const notes=find('tab-notes').props.onPress,settings=find('tab-profile').props.onPress;
 notes();settings();expect(guard).toHaveBeenCalledTimes(1);expect(selected()).toEqual(['tab-speaking']);
 decide(false);await settle();expect(selected()).toEqual(['tab-speaking']);expect(QuestionSpeechService.stopQuestionSpeech).not.toHaveBeenCalled();
 notes();decide(true);await settle();expect(selected()).toEqual(['tab-notes']);expect(QuestionSpeechService.stopQuestionSpeech).toHaveBeenCalledTimes(1);
});

test('feedback reveal modal holds its host and blocks all other tab transitions',async()=>{
 mockSlots[7]={noteId:'synthetic-note',recordId:'synthetic-record'};render();
 expect(type('SpeakingFeedbackRevealModal')).toBeDefined();
 for(const id of ['notes','cram','vocabulary','profile'])find('tab-'+id).props.onPress();
 await settle();expect(selected()).toEqual(['tab-speaking']);expect(QuestionSpeechService.stopQuestionSpeech).not.toHaveBeenCalled();expect(AudioService.stopPlayback).not.toHaveBeenCalled();
});

test('real SafeWindow listener lifecycle removes only bottom inset for keyboard, restores it, then removes both listeners',()=>{
 // Actual preloaded AppContent tree, separate root hook slots; no account/data effects execute.
 const child=render();mockSlots=[];
 let value=root(child);const cleanup=mockRootEffects[0]();
 expect(value.props.edges).toEqual(['top','left','right','bottom']);expect(value.props.children.props.behavior).toBe('height');
 expect(nodes(value).filter(n=>n.props?.accessibilityRole==='tab')).toHaveLength(5);
 mockKeyboardListeners.keyboardDidShow();value=root(child);expect(value.props.edges).toEqual(['top','left','right']);
 expect(value.props.children.props.children).toBe(child);expect(nodes(value).filter(n=>n.props?.accessibilityRole==='tab')).toHaveLength(5);
 mockKeyboardListeners.keyboardDidHide();value=root(child);expect(value.props.edges).toEqual(['top','left','right','bottom']);
 cleanup();expect(mockRemoved.sort()).toEqual(['keyboardDidHide','keyboardDidShow']);expect(Object.keys(mockKeyboardListeners)).toEqual([]);
 expect(Keyboard.addListener).toHaveBeenCalledTimes(2);
});

test('normal App wraps its retained four-tab content in one root safe window, without a modal account boundary in this fixture',()=>{
 mockCursor=0;const app=App();
 expect(app.type).toBe('SafeAreaProvider');expect(app.props.children.type).toBe(SafeWindow);
 expect(nodes(app).filter(n=>n.type===SafeWindow)).toHaveLength(1);
 const gate=nodes(app).find(n=>n.type===AppUpdateBoundary);expect(gate).toBeDefined();expect(nodes(gate.props.children({service:{},state:{}})).some(n=>n.type===AppContent)).toBe(true);
});

 test('update respects an unsaved recording guard and cannot start during account feedback/purchase',async()=>{
 render();type('InitialStoryScreen').props.registerLeaveGuard(async()=>false);type('AppUpdateNotice').props.onUpdate();await settle();expect(mockUpdateInstall).not.toHaveBeenCalled();
 type('InitialStoryScreen').props.registerLeaveGuard(async()=>true);type('AppUpdateNotice').props.onUpdate();await settle();expect(mockUpdateInstall).toHaveBeenCalledTimes(1);
 mockUpdateInstall.mockClear();mockCursor=0;tree=AppContent({accountExperience:{state:{busy:true}} as any});type('AppUpdateNotice').props.onUpdate();await settle();expect(mockUpdateInstall).not.toHaveBeenCalled();
 });


test('the first content interaction closes the late startup-notification window',()=>{
 render();tree.props.children.props.onTouchStart();expect(mockUpdateBeginUse).toHaveBeenCalledTimes(1);
});
