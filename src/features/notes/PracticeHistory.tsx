import {AiResultSafety} from './AiResultSafety';
import { PracticeGoalLabel } from '../goals/PracticeGoalLabel';
import type {AiReporter} from '../../config/aiSafety';
import { getVaultLearning, authorizeVaultAudio } from '../../accounts/learningAccess';
import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AudioAsset, PracticeAttempt, PracticeAttemptAnalysis, AnswerVersion, InitialStory } from '../../domain/types';
import { AudioPlayback } from '../../ui/AudioPlayback';
import { ActionButton, ui } from '../../ui/primitives';
import { colors as designColors, shadows } from '../../theme/tokens';
import { colors, radius, space, type } from '../../ui/theme';
import { AnalysisContent, parseStored } from './FeedbackContent';

export function PracticeHistory({ reporter,db, recordId, noteId, active, refresh = 0, legacy = false }: {
  reporter?:AiReporter;db: IDatabase; recordId?: string; noteId: string; active: boolean; refresh?: number; legacy?: boolean;
}) {
  const [attempts, setAttempts] = useState<(PracticeAttempt & { type: string })[]>([]);
  const [assets, setAssets] = useState<Record<string, AudioAsset>>({});
  const [analyses, setAnalyses] = useState<PracticeAttemptAnalysis[]>([]);
  const [scripts, setScripts] = useState<AnswerVersion[]>([]);
  const [story, setStory] = useState<InitialStory | null>(null), [selectedId, setSelectedId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null), [error, setError] = useState(false);

  useEffect(() => {
    let current = true;
    void (async () => {
      try {
        const scoped=getVaultLearning(db);
        const history=scoped?await scoped.getPracticeHistory(noteId,recordId,legacy):null;
        let rows:(PracticeAttempt & {type:string})[],allAssets:AudioAsset[],saved:PracticeAttemptAnalysis[],versions:AnswerVersion[],initial:InitialStory|null,selected:{answer_version_id:string}|null;
        if(history){
          rows=history.attempts as (PracticeAttempt & {type:string})[];allAssets=history.assets;saved=history.analyses;
          versions=legacy?history.scripts:[];initial=legacy?history.initial:null;selected=history.selected?{answer_version_id:history.selected.id}:null;
        }else{
        rows = await db.getAllAsync<PracticeAttempt & { type: string }>(legacy
          ? `SELECT a.*,s.type FROM practice_attempts a JOIN practice_sessions s ON s.id=a.session_id WHERE s.note_id=?
             AND NOT EXISTS(SELECT 1 FROM answer_practice_attempts o WHERE o.attempt_id=a.id) ORDER BY a.completed_at DESC`
          : `SELECT a.*,s.type FROM answer_practice_attempts o JOIN practice_attempts a ON a.id=o.attempt_id JOIN practice_sessions s ON s.id=a.session_id
             WHERE o.learning_record_id=? ORDER BY a.completed_at DESC`, [legacy ? noteId : recordId]);
        allAssets = await db.getAllAsync<AudioAsset>(`SELECT DISTINCT x.* FROM audio_assets x LEFT JOIN practice_attempts a ON a.audio_asset_id=x.id
          LEFT JOIN practice_sessions s ON s.id=a.session_id LEFT JOIN initial_stories i ON i.audio_asset_id=x.id WHERE s.note_id=? OR i.note_id=?`, [noteId, noteId]);
        saved = await db.getAllAsync<PracticeAttemptAnalysis>(`SELECT p.* FROM practice_attempt_analyses p JOIN practice_attempts a ON a.id=p.practice_attempt_id JOIN practice_sessions s ON s.id=a.session_id WHERE s.note_id=?`, [noteId]);
        versions = legacy ? await db.getAllAsync<AnswerVersion>('SELECT * FROM answer_versions WHERE note_id=? ORDER BY version_number', [noteId]) : [];
        initial = legacy ? await db.getFirstAsync<InitialStory>('SELECT * FROM initial_stories WHERE note_id=?', [noteId]) : null;
        selected = legacy ? await db.getFirstAsync<{ answer_version_id: string }>('SELECT answer_version_id FROM note_current_answers WHERE note_id=?', [noteId]) : null;
        }
        if (current) {
          setAttempts(rows);
          setAssets(Object.fromEntries(allAssets.map(a => [a.id, a])));
          setAnalyses(saved);
          setScripts(versions);
          setStory(initial);
          setSelectedId(selected?.answer_version_id || null);
          setError(false);
        }
      } catch { if (current) setError(true); }
    })();
    return () => { current = false; };
  }, [db, recordId, noteId, refresh, legacy]);

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>{legacy ? '이전 질문노트 기록' : '연습 기록'}</Text>
      {error ? <Text style={styles.errorText}>기록을 불러오지 못했어요. 다시 열어 주세요.</Text> : null}
      {legacy ? <Text style={styles.legacyCaption}>제출 답변을 확정할 수 없는 과거 연습은 여기에 보관합니다.</Text> : null}

      {story ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>최초 이야기</Text>
          <Text style={styles.promptSnapshot}>{story.prompt_snapshot}</Text>
          <Text style={styles.storyText}>{story.story_text}</Text>
          {story.audio_asset_id && assets[story.audio_asset_id] ? (
            <AudioPlayback authorize={asset=>authorizeVaultAudio(db,asset)} asset={assets[story.audio_asset_id]} active={active} />
          ) : null}
        </View>
      ) : null}

      {scripts.map(script => (
        <View key={script.id} style={styles.card}>
          <PracticeGoalLabel goal={script.practice_goal} target />
          <Text style={styles.scriptHeader}>
            {script.version_number}번째 대본{script.id === selectedId ? ' · 이전 선택 대본' : ''}
          </Text>
          <Text style={styles.scriptContent}>{script.content}</Text>
        </View>
      ))}

      {!attempts.length && !story && !scripts.length ? (
        <Text style={styles.emptyText}>아직 연습 기록이 없어요.</Text>
      ) : null}

      {attempts.map(attempt => {
        const isReading = attempt.type === 'reading';
        return (
          <View key={attempt.id} style={styles.attemptCard}>
            <View style={styles.attemptHeader}>
              <View style={[styles.typeBadge, isReading ? styles.readingBadge : styles.speakingBadge]}>
                <Text style={[styles.typeBadgeText, isReading ? styles.readingText : styles.speakingText]}>
                  {isReading ? '읽기' : '말하기'}
                </Text>
              </View>
              <Text style={styles.dateText}>{attempt.completed_at.slice(0, 10)}</Text>
            </View>
            {attempt.audio_asset_id && assets[attempt.audio_asset_id] ? (
              <AudioPlayback authorize={asset=>authorizeVaultAudio(db,asset)} asset={assets[attempt.audio_asset_id]} active={active} />
            ) : null}
            {analyses.some(a => a.practice_attempt_id === attempt.id) ? (
              <ActionButton
                variant="quiet"
                label={expanded === attempt.id ? '저장된 코칭 접기' : '저장된 코칭 보기'}
                icon={expanded === attempt.id ? 'chevron-up' : 'chevron-down'}
                onPress={() => setExpanded(expanded === attempt.id ? null : attempt.id)}
              />
            ) : null}
            {expanded === attempt.id ? (
              analyses.filter(a => a.practice_attempt_id === attempt.id).map(a => (
                <View key={a.id} style={styles.savedFeedback}>
                  <Text style={styles.transcriptText}>{a.recall_transcript_raw}</Text>
                  <AnalysisContent analysis={parseStored(a.practice_analysis_json)} />
                  <AiResultSafety compact contextKey={a.id} analysis={parseStored(a.practice_analysis_json)} reporter={reporter} active={active}/>
                </View>
              ))
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: space.md,
  },
  heading: {
    ...type.heading,
    color: colors.ink,
  },
  errorText: {
    ...type.small,
    color: colors.danger,
  },
  legacyCaption: {
    ...type.caption,
    color: colors.muted,
  },
  emptyText: {
    ...type.small,
    color: colors.muted,
  },
  card: {
    backgroundColor: colors.surfaceSubtle,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
  },
  cardTitle: {
    ...type.subheading,
    color: colors.ink,
  },
  promptSnapshot: {
    ...type.caption,
    color: colors.muted,
  },
  storyText: {
    ...type.body,
    color: colors.ink,
  },
  scriptHeader: {
    ...type.caption,
    color: colors.primary,
    fontWeight: '700',
  },
  scriptContent: {
    ...type.body,
    color: colors.ink,
  },
  attemptCard: {
    backgroundColor: designColors.bgSurface,
    borderRadius: radius.md,
    borderWidth: 0,
    padding: space.md,
    gap: space.sm,
    ...shadows.card,
  },
  attemptHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  typeBadge: {
    paddingHorizontal: space.sm + 2,
    paddingVertical: 2,
    borderRadius: radius.full,
  },
  readingBadge: {
    backgroundColor: colors.soft,
  },
  speakingBadge: {
    backgroundColor: colors.successSoft,
  },
  typeBadgeText: {
    ...type.caption,
    fontWeight: '700',
  },
  readingText: {
    color: colors.primary,
  },
  speakingText: {
    color: colors.success,
  },
  dateText: {
    ...type.caption,
    color: colors.muted,
  },
  savedFeedback: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
    paddingTop: space.sm,
    gap: space.sm,
  },
  transcriptText: {
    ...type.body,
    fontStyle: 'italic',
    color: colors.inkSubtle,
  },
});
