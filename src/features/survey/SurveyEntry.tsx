import React from 'react';
import { Text, View } from 'react-native';
import { ActionButton, ui } from '../../ui/primitives';
import { SurveyState, surveySummary } from '../../domain/opicSurvey';
export function SurveyEntry({ state, onOpen }: { state: SurveyState; onOpen: () => void }) {
  const summary = surveySummary(state);
  return <View style={ui.card} testID="survey-entry">
    <Text style={ui.heading}>내 오픽 서베이</Text>
    <Text style={ui.muted}>{summary.text}</Text>
    <ActionButton label={summary.button} variant="secondary" icon="check-square" onPress={onOpen} testID="survey-open" />
  </View>;
}
export function SurveyFeedbackPrompt({ onOpen, onDismiss, busy = false, error }: {
  onOpen: () => void; onDismiss: () => void; busy?: boolean; error?: string | null;
}) {
  return <View style={ui.card} testID="survey-feedback-prompt">
    <Text style={ui.heading}>시험에서 고를 주제로 연습해 볼까요?</Text>
    <Text style={ui.body}>내 오픽 서베이를 설정하면 선택한 항목에 맞는 질문으로 연습할 수 있어요.</Text>
    <ActionButton label="서베이 설정하기" onPress={onOpen} disabled={busy} />
    <ActionButton label="나중에" variant="quiet" onPress={onDismiss} disabled={busy} />
    {error ? <Text style={ui.muted} accessibilityLiveRegion="polite">{error}</Text> : null}
  </View>;
}
