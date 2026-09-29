import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import Feather from '@expo/vector-icons/Feather';
import { Icon, IconName, SafeWindow, ui } from './src/ui/primitives';
import { colors } from './src/ui/theme';
import { IDatabase } from './src/data/databaseInterface';
import { getDatabase } from './src/data/database';
import { getOrCreateLocalProfile, reconcileAudioAssets } from './src/data/repository';
import { FileStorageService } from './src/services/fileStorage';
import { LocalProfile } from './src/domain/types';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from './src/data/seedData';
import { loadTopicPreferences, saveTopicPreferences } from './src/data/topicPreferences';
import { ALL_TOPIC_PREFERENCES, getEligibleQuestionCatalog, retainEligibleQuestionId, TopicPreferences } from './src/domain/topicPreferences';
import { getNextQuestionId, getSelectedQuestion } from './src/features/home/homeQuestionFlow';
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
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><SafeWindow><AppContent /></SafeWindow></SafeAreaProvider>;
}
function AppContent() {
  const betaNotice = useBetaActivation();
  const [iconsLoaded, iconError] = useFonts(Feather.font);
  const [db, setDb] = useState<IDatabase | null>(null), [profile, setProfile] = useState<LocalProfile | null>(null);
  const [initError, setInitError] = useState(false);
  const [tab, setTab] = useState<Tab>('speaking');
  const [note, setNote] = useState<{ noteId: string; recordId: string | null; contextIds?: string[] } | null>(null);
  const [pendingFeedbackReveal, setPendingFeedbackReveal] = useState<PendingFeedbackRevealAnswer | null>(null);
  const [speakingGeneration, setSpeakingGeneration] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [questionId, setQuestionId] = useState(ACTIVE_QUESTION_VARIANTS[0].id);
  const [preferences, setPreferences] = useState<TopicPreferences>(ALL_TOPIC_PREFERENCES);
  const guards = useRef<Partial<Record<Tab, LeaveGuard | null>>>({});
  const navigating = useRef(false);
  const registerSpeaking = useCallback((guard: LeaveGuard | null) => { guards.current.speaking = guard; }, []);
  const registerNotes = useCallback((guard: LeaveGuard | null) => { guards.current.notes = guard; }, []);
  useEffect(() => {
    void (async () => {
      try {
        const database = await getDatabase(), user = await getOrCreateLocalProfile(database);
        const stored = await loadTopicPreferences(database, user.id);
        const pendingReveal = await getPendingFeedbackRevealAnswer(database, user.id);
        await reconcileAudioAssets(database, uri => FileStorageService.checkFileExists(uri));
        setPreferences(stored);
        setQuestionId(current => retainEligibleQuestionId(current, getEligibleQuestionCatalog(QUESTION_CATALOG, stored).variants));
        setPendingFeedbackReveal(pendingReveal); setProfile(user); setDb(database);
        void syncBetaCompletions(database).catch(()=>{});
      } catch { setInitError(true); }
    })();
  }, []);
  const navigate = async (action: () => void) => {
    if (navigating.current) return;
    navigating.current = true;
    try {
      if (guards.current[tab] && !await guards.current[tab]!()) return;
      await QuestionSpeechService.stopQuestionSpeech(); AudioService.stopPlayback(); action();
    } finally { navigating.current = false; }
  };
  const changeTab = (next: Tab) => {
    if (pendingFeedbackReveal) return;
    if (next !== tab) void navigate(() => setTab(next));
  };
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (pendingFeedbackReveal) return true;
      if (tab === 'notes' && note) { void navigate(() => setNote(null)); return true; }
      if (tab !== 'speaking') { changeTab('speaking'); return true; }
      void navigate(() => BackHandler.exitApp()); return true;
    });
    return () => subscription.remove();
  }, [tab, note, pendingFeedbackReveal]);
  const applyPreferences = async (next: TopicPreferences) => {
    if (!db || !profile) return;
    const saved = await saveTopicPreferences(db, profile.id, next);
    setPreferences(saved);
    setQuestionId(current => retainEligibleQuestionId(current, getEligibleQuestionCatalog(QUESTION_CATALOG, saved).variants));
  };
  if (initError) return <View style={ui.section}><Text style={ui.heading}>앱을 열지 못했어요</Text><Text style={ui.body}>앱을 다시 열어 주세요.</Text></View>;
  if (!db || !profile || (!iconsLoaded && !iconError)) return <View style={[ui.fill, { justifyContent: 'center' }]}><ActivityIndicator color={colors.primary} /></View>;
  const eligible = getEligibleQuestionCatalog(QUESTION_CATALOG, preferences);
  const { family, variant } = getSelectedQuestion(questionId, eligible.families, eligible.variants);
  const openAnswerDirect = (noteId: string, recordId: string | null, contextIds?: string[]) => {
    setNote({ noteId, recordId, contextIds }); setTab('notes');
  };
  const openAnswer = async (noteId: string, recordId: string | null, contextIds?: string[]) => {
    if (recordId) {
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
  const panel = (id: Tab) => ({ flex: 1, display: tab === id ? 'flex' as const : 'none' as const });
  return <View style={ui.fill}>
    {betaNotice}
    <StatusBar barStyle="dark-content" />
    <View style={panel('speaking')}>
      <InitialStoryScreen key={variant.id + ':' + speakingGeneration} db={db} userId={profile.id} family={family} variant={variant}
        active={tab === 'speaking'} registerLeaveGuard={registerSpeaking}
        onNextQuestion={() => setQuestionId(getNextQuestionId(variant.id, eligible.variants))}
        onStorySaved={(noteId, recordId) => {
          setRefresh(value => value + 1);
          setPendingFeedbackReveal({ noteId, recordId });
        }} />
    </View>
    <View style={panel('notes')}>
      <View style={{ flex: 1, display: note ? 'none' : 'flex' }}>
        <NotesListScreen db={db} userId={profile.id} active={tab === 'notes' && !note} refresh={refresh}
          onSelectNote={(noteId, recordId, contextIds) => void openAnswer(noteId, recordId, contextIds)} onGoHome={() => changeTab('speaking')} />
      </View>
      {note ? <NoteDetailScreen db={db} userId={profile.id} noteId={note.noteId} learningRecordId={note.recordId}
        active={tab === 'notes'} registerLeaveGuard={registerNotes} contextIds={note.contextIds}
        onAnswerChange={(noteId, recordId) => void openAnswer(noteId, recordId, note.contextIds)}
        onDataChange={() => setRefresh(value => value + 1)} onBack={() => void navigate(() => setNote(null))} /> : null}
    </View>
    <View style={panel('vocabulary')}><ExpressionsScreen db={db} userId={profile.id} active={tab === 'vocabulary'} refresh={refresh} /></View>
    <View style={panel('settings')}><SettingsScreen active={tab === 'settings'} db={db} userId={profile.id} onBack={() => changeTab('speaking')} preferences={preferences}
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
  },
};
