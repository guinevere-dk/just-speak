import React, { useEffect, useState } from 'react';
import { AppState, SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { QuestionFamily, QuestionVariant } from '../../domain/types';
import { getNextQuestionId, getSelectedQuestion } from './homeQuestionFlow';
import { QuestionSpeechController } from '../../services/questionSpeechService';
import { playOrStopCurrentQuestion, stopSpeechForHomeExit, stopSpeechThenChangeQuestion, stopSpeechThenStartSpeaking } from './questionSpeechFlow';

interface HomeScreenProps {
  selectedQuestionId: string;
  eligibleFamilies: readonly QuestionFamily[];
  eligibleVariants: readonly QuestionVariant[];
  onQuestionChange: (id: string) => void;
  onStartSpeaking: (family: QuestionFamily, variant: QuestionVariant) => void | Promise<void>;
  onSettings: () => void;
  questionSpeech: QuestionSpeechController;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ selectedQuestionId, eligibleFamilies, eligibleVariants, onQuestionChange, onStartSpeaking, onSettings, questionSpeech }) => {
  const [showMeaning, setShowMeaning] = useState(false);
  const [speechAvailable, setSpeechAvailable] = useState<boolean | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [speechMessage, setSpeechMessage] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const { family, variant } = getSelectedQuestion(selectedQuestionId, eligibleFamilies, eligibleVariants);

  useEffect(() => {
    let mounted = true;
    void questionSpeech.isAvailable().then(available => {
      if (!mounted) return;
      setSpeechAvailable(available);
      if (!available) setSpeechMessage('이 기기에서는 질문 음성을 재생할 수 없습니다.');
    });
    const speechSubscription = questionSpeech.addStateListener(event => {
      if (!mounted) return;
      setSpeaking(event.state === 'speaking');
      if (event.state === 'error') setSpeechMessage('이 기기에서는 질문 음성을 재생할 수 없습니다.');
    });
    const appStateSubscription = AppState.addEventListener('change', state => {
      if (state !== 'active') void stopSpeechForHomeExit(questionSpeech);
    });
    return () => {
      mounted = false;
      speechSubscription.remove();
      appStateSubscription.remove();
      void stopSpeechForHomeExit(questionSpeech);
    };
  }, [questionSpeech]);

  useEffect(() => {
    setSpeaking(false);
    void stopSpeechForHomeExit(questionSpeech);
  }, [variant.id, questionSpeech]);

  const toggleQuestionSpeech = async () => {
    setSpeechMessage(null);
    if (speaking) {
      await playOrStopCurrentQuestion(questionSpeech, variant.prompt_en, true);
      setSpeaking(false);
      return;
    }
    try {
      setSpeaking(true);
      await playOrStopCurrentQuestion(questionSpeech, variant.prompt_en, false);
    } catch {
      setSpeaking(false);
      setSpeechMessage('이 기기에서는 질문 음성을 재생할 수 없습니다.');
    }
  };

  const changeQuestion = async () => {
    await stopSpeechThenChangeQuestion(questionSpeech, () => {
      setSpeaking(false);
      setShowMeaning(false);
      onQuestionChange(getNextQuestionId(variant.id, eligibleVariants));
    });
  };

  const startSpeaking = async () => {
    if (starting) return;
    setStarting(true);
    try {
      await stopSpeechThenStartSpeaking(questionSpeech, family, variant, async (selectedFamily, selectedVariant) => {
        setSpeaking(false);
        await onStartSpeaking(selectedFamily, selectedVariant);
      });
    } finally {
      setStarting(false);
    }
  };

  const openSettings = async () => {
    await stopSpeechForHomeExit(questionSpeech);
    setSpeaking(false);
    onSettings();
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.brand}>그냥 말해</Text>
          <TouchableOpacity style={styles.settings} onPress={openSettings} accessibilityRole="button" accessibilityLabel="설정 열기">
            <Text style={styles.settingsText}>설정</Text>
          </TouchableOpacity>
        </View>
        <View style={styles.questionBlock}>
          <Text style={styles.eyebrow}>오늘의 질문</Text>
          <Text style={styles.prompt} accessibilityLabel={`영어 질문: ${variant.prompt_en}`}>{variant.prompt_en}</Text>
          {showMeaning ? <View style={styles.meaningBox}><Text style={styles.meaning}>{variant.meaning_ko}</Text></View> : null}
        </View>
        <TouchableOpacity style={[styles.primaryButton, starting && styles.disabledButton]} onPress={startSpeaking}
          disabled={starting} accessibilityRole="button" accessibilityLabel="말하기 시작"
          accessibilityState={{ disabled: starting, busy: starting }} testID="home-start-speaking">
          <Text style={styles.primaryButtonText}>{starting ? '질문을 열고 있어요...' : '말하기 시작'}</Text>
        </TouchableOpacity>
        <View style={styles.secondaryRow}>
          <TouchableOpacity style={styles.secondaryButton} onPress={toggleQuestionSpeech}
            disabled={speechAvailable !== true} accessibilityRole="button"
            accessibilityLabel={speaking ? '질문 듣기 중지' : '질문 듣기'}
            accessibilityState={{ disabled: speechAvailable !== true, busy: speaking }} testID="home-listen-question">
            <Text style={[styles.secondaryText, speechAvailable !== true && styles.disabledText]}>{speaking ? '⏹ 듣기 중지' : '🔊 질문 듣기'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => setShowMeaning((value) => !value)} accessibilityRole="button" accessibilityLabel={showMeaning ? '뜻 숨기기' : '뜻 보기'} accessibilityState={{ expanded: showMeaning }} testID="home-toggle-meaning">
            <Text style={styles.secondaryText}>{showMeaning ? '뜻 숨기기' : '뜻 보기'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={changeQuestion} accessibilityRole="button" accessibilityLabel="다른 질문 보기" testID="home-next-question">
            <Text style={styles.secondaryText}>다른 질문</Text>
          </TouchableOpacity>
        </View>
        {speechMessage ? <Text style={styles.speechMessage}>{speechMessage}</Text> : null}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F9FA' },
  content: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 18, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 48 },
  brand: { fontSize: 20, fontWeight: '800', color: '#111827' },
  settings: { minHeight: 44, minWidth: 48, justifyContent: 'center', alignItems: 'center' },
  settingsText: { fontSize: 14, color: '#6B7280', fontWeight: '600' },
  questionBlock: { marginBottom: 32 },
  eyebrow: { fontSize: 14, color: '#4F46E5', fontWeight: '700', marginBottom: 18 },
  prompt: { fontSize: 27, lineHeight: 38, fontWeight: '700', color: '#111827' },
  meaningBox: { marginTop: 22, borderLeftWidth: 3, borderLeftColor: '#C7D2FE', paddingLeft: 14 },
  meaning: { fontSize: 16, lineHeight: 25, color: '#4B5563' },
  primaryButton: { minHeight: 60, borderRadius: 14, backgroundColor: '#4F46E5', alignItems: 'center', justifyContent: 'center', padding: 12 },
  primaryButtonText: { color: '#FFFFFF', fontSize: 19, fontWeight: '700' },
  disabledButton: { opacity: 0.6 },
  secondaryRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 16, flexWrap: 'wrap' },
  secondaryButton: { minHeight: 48, minWidth: 104, paddingHorizontal: 10, justifyContent: 'center', alignItems: 'center' },
  secondaryText: { color: '#4B5563', fontSize: 14, fontWeight: '600' },
  disabledText: { color: '#9CA3AF' },
  speechMessage: { color: '#B45309', fontSize: 13, lineHeight: 20, textAlign: 'center', marginTop: 6 },
});
