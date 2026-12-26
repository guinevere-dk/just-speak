import {SavedRecordingFeedback} from './SavedRecordingFeedback';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import {getVaultSession} from '../../accounts/learningAccess';
import {AiResultSafety,answerOriginLabel} from './AiResultSafety';
import type {AiReporter} from '../../config/aiSafety';
import { getVaultLearning, authorizeVaultAudio, isVaultDatabaseActive } from '../../accounts/learningAccess';
import { getAudioAssetById } from '../../data/repository';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { ReadingProgress, discardUncoachedAnswerRecord, getReadingProgress, AnswerItem, getAnswerItems, getDefaultPracticeScript, getLearningExpressions, topicLabel } from '../../data/answerLearning';
import { markAnswerSeen } from '../../data/noteIndicators';
import type { SubmissionSummary } from '../../services/submissionJournal';
import { AnswerVersion, AudioAsset } from '../../domain/types';
import { AnswerGenerationOutput, PracticeAnalysisOutput } from '../../ai/contracts';
import { NotePlayback } from '../../services/notePlayback';
import { AudioService } from '../../services/audioService';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import { LeaveGuard, RegisterLeaveGuard } from '../../services/recordingDraft';
import { ActionButton, Icon, PageScroll, Screen, ScreenHeader, ui } from '../../ui/primitives';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';
import { CompactExpressionsList, FeedbackCarousel, parseStored } from './FeedbackContent';
import { OpicAssessmentCard } from './OpicAssessmentCard';
import { parseOpicAssessment } from '../../domain/opicAssessment';
import { buildAnswerComparison } from '../../domain/answerDiff';
import { getReadingMilestoneCopy } from '../../domain/dailyStudy';
import { FeedbackSignal } from './FeedbackSignal';
import { PracticeHistory } from './PracticeHistory';
import {AudioPlayback} from '../../ui/AudioPlayback';
import { SpeechRateControl } from '../../ui/SpeechRateControl';
import { AnswerPractice } from '../practice/AnswerPractice';
import { LevelUpSuggestionBanner, PracticeGoalLabel, RecordingFacts } from '../goals/PracticeGoalLabel';

export function NoteDetailScreen({ surveyPrompt,feedbackBlocked=false,accountExperience,pendingSubmissions,onOpenSubmission,onFeedbackSaved,onFeedbackPending,onOpenProfile,onOpenSubscription,reporter,localOnly=false,db, userId, noteId, learningRecordId, contextIds, active, registerLeaveGuard, onBack, backLabel, onAnswerChange, onDataChange, onNewAnswer }: {
  surveyPrompt?:React.ReactNode;
  feedbackBlocked?:boolean;accountExperience?:AccountExperienceHandle;pendingSubmissions?:SubmissionSummary[];onOpenSubmission?:(job:string)=>void;onFeedbackSaved?:(noteId:string,recordId:string)=>void;onFeedbackPending?:()=>void;onOpenProfile?:()=>void;onOpenSubscription?:()=>void;
  reporter?:AiReporter;localOnly?:boolean; onNewAnswer?:(recordId:string)=>void;
  db: IDatabase; userId: string; noteId: string; learningRecordId?: string | null; contextIds?: string[];
  active: boolean; registerLeaveGuard: RegisterLeaveGuard; onBack: () => void; backLabel?: string;
  onAnswerChange: (noteId: string, recordId: string) => void; onDataChange: () => void;
}) {
  const {width,fontScale}=useWindowDimensions();
  const stackActions=layoutForWindow(width,fontScale).stack;
  const [items, setItems] = useState<AnswerItem[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(false);
  const [script, setScript] = useState<AnswerVersion | null>(null);
  const [audio, setAudio] = useState<AudioAsset | null>(null), [refresh, setRefresh] = useState(0);
  const [isPracticing, setIsPracticing] = useState(false);
  const [isSpeakingScript, setIsSpeakingScript] = useState(false);
  const [isPlayingOriginal, setIsPlayingOriginal] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [showOriginal,setShowOriginal]=useState(false),[moreOpen,setMoreOpen]=useState(false),[practiceMode,setPracticeMode]=useState<'reading'|'speaking'>('speaking'),[readingProgress,setReadingProgress]=useState<ReadingProgress|null>(null);
  const [scriptView, setScriptView] = useState<'script' | 'compare'>('script');
  const [discardBusy, setDiscardBusy] = useState(false);
  const loadEpoch=useRef(0);
  const markedSeen = useRef<Set<string>>(new Set());
  const localGuard = useRef<LeaveGuard | null>(null), moving = useRef(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const playbackSource=useRef({db,asset:audio});playbackSource.current={db,asset:audio};
  const playback = useRef<NotePlayback | null>(null);
  if (!playback.current) playback.current = new NotePlayback({
    speak: text => QuestionSpeechService.speakQuestion(text),
    stopSpeech: () => QuestionSpeechService.stopQuestionSpeech(),
    play: async (uri, beforeLoad, canStart) => {
      const source=playbackSource.current;
      if(getVaultLearning(source.db)){if(!source.asset||source.asset.file_uri!==uri)throw Error('VAULT_ACCESS_DENIED');await authorizeVaultAudio(source.db,source.asset);}
      return AudioService.playAudio(uri,beforeLoad,()=>canStart()&&isVaultDatabaseActive(source.db));
    }, stopAudio: player => AudioService.stopPlayback(player),
  }, state => {
    setIsSpeakingScript(state.kind === 'script'); setIsPlayingOriginal(state.kind === 'original');
    setPlaybackError(state.error);
  });
  const registerPractice = useCallback<RegisterLeaveGuard>(guard => { localGuard.current = guard; }, []);
  const current = items.find(item => item.id === learningRecordId) || (!learningRecordId ? items.find(item => item.note_id === noteId) : null);

  const load = async () => {
    const ticket=++loadEpoch.current,current=()=>ticket===loadEpoch.current&&isVaultDatabaseActive(db);
    try{
      const rows=await getAnswerItems(db,userId);
      const row=rows.find(item=>item.id===learningRecordId)||(!learningRecordId?rows.find(item=>item.note_id===noteId):null);
      const selectedScript=row?await getDefaultPracticeScript(db,row):null;
      let progress:ReadingProgress|null=null;
      try{progress=row&&selectedScript?await getReadingProgress(db,row.id,selectedScript.id):null;}catch{/* Existing notes remain accessible if progress cannot be read. */}
      const originalAudio=row?.audio_asset_id?await getAudioAssetById(db,row.audio_asset_id):null;
      if(!current())return;
      setItems(rows);setScript(selectedScript);setReadingProgress(progress);setAudio(originalAudio);setError(false);
    }catch(error){if(current())throw error;}
  };

  useEffect(() => {
    setLoading(true); setIsPracticing(false);setShowOriginal(false);setMoreOpen(false);setScriptView('script');
    setIsPlayingOriginal(false);
    setIsSpeakingScript(false);
    const work=load(),ticket=loadEpoch.current;
    void work.catch(()=>{if(ticket===loadEpoch.current)setError(true);}).finally(()=>{if(ticket===loadEpoch.current)setLoading(false);});
    return () => {
      loadEpoch.current++;playback.current?.cancel();
    };
  }, [db, noteId, learningRecordId]);

  useEffect(() => {
    setScriptView('script');
  }, [current?.id, script?.id]);

  useEffect(() => {
    if (!active || isPracticing) { playback.current?.cancel(); return; }
    const listener = QuestionSpeechService.addStateListener(event => playback.current?.speechState(event.state));
    const timer = setInterval(() => playback.current?.poll(), 250);
    return () => { listener.remove(); clearInterval(timer); playback.current?.cancel(); };
  }, [active, isPracticing, noteId, learningRecordId]);

  useEffect(() => { markedSeen.current.clear(); }, [db, userId]);

  useEffect(() => {
    if (!active || !current || !current.answer_version_id || markedSeen.current.has(current.id)) return;
    markedSeen.current.add(current.id);
    void markAnswerSeen(db, userId, current.id).then(changed => {
      if (changed && isVaultDatabaseActive(db)) onDataChange();
    }).catch(() => {});
  }, [active, db, userId, current?.id, current?.answer_version_id]);

  useEffect(() => {
    if (!active) return;
    registerLeaveGuard(async () => !localGuard.current || await localGuard.current());
    return () => registerLeaveGuard(null);
  }, [active, registerLeaveGuard]);

  const move = async (action: () => void) => {
    if (moving.current) return;
    moving.current = true;
    try {
      if (localGuard.current && !await localGuard.current()) return;
      playback.current?.cancel();
      await QuestionSpeechService.stopQuestionSpeech();
      setIsPracticing(false);
      action();
    } finally {
      moving.current = false;
    }
  };

  const context = contextIds?.length ? contextIds.map(id => items.find(item => item.id === id)).filter((item): item is AnswerItem => Boolean(item))
    : items.filter(item => item.family_id === current?.family_id);
  const position = context.findIndex(item => item.id === current?.id);

  const switchAnswer = (offset: number) => {
    const next = context[position + offset];
    if (next) void move(() => { onAnswerChange(next.note_id, next.id); });
  };

  const toggleScriptSpeech = async () => {
    if (active && script?.content) await playback.current?.toggle('script', script.content);
  };
  const toggleOriginalPlayback = async () => {
    if (active && audio) await playback.current?.toggle('original', audio.file_uri);
  };

  if (loading) return <Screen><View style={styles.centerContainer}><ActivityIndicator color={colors.primary} /></View></Screen>;
  if (error) return <Screen><ScreenHeader title="답변노트" onBack={onBack} /><View style={styles.errorContainer}><Text style={ui.body}>답변을 불러오지 못했어요. 목록에서 다시 열어 주세요.</Text></View></Screen>;
  if (!current) return <Screen><ScreenHeader title="이전 질문노트" onBack={onBack} /><PageScroll><PracticeHistory reporter={reporter} db={db} noteId={noteId} active={active} legacy /></PageScroll></Screen>;

  const answer = parseStored<AnswerGenerationOutput>(current.answer_generation_json);
  const analysis = parseStored<PracticeAnalysisOutput>(current.practice_analysis_json);
  const assessment = parseOpicAssessment(answer?.assessment);

  const combinedExpressions = getLearningExpressions(current);
  const comparison = script ? buildAnswerComparison(current.transcript_raw, script.content) : null;

  const resumeReading=!!readingProgress&&readingProgress.completed>0&&!readingProgress.finished;
  const canDiscardUncoached = !current.answer_version_id && !current.practice_session_id && !current.practice_attempt_id;
  const familyPending = pendingSubmissions?.filter(sub => sub.familyId === current.family_id && (!sub.sourceRecordId || !items.some(a => a.id === sub.sourceRecordId))) ?? [];
  const confirmDiscardUncoached = () => {
    if (!canDiscardUncoached || discardBusy) return;
    Alert.alert('보관한 녹음 삭제', 'AI 코칭을 완료하지 않은 녹음을 답변노트에서 삭제할까요?\n삭제한 녹음은 복구할 수 없어요.', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setDiscardBusy(true);
            try {
              await discardUncoachedAnswerRecord(db, userId, current.id);
              onDataChange();
              onFeedbackPending?.();
              onBack();
            } catch {
              if (isVaultDatabaseActive(db)) Alert.alert('삭제 실패', '녹음을 삭제하지 못했어요. 다시 시도해 주세요.');
            } finally {
              if (isVaultDatabaseActive(db)) setDiscardBusy(false);
            }
          })();
        },
      },
    ]);
  };

  return (
    <Screen>
      <ScreenHeader title={current.title_ko} onBack={onBack} backLabel={backLabel ?? '답변노트 유형 목록으로 돌아가기'} actions={onNewAnswer?<TouchableOpacity testID="note-more" accessibilityRole="button" accessibilityLabel="답변 메뉴" accessibilityState={{expanded:moreOpen}} style={ui.iconButton} onPress={()=>setMoreOpen(v=>!v)}><Icon name="more-horizontal" color={colors.ink}/></TouchableOpacity>:null} />

      {/* Explicit Answer Navigation Bar (Swipe removed for answers) */}
      {context.length>1?<View style={styles.answerSelectorBar} testID="answer-carousel">
        <TouchableOpacity
          onPress={() => switchAnswer(-1)}
          disabled={position <= 0}
          accessibilityLabel="이전 답변"
          accessibilityRole="button"
          style={[styles.answerNavBtn, position <= 0 && styles.answerNavDisabled]}
          testID="answer-prev"
        >
          <Icon name="chevron-left" size={20} color={position <= 0 ? colors.disabledText : colors.ink} />
        </TouchableOpacity>
        <Text style={styles.answerPositionText} testID="answer-position-text">
          답변 {position + 1} / {context.length}
        </Text>
        <TouchableOpacity
          onPress={() => switchAnswer(1)}
          disabled={position >= context.length - 1}
          accessibilityLabel="다음 답변"
          accessibilityRole="button"
          style={[styles.answerNavBtn, position >= context.length - 1 && styles.answerNavDisabled]}
          testID="answer-next"
        >
          <Icon name="chevron-right" size={20} color={position >= context.length - 1 ? colors.disabledText : colors.ink} />
        </TouchableOpacity>
      </View>:null}

      <PageScroll key={current.id}>
        {familyPending.length && onOpenSubmission ? (
          <View style={[ui.card, { marginBottom: space.md, gap: space.sm }]} testID="note-pending-submissions">
            <Text style={ui.muted}>코칭 미완료 녹음 {familyPending.length}건</Text>
            <ActionButton
              testID="note-open-pending-submission"
              label="미완료 코칭 확인"
              variant="secondary"
              onPress={() => void move(() => onOpenSubmission(familyPending[0].jobId))}
            />
          </View>
        ) : null}
        {onNewAnswer&&moreOpen?<View style={ui.card}><ActionButton testID="note-new-answer" label="새 답변 추가" icon="plus" variant="quiet" onPress={()=>void move(()=>{setMoreOpen(false);onNewAnswer(current.id);})}/></View>:null}
        {/* Compact Context */}
        <View style={styles.questionHeader}>
          <Text style={styles.contextMeta}>
            {topicLabel(current.topic)} · {current.created_at.slice(0, 10)} · 읽기 {current.reading_count} · 말하기 {current.speaking_count}
          </Text>
          <Text style={styles.promptText}>{current.prompt_en}</Text>
          <RecordingFacts durationMs={audio?.duration_ms} transcript={current.transcript_raw} goal={script?.practice_goal}/>
          <LevelUpSuggestionBanner db={db} userId={userId} refreshKey={current.id + ':' + refresh} />
        </View>

        {/* ============================================================ */}
        {/* SECTION 0: 예상 등급 & 4대 역량 요약 (신규 분석 결과 전용) */}
        {/* ============================================================ */}
        {assessment ? <OpicAssessmentCard assessment={assessment} /> : null}

        {/* ============================================================ */}
        {/* SECTION 1: 연습 대본 (Practice Script First) */}
        {/* ============================================================ */}
        <View style={styles.sectionWrap} testID="practice-script-section">
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{script?'연습 대본':'답변 녹음'}</Text>
          </View>

          {isPracticing && script ? (
            <AnswerPractice
                key={current.id + ':' + script.id}
                db={db}
                localOnly={localOnly}
                userId={userId}
                recordId={current.id}
                script={script}
                initialMode={practiceMode}
                readingProgress={readingProgress}
                readingCount={current.reading_count}
                speakingCount={current.speaking_count}
                active={active}
                registerLeaveGuard={registerPractice}
                onSaved={async () => {
                  await load();
                  setRefresh(n => n + 1);
                  onDataChange();
                }}
                onExit={() => setIsPracticing(false)}
            />
          ) : script ? (
            <View style={styles.scriptCard} testID="practice-script-card">
              <Text testID="note-answer-origin" style={ui.muted}>{answerOriginLabel(script.source_type,answer?.provider_metadata?.provider)}</Text>
              <PracticeGoalLabel goal={script.practice_goal} target />
              {comparison ? (
                <View testID="note-script-view-toggle" style={styles.viewSegment}>
                  <TouchableOpacity
                    testID="note-view-script"
                    accessibilityRole="tab"
                    accessibilityState={{ selected: scriptView === 'script' }}
                    onPress={() => setScriptView('script')}
                    style={[styles.viewSegmentBtn, scriptView === 'script' && styles.viewSegmentBtnActive]}
                  >
                    <Text style={[styles.viewSegmentText, scriptView === 'script' && styles.viewSegmentTextActive]}>추천 답변</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    testID="note-view-compare"
                    accessibilityRole="tab"
                    accessibilityState={{ selected: scriptView === 'compare' }}
                    onPress={() => setScriptView('compare')}
                    style={[styles.viewSegmentBtn, scriptView === 'compare' && styles.viewSegmentBtnActive]}
                  >
                    <Text style={[styles.viewSegmentText, scriptView === 'compare' && styles.viewSegmentTextActive]}>내 원문과 비교</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
              {scriptView === 'compare' && comparison ? (
                comparison.mode === 'word_diff' ? (
                  <View style={styles.diffWrap}>
                    <Text style={styles.diffLegend}>빨간 취소선: 내 표현 · 초록 강조: 다듬은 표현</Text>
                    <Text testID="note-diff-word" style={styles.scriptText}>
                      {comparison.segments.map((seg, idx) => (
                        <Text
                          key={idx}
                          style={
                            seg.kind === 'removed'
                              ? styles.diffRemoved
                              : seg.kind === 'added'
                                ? styles.diffAdded
                                : undefined
                          }
                        >
                          {idx > 0 ? ' ' : ''}
                          {seg.text}
                        </Text>
                      ))}
                    </Text>
                  </View>
                ) : (
                  <View testID="note-diff-stacked" style={styles.stackedWrap}>
                    <View style={styles.stackedOriginalBox}>
                      <Text style={styles.stackedLabel}>내가 말한 원문</Text>
                      <Text style={styles.stackedOriginalText}>{comparison.originalText}</Text>
                    </View>
                    <Text style={styles.stackedArrow}>↓ AI가 완성한 영어 답변</Text>
                    <View style={styles.stackedImprovedBox}>
                      <Text style={styles.stackedImprovedText}>{comparison.improvedText}</Text>
                    </View>
                  </View>
                )
              ) : (
                <Text style={styles.scriptText}>{script.content}</Text>
              )}

              {playbackError ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" testID="note-playback-error" style={ui.body}>{playbackError}</Text> : null}
              {readingProgress ? (
                <View style={styles.readingProgressGroup}>
                  <Text testID="note-reading-progress" style={ui.muted}>읽기 {readingProgress.completed} / 10{readingProgress.finished?' · 대본 없이 말해 볼까요?':''}</Text>
                  <Text testID="note-reading-milestone" style={styles.readingMilestone}>{getReadingMilestoneCopy(readingProgress.completed)}</Text>
                </View>
              ) : <Text style={ui.muted}>읽기 진척을 확인하지 못했어요.</Text>}
              {/* Controls row: Listen to script, Listen to original recording, Start practice */}
              <View testID="note-script-actions" style={styles.scriptFooter}>
                <View testID="note-audio-actions" style={[styles.audioActionGroup,{flexWrap:'wrap'}]}>
                  <TouchableOpacity
                    onPress={() => void toggleScriptSpeech()}
                    accessibilityRole="button"
                    accessibilityLabel={isSpeakingScript ? '대본 듣기 중지' : '대본 듣기'}
                    style={styles.iconActionBtn}
                    testID="script-listen-btn"
                  >
                    <Icon name={isSpeakingScript ? 'volume-x' : 'volume-2'} size={18} color={colors.ink} />
                    <Text style={styles.iconActionLabel}>대본 듣기</Text>
                  </TouchableOpacity>

                  <SpeechRateControl
                    compact
                    testIDPrefix="note-speech-rate"
                    onChange={() => {
                      if (isSpeakingScript && script?.content) {
                        playback.current?.cancel();
                        void playback.current?.toggle('script', script.content);
                      }
                    }}
                  />

                  {audio ? (
                    <TouchableOpacity
                      onPress={() => void toggleOriginalPlayback()}
                      accessibilityRole="button"
                      accessibilityLabel={isPlayingOriginal ? '내 녹음 중지' : '내 녹음 듣기'}
                      style={styles.iconActionBtn}
                      testID="my-recording-listen-btn"
                    >
                      <Icon name={isPlayingOriginal ? 'pause' : 'play'} size={18} color={colors.ink} />
                      <Text style={styles.iconActionLabel}>내 녹음 듣기</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                <View style={[styles.practiceActions,stackActions&&styles.scriptFooterStack]}>
                <ActionButton style={{flex:stackActions?undefined:1}} testID="practice-reading-start" label={resumeReading?'읽기 이어하기':'읽기'} variant={resumeReading?'primary':'secondary'} onPress={()=>{playback.current?.cancel();setPracticeMode('reading');setIsPracticing(true);}}/>
                <ActionButton
                  label="말하기"
                  accessibilityLabel="대본 없이 말하기"
                  icon="mic"
                  variant={resumeReading?'secondary':'primary'}
                  onPress={() => { playback.current?.cancel();setPracticeMode('speaking'); setIsPracticing(true); }}
                  testID="practice-start-btn"
                  style={[styles.practiceBtn,{flex:stackActions?undefined:1},stackActions&&styles.practiceBtnStack]}
                />
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.noScriptCard}>
              <Text style={styles.sectionTitle}>내 녹음</Text>
              {audio?<AudioPlayback asset={audio} active={active} authorize={asset=>authorizeVaultAudio(db,asset)}/>:<Text style={styles.noScriptText}>녹음 파일을 확인하지 못했어요.</Text>}
            </View>
          )}
        </View>

        {current.id==='local_learning_'+current.audio_asset_id&&!current.answer_version_id&&audio&&getVaultSession(db)?.snapshot.ownerKey!=='guest'&&getVaultSession(db)&&onFeedbackSaved?<SavedRecordingFeedback key={current.id} vault={getVaultSession(db)!} recordId={current.id} experience={accountExperience} active={active&&!feedbackBlocked} registerLeaveGuard={registerPractice} onSaved={onFeedbackSaved} onPending={onFeedbackPending??(()=>{})} onOpenProfile={onOpenProfile??(()=>{})} onOpenSubscription={onOpenSubscription??(()=>{})}/>:null}
        {canDiscardUncoached?<ActionButton testID="note-discard-uncoached" label="녹음 삭제" variant="quiet" busy={discardBusy} disabled={discardBusy} onPress={confirmDiscardUncoached} style={{marginTop:space.sm}}/>:null}
        {current.transcript_raw?<View style={ui.section}>
          <TouchableOpacity testID="note-original-toggle" accessibilityRole="button" accessibilityLabel={showOriginal?'내 원문 접기':'내 원문 보기'} accessibilityState={{expanded:showOriginal}} style={styles.historyToggle} onPress={()=>setShowOriginal(v=>!v)}><Text style={styles.historyToggleText}>내 원문</Text><Icon name={showOriginal?'chevron-up':'chevron-down'} size={18}/></TouchableOpacity>
          {showOriginal?<View testID="note-original-comparison" style={{gap:space.md}}><Text style={ui.body}>{current.transcript_raw}</Text></View>:null}
        </View>:null}

        {/* ============================================================ */}
        {/* SECTION 2: 피드백 (Feedback Carousel) */}
        {/* ============================================================ */}
        {answer||analysis?<View style={styles.sectionWrap}>

          <FeedbackCarousel analysis={analysis} answer={answer} />
          {surveyPrompt}
          {!localOnly?<FeedbackSignal db={db} userId={userId} recordId={current.id} answer={answer} />:null}
        </View>:null}

        {/* ============================================================ */}
        {/* SECTION 3: 익힐 표현 (Compact Expressions List) */}
        {/* ============================================================ */}
        {combinedExpressions.length?<View style={styles.sectionWrap}>
          <CompactExpressionsList expressions={combinedExpressions} />
        </View>:null}

        {/* ============================================================ */}
        {/* Past Attempts Accordion (Compact, Unobtrusive) */}
        {/* ============================================================ */}
        {script||current.reading_count+current.speaking_count>0?<View style={styles.historyWrap}>
          <TouchableOpacity
            style={styles.historyToggle}
            onPress={() => setShowHistory(!showHistory)}
            accessibilityRole="button"
            accessibilityLabel={showHistory ? '지난 연습 기록 접기' : '지난 연습 기록 보기'}
          >
            <Text style={styles.historyToggleText}>
              연습 기록 {current.reading_count + current.speaking_count}
            </Text>
            <Icon name={showHistory ? 'chevron-up' : 'chevron-down'} size={16} color={colors.muted} />
          </TouchableOpacity>
          {showHistory ? (
            <View style={styles.historyContent}>
              <PracticeHistory reporter={reporter} db={db} noteId={current.note_id} recordId={current.id} active={active} refresh={refresh} />
            </View>
          ) : null}
        </View>:null}
        <AiResultSafety compact key={current.id} contextKey={current.id} active={active} answer={answer} analysis={analysis} reporter={reporter}/>
      </PageScroll>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorContainer: {
    padding: space.lg,
  },
  answerSelectorBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.lineSubtle,
    backgroundColor: colors.surface,
  },
  answerNavBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  answerNavDisabled: {
    opacity: 0.3,
  },
  answerPositionText: {
    ...type.small,
    fontWeight: '700',
    color: colors.ink,
    fontVariant: ['tabular-nums'],
  },
  questionHeader: {
    marginBottom: space.sm,
    gap: 4,
  },
  contextMeta: {
    ...type.caption,
    color: colors.muted,
  },
  promptText: {
    ...type.title,
    fontSize: 18,
    lineHeight: 26,
    color: colors.ink,
  },
  sectionWrap: {
    marginTop: space.xl,
    gap: space.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  sectionTitle: {
    ...type.heading,
    fontSize: 16,
    color: colors.ink,
  },
  scriptCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    gap: space.md,
  },
  scriptText: {
    fontSize: 17,
    lineHeight: 28,
    color: colors.ink,
    letterSpacing: -0.2,
  },
  viewSegment: {
    flexDirection: 'row',
    backgroundColor: colors.soft,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
    alignSelf: 'flex-start',
  },
  viewSegmentBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.full,
    justifyContent: 'center',
  },
  viewSegmentBtnActive: {
    backgroundColor: colors.ink,
  },
  viewSegmentText: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: colors.muted,
  },
  viewSegmentTextActive: {
    color: colors.surface,
    fontWeight: '700',
  },
  diffWrap: { gap: space.xs },
  diffLegend: { fontSize: 11, lineHeight: 16, color: colors.muted },
  diffRemoved: {
    backgroundColor: colors.dangerSoft,
    color: colors.danger,
    textDecorationLine: 'line-through',
  },
  diffAdded: {
    backgroundColor: colors.successSoft,
    color: colors.success,
    fontWeight: '700',
  },
  stackedWrap: { gap: space.xs },
  stackedOriginalBox: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.md,
    gap: 4,
  },
  stackedLabel: { fontSize: 11, lineHeight: 16, fontWeight: '700', color: colors.muted },
  stackedOriginalText: { fontSize: 15, lineHeight: 23, color: colors.inkSubtle },
  stackedArrow: { fontSize: 12, lineHeight: 17, fontWeight: '700', color: colors.success, textAlign: 'center', marginVertical: 2 },
  stackedImprovedBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.success,
    padding: space.md,
  },
  stackedImprovedText: { fontSize: 16, lineHeight: 25, color: colors.ink, fontWeight: '500' },
  readingProgressGroup: { gap: 2 },
  readingMilestone: { fontSize: 12, lineHeight: 17, fontWeight: '600', color: colors.accentButton },
  practiceActions: { flexDirection: 'row', gap: space.sm, alignItems: 'stretch' },
  scriptFooter: {
    flexDirection: 'column',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: space.md,
    gap: space.sm,
  },
  scriptFooterStack: { flexDirection: 'column', alignItems: 'stretch' },
  audioActionGroupStack: { flexDirection: 'column', alignItems: 'stretch' },
  practiceBtnStack: { alignSelf: 'stretch' },
  audioActionGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  iconActionBtn: {
    minHeight: 48,
    minWidth: 48,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: space.xs,
    paddingHorizontal: space.xs,
  },
  iconActionLabel: {
    ...type.caption,
    flexShrink: 1,
    fontWeight: '600',
    color: colors.ink,
  },
  practiceBtn: {
    minHeight: 50,
    paddingHorizontal: space.lg,
  },
  noScriptCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
    alignItems: 'center',
    gap: space.md,
  },
  noScriptText: {
    ...type.body,
    color: colors.muted,
    textAlign: 'center',
  },
  historyWrap: {
    marginTop: space.lg,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
  },
  historyToggle: {
    minHeight:48,    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: space.sm,
  },
  historyToggleText: {
    ...type.small,
    fontWeight: '600',
    color: colors.muted,
  },
  historyContent: {
    marginTop: space.xs,
  },
});
