/** User-selected coaching goals, never an assessed proficiency or OPIc grade. */
export type PracticeClassId = 1 | 2 | 3 | 4;
export interface PracticeGoal { version: 1; classId: PracticeClassId; seconds: 90; sentences: 6 | 8 | 10 | 12 }
export const PRACTICE_CLASSES = [
  { id: 1, name: '기초반', sentences: 6, title: '한 문장씩, 내 이야기부터', description: '짧은 사실을 한 문장씩.\n한국어가 섞여도 이어가요.', hint: '짧은 사실을 한 문장씩 말해봐요.' },
  { id: 2, name: '초급반', sentences: 8, title: '일상에 이유를 더해요', description: '일상을 설명하고 이유를 붙여요.\n막히는 단어는 쉬운 영어로 바꿔봐요.', hint: '일상과 간단한 이유를 말해봐요.' },
  { id: 3, name: '중급반', sentences: 10, title: '경험을 이야기로 연결해요', description: '구체적인 경험을\n시작부터 마무리까지 연결해요.', hint: '상황, 사건, 결과와 느낌을 연결해봐요.' },
  { id: 4, name: '고급반', sentences: 12, title: '자연스럽게, 나답게', description: '자연스러운 흐름과 유창한 톤으로\n이야기를 전해요.', hint: '반복을 줄이고 자연스럽게 이어가요.' },
] as const;
export function practiceGoal(classId: PracticeClassId): PracticeGoal {
  const item = PRACTICE_CLASSES.find(value => value.id === classId);
  if (!item) throw Error('PRACTICE_GOAL_INVALID');
  return { version: 1, classId, seconds: 90, sentences: item.sentences };
}
export function isPracticeGoal(value: unknown): value is PracticeGoal {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const goal = value as PracticeGoal;
  return goal.version === 1 && goal.seconds === 90 && PRACTICE_CLASSES.some(item => item.id === goal.classId && item.sentences === goal.sentences)
    && Object.keys(goal).sort().join('|') === 'classId|seconds|sentences|version';
}
export function goalClass(goal: PracticeGoal) { return PRACTICE_CLASSES[goal.classId - 1]; }
export function recordingDuration(ms: number | null | undefined): string | null {
  if (!Number.isFinite(ms) || !ms || ms < 0) return null;
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}분 ${seconds % 60}초`;
}
/** Conservative transcript estimate; never an achievement score or an acoustic claim. */
export function estimateSpokenSentences(text: string): number | null {
  if (!text.trim() || /\[(?:inaudible|unintelligible)\]|알아들을 수 없/i.test(text)) return null;
  const units = text.split(/(?<=[.!?。？！])\s*|\n+/).map(unit => unit.trim()).filter(Boolean);
  const seen = new Set<string>();
  for (const unit of units) {
    const normalized = unit.toLowerCase().replace(/[^a-z가-힣0-9\s']/g, '').replace(/\s+/g, ' ').trim();
    const words = normalized.split(' ').filter(Boolean);
    if (words.length >= 2 && /[a-z]/.test(normalized) && !/^(um|uh|hmm|er|ah|okay|ok|yes|no)(\s+(um|uh|hmm|er|ah|okay|ok|yes|no))*$/.test(normalized)) seen.add(normalized);
  }
  return seen.size || null;
}
export interface PracticePacingMetrics {
  durationMs?: number | null;
  spokenSentenceCount?: number | null;
}

export interface ClassLevelUpRecommendation {
  nextClassId: PracticeClassId;
  nextClassName: string;
  nextSentences: number;
  streakCount: number;
}

export function shouldRecommendLevelUp(
  goal: PracticeGoal | null | undefined,
  recent: ReadonlyArray<{ durationMs?: number | null; transcript?: string | null; practiceGoal?: PracticeGoal | null }>,
): ClassLevelUpRecommendation | null {
  if (!goal || !isPracticeGoal(goal) || goal.classId >= 4) return null;
  const matching = recent.filter(entry => entry.practiceGoal?.classId === goal.classId).slice(0, 3);
  if (matching.length < 3) return null;
  const qualified = matching.filter(entry =>
    (entry.durationMs == null || entry.durationMs <= 120_000)
    && (estimateSpokenSentences(entry.transcript ?? '') ?? 0) > goal.sentences,
  );
  if (qualified.length < 3) return null;
  const next = PRACTICE_CLASSES.find(item => item.id === goal.classId + 1);
  if (!next) return null;
  return {
    nextClassId: next.id,
    nextClassName: next.name,
    nextSentences: next.sentences,
    streakCount: 3,
  };
}

export function practiceGoalPrompt(goal: PracticeGoal | null | undefined, metrics?: PracticePacingMetrics | null): string {
  if (!goal) return '';
  if (!isPracticeGoal(goal)) throw Error('PRACTICE_GOAL_INVALID');
  const focus = [
    'Short, complete, simple factual sentences. Korean sentences in the source are allowed starting material; help express their meaning in easy English.',
    'Everyday communication with simple reasons. Replace occasional Korean words with easy English rather than advanced vocabulary.',
    'Concrete supported experiences, with a clear situation, event, outcome and feeling where the question calls for an experience.',
    'Natural spoken phrasing, varied connections, balanced detail and reduced repetition. Fluency is a practice intention, never an assessed acoustic result.',
  ][goal.classId - 1];
  const base = `Learner-selected practice goal: ${goalClass(goal).name}, around ${goal.sentences} meaningful sentences in a 90-second practice window. ${focus} Follow the actual question task; do not force a narrative on description, comparison or roleplay. Preserve the learner's facts. Never invent events, specific personal episodes, places, or people. If the learner's answer is shorter than ${goal.sentences} meaningful sentences, preserve their facts and add natural, general supporting sentences fitting the question (such as a relatable reason, everyday comparison, feeling, or wrap-up frame) so the practice script reaches close to ${goal.sentences} sentences; do not pad mechanically or repeat ideas. Coach concisely in Korean: only necessary high-impact corrections and ONE concrete next action. Do not repeat the goal, judge the learner's class, predict a grade, or claim acoustic fluency, pronunciation or intonation.`;

  const durationSec = metrics?.durationMs != null && Number.isFinite(metrics.durationMs) && metrics.durationMs > 0
    ? Math.round(metrics.durationMs / 1000)
    : null;
  const count = metrics?.spokenSentenceCount != null && Number.isSafeInteger(metrics.spokenSentenceCount) && metrics.spokenSentenceCount >= 0
    ? metrics.spokenSentenceCount
    : null;
  if (durationSec === null && count === null) return base;

  const pacingNotes: string[] = [];
  if (durationSec !== null && durationSec > 120) {
    const expectedForDuration = Math.max(goal.sentences, Math.round(goal.sentences * (durationSec / 90)));
    if (count !== null && count < goal.sentences) {
      pacingNotes.push(`Actual recording took ${durationSec}s (over 120s, expected ~${expectedForDuration} sentences at target pace) with only ~${count} English sentences, which suggests long pauses or Korean/hesitation. Add natural non-fabricated supporting sentences toward ${goal.sentences} sentences and advise aiming first to say core sentences steadily within 90s.`);
    } else {
      pacingNotes.push(`Actual recording took ${durationSec}s (over 120s, vs ${expectedForDuration} proportional target sentences) with ~${count ?? 'unknown'} sentences. Even if the content is solid, advise in Korean to trim and tighten spoken volume toward ~90–120s so key points stay focused in the exam.`);
    }
  } else if (durationSec !== null && durationSec < 90 && count !== null && count < goal.sentences) {
    pacingNotes.push(`Actual recording was ${durationSec}s (<90s) with ~${count}/${goal.sentences} target sentences. Encourage the learner warmly in Korean and add natural, non-fabricated supporting sentences to bring the practice script closer to ${goal.sentences} sentences.`);
  } else if (durationSec !== null && durationSec >= 90 && count !== null && count < goal.sentences) {
    pacingNotes.push(`Actual recording reached ${durationSec}s with ~${count}/${goal.sentences} target sentences. Add natural, non-fabricated supporting sentences toward ${goal.sentences} sentences and advise reducing mid-sentence pauses.`);
  } else if (count !== null && count > goal.sentences) {
    pacingNotes.push(`Learner spoke ~${count} sentences in ${durationSec !== null ? `${durationSec}s` : 'good time'}, exceeding the ${goal.sentences}-sentence target for ${goalClass(goal).name}. Praise this richness concretely in Korean without reducing their substance${goal.classId < 4 ? ', and note that if they keep exceeding the target comfortably, moving up a class is worth considering' : ''}.`);
  } else {
    pacingNotes.push(`Actual pace (~${count ?? '?'} sentences${durationSec !== null ? ` in ${durationSec}s` : ''}) fits the ${goal.sentences}-sentence target; focus coaching on expression clarity, tense, and flow without unnecessary padding.`);
  }
  return `${base}\nPacing calibration: ${pacingNotes.join(' ')}`;
}
