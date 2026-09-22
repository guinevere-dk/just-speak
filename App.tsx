import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  BackHandler,
  StatusBar,
  Alert,
} from 'react-native';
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
import { ExpressionsScreen } from './src/features/expressions/ExpressionsScreen';
import { DevAudioCaptureScreen } from './src/features/dev/DevAudioCaptureScreen';
import { SettingsScreen } from './src/features/settings/SettingsScreen';

type TabType = 'speaking' | 'notes' | 'expressions';
type ScreenType =
  | 'home'
  | 'initial_story'
  | 'notes_list'
  | 'note_detail'
  | 'ten_read'
  | 'recall_speaking'
  | 'expressions'
  | 'dev_audio_capture'
  | 'settings';

export default function App() {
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
  const [storyInputMode, setStoryInputMode] = useState<'audio' | 'text'>('audio');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [selectedAnswerVersionId, setSelectedAnswerVersionId] = useState<string | null>(null);
  const [selectedQuestionId, setSelectedQuestionId] = useState(ACTIVE_QUESTION_VARIANTS[0].id);
  const [topicPreferences, setTopicPreferences] = useState<TopicPreferences>(ALL_TOPIC_PREFERENCES);
  const [recallFromHome, setRecallFromHome] = useState(false);
  const openingQuestionRef = useRef(false);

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
        setInitError(err.message || '앱 데이터베이스 초기화 실패');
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
        setActiveScreen('home');
        return true;
      }
      if (activeScreen === 'settings') {
        setActiveScreen('home');
        return true;
      }
      if (activeScreen === 'ten_read' || activeScreen === 'recall_speaking') {
        if (activeScreen === 'recall_speaking' && recallFromHome) {
          setRecallFromHome(false);
          setActiveScreen('home');
          return true;
        }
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
  }, [activeScreen, selectedNoteId, recallFromHome]);

  const handleStartSpeaking = async (family: QuestionFamily, variant: QuestionVariant) => {
    if (!db || !profile || openingQuestionRef.current) return;
    openingQuestionRef.current = true;
    try {
      const entry = await resolveSpeakingEntry(db, profile.id, family, variant);
      setSelectedFamily(entry.family);
      setSelectedVariant(entry.variant);
      if (entry.kind === 'initial') {
        setStoryInputMode('audio');
        setActiveScreen('initial_story');
      } else if (entry.kind === 'recall') {
        setSelectedNoteId(entry.noteId);
        setSelectedAnswerVersionId(entry.answerVersionId);
        setRecallFromHome(true);
        setActiveScreen('recall_speaking');
      } else {
        setSelectedNoteId(entry.noteId);
        setCurrentTab('notes');
        setActiveScreen('note_detail');
        Alert.alert('대본이 필요해요', '이 질문노트의 최초 이야기는 보존되어 있습니다. 대본을 준비한 뒤 다시 말하기를 시작할 수 있습니다.');
      }
    } catch (error: any) {
      Alert.alert('질문을 열 수 없어요', error.message || '다시 시도해 주세요.');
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
    } else if (tab === 'expressions') {
      setActiveScreen('expressions');
    }
  };

  const handleTopicPreferencesChange = async (next: TopicPreferences) => {
    if (!db || !profile) return;
    const saved = await saveTopicPreferences(db, profile.id, next);
    const eligible = getEligibleQuestionCatalog(QUESTION_CATALOG, saved);
    setTopicPreferences(saved);
    setSelectedQuestionId(current => retainEligibleQuestionId(current, eligible.variants));
  };

  if (initLoading) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#4F46E5" />
        <Text style={styles.loadingText}>그냥 말해 초기화 중...</Text>
      </SafeAreaView>
    );
  }

  if (initError || !db || !profile) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <Text style={styles.errorTitle}>초기화 오류</Text>
        <Text style={styles.errorText}>{initError || '데이터베이스를 로드할 수 없습니다.'}</Text>
      </SafeAreaView>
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
            initialMode={storyInputMode}
            onStorySaved={(noteId) => {
              setSelectedNoteId(noteId);
              setCurrentTab('notes');
              setActiveScreen('note_detail');
            }}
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
            onBack={() => setActiveScreen('notes_list')}
            onStartTenRead={(noteId, avId) => {
              setSelectedNoteId(noteId);
              setSelectedAnswerVersionId(avId);
              setActiveScreen('ten_read');
            }}
            onStartRecallSpeaking={(noteId, avId) => {
              setSelectedNoteId(noteId);
              setSelectedAnswerVersionId(avId);
              setRecallFromHome(false);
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
              setRecallFromHome(false);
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
            questionOverride={recallFromHome ? selectedVariant || undefined : undefined}
            onFinishSpeaking={(noteId) => {
              setSelectedNoteId(noteId);
              setCurrentTab('notes');
              setRecallFromHome(false);
              setActiveScreen('note_detail');
            }}
            onExit={() => {
              setActiveScreen(recallFromHome ? 'home' : 'note_detail');
              setRecallFromHome(false);
            }}
          />
        );

      case 'expressions':
        return <ExpressionsScreen />;

      case 'dev_audio_capture':
        return <DevAudioCaptureScreen onExit={() => setActiveScreen('home')} />;

      default:
        return null;
    }
  };

  // Bottom tab is shown only on main tab root screens
  const showBottomTabs = activeScreen === 'home' || activeScreen === 'notes_list' || activeScreen === 'expressions';

  return (
    <SafeAreaView style={styles.appContainer}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Dev-only Banner / Button on Home Screen */}
      {typeof __DEV__ !== 'undefined' && __DEV__ && activeScreen === 'home' && (
        <View style={styles.devHeaderBar}>
          <TouchableOpacity
            style={styles.devHeaderButton}
            onPress={() => setActiveScreen('dev_audio_capture')}
          >
            <Text style={styles.devHeaderButtonText}>🛠️ DEV: P1B Audio Capture</Text>
          </TouchableOpacity>
        </View>
      )}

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
          >
            <Text style={[styles.tabIcon, currentTab === 'speaking' && styles.activeTabIcon]}>🎙️</Text>
            <Text style={[styles.tabLabel, currentTab === 'speaking' && styles.activeTabLabel]}>말하기</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => handleTabChange('notes')}
            accessibilityRole="tab"
            accessibilityLabel="답변노트 탭"
          >
            <Text style={[styles.tabIcon, currentTab === 'notes' && styles.activeTabIcon]}>📝</Text>
            <Text style={[styles.tabLabel, currentTab === 'notes' && styles.activeTabLabel]}>답변노트</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.tabButton}
            onPress={() => handleTabChange('expressions')}
            accessibilityRole="tab"
            accessibilityLabel="표현장 탭"
          >
            <Text style={[styles.tabIcon, currentTab === 'expressions' && styles.activeTabIcon]}>💡</Text>
            <Text style={[styles.tabLabel, currentTab === 'expressions' && styles.activeTabLabel]}>표현장</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  appContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  body: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    padding: 20,
  },
  loadingText: {
    marginTop: 14,
    fontSize: 15,
    color: '#4B5563',
    fontWeight: '600',
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#DC2626',
    marginBottom: 8,
  },
  errorText: {
    fontSize: 14,
    color: '#4B5563',
    textAlign: 'center',
  },
  bottomBar: {
    flexDirection: 'row',
    height: 110,
    paddingBottom: 48,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  tabIcon: {
    fontSize: 20,
    marginBottom: 2,
    opacity: 0.6,
  },
  activeTabIcon: {
    opacity: 1,
  },
  tabLabel: {
    fontSize: 11,
    color: '#9CA3AF',
    fontWeight: '600',
  },
  activeTabLabel: {
    color: '#4F46E5',
    fontWeight: '700',
  },
  devHeaderBar: {
    backgroundColor: '#1E293B',
    paddingVertical: 6,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  devHeaderButton: {
    backgroundColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 6,
  },
  devHeaderButtonText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
  },
});
