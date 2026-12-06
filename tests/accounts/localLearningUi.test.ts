jest.mock('react-native-safe-area-context',()=>({SafeAreaProvider:'SafeAreaProvider'}));
jest.mock('../../src/accounts/learningAccess',()=>({...jest.requireActual('../../src/accounts/learningAccess'),getVaultSession:(db:any)=>mockScope??jest.requireActual('../../src/accounts/learningAccess').getVaultSession(db),getScopedRecording:()=>({kind:'vault_recording_draft'})}));
import React from 'react';
jest.mock('../../src/features/goals/PracticeGoalContext',()=>({usePracticeGoal:()=>({goal:null,ready:true,error:false,available:false})}));
import {InitialStoryScreen} from '../../src/features/story/InitialStoryScreen';
import {AccountStatusHeader} from '../../src/features/profile/AccountStatusHeader';
import {SettingsScreen} from '../../src/features/settings/SettingsScreen';
import {AnswerPractice} from '../../src/features/practice/AnswerPractice';
import {useBetaActivation} from '../../src/features/settings/useBetaActivation';
const mockForbidden=jest.fn((..._args:any[])=>{throw Error('NETWORK_OR_AI_FORBIDDEN');});
let mockScope:any=null;
let mockAccountAi=false;const mockPipeline=jest.fn(),mockProviders=jest.fn(),mockNotify=jest.fn();
let mockSlots:any[]=[],mockCursor=0,mockEffects:(()=>void)[]=[],mockCleanups:(()=>void)[]=[],mockState:any,mockDraft:any;
jest.mock('react',()=>({...jest.requireActual('react'),
 useState:(initial:any)=>{const i=mockCursor++;if(!(i in mockSlots))mockSlots[i]=initial;return [mockSlots[i],(n:any)=>{mockSlots[i]=typeof n==='function'?n(mockSlots[i]):n;}];},
 useRef:(initial:any)=>{const i=mockCursor++;return mockSlots[i]??(mockSlots[i]={current:initial});},useMemo:(f:any)=>f(),
 useEffect:(fn:()=>any)=>{const i=mockCursor++;if(!(i in mockSlots)){mockSlots[i]=true;mockEffects.push(()=>{const off=fn();if(off)mockCleanups.push(off);});}}
}));
jest.mock('react-native',()=>({BackHandler:{addEventListener:jest.fn(()=>({remove:jest.fn()}))},Text:'Text',View:'View',Modal:'Modal',TouchableOpacity:'TouchableOpacity',ActivityIndicator:'Spinner',StyleSheet:{create:(s:any)=>s},useWindowDimensions:()=>({width:360,height:690,fontScale:1}),Alert:{alert:jest.fn()},AppState:{addEventListener:jest.fn(()=>({remove:jest.fn()}))},Linking:{getInitialURL:(...a:any[])=>mockForbidden(...a),addEventListener:(...a:any[])=>mockForbidden(...a)}}));
jest.mock('../../src/ai/contracts/costTrace',()=>({createCostInvocationId:()=> 'synthetic-cost-invocation'}));
jest.mock('../../src/ui/primitives',()=>({ActionButton:'ActionButton',PageScroll:'PageScroll',Screen:'Screen',ScreenHeader:'ScreenHeader',Icon:'Icon',ui:{}}));
jest.mock('../../src/ui/useRecordingDraft',()=>({useRecordingDraft:()=>({draft:mockDraft,state:mockState}),confirmRecordingLeave:jest.fn()}));
jest.mock('../../src/ui/RecorderPanel',()=>({RecorderPanel:'RecorderPanel'}));
jest.mock('../../src/ui/AudioPlayback',()=>({AudioPlayback:'AudioPlayback'}));
jest.mock('../../src/services/learningPipelineService',()=>({executeLearningPipeline:(...a:any[])=>mockAccountAi?mockPipeline(...a):mockForbidden(...a),PipelineError:class extends Error{}}));
jest.mock('../../src/ai/adapters/gatewayAiProvider',()=>({createGatewayAiProviders:(...a:any[])=>mockAccountAi?mockProviders(...a):mockForbidden(...a)}));
jest.mock('../../src/features/settings/AiDataDisclosure',()=>({useAiDisclosure:()=>({notice:null,run:(...a:any[])=>mockAccountAi?a[0]():mockForbidden(...a)})}));
jest.mock('../../src/services/questionSpeechService',()=>({QuestionSpeechService:{stopQuestionSpeech:jest.fn(async()=>{}),addStateListener:jest.fn(()=>({remove:jest.fn()}))}}));
jest.mock('../../src/services/betaParticipationService',()=>({getBetaParticipation:(...a:any[])=>mockForbidden(...a),onBetaChange:(...a:any[])=>mockForbidden(...a),notifyBetaChange:(...a:any[])=>mockAccountAi?mockNotify(...a):mockForbidden(...a),syncBetaCompletions:(...a:any[])=>mockForbidden(...a)}));
jest.mock('../../src/services/speakingAllowanceService',()=>({getSpeakingAllowance:(...a:any[])=>mockForbidden(...a),ensureSpeakingAllowance:(...a:any[])=>mockForbidden(...a)}));
jest.mock('../../src/services/aiDataDisclosure',()=>({aiDataDisclosure:{readVersion:jest.fn(async()=>null)}}));
jest.mock('../../src/services/qualitySignalService',()=>({reportQualityPractice:(...a:any[])=>mockForbidden(...a)}));
jest.mock('../../src/data/answerLearning',()=>({saveAnswerPractice:jest.fn(async()=>{})}));
jest.mock('../../src/features/settings/BetaParticipationSection',()=>({BetaParticipationSection:'BetaParticipationSection',BetaConsentNotice:'BetaConsentNotice'}));
jest.mock('../../src/features/settings/BetaAccessSection',()=>({BetaAccessSection:'BetaAccessSection'}));
jest.mock('../../src/features/settings/QualityImprovementSection',()=>({QualityImprovementSection:'QualityImprovementSection'}));
jest.mock('../../src/features/settings/AccountSection',()=>({AccountSection:'AccountSection'}));
jest.mock('../../src/features/billing/SubscriptionSection',()=>({SubscriptionSection:'SubscriptionSection'}));
const nodes=(v:any):any[]=>!v||typeof v!=='object'?[]:Array.isArray(v)?v.flatMap(nodes):v.type===AccountStatusHeader?[v,...nodes(AccountStatusHeader(v.props))]:[v,...nodes(v.props?.children)];
let tree:any;const render=(fn:()=>any)=>{mockCursor=0;tree=fn();mockEffects.splice(0).forEach(f=>f());};const find=(id:string)=>nodes(tree).find(n=>n.props?.testID===id);const settle=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
beforeEach(()=>{jest.clearAllMocks();mockScope=null;mockAccountAi=false;mockPipeline.mockReset();mockProviders.mockReset();mockSlots=[];mockCursor=0;mockEffects=[];mockCleanups=[];mockState={phase:'ready'};mockDraft={snapshot:()=>mockState,markCommitted:jest.fn()};});
afterEach(()=>{mockCleanups.splice(0).forEach(f=>f());expect(mockForbidden).not.toHaveBeenCalled();});
test('speaking tab allows guest local recording without duplicate navigation or AI submission',async()=>{
 const open=jest.fn();
 render(()=>InitialStoryScreen({db:{} as any,userId:'synthetic-owner',family:{title_ko:'Synthetic'} as any,variant:{prompt_en:'Synthetic?'} as any,active:true,localOnly:true,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn(),onOpenNotes:open}));
 await settle();expect(find('local-speaking-home')).toBeDefined();const recorder=nodes(tree).find(n=>n.type==='RecorderPanel');expect(recorder).toBeDefined();expect(recorder.props.onSubmit).toBeUndefined();expect(recorder.props.onRequestStart()).toBe(true);expect(find('learning-feedback-count').props.children[0]).toBe('—');expect(find('local-speaking-open-notes')).toBeUndefined();expect(find('learning-login')).toBeUndefined();expect(open).not.toHaveBeenCalled();
});
test('local settings exposes privacy controls without mounting beta, billing or developer server tools',async()=>{
 const openSurvey=jest.fn(),changePreferences=jest.fn(async()=>{});
 const settings=()=>SettingsScreen({db:{} as any,userId:'synthetic-owner',active:true,localOnly:true,onBack:jest.fn(),onOpenSurvey:openSurvey,preferences:{mode:'ALL_TOPICS',selectedTopicIds:[]},activeFamilies:[],onPreferenceChange:changePreferences});
 render(settings);await settle();find('settings-section-about').props.onPress();render(settings);for(let i=0;i<7;i++)find('app-version').props.onPress();render(settings);find('settings-back-home').props.onBack();render(settings);
 for(const t of ['AccountSection','SubscriptionSection','BetaParticipationSection','BetaAccessSection'])expect(nodes(tree).some(n=>n.type===t)).toBe(false);
 expect(nodes(tree).some(n=>n.type==='QualityImprovementSection')).toBe(false);expect(find('settings-ai-data-disclosure')).toBeUndefined();
 find('settings-section-privacy').props.onPress();render(settings);
 expect(nodes(tree).some(n=>n.type==='QualityImprovementSection')).toBe(true);expect(find('settings-ai-data-disclosure')).toBeDefined();
 expect(nodes(tree).some(n=>n.type==='BetaParticipationSection')).toBe(false);
 find('settings-back-home').props.onBack();render(settings);find('settings-section-topics').props.onPress();render(settings);
 expect(openSurvey).toHaveBeenCalledTimes(1);expect(changePreferences).not.toHaveBeenCalled();
});
test('ordinary local practice still saves once but never reports or uploads practice data',async()=>{
 mockState={phase:'recorded',asset:{id:'synthetic-recording'},scriptWasVisibleDuringRecording:true};const saved=jest.fn(async()=>{});
 render(()=>AnswerPractice({db:{} as any,userId:'synthetic-owner',recordId:'synthetic-answer',script:{id:'synthetic-script',content:'Stored'} as any,active:true,registerLeaveGuard:jest.fn(),onSaved:saved,localOnly:true}));
 find('practice-save').props.onPress();find('practice-save').props.onPress();await settle();expect(require('../../src/data/answerLearning').saveAnswerPractice).toHaveBeenCalledTimes(1);expect(mockDraft.markCommitted).toHaveBeenCalledTimes(1);expect(saved).toHaveBeenCalledTimes(1);
});
test('disabled activation hook does not read initial links or subscribe to activation events',()=>{render(()=>useBetaActivation(false));expect(tree).toBeNull();});

test('a committed practice with a failed view refresh offers a read-only retry and never saves twice',async()=>{
 mockState={phase:'recorded',asset:{id:'synthetic-recording'},scriptWasVisibleDuringRecording:false,committed:false};
 mockDraft.markCommitted.mockImplementation(()=>{mockState.committed=true;});
 const saved=jest.fn().mockRejectedValueOnce(Error('EXPECTED_READ_FAILURE')).mockResolvedValue(undefined);
 const draw=()=>AnswerPractice({db:{} as any,userId:'synthetic-owner',recordId:'synthetic-answer',script:{id:'synthetic-script',content:'Stored'} as any,active:true,registerLeaveGuard:jest.fn(),onSaved:saved,localOnly:true});
 render(draw);find('practice-save').props.onPress();await settle();render(draw);
 expect(find('practice-refresh-error')).toBeDefined();expect(require('react-native').Alert.alert).not.toHaveBeenCalled();
 expect(require('../../src/data/answerLearning').saveAnswerPractice).toHaveBeenCalledTimes(1);
 find('practice-refresh').props.onPress();find('practice-refresh').props.onPress();await settle();render(draw);
 expect(saved).toHaveBeenCalledTimes(2);expect(find('practice-refresh-error')).toBeUndefined();
 expect(require('../../src/data/answerLearning').saveAnswerPractice).toHaveBeenCalledTimes(1);
});

test('a failed persistence operation retains the recording and does not pretend it was committed',async()=>{
 mockState={phase:'recorded',asset:{id:'synthetic-recording'},scriptWasVisibleDuringRecording:false,committed:false};
 require('../../src/data/answerLearning').saveAnswerPractice.mockRejectedValueOnce(Error('EXPECTED_WRITE_FAILURE'));
 const saved=jest.fn(async()=>{});
 render(()=>AnswerPractice({db:{} as any,userId:'synthetic-owner',recordId:'synthetic-answer',script:{id:'synthetic-script',content:'Stored'} as any,active:true,registerLeaveGuard:jest.fn(),onSaved:saved,localOnly:true}));
 find('practice-save').props.onPress();await settle();
 expect(mockDraft.markCommitted).not.toHaveBeenCalled();expect(saved).not.toHaveBeenCalled();
 expect(require('react-native').Alert.alert).toHaveBeenCalledWith('연습을 저장하지 못했어요',expect.any(String));
 expect(mockState.asset.id).toBe('synthetic-recording');
});

test('a failed new-answer submission preserves the recording and routes its error to recovery without blind resubmission',async()=>{
 mockAccountAi=true;mockState={phase:'recorded',asset:{id:'synthetic-stable-audio'}};
 const vault={synthetic:true},runAnswer=jest.fn(async(_replay:boolean,action:()=>Promise<void>)=>action()),saved=jest.fn(),settled=jest.fn();
 const experience:any={controller:{runAnswer,vault},state:{aiReady:true,allowance:{plan:'free',remaining:1,total:3}}};
 const providers={synthetic:'explicit-verified-gateway'};mockProviders.mockReturnValue(providers);mockPipeline.mockRejectedValueOnce(Error('synthetic-local-write-failure'));
 const draw=()=>InitialStoryScreen({db:{} as any,userId:'synthetic-owner',family:{title_ko:'Synthetic'} as any,variant:{prompt_en:'Synthetic?'} as any,active:true,localOnly:true,accountExperience:experience,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:saved,onSubmissionSettled:settled});
 render(draw);await nodes(tree).find(n=>n.type==='RecorderPanel').props.onSubmit();
 expect(runAnswer).toHaveBeenLastCalledWith(false,expect.any(Function));expect(mockDraft.markCommitted).not.toHaveBeenCalled();expect(saved).not.toHaveBeenCalled();expect(settled).toHaveBeenCalledWith(expect.any(Error),null);
 expect(mockProviders).toHaveBeenCalledWith(undefined,{session:vault});expect(mockPipeline.mock.calls[0][0]).toMatchObject({audioAsset:{id:'synthetic-stable-audio'},providers});
 experience.state.allowance.remaining=0;render(draw);const failed=nodes(tree).find(n=>n.type==='RecorderPanel');expect(failed.props.onSubmit).toEqual(expect.any(Function));expect(failed.props.submitDisabled).toBe(true);await failed.props.onSubmit();expect(mockState.asset.id).toBe('synthetic-stable-audio');expect(mockPipeline).toHaveBeenCalledTimes(1);
});

test('a new recording at zero balance cannot submit and account refresh retains the three-action layout',async()=>{
 mockAccountAi=true;mockState={phase:'recorded',asset:{id:'synthetic-new-audio'}};
 const runAnswer=jest.fn(),experience:any={controller:{runAnswer},state:{aiReady:true,allowance:{plan:'free',remaining:0,total:3,renewsAtMs:Date.now()+86400000,exhausted:true}}};
 const draw=()=>InitialStoryScreen({db:{} as any,userId:'synthetic-owner',family:{title_ko:'Synthetic'} as any,variant:{prompt_en:'Synthetic?'} as any,active:true,localOnly:true,accountExperience:experience,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn()});
 render(draw);const recorder=nodes(tree).find(n=>n.type==='RecorderPanel');expect(recorder.props.submitDisabled).toBe(true);await recorder.props.onSubmit();expect(runAnswer).not.toHaveBeenCalled();expect(mockPipeline).not.toHaveBeenCalled();
 experience.state.aiReady=false;render(draw);expect(nodes(tree).find(n=>n.type==='RecorderPanel').props.onSubmit).toEqual(expect.any(Function));expect(find('local-recording-save')).toBeUndefined();expect(find('learning-account-allowance')).toBeDefined();expect(find('local-speaking-open-notes')).toBeUndefined();
});


test('account submission persists its recording identity before server preflight; storage failure sends no request',async()=>{
 mockAccountAi=true;mockState={phase:'recorded',asset:{id:'synthetic-durable-audio'}};const order:string[]=[];
 mockScope={snapshot:{ownerKey:'synthetic-account'},learning:{prepareNewAnswer:jest.fn(async()=>{order.push('durable');})}};
 const experience:any={controller:{vault:mockScope,runAnswer:jest.fn(async()=>{order.push('preflight');throw Error('SYNTHETIC_OFFLINE');})},state:{aiReady:true,allowance:{remaining:1,total:3}}};
 const draw=()=>InitialStoryScreen({db:{} as any,userId:'synthetic-owner',family:{id:'family',title_ko:'Synthetic'} as any,variant:{id:'variant',prompt_en:'Synthetic?'} as any,active:true,localOnly:true,accountExperience:experience,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn()});
 render(draw);await nodes(tree).find(n=>n.type==='RecorderPanel').props.onSubmit();expect(order).toEqual(['durable','preflight']);expect(mockPipeline).not.toHaveBeenCalled();
 mockCleanups.splice(0).forEach(fn=>fn());mockSlots=[];
 mockScope.learning.prepareNewAnswer.mockRejectedValue(Error('SYNTHETIC_STORAGE_FAILURE'));experience.controller.runAnswer.mockClear();
 render(draw);await nodes(tree).find(n=>n.type==='RecorderPanel').props.onSubmit();expect(experience.controller.runAnswer).not.toHaveBeenCalled();expect(mockPipeline).not.toHaveBeenCalled();
});


test('reading entry is explicit, hiding the script never changes completed reading classification, and ten reads can lead to speaking without another save',async()=>{
 mockState={phase:'recorded',asset:{id:'reading-stage4'},scriptWasVisibleDuringRecording:true,committed:false};mockDraft.showScript=jest.fn();mockDraft.markCommitted.mockImplementation(()=>mockState.committed=true);mockDraft.discard=jest.fn(async()=>{mockState={phase:'ready',asset:null,scriptWasVisibleDuringRecording:false,committed:false};});
 const props:any={db:{},recordId:'answer',script:{id:'script',content:'Stored'},active:true,registerLeaveGuard:jest.fn(),onSaved:jest.fn(async()=>{}),localOnly:true,initialMode:'reading',readingProgress:{sessionId:'s',completed:10,target:10,finished:true}};
 const draw=()=>AnswerPractice(props);render(draw);expect(find('practice-toggle-script').props.accessibilityLabel).toBe('대본 숨기기');find('practice-toggle-script').props.onPress();render(draw);find('practice-save').props.onPress();await settle();render(draw);
 expect(require('../../src/data/answerLearning').saveAnswerPractice).toHaveBeenCalledWith(props.db,'answer','script',expect.anything(),true);expect(find('practice-next-speaking')).toBeDefined();
 find('practice-next-speaking').props.onPress();await settle();render(draw);expect(mockDraft.discard).toHaveBeenCalledTimes(1);expect(nodes(tree).find(n=>n.type==='RecorderPanel').props.scriptVisible).toBe(false);expect(require('../../src/data/answerLearning').saveAnswerPractice).toHaveBeenCalledTimes(1);
});


test.each(['ready','recorded'])('exhausted %s recording shows a dismissible quota popup and subscribes only on explicit choice',async phase=>{
 mockAccountAi=true;mockState={phase,asset:phase==='recorded'?{id:'preserved-audio'}:null};
 const open=jest.fn(),runAnswer=jest.fn(),experience:any={controller:{runAnswer},state:{aiReady:true,allowance:{plan:'free',remaining:0,total:3,renewsAtMs:Date.now()+86400000,exhausted:true}}};
 const props:any={db:{},userId:'owner',family:{title_ko:'Synthetic'},variant:{prompt_en:'Synthetic?'},active:true,localOnly:true,accountExperience:experience,onOpenSubscription:open,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn()};const draw=()=>InitialStoryScreen(props);
 render(draw);expect(find('speaking-open-subscription')).toBeUndefined();expect(find('speaking-quota-dialog')).toBeUndefined();
 expect(nodes(tree).some(n=>typeof n.props?.children==='string'&&n.props.children.includes('이번 달 무료 AI'))).toBe(false);
 expect(await nodes(tree).find(n=>n.type==='RecorderPanel').props.onRequestStart()).toBe(false);render(draw);
 expect(open).not.toHaveBeenCalled();expect(find('speaking-quota-dialog')).toBeDefined();expect(find('speaking-quota-title').props.children).toBe('이번 달 AI 코칭을 모두 사용했어요.');expect(find('speaking-quota-balance').props.children).toBe('0 / 3');
 if(phase==='recorded')find('speaking-quota-dialog').props.onRequestClose();else find('speaking-quota-close').props.onPress();render(draw);expect(find('speaking-quota-dialog')).toBeUndefined();expect(open).not.toHaveBeenCalled();
 nodes(tree).find(n=>n.type==='RecorderPanel').props.onRequestStart();render(draw);find('speaking-quota-subscribe').props.onPress();render(draw);expect(open).toHaveBeenCalledTimes(1);expect(find('speaking-quota-dialog')).toBeUndefined();
 expect(runAnswer).not.toHaveBeenCalled();expect(mockPipeline).not.toHaveBeenCalled();expect(mockState.asset).toEqual(phase==='recorded'?{id:'preserved-audio'}:null);
});

 test('exhausted paid quota has no unlaunched upgrade product and hidden tabs have no quota modal',()=>{
 const experience:any={controller:{},state:{aiReady:true,allowance:{plan:'paid',remaining:0,total:33,exhausted:true}}};const props:any={db:{},userId:'owner',family:{},variant:{},active:true,localOnly:true,accountExperience:experience,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn()};const draw=()=>InitialStoryScreen(props);
 render(draw);nodes(tree).find(n=>n.type==='RecorderPanel').props.onRequestStart();render(draw);expect(find('speaking-quota-balance').props.children).toBe('0 / 33');expect(find('speaking-quota-subscribe')).toBeUndefined();expect(JSON.stringify(tree)).not.toContain('업그레이드');props.active=false;render(draw);expect(find('speaking-quota-dialog')).toBeUndefined();
});
test('exhausted credit pack balance opens the same profile purchase flow without claiming a monthly paid renewal',()=>{
 const open=jest.fn(),experience:any={controller:{},state:{aiReady:true,allowance:{model:'credit-packs',plan:'free',remaining:0,total:8,freeRemaining:0,purchasedRemaining:0,reserved:0,available:0,exhausted:true}}};
 const props:any={db:{},userId:'owner',family:{},variant:{},active:true,localOnly:true,accountExperience:experience,onOpenSubscription:open,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn()};const draw=()=>InitialStoryScreen(props);
 render(draw);nodes(tree).find(n=>n.type==='RecorderPanel').props.onRequestStart();render(draw);expect(find('speaking-quota-title').props.children).toBe('AI 코칭 횟수를 모두 사용했어요.');expect(find('speaking-quota-balance').props.children).toBe('0회 남음');expect(find('speaking-quota-subscribe').props.label).toBe('횟수권 보기');find('speaking-quota-subscribe').props.onPress();expect(open).toHaveBeenCalledTimes(1);
});

test('signed-in free allowance permits recording without checkout; local guest has recording and a compact login without AI submission',async()=>{
 mockAccountAi=true;const login=jest.fn(),open=jest.fn(),props:any={db:{},userId:'owner',family:{},variant:{},active:true,localOnly:true,onRequestLogin:login,onOpenSubscription:open,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn()};
 render(()=>InitialStoryScreen(props));expect(nodes(tree).find(n=>n.type==='RecorderPanel').props.onSubmit).toBeUndefined();expect(nodes(tree).find(n=>n.type==='RecorderPanel').props.onRequestStart()).toBe(true);expect(find('learning-login').props.label).toBe('로그인');expect(find('learning-login').props.style.minHeight).toBeGreaterThanOrEqual(48);expect(find('learning-feedback-count').props.children[0]).toBe('—');expect(login).not.toHaveBeenCalled();find('learning-login').props.onPress();expect(login).toHaveBeenCalledTimes(1);
 props.accountExperience={controller:{},state:{aiReady:true,allowance:{plan:'free',remaining:3,total:3,exhausted:false}}};render(()=>InitialStoryScreen(props));expect(await nodes(tree).find(n=>n.type==='RecorderPanel').props.onRequestStart()).toBe(true);expect(open).not.toHaveBeenCalled();
});

test('guest recording save coalesces taps and opens only local playback after durable save',async()=>{
 mockState={phase:'recorded',asset:{id:'synthetic-local-audio'},committed:false};
 let resolve!:(v:any)=>void;const save=jest.fn(()=>new Promise(r=>resolve=r)),saved=jest.fn(),aiSaved=jest.fn();
 mockScope={snapshot:{ownerKey:'guest'},assertActive:jest.fn(),learning:{saveLocalSpokenAnswer:save}};
 mockDraft.markCommitted.mockImplementation(()=>mockState.committed=true);
 const draw=()=>InitialStoryScreen({db:{} as any,userId:'synthetic-owner',family:{id:'synthetic-family'} as any,variant:{id:'synthetic-variant',prompt_en:'Synthetic?',variant_version:1} as any,active:true,localOnly:true,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:aiSaved,onLocalRecordingSaved:saved});
 render(draw);find('local-recording-save').props.onPress();find('local-recording-save').props.onPress();
 expect(save).toHaveBeenCalledTimes(1);expect(saved).not.toHaveBeenCalled();
 resolve({note:{id:'local-note'},learningRecord:{id:'local-record'}});await settle();render(draw);
 expect(mockDraft.markCommitted).toHaveBeenCalledTimes(1);expect(saved).toHaveBeenCalledWith('local-note','local-record');expect(aiSaved).not.toHaveBeenCalled();expect(find('local-recording-save')).toBeUndefined();
});


test('speaking header shows app name without account details and shared verified feedback balance, including zero and unknown',()=>{
 const login=jest.fn(),props:any={db:{},userId:'owner',family:{},variant:{},active:true,localOnly:true,onRequestLogin:login,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn(),accountIdentity:{displayName:'Synthetic learner',email:'synthetic@example.invalid'},accountExperience:{controller:{},state:{aiReady:false,allowance:{plan:'paid',remaining:12,total:33,exhausted:false}}}};
 render(()=>InitialStoryScreen(props));expect(find('learning-account-name').props.children).toBe('매일 오픽');expect(find('learning-account-email')).toBeUndefined();expect(find('learning-login')).toBeUndefined();expect(find('learning-feedback-count').props.children[0]).toBe(12);expect(find('learning-account-allowance').props.accessibilityLabel).toBe('AI 코칭 12 / 33회 남음');
 props.accountExperience.state.allowance={plan:'free',remaining:0,total:3,exhausted:true};render(()=>InitialStoryScreen(props));expect(find('learning-feedback-count').props.children[0]).toBe(0);
 props.accountExperience.state.allowance=null;props.accountIdentity.displayName=' ';render(()=>InitialStoryScreen(props));expect(find('learning-account-name').props.children).toBe('매일 오픽');expect(find('learning-account-email')).toBeUndefined();expect(find('learning-feedback-count').props.children[0]).toBe('—');expect(find('learning-account-allowance').props.accessibilityLabel).toBe('AI 코칭 횟수 확인 전');expect(login).not.toHaveBeenCalled();
 props.accountIdentity={email:null};render(()=>InitialStoryScreen(props));expect(find('learning-account-name').props.children).toBe('매일 오픽');
 props.accountIdentity=null;props.accountExperience=undefined;render(()=>InitialStoryScreen(props));expect(find('learning-account-identity')).toBeUndefined();expect(find('learning-login')).toBeDefined();expect(find('learning-feedback-count').props.children[0]).toBe('—');
});

test.each(['connecting','error'])('signed-in %s state preserves feedback action and original audio, checking account before any provider',async phase=>{
 mockAccountAi=true;mockState={phase:'recorded',asset:{id:'synthetic-preserved-recording'}};
 const runAnswer=jest.fn(async()=>{throw Error('SYNTHETIC_ACCOUNT_UNAVAILABLE');});
 const experience:any={controller:{runAnswer},state:{aiReady:false,connectionOnly:false,phase,allowance:null}};
 const draw=()=>InitialStoryScreen({db:{} as any,userId:'owner',family:{} as any,variant:{} as any,active:true,localOnly:true,accountExperience:experience,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn()});
 render(draw);const recorder=nodes(tree).find(n=>n.type==='RecorderPanel');
 expect(recorder.props.onSubmit).toEqual(expect.any(Function));expect(recorder.props.submitDisabled).toBe(false);expect(find('local-speaking-home')).toBeUndefined();
 expect(runAnswer).not.toHaveBeenCalled();await recorder.props.onSubmit();
 expect(runAnswer).toHaveBeenCalledTimes(1);expect(mockPipeline).not.toHaveBeenCalled();expect(mockProviders).not.toHaveBeenCalled();expect(mockDraft.markCommitted).not.toHaveBeenCalled();expect(mockState.asset.id).toBe('synthetic-preserved-recording');
});
test('connection-only account preview remains local and never exposes provider dispatch',()=>{
 const experience:any={controller:{},state:{aiReady:false,connectionOnly:true,allowance:null}};
 render(()=>InitialStoryScreen({db:{} as any,userId:'owner',family:{} as any,variant:{} as any,active:true,localOnly:true,accountExperience:experience,registerLeaveGuard:jest.fn(),onNextQuestion:jest.fn(),onStorySaved:jest.fn()}));
 expect(nodes(tree).find(n=>n.type==='RecorderPanel').props.onSubmit).toBeUndefined();
});

test('account settings callback opens subscription and payment support, whose cancellation and refund remain separate',()=>{
 let openBilling!:(()=>void);const account=(open:()=>void)=>{openBilling=open;return React.createElement("Text",{testID:"synthetic-account"});};
 const draw=()=>SettingsScreen({db:{} as any,userId:'synthetic-owner',localOnly:true,active:true,accountSection:account,onBack:jest.fn(),preferences:{mode:'ALL_TOPICS',selectedTopicIds:[]},activeFamilies:[],onPreferenceChange:jest.fn(async()=>{})});
 render(draw);find('settings-section-account').props.onPress();render(draw);expect(find('synthetic-account')).toBeDefined();openBilling();render(draw);expect(find('settings-back-home').props.title).toBe('횟수권·결제');expect(find('synthetic-account')).toBeUndefined();expect(nodes(tree).some(n=>n.type.name==='SubscriptionSupport')).toBe(true);find('settings-back-home').props.onBack();render(draw);expect(find('settings-section-billing')).toBeDefined();
});

test('settings visibly exposes update controls and the installed build without hidden footer navigation',()=>{
 const draw=()=>SettingsScreen({db:{} as any,userId:'owner',localOnly:true,active:true,onBack:jest.fn(),preferences:{mode:'ALL_TOPICS',selectedTopicIds:[]},activeFamilies:[],onPreferenceChange:jest.fn(async()=>{})});
 render(draw);expect(find('settings-section-about').props.accessibilityLabel).toBe('앱 정보·업데이트');
 expect(find('settings-installed-version').props.children.join('')).toContain('빌드 ');
 find('settings-section-about').props.onPress();render(draw);expect(find('settings-back-home').props.title).toBe('앱 정보·업데이트');expect(find('app-version')).toBeDefined();
});
