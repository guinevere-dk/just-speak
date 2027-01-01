import {useAppUpdates,AppUpdateNotice,AppUpdates} from './src/features/settings/AppUpdateSection';
import {AppUpdateBoundary} from './src/features/settings/AppUpdateBoundary';
import {SubmissionRecoveryPanel} from './src/features/story/SubmissionRecoveryPanel';
import type {SubmissionSummary} from './src/services/submissionJournal';
import type {AccountExperienceHandle} from './src/accounts/accountExperience';
import type {AuthenticatedAccount} from './src/accounts/authProvider';
import { hasNativeVaultOwnershipMetadata } from './src/accounts/nativeVaultStorage';
import { ACCOUNT_VAULT_ENABLED } from './src/accounts/contracts';
import { getAccountDevelopmentFlags } from './src/config/accountDevelopment';
import {getDevelopmentAccountCanaryEndpoint} from './src/accounts/accountCanaryDevelopment';
import { AccountAppBoundary } from './src/accounts/AccountAppBoundary';
import { createVaultDatabase } from './src/accounts/learningAccess';
import type { VaultSession } from './src/accounts/localVaultCoordinator';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Platform, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import Feather from '@expo/vector-icons/Feather';
import { ActionButton, Icon, IconName, SafeWindow, ui } from './src/ui/primitives';
import { colors, radius, space, type } from './src/ui/theme';
import { getAnswerItems, getAnswerTaskContext, VocabularySource } from './src/data/answerLearning';
import { markAnswerUnread } from './src/data/noteIndicators';
import { IDatabase } from './src/data/databaseInterface';
import { getDatabase } from './src/data/database';
import { getOrCreateLocalProfile, getLearningRecordForNote, reconcileAudioAssets } from './src/data/repository';
import { FileStorageService } from './src/services/fileStorage';
import { LocalProfile, QuestionFamily, QuestionVariant } from './src/domain/types';
import { ACTIVE_QUESTION_FAMILIES } from './src/data/seedData';
import { PRACTICE_CATALOG as QUESTION_CATALOG } from './src/data/practiceCatalog';
import { assertVariantFamily, getActiveCatalogQuestion } from './src/domain/questionCatalog';
import { loadSurvey, mutateSurvey, offerSurveyAfterFeedback } from './src/data/opicSurvey';
import { emptySurveyState, SurveyState } from './src/domain/opicSurvey';
import { SurveyEntry, SurveyFeedbackPrompt } from './src/features/survey/SurveyEntry';
import { isVaultDatabaseActive } from './src/accounts/learningAccess';
import { loadTopicPreferences, saveTopicPreferences } from './src/data/topicPreferences';
import { ALL_TOPIC_PREFERENCES, TopicPreferences } from './src/domain/topicPreferences';
import { DiscoverySelection } from './src/domain/questionDiscovery';
import { QuestionDiscoverySession } from './src/services/questionDiscoveryState';
import { QuestionSpeechService } from './src/services/questionSpeechService';
import { hydrateSpeechRate } from './src/services/speechRatePreference';
import {
  hydrateCachedCramUnlocked,
  resolveCramAccountScopeKey,
} from './src/services/cramEntitlementCache';
import {
  getCachedAccountStatus,
  hydrateCachedAccountStatus,
  setCachedAccountAllowance,
  setCachedAccountEntitlements,
  subscribeAccountStatusCache,
} from './src/services/accountStatusCache';
import { AudioService } from './src/services/audioService';
import { LeaveGuard } from './src/services/recordingDraft';
import { InitialStoryScreen } from './src/features/story/InitialStoryScreen';
import { MockExamScreen } from './src/features/exam/MockExamScreen';
import { CreditPackMembershipSection } from './src/features/profile/CreditPackMembershipSection';
import { PracticeGoalProvider } from './src/features/goals/PracticeGoalContext';
import { PracticeClassPicker } from './src/features/goals/PracticeClassPicker';
import { NotesListScreen } from './src/features/notes/NotesListScreen';
import { NoteDetailScreen } from './src/features/notes/NoteDetailScreen';
import { ExpressionsScreen } from './src/features/expressions/ExpressionsScreen';
import {ProfileScreen} from './src/features/profile/ProfileScreen';
import {AccountStatusHeader} from './src/features/profile/AccountStatusHeader';
import {useVisibleAccountStatus} from './src/features/profile/useVisibleAccountStatus';
import {SettingsMenu,SettingsMenuRow} from './src/features/settings/SettingsMenu';
import {ProfileAccountSection} from './src/features/profile/ProfileAccountSection';
import { SettingsScreen } from './src/features/settings/SettingsScreen';
import { syncBetaCompletions } from './src/services/betaParticipationService';
import { useBetaActivation } from './src/features/settings/useBetaActivation';
import { completeFeedbackReveal, getFeedbackRevealAnswerData, getFeedbackRevealState, getPendingFeedbackRevealAnswer, PendingFeedbackRevealAnswer } from './src/services/feedbackRevealService';
import { SpeakingFeedbackRevealModal } from './src/features/story/SpeakingFeedbackRevealModal';

type Tab = 'speaking' | 'notes' | 'vocabulary' | 'profile';
const destinations: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'speaking', label: '말하기', icon: 'mic' }, { id: 'notes', label: '답변노트', icon: 'book-open' },
  { id: 'vocabulary', label: '단어장', icon: 'bookmark' }, { id: 'profile', label: '내 정보', icon: 'user' },
];
export default function App() {
  const serverEndpoint=useMemo(()=>getDevelopmentAccountCanaryEndpoint(),[]);
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><SafeWindow><AppUpdateBoundary>{appUpdates=><>{ACCOUNT_VAULT_ENABLED||getAccountDevelopmentFlags().vaultEnabled?<AccountAppBoundary serverEndpoint={serverEndpoint} render={(session,accountSection,generation)=><AppContent key={generation} vault={session} accountSection={accountSection} appUpdates={appUpdates}/>}/>:<AppContent appUpdates={appUpdates}/>}</>}</AppUpdateBoundary></SafeWindow></SafeAreaProvider>;
}
export function AppContent({appUpdates,vault,accountSection,settingsSection,accountExperience,accountIdentity,localOnly=false,onExit,onOpenTransfer,initialTab,onTabChange,onRequestLogin}:{appUpdates?:AppUpdates;vault?:VaultSession;accountSection?:React.ReactNode;settingsSection?:React.ReactNode|((openBilling:()=>void)=>React.ReactNode);accountExperience?:AccountExperienceHandle;accountIdentity?:Pick<AuthenticatedAccount,'email'|'displayName'>|null;localOnly?:boolean;onExit?:()=>void;onOpenTransfer?:()=>void;initialTab?:Tab;onTabChange?:(tab:Tab)=>void;onRequestLogin?:()=>void}={}) {
  const betaNotice = useBetaActivation(!localOnly);
  useEffect(() => { void hydrateSpeechRate(); }, []);
  const [iconsLoaded, iconError] = useFonts(Feather.font);
  const [db, setDb] = useState<IDatabase | null>(null), [profile, setProfile] = useState<LocalProfile | null>(null);
  const [initError, setInitError] = useState(false);
  const [tab, setTab] = useState<Tab>(initialTab??(localOnly?'notes':'speaking'));
  const [note, setNote] = useState<{ noteId: string; recordId: string | null; contextIds?: string[] } | null>(null);
  const [wordbookReturn, setWordbookReturn] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [pendingFeedbackReveal, setPendingFeedbackReveal] = useState<PendingFeedbackRevealAnswer | null>(null);
  const [speakingGeneration, setSpeakingGeneration] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [speakingMode, setSpeakingMode] = useState<'practice' | 'exam'>('practice');
  const [isAdmin, setIsAdmin] = useState(false);
  const accountScopeKey = resolveCramAccountScopeKey(accountExperience, vault?.snapshot.ownerKey);
  const [cachedAllowance, setCachedAllowance] = useState(() =>
    getCachedAccountStatus(accountScopeKey)?.allowance ?? null,
  );
  useEffect(() => {
    if (!accountScopeKey) {
      setCachedAllowance(null);
      return;
    }
    setCachedAllowance(getCachedAccountStatus(accountScopeKey)?.allowance ?? null);
    const unsubscribe = subscribeAccountStatusCache(() => {
      setCachedAllowance(getCachedAccountStatus(accountScopeKey)?.allowance ?? null);
    });
    void hydrateCachedCramUnlocked(accountScopeKey);
    void hydrateCachedAccountStatus(accountScopeKey);
    return unsubscribe;
  }, [accountScopeKey]);
  useEffect(() => {
    let alive = true;
    setIsAdmin(false);
    if (!accountExperience || accountExperience.state.phase !== 'ready' || !vault || vault.snapshot.ownerKey === 'guest') {
      return;
    }
    const ctrl = accountExperience.controller;
    const scopeKey = resolveCramAccountScopeKey(accountExperience, vault.snapshot.ownerKey);
    void (async () => {
      try {
        const res = typeof ctrl.operationsCapabilities === 'function'
          ? await ctrl.operationsCapabilities()
          : typeof ctrl.operationsAccess === 'function'
            ? { admin: await ctrl.operationsAccess() }
            : { admin: false };
        if (alive) setIsAdmin(Boolean(res?.admin));
      } catch {
        if (alive) setIsAdmin(false);
      }
      if (!alive) return;
      if (typeof ctrl.loadEntitlements === 'function') {
        try {
          const entitlements = await ctrl.loadEntitlements();
          if (alive && entitlements && scopeKey) {
            setCachedAccountEntitlements(scopeKey, entitlements);
          }
        } catch {}
      }
      if (!alive) return;
      if (typeof ctrl.warmBillingCatalog === 'function') {
        void ctrl.warmBillingCatalog().catch(() => {});
      }
    })();
    return () => { alive = false; };
  }, [accountExperience?.controller, accountExperience?.state.phase, vault, vault?.snapshot.ownerKey]);
  const liveAllowance = accountExperience?.state.allowance ?? null;
  useEffect(() => {
    if (accountScopeKey && liveAllowance) {
      setCachedAccountAllowance(accountScopeKey, liveAllowance);
    }
  }, [accountScopeKey, liveAllowance]);
  const liveEntitlements =
    accountExperience?.state.creditBilling?.status?.entitlements ??
    accountExperience?.state.entitlements ??
    null;
  useEffect(() => {
    if (accountScopeKey && liveEntitlements) {
      setCachedAccountEntitlements(accountScopeKey, liveEntitlements);
    }
  }, [accountScopeKey, liveEntitlements]);
  const [discovery, setDiscovery] = useState<DiscoverySelection>({ kind: 'exhausted' });
  const [discoveryBusy, setDiscoveryBusy] = useState(false);
  const [discoveryError, setDiscoveryError] = useState(false);
  const discoverySession = useRef<QuestionDiscoverySession | null>(null);
  const discoveryTransition = useRef(false);
  const discoveryRetry = useRef<{ next: TopicPreferences; skip: boolean; persistPreferences: boolean } | null>(null);
  const [preferences, setPreferences] = useState<TopicPreferences>(ALL_TOPIC_PREFERENCES);
  const guards = useRef<Partial<Record<Tab, LeaveGuard | null>>>({});
  const navigating = useRef(false);
  const [settingsOpen,setSettingsOpen]=useState(false);
  const [surveyOpen,setSurveyOpen]=useState(false);
  const [surveyState,setSurveyState]=useState<SurveyState>(emptySurveyState);
  const [surveyPromptBusy,setSurveyPromptBusy]=useState(false);
  const [surveyPromptError,setSurveyPromptError]=useState<string|null>(null);
  const surveyPromptLock=useRef(false);
  const [feedbackDeferred,setFeedbackDeferred]=useState(false);
  const feedbackBlocking=!!pendingFeedbackReveal&&!feedbackDeferred;
  const [selectedSubmission,setSelectedSubmission]=useState<string|null>(null);
  const [submissionFailure,setSubmissionFailure]=useState<unknown>(null);
  const [submissions,setSubmissions]=useState<SubmissionSummary[]>([]),[submissionRefresh,setSubmissionRefresh]=useState(0),[submissionLoadError,setSubmissionLoadError]=useState(false),[showSubmissionArchive,setShowSubmissionArchive]=useState(false);
  const [additionalAnswer,setAdditionalAnswer]=useState<Awaited<ReturnType<typeof getAnswerTaskContext>>|null>(null),[additionalError,setAdditionalError]=useState<string|null>(null);
  const [cramOpenRequest, setCramOpenRequest] = useState(0);
  const [pinnedQuestion, setPinnedQuestion] = useState<{ family: QuestionFamily; variant: QuestionVariant; source: 'cram_guide' } | null>(null);
  const [subscriptionRequest,setSubscriptionRequest]=useState(0);
  const [storeCategoryRequest,setStoreCategoryRequest]=useState<'single'|'beginner'|'exam'>('single');
  const [overlayStoreRequest,setOverlayStoreRequest]=useState(0);
  const [overlayStoreCategory,setOverlayStoreCategory]=useState<'single'|'beginner'|'exam'>('single');
  const authenticated=!!vault&&vault.snapshot.ownerKey!=='guest'&&!!accountIdentity;
  const commonAccountHeader=localOnly||!!accountIdentity||!!accountExperience;
  const statusVisible=authenticated&&!!db&&!!profile&&(iconsLoaded||!!iconError)&&!initError&&tab!=='profile'&&!settingsOpen;
  const retryAccountStatus=useVisibleAccountStatus(accountExperience,statusVisible);
  const showNotesSubmissionRecovery=!!vault&&showSubmissionArchive;
  const submissionBlocked=submissionLoadError;
  const registerSpeaking = useCallback((guard: LeaveGuard | null) => { guards.current.speaking = guard; }, []);
  const registerNotes = useCallback((guard: LeaveGuard | null) => { guards.current.notes = guard; }, []);
  useEffect(() => {
    let alive=true;
    void (async () => {
      try {
        if(localOnly&&!vault)throw Error('VAULT_SESSION_REQUIRED');
        if(!vault&&Platform.OS==='android'&&await hasNativeVaultOwnershipMetadata())throw Error('VAULT_ACTIVATION_REQUIRED');
        const database = vault?createVaultDatabase(vault):await getDatabase();
        const existing = vault?(await vault.learning.getAnswerItems()).length>0:await database.getFirstAsync<LocalProfile>('SELECT * FROM local_profiles LIMIT 1;');
        const user = await getOrCreateLocalProfile(database);
        const stored = await loadTopicPreferences(database, user.id);
        const storedSurvey = await loadSurvey(database,user.id);
        let pendingReveal = await getPendingFeedbackRevealAnswer(database, user.id);
        if (pendingReveal) {
          const revealData = await getFeedbackRevealAnswerData(database, user.id, pendingReveal.recordId);
          if (!revealData) {
            await completeFeedbackReveal(database, pendingReveal.recordId, 0).catch(() => {});
            pendingReveal = null;
          }
        }
        let savedSubmissions:SubmissionSummary[]=[],submissionReadFailed=false;
        try{
          savedSubmissions=vault?await vault.learning.listSubmissions(true):[];
          if(vault&&savedSubmissions.some(item=>!item.archived)){
            for(const item of savedSubmissions)if(!item.archived)await vault.learning.archiveSubmission(item.jobId);
            savedSubmissions=await vault.learning.listSubmissions(true);
          }
        }catch{submissionReadFailed=true;}
        if(alive)setSubmissionLoadError(submissionReadFailed);
        if(!vault)await reconcileAudioAssets(database, uri => FileStorageService.checkFileExists(uri));
        if(!alive)return;vault?.assertActive();
        setPreferences(stored);setSurveyState(storedSurvey);
        const session = new QuestionDiscoverySession(database, user.id, QUESTION_CATALOG, undefined, undefined, !existing);
        discoverySession.current = session;
        if (!pendingReveal && !submissionReadFailed) {
          try { const snapshot = await session.transition(stored); if (snapshot&&alive) {vault?.assertActive();setDiscovery(snapshot.selection);} }
          catch { if(alive)setDiscoveryError(true); }
        }
        if(!alive)return;vault?.assertActive();
        setSubmissions(savedSubmissions);setPendingFeedbackReveal(pendingReveal); setProfile(user); setDb(database);
        if(!localOnly)void syncBetaCompletions(database).catch(()=>{});
      } catch { if(alive)setInitError(true); }
    })();
    return()=>{alive=false;discoverySession.current=null;};
  }, [vault,localOnly]);
  useEffect(()=>{
    if(!vault)return;let alive=true;
    void vault.learning.listSubmissions(true).then(items=>{if(alive){setSubmissions(items);setSubmissionLoadError(false);}}).catch(()=>{if(alive)setSubmissionLoadError(true);});
    return()=>{alive=false;};
  },[vault,submissionRefresh]);
  useEffect(()=>{
    if(!showSubmissionArchive||submissionLoadError)return;
    if(selectedSubmission?!submissions.some(i=>i.jobId===selectedSubmission):submissions.length===0){
      setSelectedSubmission(null);
      setShowSubmissionArchive(false);
    }
  },[showSubmissionArchive,submissionLoadError,selectedSubmission,submissions]);
  const updateDiscovery = async (next: TopicPreferences = preferences, skip = false, persistPreferences = false) => {
    if (discoveryTransition.current || pendingFeedbackReveal || submissionBlocked || (additionalAnswer||pinnedQuestion)&&!persistPreferences || !discoverySession.current) return;
    discoveryTransition.current = true; setDiscoveryBusy(true);
    try {
      const effective = persistPreferences && db && profile ? await saveTopicPreferences(db, profile.id, next) : next;
      if (persistPreferences) setPreferences(effective);
      const snapshot = await discoverySession.current.transition(effective, skip);
      if (snapshot && !snapshot.blockedByReveal) { setDiscovery(snapshot.selection); setDiscoveryError(false); discoveryRetry.current = null; }
    } catch (error) {
      discoveryRetry.current = { next, skip, persistPreferences }; setDiscoveryError(true);
      // Settings owns its visible save error; background/Next retries remain handled here.
      if (persistPreferences) throw error;
    }
    finally { discoveryTransition.current = false; setDiscoveryBusy(false); }
  };
  useEffect(() => {
    if (db && profile && !surveyOpen && tab === 'speaking' && !pendingFeedbackReveal && !submissionBlocked) void updateDiscovery();
  }, [db, profile, tab, pendingFeedbackReveal,submissionBlocked,surveyOpen,preferences]);
  const notesBack = useRef<null|(()=>Promise<boolean>)>(null);
  const registerNotesBack = useCallback((handler:(()=>Promise<boolean>)|null)=>{notesBack.current=handler;},[]);
  const updates=useAppUpdates(appUpdates);
  const updateBlockedRef=useRef(false);
  const navigate = async (action: () => void | Promise<void>) => {
    if (navigating.current || discoveryTransition.current) return;
    navigating.current = true;
    try {
      if (guards.current[tab] && !await guards.current[tab]!()) return;
      await QuestionSpeechService.stopQuestionSpeech(); AudioService.stopPlayback(); await action();
    } finally { navigating.current = false; }
  };
  const updateBlocked=feedbackBlocking||!!accountExperience?.state.busy;
  updateBlockedRef.current=updateBlocked;
  const installUpdate=()=>{if(updateBlocked)return;void navigate(async()=>{
    if(updateBlockedRef.current)return;
    setSettingsOpen(false);setTab('profile');onTabChange?.('profile');await updates.service.update();
  });};
  const changeTab = (next: Tab) => {
    if (surveyOpen||feedbackBlocking||updates.state.phase==='updating') return;
    if (next !== tab) void navigate(() => { setWordbookReturn(false); setSettingsOpen(false); if(next!=='notes'){setShowSubmissionArchive(false);setSelectedSubmission(null);} setTab(next);onTabChange?.(next); });
  };
  const openSubscription = (category?: 'single' | 'beginner' | 'exam') => {
    if(feedbackBlocking||updates.state.phase==='updating')return;
    const nextCategory=typeof category==='string'&&['single','beginner','exam'].includes(category)?category:'single';
    void navigate(()=>{
      setWordbookReturn(false);setSettingsOpen(false);setStoreCategoryRequest(nextCategory);setTab('profile');onTabChange?.('profile');
      setSubscriptionRequest(n=>n+1);
    });
  };
  const openStoreOverlay = (category: 'single' | 'beginner' | 'exam' = 'single') => {
    if(feedbackBlocking||updates.state.phase==='updating')return;
    const nextCategory=typeof category==='string'&&['single','beginner','exam'].includes(category)?category:'single';
    if(!authenticated){
      void navigate(()=>{setSettingsOpen(false);setTab('profile');onTabChange?.('profile');onRequestLogin?.();});
      return;
    }
    setOverlayStoreCategory(nextCategory);
    setOverlayStoreRequest(n=>n+1);
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (surveyOpen) return false;
      if (feedbackBlocking) return true;
      if (updates.state.phase==='updating') return true;
      if(showSubmissionArchive){void navigate(()=>{setShowSubmissionArchive(false);setSelectedSubmission(null);});return true;}
      if (tab === 'profile' && settingsOpen) {setSettingsOpen(false);return true;}
      if (tab === 'notes' && note) { void navigate(() => { setNote(null); if (wordbookReturn) { setTab('vocabulary'); setWordbookReturn(false); } }); return true; }
      if(tab==='notes'&&!note&&notesBack.current){
        void navigate(async()=>{if(!await notesBack.current?.()){setTab('speaking');onTabChange?.('speaking');}});return true;
      }
      if(tab==='speaking'&&additionalAnswer){void navigate(()=>{setAdditionalAnswer(null);setTab('notes');onTabChange?.('notes');});return true;}
      if(tab==='speaking'&&pinnedQuestion){returnToCramFromPinned();return true;}
      if (tab !== 'speaking') { changeTab('speaking'); return true; }
      void navigate(() => {if(onExit)onExit();else BackHandler.exitApp();}); return true;
    });
    return () => subscription.remove();
  }, [tab, note, feedbackBlocking, wordbookReturn,onExit,settingsOpen,showSubmissionArchive,additionalAnswer,pinnedQuestion,updates.state.phase,surveyOpen]);
  const applyPreferences = async (next: TopicPreferences) => {
    if (!db || !profile) return;
    await updateDiscovery(next, false, true);
  };
  const openSurvey = () => {
    if(feedbackBlocking||updates.state.phase==='updating')return;
    void navigate(()=>{setSurveyPromptError(null);setSurveyOpen(true);});
  };
  const dismissSurveyPrompt = async () => {
    if(!db||!profile||surveyPromptLock.current)return;
    surveyPromptLock.current=true;setSurveyPromptBusy(true);setSurveyPromptError(null);
    try {const next=await mutateSurvey(db,profile.id,surveyState.revision,{kind:'dismiss'});if(isVaultDatabaseActive(db))setSurveyState(next);}
    catch {if(isVaultDatabaseActive(db))setSurveyPromptError('안내를 숨기지 못했어요. 다시 눌러 주세요.');}
    finally {surveyPromptLock.current=false;if(isVaultDatabaseActive(db))setSurveyPromptBusy(false);}
  };
  const openCramGuide = () => {
    if (feedbackBlocking || updates.state.phase === 'updating') return;
    void navigate(() => {
      setWordbookReturn(false);
      setSettingsOpen(false);
      setSurveyOpen(false);
      setNote(null);
      setShowSubmissionArchive(false);
      setSelectedSubmission(null);
      setCramOpenRequest(n => n + 1);
      setTab('notes');
      onTabChange?.('notes');
    });
  };
  const startPinnedCramQuestion = (familyId: string, variantId: string) => {
    if (feedbackBlocking || updates.state.phase === 'updating' || pendingFeedbackReveal || submissionBlocked) return;
    let resolved: ReturnType<typeof getActiveCatalogQuestion>;
    try {
      resolved = getActiveCatalogQuestion(QUESTION_CATALOG, variantId);
      assertVariantFamily(familyId, resolved.variant);
    } catch {
      return;
    }
    void navigate(() => {
      setWordbookReturn(false);
      setSettingsOpen(false);
      setSurveyOpen(false);
      setNote(null);
      setShowSubmissionArchive(false);
      setSelectedSubmission(null);
      setAdditionalAnswer(null);
      setPinnedQuestion({ family: resolved.family, variant: resolved.variant, source: 'cram_guide' });
      setSpeakingMode('practice');
      setSpeakingGeneration(n => n + 1);
      setTab('speaking');
      onTabChange?.('speaking');
    });
  };
  const returnToCramFromPinned = () => {
    if (feedbackBlocking || updates.state.phase === 'updating') return;
    void navigate(() => {
      setPinnedQuestion(null);
      setWordbookReturn(false);
      setSettingsOpen(false);
      setSurveyOpen(false);
      setNote(null);
      setShowSubmissionArchive(false);
      setSelectedSubmission(null);
      setCramOpenRequest(n => n + 1);
      setTab('notes');
      onTabChange?.('notes');
    });
  };
  if (initError) return <View style={ui.section}><Text style={ui.heading}>앱을 열지 못했어요</Text><Text style={ui.body}>앱을 다시 열어 주세요.</Text>{onExit?<ActionButton label="자료 준비 화면으로 돌아가기" onPress={onExit}/>:null}</View>;
  if (!db || !profile || (!iconsLoaded && !iconError)) return <View style={[ui.fill, { justifyContent: 'center' }]}><ActivityIndicator color={colors.primary} /></View>;
  const SurveyScreen = surveyOpen ? (require('./src/features/survey/SurveyScreen') as typeof import('./src/features/survey/SurveyScreen')).SurveyScreen : null;
  const selected = additionalAnswer ? { ...additionalAnswer, hasAlternative: false }
    : pinnedQuestion ? { family: pinnedQuestion.family, variant: pinnedQuestion.variant, hasAlternative: true }
    : discovery.kind === 'selected' ? discovery : null;
  const openAnswerDirect = (noteId: string, recordId: string | null, contextIds?: string[]) => {
    setNote({ noteId, recordId, contextIds }); setTab('notes');
  };
  const openAnswer = async (noteId: string, recordId: string | null, contextIds?: string[]) => {
    if (feedbackBlocking) return;
    if (recordId) {
      if(vault&&!await getLearningRecordForNote(db,noteId,recordId))throw Error('VAULT_ACCESS_DENIED');
      const reveal = await getFeedbackRevealState(db, recordId);
      if (reveal && !reveal.feedback_reveal_completed_at) {
        setFeedbackDeferred(false);
        setNote(null);
        setTab('speaking');
        setPendingFeedbackReveal({ noteId, recordId });
        return;
      }
    }
    openAnswerDirect(noteId, recordId, contextIds);
  };
  const openWordbookSource = async (source: VocabularySource) => {
    await navigate(async () => {
      if (feedbackBlocking) return;
      setSourceError(null);
      try {
        // Resolve the selected pair against the current user's records. Never substitute a newer answer.
        const rows = await getAnswerItems(db, profile.id);
        if (!rows.some(row => row.id === source.recordId && row.note_id === source.noteId)) {
          setSourceError('출처 답변을 찾을 수 없어요. 단어장을 다시 불러와 주세요.'); return;
        }
        setWordbookReturn(true);
        await openAnswer(source.noteId, source.recordId, [source.recordId]);
      } catch {
        setWordbookReturn(false);
        setSourceError('출처 답변을 열지 못했어요. 다시 눌러 주세요.');
      }
    });
  };
  const startAdditionalAnswer=async(recordId:string)=>{
    if(tab!=='notes'||note?.recordId!==recordId||feedbackBlocking||pendingFeedbackReveal||submissionBlocked)return;
    await navigate(async()=>{
      try{const task=await getAnswerTaskContext(db,profile.id,recordId);vault?.assertActive();setAdditionalError(null);setPinnedQuestion(null);setAdditionalAnswer(task);setSpeakingGeneration(n=>n+1);setTab('speaking');onTabChange?.('speaking');}
      catch{setAdditionalError('새 답변을 준비하지 못했어요. 기존 답변은 그대로예요. 다시 눌러 주세요.');}
    });
  };
  const cancelAdditionalAnswer=()=>void navigate(()=>{setAdditionalAnswer(null);setTab('notes');onTabChange?.('notes');});
  const openSubmissionRecovery=(job:string)=>void navigate(()=>{setSubmissionFailure(null);setNote(null);setSelectedSubmission(job);setShowSubmissionArchive(true);});
  const backFromAnswer = () => void navigate(() => {
    setNote(null);
    if (wordbookReturn) { setTab('vocabulary'); setWordbookReturn(false); }
  });
  const settingsAccountSection = settingsSection??(localOnly ? <View style={ui.section}>
    <Text style={ui.heading}>이 기기의 학습 자료</Text>
    <Text style={ui.body}>현재 계정의 질문노트·단어장·녹음과 연습 기록을 이용합니다.</Text>
    {onExit ? <ActionButton testID="local-learning-open-transfer" label="자료 준비 화면으로 돌아가기"
      variant="secondary" onPress={() => void navigate(onExit)} /> : null}
  </View> : null);
  const panel = (id: Tab) => ({ flex: 1, display: tab === id ? 'flex' as const : 'none' as const });
  return <PracticeGoalProvider db={db} userId={profile.id}><View style={ui.fill} onTouchStart={()=>updates.service.beginUse?.()} pointerEvents={updates.state.phase==='updating'?'none':'auto'}>
    <PracticeClassPicker autoOpenWhenUnset blocked={updateBlocked || surveyOpen || !!pendingFeedbackReveal || updates.state.presentation === 'required' || updates.state.presentation === 'notice' || updates.state.phase === 'updating'} triggerStyle="none" />
    {betaNotice}
    <AppUpdateNotice updates={updates} onUpdate={installUpdate} blocked={updateBlocked}/>
    {commonAccountHeader&&tab!=='profile'&&!settingsOpen?<AccountStatusHeader identity={vault?.snapshot.ownerKey==='guest'?null:accountIdentity} allowance={accountExperience?.state.allowance??cachedAllowance} loading={accountExperience?.state.phase==='connecting'||accountExperience?.state.operation==='connect'||accountExperience?.state.operation==='refresh'} error={accountExperience?.state.phase==='error'} needsConsent={accountExperience?.state.phase==='consent'} onRetry={accountExperience?retryAccountStatus:undefined} onOpenProfile={()=>changeTab('profile')} onRequestLogin={onRequestLogin&&vault?.snapshot.ownerKey==='guest'?()=>void navigate(()=>{setSettingsOpen(false);setTab('profile');onTabChange?.('profile');onRequestLogin();}):undefined}/>:null}
    {pendingFeedbackReveal&&feedbackDeferred?<View style={ui.section} testID="feedback-deferred">
      <Text style={ui.body}>새 답변을 시작하기 전에 저장된 코칭을 확인해 주세요.</Text>
      <ActionButton testID="feedback-resume" label="미완료 코칭 다시 확인" variant="secondary" onPress={()=>setFeedbackDeferred(false)}/>
    </View>:null}
    {surveyOpen&&SurveyScreen?<SurveyScreen key={profile.id} db={db} userId={profile.id} initial={surveyState} onChanged={state=>setSurveyState(current=>state.revision>=current.revision?state:current)} onClose={()=>setSurveyOpen(false)} onApplied={async state=>{
      const next=await loadTopicPreferences(db,profile.id);if(!isVaultDatabaseActive(db))return;setSurveyState(state);setPreferences(next);setSurveyOpen(false);
    }}/>:null}
    <View style={{flex:1,display:surveyOpen?'none':'flex'}}>
    <StatusBar barStyle="dark-content" />
    <View style={panel('speaking')}>
      {!additionalAnswer ? <View style={styles.speakingHeaderRow}>
        <Text style={styles.speakingTitle}>말하기</Text>
        <View style={styles.speakingModePills}>
          <TouchableOpacity testID="speaking-mode-practice" accessibilityRole="button" accessibilityState={{ selected: speakingMode === 'practice' }} onPress={() => void navigate(() => { setSpeakingMode('practice'); })} style={[styles.speakingModePill, speakingMode === 'practice' && styles.speakingModePillActive]}>
            <Text style={[styles.speakingModeText, speakingMode === 'practice' && styles.speakingModeTextActive]}>연습</Text>
          </TouchableOpacity>
          <TouchableOpacity testID="speaking-mode-exam" accessibilityRole="button" accessibilityState={{ selected: speakingMode === 'exam' }} onPress={() => void navigate(() => { setSpeakingMode('exam'); })} style={[styles.speakingModePill, speakingMode === 'exam' && styles.speakingModePillActive]}>
            <Text style={[styles.speakingModeText, speakingMode === 'exam' && styles.speakingModeTextActive]}>시험</Text>
          </TouchableOpacity>
        </View>
      </View> : null}
      {speakingMode==='exam'&&!additionalAnswer?<MockExamScreen db={db} userId={profile.id} active={!surveyOpen&&tab==='speaking'&&speakingMode==='exam'&&!pendingFeedbackReveal} surveyState={surveyState} isAdmin={isAdmin} accountExperience={accountExperience} registerLeaveGuard={registerSpeaking} onOpenNote={(noteId,recordId)=>void openAnswer(noteId,recordId)} onOpenSurvey={openSurvey} onOpenStore={()=>openStoreOverlay('exam')} onDataChanged={()=>setRefresh(v=>v+1)} />:<>
      {submissionLoadError?<View style={ui.section}><Text style={ui.body}>제출 중인 기록을 확인하지 못했어요.</Text><ActionButton testID="submission-load-retry" label="다시 확인" onPress={()=>setSubmissionRefresh(n=>n+1)}/></View>:null}
      {!selected && discoveryBusy ? <ActivityIndicator color={colors.primary} /> : null}
      {discoveryError ? <View style={ui.section} accessibilityRole="alert">
        <Text style={ui.body}>질문을 저장하지 못했어요. 다시 시도해 주세요.</Text>
        <TouchableOpacity testID="discovery-retry" onPress={() => void updateDiscovery(discoveryRetry.current?.next ?? preferences, discoveryRetry.current?.skip ?? false, discoveryRetry.current?.persistPreferences ?? false).catch(() => {})} disabled={discoveryBusy}><Text style={ui.body}>다시 시도</Text></TouchableOpacity>
      </View> : null}
      {selected && (Platform.OS === 'ios' || !feedbackDeferred) && !submissionBlocked ? <InitialStoryScreen key={selected.variant.id + ':' + speakingGeneration} db={db} userId={profile.id} family={selected.family} variant={selected.variant}
        active={!surveyOpen && tab === 'speaking' && (Platform.OS === 'ios' || !pendingFeedbackReveal)} registerLeaveGuard={registerSpeaking} showAccountHeader={!commonAccountHeader}
        onCancelAdditional={additionalAnswer?cancelAdditionalAnswer:undefined}
        onSubmissionSettled={(error,jobId)=>{
          setSubmissionRefresh(n=>n+1);
          if(error&&jobId){
            setSubmissionFailure(error);
            setAdditionalAnswer(null);
            setNote(null);
            setSelectedSubmission(jobId);
            setShowSubmissionArchive(true);
            setSpeakingGeneration(n=>n+1);
            setTab('notes');
            onTabChange?.('notes');
          }else{
            setSubmissionFailure(error);
          }
        }} accountExperience={accountExperience} localOnly={localOnly} onOpenNotes={()=>changeTab('notes')}
        retentionRefreshKey={refresh} onOpenCramGuide={openCramGuide}
        pinnedSourceLabel={pinnedQuestion && !additionalAnswer ? '벼락치기 기출 연습 중' : undefined}
        onReturnToCram={pinnedQuestion && !additionalAnswer ? returnToCramFromPinned : undefined}
        accountIdentity={vault?.snapshot.ownerKey==='guest'?null:accountIdentity} onOpenSubscription={openSubscription} onRequestLogin={onRequestLogin&&vault?.snapshot.ownerKey==='guest'?()=>void navigate(()=>{setSettingsOpen(false);setTab('profile');onTabChange?.('profile');onRequestLogin();}):undefined}
        discoveryBusy={discoveryBusy || discoveryError} hasAlternative={selected.hasAlternative}
        beforeRecord={async () => {
          const blockForReveal = Platform.OS !== 'ios' && !!pendingFeedbackReveal;
          if(additionalAnswer){
            if(blockForReveal||submissionBlocked)throw Error('PENDING_LEARNING_WORK');
            const fresh=await getAnswerTaskContext(db,profile.id,additionalAnswer.recordId);
            if(fresh.noteId!==additionalAnswer.noteId||fresh.family.id!==additionalAnswer.family.id||fresh.variant.id!==additionalAnswer.variant.id||fresh.variant.variant_version!==additionalAnswer.variant.variant_version||fresh.variant.prompt_en!==additionalAnswer.variant.prompt_en)throw Error('ANSWER_TASK_CHANGED');
            return;
          }
          if(pinnedQuestion){
            if(blockForReveal||submissionBlocked)throw Error('PENDING_LEARNING_WORK');
            const fresh=getActiveCatalogQuestion(QUESTION_CATALOG,pinnedQuestion.variant.id);
            assertVariantFamily(pinnedQuestion.family.id,fresh.variant);
            return;
          }
          if (discoveryTransition.current || blockForReveal || submissionBlocked || !await discoverySession.current?.canRecord(preferences, selected.variant.id, { ignorePendingReveal: Platform.OS === 'ios' })) {
            await updateDiscovery(); throw new Error('QUESTION_NO_LONGER_DISCOVERABLE');
          }
        }}
        onNextQuestion={() => { if (pinnedQuestion) setPinnedQuestion(null); return updateDiscovery(preferences, true); }}
        onOpenSurvey={openSurvey}
        onLocalRecordingSaved={(noteId,recordId)=>{
          setAdditionalAnswer(null);setPinnedQuestion(null);setDiscovery({kind:'exhausted'});setDiscoveryBusy(true);setSpeakingGeneration(value=>value+1);setRefresh(value=>value+1);openAnswerDirect(noteId,recordId);onTabChange?.('notes');
        }}
        onStorySaved={(noteId, recordId) => {
          void markAnswerUnread(db, profile.id, recordId).catch(() => {});
          setAdditionalAnswer(null);setPinnedQuestion(null);
          setRefresh(value => value + 1);
          setPendingFeedbackReveal({ noteId, recordId });
        }} /> : !pendingFeedbackReveal && !submissionBlocked && !discoveryError && !discoveryBusy ? <View style={ui.section} testID="discovery-exhausted">
          <Text style={ui.heading}>선택한 주제의 새 질문을 모두 답했어요</Text>
          <TouchableOpacity testID="discovery-topics" onPress={() => void navigate(()=>{setTab('profile');onTabChange?.('profile');setSettingsOpen(true);})}><Text style={ui.body}>주제 설정</Text></TouchableOpacity>
          <TouchableOpacity testID="discovery-review" onPress={() => changeTab('notes')}><Text style={ui.body}>답변노트에서 복습</Text></TouchableOpacity>
        </View> : null}
      </>}
    </View>
    <View style={panel('notes')}>
      {additionalError?<Text testID="additional-answer-error" accessibilityRole="alert" style={ui.body}>{additionalError}</Text>:null}
      <View style={{ flex: 1, display: note || showNotesSubmissionRecovery ? 'none' : 'flex' }}>
        <NotesListScreen storedSubmissions={submissions} onOpenSubmission={openSubmissionRecovery} registerBackHandler={registerNotesBack} db={db} userId={profile.id} active={!surveyOpen && tab === 'notes' && !note && !showNotesSubmissionRecovery} refresh={refresh}
          isAdmin={isAdmin} accountExperience={accountExperience} accountOwnerKey={vault?.snapshot.ownerKey} onOpenStore={()=>openStoreOverlay('single')} onSavedVocabularyChange={() => setRefresh(value => value + 1)}
          openCramRequest={cramOpenRequest} onPracticeQuestion={startPinnedCramQuestion}
          onSelectNote={(noteId, recordId, contextIds) => void openAnswer(noteId, recordId, contextIds)} onGoHome={() => changeTab('speaking')} />
      </View>
      {showNotesSubmissionRecovery && !note ? <SubmissionRecoveryPanel vault={vault!} inNotes items={selectedSubmission?submissions.filter(item=>item.jobId===selectedSubmission):submissions} experience={accountExperience} initialFailure={submissionFailure} onOpenProfile={()=>changeTab('profile')} active={tab==='notes'} registerLeaveGuard={registerNotes}
        onChanged={()=>{setSubmissionRefresh(n=>n+1);setRefresh(n=>n+1);}} onBack={()=>void navigate(()=>{setShowSubmissionArchive(false);setSelectedSubmission(null);})}
        onSaved={(noteId,recordId)=>{void markAnswerUnread(db,profile.id,recordId).catch(()=>{});setSubmissionFailure(null);setSelectedSubmission(null);setNote(null);setAdditionalAnswer(null);setShowSubmissionArchive(false);setRefresh(n=>n+1);setPendingFeedbackReveal({noteId,recordId});setFeedbackDeferred(false);}}/> : null}
      {note ? <NoteDetailScreen surveyPrompt={surveyState.prompt==='available'&&surveyState.promptRecordId===note.recordId&&!surveyState.applied?<SurveyFeedbackPrompt onOpen={openSurvey} onDismiss={()=>void dismissSurveyPrompt()} busy={surveyPromptBusy} error={surveyPromptError}/>:null} feedbackBlocked={submissionBlocked||!!pendingFeedbackReveal} accountExperience={accountExperience} pendingSubmissions={submissions} onOpenSubmission={openSubmissionRecovery} onOpenProfile={()=>changeTab('profile')} onOpenSubscription={openSubscription} onFeedbackPending={()=>setSubmissionRefresh(n=>n+1)} onFeedbackSaved={(noteId,recordId)=>{void markAnswerUnread(db,profile.id,recordId).catch(()=>{});setNote(null);setRefresh(n=>n+1);setPendingFeedbackReveal({noteId,recordId});setFeedbackDeferred(false);setTab('speaking');onTabChange?.('speaking');}} reporter={accountExperience?.controller} db={db} userId={profile.id} noteId={note.noteId} learningRecordId={note.recordId}
        onNewAnswer={recordId=>void startAdditionalAnswer(recordId)} active={!surveyOpen && tab === 'notes'} localOnly={localOnly} registerLeaveGuard={registerNotes} contextIds={note.contextIds}
        onAnswerChange={(noteId, recordId) => void openAnswer(noteId, recordId, note.contextIds)}
        onDataChange={() => setRefresh(value => value + 1)} onBack={backFromAnswer} backLabel={wordbookReturn ? '단어장으로 돌아가기' : undefined} /> : null}
    </View>
    <View style={panel('vocabulary')}><ExpressionsScreen db={db} userId={profile.id} active={!surveyOpen && tab === 'vocabulary'} refresh={refresh} onOpenSource={source => void openWordbookSource(source)} sourceError={sourceError} /></View>
    {accountExperience && accountExperience.state.billingModel==='credit-packs' && tab!=='profile' ? <CreditPackMembershipSection modalOnly active={!surveyOpen && authenticated} authenticated={authenticated} experience={accountExperience} subscriptionRequest={overlayStoreRequest} initialStoreCategory={overlayStoreCategory} onRequestLogin={onRequestLogin}/> : null}
    <View style={panel('profile')}>
      <View style={{flex:1,display:settingsOpen?'none':'flex'}}><ProfileScreen surveySection={<SurveyEntry state={surveyState} onOpen={openSurvey}/>} active={!surveyOpen&&tab==='profile'&&!settingsOpen} experience={accountExperience} authenticated={!!vault&&vault.snapshot.ownerKey!=='guest'} onRequestLogin={onRequestLogin} subscriptionRequest={subscriptionRequest} initialStoreCategory={storeCategoryRequest} accountSection={accountSection??<ProfileAccountSection/>} onSettings={()=>setSettingsOpen(true)}/></View>
      {settingsOpen?<SettingsScreen onOpenSurvey={openSurvey} surveySection={<SurveyEntry state={surveyState} onOpen={openSurvey}/>} updates={updates} onUpdate={installUpdate} updateBlocked={updateBlocked} localOnly={localOnly} accountSection={openBilling=><SettingsMenu testID="settings-account-menu">{onOpenTransfer?<SettingsMenuRow testID="settings-open-transfer" label="백업·복원" icon="folder" onPress={onOpenTransfer}/>:null}{submissions.length>0?<SettingsMenuRow testID="settings-submission-archive" label="보관한 제출 녹음" icon="archive" onPress={()=>{setSelectedSubmission(null);setSubmissionFailure(null);setNote(null);setShowSubmissionArchive(true);setSettingsOpen(false);setTab('notes');onTabChange?.('notes');}}/>:null}{typeof settingsAccountSection==='function'?settingsAccountSection(openBilling):settingsAccountSection}</SettingsMenu>} active={tab==='profile'} db={db} userId={profile.id} onBack={()=>setSettingsOpen(false)} preferences={preferences} activeFamilies={ACTIVE_QUESTION_FAMILIES} onPreferenceChange={applyPreferences}/>:null}
    </View>
    <View testID="primary-navigation" style={styles.tabBar}>
      {destinations.map(destination => {
        const isSelected = tab === destination.id;
        return (
          <TouchableOpacity
            key={destination.id}
            accessibilityRole="tab"
            accessibilityLabel={destination.label + ' 탭'}
            accessibilityState={{ selected: isSelected }}
            testID={'tab-' + destination.id}
            onPress={() => changeTab(destination.id)}
            style={styles.tabButton}
          >
            <View style={[styles.tabIconWrap, isSelected && styles.tabIconWrapSelected]}>
              <Icon
                name={destination.icon}
                size={20}
                color={isSelected ? colors.primary : colors.muted}
              />
            </View>
            <Text
              textBreakStrategy="balanced"
              style={[
                styles.tabLabel,
                { color: isSelected ? colors.primary : colors.muted, fontWeight: isSelected ? '700' : '500' },
              ]}
            >
              {destination.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
    {pendingFeedbackReveal && !feedbackDeferred ? <SpeakingFeedbackRevealModal reporter={accountExperience?.controller}
      db={db}
      userId={profile.id}
      pending={pendingFeedbackReveal}
      onDefer={()=>{setFeedbackDeferred(true);setNote(null);setTab('notes');onTabChange?.('notes');}}
      onCompleted={(noteId, recordId) => {
        void offerSurveyAfterFeedback(db,profile.id,recordId).then(state=>{if(isVaultDatabaseActive(db))setSurveyState(current=>state.revision>=current.revision?state:current);}).catch(()=>{});
        setPendingFeedbackReveal(null);setFeedbackDeferred(false);
        setDiscovery({ kind: 'exhausted' }); setDiscoveryBusy(true);
        setSpeakingGeneration(value => value + 1);
        setRefresh(value => value + 1);
        openAnswerDirect(noteId, recordId);
      }}
    /> : null}
    </View>
  </View></PracticeGoalProvider>;
}

const styles = {
  speakingHeaderRow: {
    width: '100%' as const,
    maxWidth: 680,
    alignSelf: 'center' as const,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: space.sm,
    paddingHorizontal: space.xl,
    paddingTop: space.sm,
    paddingBottom: space.xs,
  },
  speakingTitle: {
    ...type.title,
    color: colors.ink,
    flexShrink: 1,
  },
  speakingModePills: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: colors.soft,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
  },
  speakingModePill: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 7,
    justifyContent: 'center' as const,
    borderRadius: radius.full,
  },
  speakingModePillActive: {
    backgroundColor: colors.primary,
  },
  speakingModeText: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600' as const,
    color: colors.muted,
  },
  speakingModeTextActive: {
    color: colors.surface,
    fontWeight: '700' as const,
  },
  tabBar: {
    flexDirection: 'row' as const,
    minHeight: 60,
    width: '100%' as const,
    maxWidth: 680,
    alignSelf: 'center' as const,
    paddingTop: 6,
    paddingBottom: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  tabButton: {
    flex: 1,
    minWidth: 0,
    minHeight: 46,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 3,
  },
  tabIconWrap: {
    paddingHorizontal: 12,
    paddingVertical: 2,
    borderRadius: 12,
  },
  tabIconWrapSelected: {
    backgroundColor: colors.soft,
  },
  tabLabel: {
    fontSize: 12,
    lineHeight: 16,
    maxWidth: '100%' as const,
    textAlign: 'center' as const,
    flexShrink: 1,
  },
};
