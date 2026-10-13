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
import { Icon, IconName, SafeWindow, ui } from './src/ui/primitives';
import { colors } from './src/ui/theme';
import { getAnswerItems, VocabularySource } from './src/data/answerLearning';
import { IDatabase } from './src/data/databaseInterface';
import { getDatabase } from './src/data/database';
import { getOrCreateLocalProfile, getLearningRecordForNote, reconcileAudioAssets } from './src/data/repository';
import { FileStorageService } from './src/services/fileStorage';
import { LocalProfile } from './src/domain/types';
import { ACTIVE_QUESTION_FAMILIES, QUESTION_CATALOG } from './src/data/seedData';
import { loadTopicPreferences, saveTopicPreferences } from './src/data/topicPreferences';
import { ALL_TOPIC_PREFERENCES, TopicPreferences } from './src/domain/topicPreferences';
import { DiscoverySelection } from './src/domain/questionDiscovery';
import { QuestionDiscoverySession } from './src/services/questionDiscoveryState';
import { QuestionSpeechService } from './src/services/questionSpeechService';
import { AudioService } from './src/services/audioService';
import { LeaveGuard } from './src/services/recordingDraft';
import { InitialStoryScreen } from './src/features/story/InitialStoryScreen';
import { NotesListScreen } from './src/features/notes/NotesListScreen';
import { NoteDetailScreen } from './src/features/notes/NoteDetailScreen';
import { ExpressionsScreen } from './src/features/expressions/ExpressionsScreen';
import { SettingsScreen } from './src/features/settings/SettingsScreen';
import { syncBetaCompletions } from './src/services/betaParticipationService';
import { useBetaActivation } from './src/features/settings/useBetaActivation';
import { getFeedbackRevealState, getPendingFeedbackRevealAnswer, PendingFeedbackRevealAnswer } from './src/services/feedbackRevealService';
import { SpeakingFeedbackRevealModal } from './src/features/story/SpeakingFeedbackRevealModal';

type Tab = 'speaking' | 'notes' | 'vocabulary' | 'settings';
const destinations: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'speaking', label: '말하기', icon: 'mic' }, { id: 'notes', label: '답변노트', icon: 'book-open' },
  { id: 'vocabulary', label: '단어장', icon: 'bookmark' }, { id: 'settings', label: '설정', icon: 'settings' },
];
export default function App() {
  const serverEndpoint=useMemo(()=>getDevelopmentAccountCanaryEndpoint(),[]);
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><SafeWindow><>{ACCOUNT_VAULT_ENABLED||getAccountDevelopmentFlags().vaultEnabled?<AccountAppBoundary serverEndpoint={serverEndpoint} render={(session,accountSection,generation)=><AppContent key={generation} vault={session} accountSection={accountSection}/>}/>:<AppContent/>}</></SafeWindow></SafeAreaProvider>;
}
export function AppContent({vault,accountSection}:{vault?:VaultSession;accountSection?:React.ReactNode}={}) {
  const betaNotice = useBetaActivation();
  const [iconsLoaded, iconError] = useFonts(Feather.font);
  const [db, setDb] = useState<IDatabase | null>(null), [profile, setProfile] = useState<LocalProfile | null>(null);
  const [initError, setInitError] = useState(false);
  const [tab, setTab] = useState<Tab>('speaking');
  const [note, setNote] = useState<{ noteId: string; recordId: string | null; contextIds?: string[] } | null>(null);
  const [wordbookReturn, setWordbookReturn] = useState(false);
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [pendingFeedbackReveal, setPendingFeedbackReveal] = useState<PendingFeedbackRevealAnswer | null>(null);
  const [speakingGeneration, setSpeakingGeneration] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [discovery, setDiscovery] = useState<DiscoverySelection>({ kind: 'exhausted' });
  const [discoveryBusy, setDiscoveryBusy] = useState(false);
  const [discoveryError, setDiscoveryError] = useState(false);
  const discoverySession = useRef<QuestionDiscoverySession | null>(null);
  const discoveryTransition = useRef(false);
  const discoveryRetry = useRef<{ next: TopicPreferences; skip: boolean; persistPreferences: boolean } | null>(null);
  const [preferences, setPreferences] = useState<TopicPreferences>(ALL_TOPIC_PREFERENCES);
  const guards = useRef<Partial<Record<Tab, LeaveGuard | null>>>({});
  const navigating = useRef(false);
  const registerSpeaking = useCallback((guard: LeaveGuard | null) => { guards.current.speaking = guard; }, []);
  const registerNotes = useCallback((guard: LeaveGuard | null) => { guards.current.notes = guard; }, []);
  useEffect(() => {
    void (async () => {
      try {
        if(!vault&&Platform.OS==='android'&&await hasNativeVaultOwnershipMetadata())throw Error('VAULT_ACTIVATION_REQUIRED');
        const database = vault?createVaultDatabase(vault):await getDatabase();
        const existing = vault?(await vault.learning.getAnswerItems()).length>0:await database.getFirstAsync<LocalProfile>('SELECT * FROM local_profiles LIMIT 1;');
        const user = await getOrCreateLocalProfile(database);
        const stored = await loadTopicPreferences(database, user.id);
        const pendingReveal = await getPendingFeedbackRevealAnswer(database, user.id);
        if(!vault)await reconcileAudioAssets(database, uri => FileStorageService.checkFileExists(uri));
        setPreferences(stored);
        const session = new QuestionDiscoverySession(database, user.id, QUESTION_CATALOG, undefined, undefined, !existing);
        discoverySession.current = session;
        if (!pendingReveal) {
          try { const snapshot = await session.transition(stored); if (snapshot) setDiscovery(snapshot.selection); }
          catch { setDiscoveryError(true); }
        }
        setPendingFeedbackReveal(pendingReveal); setProfile(user); setDb(database);
        void syncBetaCompletions(database).catch(()=>{});
      } catch { setInitError(true); }
    })();
  }, [vault]);
  const updateDiscovery = async (next: TopicPreferences = preferences, skip = false, persistPreferences = false) => {
    if (discoveryTransition.current || pendingFeedbackReveal || !discoverySession.current) return;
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
    if (db && profile && tab === 'speaking' && !pendingFeedbackReveal) void updateDiscovery();
  }, [db, profile, tab, pendingFeedbackReveal]);
  const navigate = async (action: () => void | Promise<void>) => {
    if (navigating.current || discoveryTransition.current) return;
    navigating.current = true;
    try {
      if (guards.current[tab] && !await guards.current[tab]!()) return;
      await QuestionSpeechService.stopQuestionSpeech(); AudioService.stopPlayback(); await action();
    } finally { navigating.current = false; }
  };
  const changeTab = (next: Tab) => {
    if (pendingFeedbackReveal) return;
    if (next !== tab) void navigate(() => { setWordbookReturn(false); setTab(next); });
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pendingFeedbackReveal) return true;
      if (tab === 'notes' && note) { void navigate(() => { setNote(null); if (wordbookReturn) { setTab('vocabulary'); setWordbookReturn(false); } }); return true; }
      if (tab !== 'speaking') { changeTab('speaking'); return true; }
      void navigate(() => BackHandler.exitApp()); return true;
    });
    return () => subscription.remove();
  }, [tab, note, pendingFeedbackReveal, wordbookReturn]);
  const applyPreferences = async (next: TopicPreferences) => {
    if (!db || !profile) return;
    await updateDiscovery(next, false, true);
  };
  if (initError) return <View style={ui.section}><Text style={ui.heading}>앱을 열지 못했어요</Text><Text style={ui.body}>앱을 다시 열어 주세요.</Text></View>;
  if (!db || !profile || (!iconsLoaded && !iconError)) return <View style={[ui.fill, { justifyContent: 'center' }]}><ActivityIndicator color={colors.primary} /></View>;
  const selected = discovery.kind === 'selected' ? discovery : null;
  const openAnswerDirect = (noteId: string, recordId: string | null, contextIds?: string[]) => {
    setNote({ noteId, recordId, contextIds }); setTab('notes');
  };
  const openAnswer = async (noteId: string, recordId: string | null, contextIds?: string[]) => {
    if (pendingFeedbackReveal) return;
    if (recordId) {
      if(vault&&!await getLearningRecordForNote(db,noteId,recordId))throw Error('VAULT_ACCESS_DENIED');
      const reveal = await getFeedbackRevealState(db, recordId);
      if (reveal && !reveal.feedback_reveal_completed_at) {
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
      if (pendingFeedbackReveal) return;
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
  const backFromAnswer = () => void navigate(() => {
    setNote(null);
    if (wordbookReturn) { setTab('vocabulary'); setWordbookReturn(false); }
  });
  const panel = (id: Tab) => ({ flex: 1, display: tab === id ? 'flex' as const : 'none' as const });
  return <View style={ui.fill}>
    {betaNotice}
    <StatusBar barStyle="dark-content" />
    <View style={panel('speaking')}>
      {!selected && discoveryBusy ? <ActivityIndicator color={colors.primary} /> : null}
      {discoveryError ? <View style={ui.section} accessibilityRole="alert">
        <Text style={ui.body}>질문을 저장하지 못했어요. 다시 시도해 주세요.</Text>
        <TouchableOpacity testID="discovery-retry" onPress={() => void updateDiscovery(discoveryRetry.current?.next ?? preferences, discoveryRetry.current?.skip ?? false, discoveryRetry.current?.persistPreferences ?? false).catch(() => {})} disabled={discoveryBusy}><Text style={ui.body}>다시 시도</Text></TouchableOpacity>
      </View> : null}
      {selected ? <InitialStoryScreen key={selected.variant.id + ':' + speakingGeneration} db={db} userId={profile.id} family={selected.family} variant={selected.variant}
        active={tab === 'speaking' && !pendingFeedbackReveal} registerLeaveGuard={registerSpeaking}
        discoveryBusy={discoveryBusy || discoveryError} hasAlternative={selected.hasAlternative}
        beforeRecord={async () => {
          if (discoveryTransition.current || pendingFeedbackReveal || !await discoverySession.current?.canRecord(preferences, selected.variant.id)) {
            await updateDiscovery(); throw new Error('QUESTION_NO_LONGER_DISCOVERABLE');
          }
        }}
        onNextQuestion={() => updateDiscovery(preferences, true)}
        onStorySaved={(noteId, recordId) => {
          setRefresh(value => value + 1);
          setPendingFeedbackReveal({ noteId, recordId });
        }} /> : !pendingFeedbackReveal && !discoveryError && !discoveryBusy ? <View style={ui.section} testID="discovery-exhausted">
          <Text style={ui.heading}>선택한 주제의 새 질문을 모두 답했어요</Text>
          <TouchableOpacity testID="discovery-topics" onPress={() => changeTab('settings')}><Text style={ui.body}>주제 설정</Text></TouchableOpacity>
          <TouchableOpacity testID="discovery-review" onPress={() => changeTab('notes')}><Text style={ui.body}>답변노트에서 복습</Text></TouchableOpacity>
        </View> : null}
    </View>
    <View style={panel('notes')}>
      <View style={{ flex: 1, display: note ? 'none' : 'flex' }}>
        <NotesListScreen db={db} userId={profile.id} active={tab === 'notes' && !note} refresh={refresh}
          onSelectNote={(noteId, recordId, contextIds) => void openAnswer(noteId, recordId, contextIds)} onGoHome={() => changeTab('speaking')} />
      </View>
      {note ? <NoteDetailScreen db={db} userId={profile.id} noteId={note.noteId} learningRecordId={note.recordId}
        active={tab === 'notes'} registerLeaveGuard={registerNotes} contextIds={note.contextIds}
        onAnswerChange={(noteId, recordId) => void openAnswer(noteId, recordId, note.contextIds)}
        onDataChange={() => setRefresh(value => value + 1)} onBack={backFromAnswer} backLabel={wordbookReturn ? '단어장으로 돌아가기' : undefined} /> : null}
    </View>
    <View style={panel('vocabulary')}><ExpressionsScreen db={db} userId={profile.id} active={tab === 'vocabulary'} refresh={refresh} onOpenSource={source => void openWordbookSource(source)} sourceError={sourceError} /></View>
    <View style={panel('settings')}><SettingsScreen accountSection={accountSection} active={tab === 'settings'} db={db} userId={profile.id} onBack={() => changeTab('speaking')} preferences={preferences}
      activeFamilies={ACTIVE_QUESTION_FAMILIES} onPreferenceChange={applyPreferences} /></View>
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
    {pendingFeedbackReveal ? <SpeakingFeedbackRevealModal
      db={db}
      userId={profile.id}
      pending={pendingFeedbackReveal}
      onCompleted={(noteId, recordId) => {
        setPendingFeedbackReveal(null);
        setDiscovery({ kind: 'exhausted' }); setDiscoveryBusy(true);
        setSpeakingGeneration(value => value + 1);
        setRefresh(value => value + 1);
        openAnswerDirect(noteId, recordId);
      }}
    /> : null}
  </View>;
}

const styles = {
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
