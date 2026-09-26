import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ActivityIndicator,
  BackHandler,
  StatusBar,
  Alert,
} from 'react-native';
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import Feather from '@expo/vector-icons/Feather';
import { Icon, SafeWindow } from './src/ui/primitives';
import { colors } from './src/ui/theme';
import { IDatabase } from './src/data/databaseInterface';
import { getDatabase } from './src/data/database';
import { getOrCreateLocalProfile, reconcileAudioAssets } from './src/data/repository';
import { FileStorageService } from './src/services/fileStorage';
import { QuestionFamily, QuestionVariant, LocalProfile } from './src/domain/types';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from './src/data/seedData';
import { loadTopicPreferences, saveTopicPreferences } from './src/data/topicPreferences';
import { ALL_TOPIC_PREFERENCES, getEligibleQuestionCatalog, retainEligibleQuestionId, TopicPreferences } from './src/domain/topicPreferences';
import { resolveSpeakingEntry } from './src/features/home/resolveSpeakingEntry';
import { QuestionSpeechService } from './src/services/questionSpeechService';

import { HomeScreen } from './src/features/home/HomeScreen';
import { InitialStoryScreen } from './src/features/story/InitialStoryScreen';
import { NotesListScreen } from './src/features/notes/NotesListScreen';
import { NoteDetailScreen } from './src/features/notes/NoteDetailScreen';
import { TenReadScreen } from './src/features/practice/TenReadScreen';
import { RecallSpeakingScreen } from './src/features/practice/RecallSpeakingScreen';
import { SettingsScreen } from './src/features/settings/SettingsScreen';

type TabType = 'speaking' | 'notes';
type ScreenType =
  | 'home'
  | 'initial_story'
  | 'notes_list'
  | 'note_detail'
  | 'ten_read'
  | 'recall_speaking'
  | 'settings';

export default function App() {
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><SafeWindow><AppContent /></SafeWindow></SafeAreaProvider>;
}

function AppContent() {
  const [iconsLoaded, iconError] = useFonts(Feather.font);
  const [db, setDb] = useState<IDatabase | null>(null);
  const [profile, setProfile] = useState<LocalProfile | null>(null);
  const [initLoading, setInitLoading] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  // Navigation State
  const [currentTab, setCurrentTab] = useState<TabType>('speaking');
  const [activeScreen, setActiveScreen] = useState<ScreenType>('home');

  // Parameters for sub-screens
  const [selectedFamily, setSelectedFamily] = useState<QuestionFamily | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<QuestionVariant | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [selectedLearningRecordId, setSelectedLearningRecordId] = useState<string | null>(null);
  const [selectedAnswerVersionId, setSelectedAnswerVersionId] = useState<string | null>(null);
  const [selectedQuestionId, setSelectedQuestionId] = useState(ACTIVE_QUESTION_VARIANTS[0].id);
  const [topicPreferences, setTopicPreferences] = useState<TopicPreferences>(ALL_TOPIC_PREFERENCES);
  const openingQuestionRef = useRef(false);
  const speakingBusyRef = useRef(false);

  useEffect(() => {
    async function setupApp() {
      try {
        const database = await getDatabase();
        setDb(database);

        const prof = await getOrCreateLocalProfile(database);
        setProfile(prof);
        const storedPreferences = await loadTopicPreferences(database, prof.id);
        setTopicPreferences(storedPreferences);
        setSelectedQuestionId(current => retainEligibleQuestionId(
          current, getEligibleQuestionCatalog(QUESTION_CATALOG, storedPreferences).variants));

        // Run audio reconciliation on startup (detect missing files)
        await reconcileAudioAssets(database, (uri) => FileStorageService.checkFileExists(uri));
      } catch (err: any) {
        setInitError('앱을 준비하지 못했어요. 앱을 다시 열어 주세요.');
      } finally {
        setInitLoading(false);
      }
    }

    setupApp();
  }, []);

  // Handle Android Hardware Back Button
  useEffect(() => {
    const onBackPress = () => {
      if (activeScreen === 'initial_story') {
        if (speakingBusyRef.current) return true;
        setActiveScreen('home');
        return true;
      }
      if (activeScreen === 'settings') {
        setActiveScreen('home');
        return true;
      }
      if (activeScreen === 'ten_read' || activeScreen === 'recall_speaking') {
        if (selectedNoteId) {
          setActiveScreen('note_detail');
          return true;
        }
      }
      if (activeScreen === 'note_detail') {
        setActiveScreen('notes_list');
        return true;
      }
      return false; // let system handle default exit
    };

    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => subscription.remove();
  }, [activeScreen, selectedNoteId]);

  const handleStartSpeaking = async (family: QuestionFamily, variant: QuestionVariant) => {
    if (!db || !profile || openingQuestionRef.current) return;
    openingQuestionRef.current = true;
    try {
      const entry = await resolveSpeakingEntry(db, profile.id, family, variant);
      setSelectedFamily(entry.family);
      setSelectedVariant(entry.variant);
      setSelectedLearningRecordId(null);
      setActiveScreen('initial_story');
    } catch {
      Alert.alert('질문을 열지 못했어요', '잠시 후 다시 시도해 주세요.');
    } finally {
      openingQuestionRef.current = false;
    }
  };

  const handleTabChange = (tab: TabType) => {
    setCurrentTab(tab);
    if (tab === 'speaking') {
      setActiveScreen('home');
    } else if (tab === 'notes') {
      setActiveScreen('notes_list');
    }
  };

  const handleTopicPreferencesChange = async (next: TopicPreferences) => {
    if (!db || !profile) return;
    const saved = await saveTopicPreferences(db, profile.id, next);
    const eligible = getEligibleQuestionCatalog(QUESTION_CATALOG, saved);
    setTopicPreferences(saved);
    setSelectedQuestionId(current => retainEligibleQuestionId(current, eligible.variants));
  };

  if (initLoading || (!iconsLoaded && !iconError)) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.loadingText}>앱을 준비하고 있어요...</Text>
      </View>
    );
  }

  if (initError || !db || !profile) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.errorTitle}>앱을 열지 못했어요</Text>
        <Text style={styles.errorText}>{initError || '앱을 다시 열어 주세요.'}</Text>
      </View>
    );
  }

  const eligibleQuestions = getEligibleQuestionCatalog(QUESTION_CATALOG, topicPreferences);

  const renderCurrentScreen = () => {
    switch (activeScreen) {
      case 'home':
        return (
          <HomeScreen
            selectedQuestionId={selectedQuestionId}
            eligibleFamilies={eligibleQuestions.families}
            eligibleVariants={eligibleQuestions.variants}
            onQuestionChange={setSelectedQuestionId}
            onStartSpeaking={handleStartSpeaking}
            onSettings={() => setActiveScreen('settings')}
            questionSpeech={QuestionSpeechService}
          />
        );

      case 'settings':
        return <SettingsScreen onBack={() => setActiveScreen('home')}
          preferences={topicPreferences} activeFamilies={ACTIVE_QUESTION_FAMILIES}
          onPreferenceChange={handleTopicPreferencesChange} />;

      case 'initial_story':
        if (!selectedFamily || !selectedVariant) {
          setActiveScreen('home');
          return null;
        }
        return (
          <InitialStoryScreen
            db={db}
            userId={profile.id}
            family={selectedFamily}
            variant={selectedVariant}
            onStorySaved={(noteId, learningRecordId) => {
              setSelectedNoteId(noteId);
              setSelectedLearningRecordId(learningRecordId);
              setCurrentTab('notes');
              setActiveScreen('note_detail');
            }}
            onBusyChange={busy => { speakingBusyRef.current = busy; }}
            onCancel={() => setActiveScreen('home')}
          />
        );

      case 'notes_list':
        return (
          <NotesListScreen
            db={db}
            userId={profile.id}
            onSelectNote={(noteId) => {
              setSelectedNoteId(noteId);
              setSelectedLearningRecordId(null);
              setActiveScreen('note_detail');
            }}
            onGoHome={() => {
              setCurrentTab('speaking');
              setActiveScreen('home');
            }}
          />
        );

      case 'note_detail':
        if (!selectedNoteId) {
          setActiveScreen('notes_list');
          return null;
        }
        return (
          <NoteDetailScreen
            db={db}
            userId={profile.id}
            noteId={selectedNoteId}
            learningRecordId={selectedLearningRecordId}
            onBack={() => setActiveScreen('notes_list')}
            onStartTenRead={(noteId, avId) => {
              setSelectedNoteId(noteId);
              setSelectedAnswerVersionId(avId);
              setActiveScreen('ten_read');
            }}
            onStartRecallSpeaking={(noteId, avId) => {
              setSelectedNoteId(noteId);
              setSelectedAnswerVersionId(avId);
              setActiveScreen('recall_speaking');
            }}
          />
        );

      case 'ten_read':
        if (!selectedNoteId || !selectedAnswerVersionId) {
          setActiveScreen('note_detail');
          return null;
        }
        return (
          <TenReadScreen
            db={db}
            noteId={selectedNoteId}
            answerVersionId={selectedAnswerVersionId}
            onFinishTenReads={(noteId) => {
              setSelectedNoteId(noteId);
              setActiveScreen('note_detail');
            }}
            onStartRecallSpeaking={(noteId, avId) => {
              setSelectedNoteId(noteId);
              setSelectedAnswerVersionId(avId);
              setActiveScreen('recall_speaking');
            }}
            onExit={() => setActiveScreen('note_detail')}
          />
        );

      case 'recall_speaking':
        if (!selectedNoteId || !selectedAnswerVersionId) {
          setActiveScreen('note_detail');
          return null;
        }
        return (
          <RecallSpeakingScreen
            db={db}
            noteId={selectedNoteId}
            answerVersionId={selectedAnswerVersionId}
            onFinishSpeaking={(noteId) => {
              setSelectedNoteId(noteId);
              setCurrentTab('notes');
              setActiveScreen('note_detail');
            }}
            onExit={() => setActiveScreen('note_detail')}
          />
        );

      default:
        return null;
    }
  };

  // Bottom tab is shown only on main tab root screens
  const showBottomTabs = activeScreen === 'home' || activeScreen === 'notes_list';

  return (
    <View style={styles.appContainer}>
      <StatusBar barStyle="dark-content" />

      {/* Screen Body */}
      <View style={styles.body}>{renderCurrentScreen()}</View>

      {/* Bottom Tab Bar */}
      {showBottomTabs ? (
        <View style={styles.bottomBar}>
          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => handleTabChange('speaking')}
            accessibilityRole="tab"
            accessibilityLabel="말하기 탭"
            accessibilityState={{ selected: currentTab === 'speaking' }}
            testID="tab-speaking"
          >
            <Icon name="mic" color={currentTab === 'speaking' ? colors.primary : colors.muted} />
            <Text style={[styles.tabLabel, currentTab === 'speaking' && styles.activeTabLabel]}>말하기</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => handleTabChange('notes')}
            accessibilityRole="tab"
            accessibilityLabel="답변노트 탭"
            accessibilityState={{ selected: currentTab === 'notes' }}
            testID="tab-answer-notes"
          >
            <Icon name="book-open" color={currentTab === 'notes' ? colors.primary : colors.muted} />
            <Text style={[styles.tabLabel, currentTab === 'notes' && styles.activeTabLabel]}>답변노트</Text>
          </TouchableOpacity>

        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  body: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.canvas,
    padding: 20,
  },
  loadingText: {
    marginTop: 14,
    fontSize: 15,
    color: colors.muted,
    fontWeight: '600',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.danger,
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    color: colors.muted,
    textAlign: 'center',
  },
  bottomBar: {
    flexDirection: 'row',
    minHeight: 64,
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  tabButton: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  tabLabel: {
    fontSize: 14,
    color: colors.muted,
    fontWeight: '600',
  },
  activeTabLabel: {
    color: colors.primary,
    fontWeight: '700',
  },
});
