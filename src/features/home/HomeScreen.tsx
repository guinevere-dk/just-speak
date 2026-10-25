import React, { useEffect, useState } from 'react';
import { AppState, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { ActionButton, Icon, PageScroll, Screen, ui } from '../../ui/primitives';
import { colors, layoutForWindow, space, type } from '../../ui/theme';
import { QuestionFamily, QuestionVariant } from '../../domain/types';
import { getNextQuestionId, getSelectedQuestion } from './homeQuestionFlow';
import { QuestionSpeechController } from '../../services/questionSpeechService';
import { playOrStopCurrentQuestion, stopSpeechForHomeExit, stopSpeechThenChangeQuestion, stopSpeechThenStartSpeaking } from './questionSpeechFlow';
import { BRAND_NAME } from '../../config/brand';
import { QuestionMetadata } from '../../ui/QuestionMetadata';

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
  const { width } = useWindowDimensions();
  const layout = layoutForWindow(width);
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
      onQuestionChange(getNextQuestionId(variant.id, eligibleVariants, eligibleFamilies));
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
    <Screen focus>
      <PageScroll>
        <View style={styles.header}>
          <Text style={styles.brand}>{BRAND_NAME}</Text>
          <TouchableOpacity style={ui.iconButton} onPress={openSettings} accessibilityRole="button" accessibilityLabel="설정 열기">
            <Icon name="settings" />
          </TouchableOpacity>
        </View>
        <View style={styles.questionBlock}>
          <Text style={styles.eyebrow}>오늘의 질문</Text>
          <View style={{marginBottom:space.md}}><QuestionMetadata family={family} variant={variant}/></View>
          <Text style={[styles.prompt, { fontSize: layout.questionSize, lineHeight: layout.questionLine }]} accessibilityLabel={`영어 질문: ${variant.prompt_en}`}>{variant.prompt_en}</Text>
          {showMeaning ? <View style={styles.meaningBox}><Text style={styles.meaning}>{variant.meaning_ko}</Text></View> : null}
        </View>
        <ActionButton label={starting ? '질문을 열고 있어요...' : '말하기 시작'} icon="mic" onPress={startSpeaking}
          busy={starting} accessibilityLabel="말하기 시작" testID="home-start-speaking" />
        <View style={styles.secondaryRow}>
          <TouchableOpacity style={styles.secondaryButton} onPress={toggleQuestionSpeech}
            disabled={speechAvailable !== true} accessibilityRole="button"
            accessibilityLabel={speaking ? '질문 듣기 중지' : '질문 듣기'}
            accessibilityState={{ disabled: speechAvailable !== true, busy: speaking }} testID="home-listen-question">
            <Icon name={speaking ? 'square' : 'volume-2'} size={20} />
            <Text style={[styles.secondaryText, speechAvailable !== true && styles.disabledText]}>{speaking ? '듣기 중지' : '질문 듣기'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => setShowMeaning((value) => !value)} accessibilityRole="button" accessibilityLabel={showMeaning ? '뜻 숨기기' : '뜻 보기'} accessibilityState={{ expanded: showMeaning }} testID="home-toggle-meaning">
            <Icon name="type" size={20} />
            <Text style={styles.secondaryText}>{showMeaning ? '뜻 숨기기' : '뜻 보기'}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={changeQuestion} accessibilityRole="button" accessibilityLabel="다른 질문 보기" testID="home-next-question">
            <Icon name="refresh-cw" size={20} />
            <Text style={styles.secondaryText}>다른 질문</Text>
          </TouchableOpacity>
        </View>
        {speechMessage ? <Text style={styles.speechMessage}>{speechMessage}</Text> : null}
      </PageScroll>
    </Screen>
  );
};

const styles = StyleSheet.create({
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space.xxl },
  brand: { ...type.heading, color: colors.ink },
  questionBlock: { marginBottom: space.xxl },
  eyebrow: { ...type.small, color: colors.primary, fontWeight: '700', marginBottom: space.lg },
  prompt: { fontSize: 27, lineHeight: 38, fontWeight: '700', color: colors.ink },
  meaningBox: { marginTop: 22, borderLeftWidth: 3, borderLeftColor: '#C7D2FE', paddingLeft: 14 },
  meaning: { fontSize: 16, lineHeight: 25, color: colors.muted },
  secondaryRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 16, flexWrap: 'wrap' },
  secondaryButton: { minHeight: 48, paddingHorizontal: 8, gap: 6, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  secondaryText: { color: colors.muted, fontSize: 14, fontWeight: '600' },
  disabledText: { color: colors.muted },
  speechMessage: { color: '#B45309', fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 6 },
});
