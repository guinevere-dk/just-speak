import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  SafeAreaView,
  ActivityIndicator,
  BackHandler,
  StatusBar,
} from 'react-native';
import { IDatabase } from './src/data/databaseInterface';
import { getDatabase } from './src/data/database';
import { getOrCreateLocalProfile, reconcileAudioAssets } from './src/data/repository';
import { FileStorageService } from './src/services/fileStorage';
import { QuestionFamily, QuestionVariant, LocalProfile } from './src/domain/types';

import { HomeScreen } from './src/features/home/HomeScreen';
import { InitialStoryScreen } from './src/features/story/InitialStoryScreen';
import { NotesListScreen } from './src/features/notes/NotesListScreen';
import { NoteDetailScreen } from './src/features/notes/NoteDetailScreen';
import { TenReadScreen } from './src/features/practice/TenReadScreen';
import { RecallSpeakingScreen } from './src/features/practice/RecallSpeakingScreen';
import { ExpressionsScreen } from './src/features/expressions/ExpressionsScreen';
import { DevAudioCaptureScreen } from './src/features/dev/DevAudioCaptureScreen';

type TabType = 'speaking' | 'notes' | 'expressions';
type ScreenType =
  | 'home'
  | 'initial_story'
  | 'notes_list'
  | 'note_detail'
  | 'ten_read'
  | 'recall_speaking'
  | 'expressions'
  | 'dev_audio_capture';

export default function App() {
  const [db, setDb] = useState<IDatabase | null>(null);
  const [profile, setProfile] = useState<LocalProfile | null>(null);
  const [initLoading, setInitLoading] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);

  // Navigation State
  const [currentTab, setCurrentTab] = useState<TabType>('speaking');
  const [activeScreen, setActiveScreen] = useState<ScreenType>(
    typeof __DEV__ !== 'undefined' && __DEV__ ? 'dev_audio_capture' : 'home'
  );

  // Parameters for sub-screens
  const [selectedFamily, setSelectedFamily] = useState<QuestionFamily | null>(null);
  const [selectedVariant, setSelectedVariant] = useState<QuestionVariant | null>(null);
  const [storyInputMode, setStoryInputMode] = useState<'audio' | 'text'>('audio');
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);
  const [selectedAnswerVersionId, setSelectedAnswerVersionId] = useState<string | null>(null);

  useEffect(() => {
    async function setupApp() {
      try {
        const database = await getDatabase();
        setDb(database);

        const prof = await getOrCreateLocalProfile(database);
        setProfile(prof);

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

  const renderCurrentScreen = () => {
    switch (activeScreen) {
      case 'home':
        return (
          <HomeScreen
            onStartSpeaking={(family, variant) => {
              setSelectedFamily(family);
              setSelectedVariant(variant);
              setStoryInputMode('audio');
              setActiveScreen('initial_story');
            }}
            onStartWriting={(family, variant) => {
              setSelectedFamily(family);
              setSelectedVariant(variant);
              setStoryInputMode('text');
              setActiveScreen('initial_story');
            }}
          />
        );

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
              setActiveScreen('note_detail');
            }}
            onExit={() => setActiveScreen('note_detail')}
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
    height: 62,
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