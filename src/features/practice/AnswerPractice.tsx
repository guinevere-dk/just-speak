import React, { useRef, useState } from 'react';
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AnswerVersion } from '../../domain/types';
import type {ReadingProgress} from '../../data/answerLearning';
import { saveAnswerPractice } from '../../data/answerLearning';
import { reportQualityPractice as reportBetaPractice } from '../../services/qualitySignalService';
import { RegisterLeaveGuard } from '../../services/recordingDraft';
import { confirmRecordingLeave, useRecordingDraft } from '../../ui/useRecordingDraft';
import { RecorderPanel } from '../../ui/RecorderPanel';
import { AudioPlayback } from '../../ui/AudioPlayback';
import { PracticeGoalLabel } from '../goals/PracticeGoalLabel';
import { ActionButton, Icon } from '../../ui/primitives';
import { colors as designColors, shadows } from '../../theme/tokens';
import { colors, radius, space, type } from '../../ui/theme';

export function AnswerPractice({ initialMode='speaking',readingProgress,localOnly=false,db, userId, recordId, script, active, registerLeaveGuard, onSaved, onExit, readingCount = 0, speakingCount = 0 }: {
  initialMode?:'reading'|'speaking';readingProgress?:ReadingProgress|null;localOnly?:boolean;
  db: IDatabase; userId?: string; recordId: string; script: AnswerVersion; active: boolean; registerLeaveGuard: RegisterLeaveGuard;
  onSaved: () => Promise<void>; onExit?: () => void; readingCount?: number; speakingCount?: number;
}) {
  const [visible, setVisible] = useState(initialMode==='reading');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [refreshError,setRefreshError]=useState(false);
  const savingRef = useRef(false);
  const { draft, state } = useRecordingDraft('practice_speaking', active, registerLeaveGuard, () => savingRef.current, false, db);

  const isReading = state.scriptWasVisibleDuringRecording || visible;

  const save = async () => {
    const completed = draft.snapshot();
    if (!completed.asset || completed.phase !== 'recorded' || completed.committed || savingRef.current) return;
    savingRef.current = true; setSaving(true);
    try {
      await saveAnswerPractice(db, recordId, script.id, completed.asset, completed.scriptWasVisibleDuringRecording);
      draft.markCommitted();
      if(userId&&!localOnly)void reportBetaPractice(db,userId,recordId);
      setMessage('');
      try{await onSaved();setRefreshError(false);}catch{setRefreshError(true);}
    } catch {
      Alert.alert('연습을 저장하지 못했어요', '녹음은 남아 있어요. 저장을 다시 눌러 주세요.');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const retryRefresh=async()=>{
    if(savingRef.current||!draft.snapshot().committed)return;
    savingRef.current=true;setSaving(true);
    try{await onSaved();setRefreshError(false);}catch{setRefreshError(true);}
    finally{savingRef.current=false;setSaving(false);}
  };

  const toggleScript = () => {
    const next = !visible;
    if (next && state.phase === 'recording' && !state.scriptWasVisibleDuringRecording) {
      setMessage('이번 연습은 읽기로 기록돼요.');
    }
    draft.showScript(next);
    setVisible(next);
  };

  const repeatPractice = async (mode:'reading'|'speaking'=state.scriptWasVisibleDuringRecording?'reading':'speaking') => {
    if (!state.committed || savingRef.current || refreshError) return;
    await draft.discard();
    setVisible(mode==='reading');
    setMessage('');
  };

  const exit = async () => {
    try { if (await draft.requestLeave(confirmRecordingLeave, visible)) onExit?.(); }
    catch { Alert.alert('연습을 닫지 못했어요', '녹음을 확인한 뒤 다시 시도해 주세요.'); }
  };

  return (
    <View style={styles.scriptCard} testID="practice-script-card">
      <PracticeGoalLabel goal={script.practice_goal} target />
      <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:space.sm}}>
        {readingProgress?<Text testID="practice-reading-progress" style={[styles.messageText,{flex:1}]}>읽기 {readingProgress.completed} / 10</Text>:<View style={{flex:1}}/>}
        {onExit ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="연습 닫기" onPress={()=>void exit()} disabled={saving} style={styles.exitButton} testID="practice-exit"><Icon name="x" size={18} color={colors.muted}/></TouchableOpacity>:null}
      </View>
      <View style={[styles.scriptArea,!visible&&styles.hiddenScriptArea]}>
        <Text style={[styles.scriptText, !visible && styles.scriptBlurred]} aria-hidden={!visible} testID="practice-script-text">
          {script.content}
        </Text>
        {state.committed ? null : !visible ? (
          <View style={styles.blurOverlay} testID="practice-script-overlay">
            <ActionButton label="대본 보기" variant="secondary" icon="eye" onPress={toggleScript}
              testID="practice-toggle-script"
              disabled={saving || state.phase === 'starting' || state.phase === 'stopping'} />
          </View>
        ) : (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="대본 숨기기" onPress={toggleScript}
            disabled={saving || state.phase === 'starting' || state.phase === 'stopping'}
            style={styles.scriptVisibleToggle} testID="practice-toggle-script">
            <Icon name="eye-off" size={20} color={colors.muted} />
          </TouchableOpacity>
        )}
      </View>

      {message && !state.committed ? (
        <View style={styles.messageBanner}>
          <Text style={styles.messageText} accessibilityLiveRegion="polite">{message}</Text>
        </View>
      ) : null}

      {refreshError?<View accessibilityRole="alert" testID="practice-refresh-error"><Text style={styles.messageText}>연습은 저장됐어요. 표시를 새로 불러와 주세요.</Text><ActionButton label="저장 결과 다시 확인" testID="practice-refresh" variant="secondary" busy={saving} onPress={()=>void retryRefresh()}/></View>:null}
      {state.committed && state.asset ? <>
        <Text style={styles.completedSummary} testID="practice-completed-counts">
          말하기 {speakingCount} · 읽기 {readingCount}
        </Text>
        {readingProgress?.finished&&state.scriptWasVisibleDuringRecording?<ActionButton testID="practice-next-speaking" label="대본 없이 말하기" variant="secondary" disabled={refreshError} onPress={()=>void repeatPractice('speaking')}/>:null}
        <AudioPlayback authorize={draft.authorizePlayback} asset={state.asset} active={active && !saving}
          leadingCompactAction={<ActionButton label="대본" icon={visible ? 'eye-off' : 'eye'}
            variant="secondary" onPress={toggleScript} testID="practice-completed-script" style={styles.completedAction} />}
          compactActions={<ActionButton label="한 번 더" icon="rotate-ccw" variant="primary"
            onPress={() => void repeatPractice()} testID="practice-repeat" disabled={refreshError} style={styles.completedAction} />}
        />
      </> : <RecorderPanel
        draft={draft}
        state={state}
        active={active}
        disabled={saving}
        scriptVisible={visible}
        statusText={state.phase === 'ready' ? (visible ? '읽기 준비' : '말하기 준비') : isReading ? '읽기 중' : '말하기 중'}
        startLabel="녹음"
        showReadyMeter
        goalSeconds={script.practice_goal?.seconds}
        inline
        onCompleted={save}
      />}

      {state.phase === 'recorded' && !state.committed ? (
        <ActionButton
          label="연습 저장"
          icon="check"
          onPress={() => void save()}
          busy={saving}
          testID="practice-save"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  scriptCard: {
    backgroundColor: designColors.bgSurface,
    borderRadius: radius.lg,
    borderWidth: 0,
    padding: space.lg,
    gap: space.sm,
    position: 'relative',
    overflow: 'hidden',
    ...shadows.card,
  },
  exitButton: { minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center' },
  hiddenScriptArea: { height:96,maxHeight:96,overflow:'hidden' },
  scriptArea: { minHeight: 72, justifyContent: 'center', position: 'relative' },
  scriptText: {
    fontSize: 17,
    lineHeight: 28,
    color: colors.ink,
    letterSpacing: -0.2,
    paddingRight: 28,
  },
  scriptBlurred: {
    opacity: 0.08,
  },
  blurOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.md,
  },
  scriptVisibleToggle: {
    position: 'absolute', top: 0, right: 0, width: 44, height: 44,
    alignItems: 'center', justifyContent: 'center',
  },
  messageBanner: {
    backgroundColor: colors.soft,
    borderRadius: radius.md,
    padding: space.md,
    alignItems: 'center',
  },
  messageText: {
    ...type.small,
    color: colors.primary,
    fontWeight: '700',
  },
  completedSummary: { ...type.small, color: colors.ink, fontWeight: '700' },
  completedAction: { flex: 1, minWidth: 0, minHeight: 44, paddingHorizontal: 4 },
});
