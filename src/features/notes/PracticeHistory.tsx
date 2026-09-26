import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { IDatabase } from '../../data/databaseInterface';
import { AudioAsset, PracticeAttempt, PracticeAttemptAnalysis, AnswerVersion, InitialStory } from '../../domain/types';
import { AudioPlayback } from '../../ui/AudioPlayback';
import { ActionButton, ui } from '../../ui/primitives';
import { AnalysisContent, parseStored } from './FeedbackContent';

export function PracticeHistory({ db, recordId, noteId, active, refresh = 0, legacy = false }: {
  db: IDatabase; recordId?: string; noteId: string; active: boolean; refresh?: number; legacy?: boolean;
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
        const rows = await db.getAllAsync<PracticeAttempt & { type: string }>(legacy
          ? `SELECT a.*,s.type FROM practice_attempts a JOIN practice_sessions s ON s.id=a.session_id WHERE s.note_id=?
             AND NOT EXISTS(SELECT 1 FROM answer_practice_attempts o WHERE o.attempt_id=a.id) ORDER BY a.completed_at DESC`
          : `SELECT a.*,s.type FROM answer_practice_attempts o JOIN practice_attempts a ON a.id=o.attempt_id JOIN practice_sessions s ON s.id=a.session_id
             WHERE o.learning_record_id=? ORDER BY a.completed_at DESC`, [legacy ? noteId : recordId]);
        const allAssets = await db.getAllAsync<AudioAsset>(`SELECT DISTINCT x.* FROM audio_assets x LEFT JOIN practice_attempts a ON a.audio_asset_id=x.id
          LEFT JOIN practice_sessions s ON s.id=a.session_id LEFT JOIN initial_stories i ON i.audio_asset_id=x.id WHERE s.note_id=? OR i.note_id=?`, [noteId, noteId]);
        const saved = await db.getAllAsync<PracticeAttemptAnalysis>(`SELECT p.* FROM practice_attempt_analyses p JOIN practice_attempts a ON a.id=p.practice_attempt_id JOIN practice_sessions s ON s.id=a.session_id WHERE s.note_id=?`, [noteId]);
        const versions = legacy ? await db.getAllAsync<AnswerVersion>('SELECT * FROM answer_versions WHERE note_id=? ORDER BY version_number', [noteId]) : [];
        const initial = legacy ? await db.getFirstAsync<InitialStory>('SELECT * FROM initial_stories WHERE note_id=?', [noteId]) : null;
        const selected = legacy ? await db.getFirstAsync<{ answer_version_id: string }>('SELECT answer_version_id FROM note_current_answers WHERE note_id=?', [noteId]) : null;
        if (current) { setAttempts(rows); setAssets(Object.fromEntries(allAssets.map(a => [a.id, a]))); setAnalyses(saved); setScripts(versions); setStory(initial); setSelectedId(selected?.answer_version_id || null); setError(false); }
      } catch { if (current) setError(true); }
    })(); return () => { current = false; };
  }, [db, recordId, noteId, refresh, legacy]);
  return <View style={{ gap: 12 }}>
    <Text style={ui.heading}>{legacy ? '이전 질문노트 기록' : '연습 기록'}</Text>
    {error ? <Text style={ui.muted}>기록을 불러오지 못했어요. 다시 열어 주세요.</Text> : null}
    {legacy ? <Text style={ui.muted}>제출 답변을 확정할 수 없는 과거 연습은 여기에 보관합니다.</Text> : null}
    {story ? <View style={ui.section}><Text style={ui.heading}>최초 이야기</Text><Text style={ui.muted}>{story.prompt_snapshot}</Text><Text style={ui.body}>{story.story_text}</Text>
      {story.audio_asset_id && assets[story.audio_asset_id] ? <AudioPlayback asset={assets[story.audio_asset_id]} active={active} /> : null}</View> : null}
    {scripts.map(script => <View key={script.id} style={ui.section}><Text style={ui.muted}>{script.version_number}번째 대본{script.id === selectedId ? ' · 이전 선택 대본' : ''}</Text><Text style={ui.body}>{script.content}</Text></View>)}
    {!attempts.length ? <Text style={ui.muted}>아직 연습 기록이 없어요.</Text> : null}
    {attempts.map(attempt => <View key={attempt.id} style={ui.section}>
      <Text style={ui.body}>{attempt.type === 'reading' ? '읽기' : '말하기'} · {attempt.completed_at.slice(0, 10)}</Text>
      {attempt.audio_asset_id && assets[attempt.audio_asset_id] ? <AudioPlayback asset={assets[attempt.audio_asset_id]} active={active} /> : null}
      {analyses.some(a => a.practice_attempt_id === attempt.id) ? <ActionButton variant="quiet" label={expanded === attempt.id ? '저장된 피드백 접기' : '저장된 피드백 보기'} onPress={() => setExpanded(expanded === attempt.id ? null : attempt.id)} /> : null}
      {expanded === attempt.id ? analyses.filter(a => a.practice_attempt_id === attempt.id).map(a => <View key={a.id}><Text style={ui.body}>{a.recall_transcript_raw}</Text><AnalysisContent analysis={parseStored(a.practice_analysis_json)} /></View>) : null}
    </View>)}
  </View>;
}
