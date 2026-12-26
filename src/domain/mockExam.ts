import type { QuestionCatalog } from './questionCatalog';
import type { TaskType } from './types';
import { surveyFamilyIds, SurveyAnswers } from './opicSurvey';
import { estimateSpokenSentences, PracticeGoal } from './practiceGoal';
import { UNEXPECTED_PREP_TOPICS } from '../data/questionPresentation';
import type { MockExamAssessmentSummary, OpicAssessment } from './opicAssessment';
import { findGatewayError } from '../ai/contracts/gatewayError';

export type MockExamMode = 'half' | 'full';
export type MockExamDifficulty = 1 | 2 | 3 | 4 | 5 | 6;
export type MockExamStatus = 'in_progress' | 'completed' | 'canceled';
export type MockExamItemStatus = 'pending' | 'recorded' | 'analyzing' | 'analyzed' | 'retry_pending' | 'skipped';

export interface MockExamSession {
  id: string;
  userId: string;
  mode: MockExamMode;
  difficulty: MockExamDifficulty;
  totalQuestions: number;
  currentIndex: number;
  remainingSec: number;
  status: MockExamStatus;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  summaryAssessment?: MockExamAssessmentSummary | null;
  isFreeTrial?: boolean;
}

export interface MockExamItem {
  id: string;
  sessionId: string;
  orderIndex: number;
  familyId: string;
  variantId: string;
  promptEn: string;
  meaningKo: string;
  topic: string;
  taskType: TaskType;
  sectionLabel: string;
  status: MockExamItemStatus;
  noteId: string | null;
  learningRecordId: string | null;
  audioAssetId: string | null;
  durationMs: number | null;
  transcript: string | null;
  coachingSummary: string | null;
  assessment?: OpicAssessment | null;
  replayCount: number;
  updatedAt: string;
}

export interface MockExamQuestionSeed {
  orderIndex: number;
  familyId: string;
  variantId: string;
  promptEn: string;
  meaningKo: string;
  topic: string;
  taskType: TaskType;
  sectionLabel: string;
}

export interface MockExamSessionSummary {
  session: MockExamSession;
  answeredCount: number;
  analyzedCount: number;
  skippedCount: number;
  summaryAssessment?: MockExamAssessmentSummary | null;
  isFreeTrial?: boolean;
}

export interface MockExamTaskBreakdown {
  taskType: TaskType;
  total: number;
  answered: number;
  avgDurationSec: number;
  avgSentences: number | null;
}

export interface MockExamFlowSummary {
  totalCount: number;
  answeredCount: number;
  analyzedCount: number;
  retryPendingCount: number;
  skippedCount: number;
  totalDurationSec: number;
  avgDurationSec: number;
  totalSentences: number;
  avgSentences: number | null;
  byTaskType: MockExamTaskBreakdown[];
  coachingPoints: string[];
}

export const FREE_TRIAL_QUESTION_COUNT = 2;
export const FREE_TRIAL_DURATION_SECONDS = 300;
export const MOCK_EXAM_SILENT_ASR_REASON =
  '말한 음성이 너무 짧거나 감지되지 않았어요. (AI 코칭 횟수 미차감)';

export function isMockExamSilentAsrFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const stage = (error as { stage?: unknown }).stage;
  if (stage !== 'asr_error') return false;
  const gw = findGatewayError(error);
  if (gw?.code === 'INVALID_UPSTREAM_OUTPUT') return true;
  const msg = String((error as { message?: unknown }).message ?? '');
  return msg.includes('transcript_raw must be a non-empty string');
}

export function mockExamSessionLabel(session: Pick<MockExamSession, 'mode' | 'isFreeTrial'>): string {
  if (session.isFreeTrial) return '무료 2문항 체험';
  return session.mode === 'half' ? '하프 모의시험' : '실전 모의시험';
}

export function shouldUsePaidMockExamTicket(options: {
  isFreeTrial?: boolean;
  isAdmin?: boolean;
  hasTicketForSession?: boolean;
}): boolean {
  if (options.isFreeTrial) return false;
  return !options.isAdmin || Boolean(options.hasTicketForSession);
}

export function buildFreeTrialMockExamQuestions(
  surveyAnswers: SurveyAnswers | null,
  catalog: QuestionCatalog,
  random: () => number = Math.random,
): MockExamQuestionSeed[] {
  const activeVariantsByFamily = new Map<string, typeof catalog.variants[number][]>();
  for (const v of catalog.variants) {
    if (v.selection_status !== 'active') continue;
    const list = activeVariantsByFamily.get(v.family_id) ?? [];
    list.push(v);
    activeVariantsByFamily.set(v.family_id, list);
  }
  const activeFamilies = catalog.families.filter(
    f => f.selection_status === 'active' && (activeVariantsByFamily.get(f.id)?.length ?? 0) > 0,
  );
  const familyMap = new Map(activeFamilies.map(f => [f.id, f]));
  const used = new Set<string>();
  const picked: MockExamQuestionSeed[] = [];

  const pushFamily = (family: typeof activeFamilies[number] | undefined, sectionLabel: string): boolean => {
    if (!family || used.has(family.id) || picked.length >= FREE_TRIAL_QUESTION_COUNT) return false;
    const variants = activeVariantsByFamily.get(family.id) ?? [];
    if (!variants.length) return false;
    const chosen = variants[Math.floor(random() * variants.length) % variants.length];
    used.add(family.id);
    picked.push({
      orderIndex: picked.length,
      familyId: family.id,
      variantId: chosen.id,
      promptEn: chosen.prompt_en,
      meaningKo: chosen.meaning_ko,
      topic: family.topic,
      taskType: family.task_type,
      sectionLabel,
    });
    return true;
  };

  // Q1: Self-introduction
  const intro = familyMap.get('fam_free_time_self_introduction')
    ?? activeFamilies.find(f => f.topic === 'free_time' && f.task_type === 'description');
  pushFamily(intro, '자기소개');

  // Q2: 1 survey-aligned question if survey exists, else 1 everyday default question
  const surveyIds = surveyAnswers ? new Set(surveyFamilyIds(surveyAnswers)) : null;
  const fallbackTopics = ['home', 'neighborhood', 'cafes', 'free_time', 'movies', 'travel'];
  const q2Candidates = shuffleWith(
    activeFamilies.filter(
      f =>
        !used.has(f.id)
        && f.task_type !== 'roleplay'
        && (surveyIds ? surveyIds.has(f.id) : fallbackTopics.includes(f.topic)),
    ),
    random,
  );
  pushFamily(q2Candidates[0], surveyAnswers ? '서베이 체험' : '기본 체험');

  if (picked.length < FREE_TRIAL_QUESTION_COUNT) {
    const fallback = shuffleWith(activeFamilies.filter(f => !used.has(f.id)), random);
    for (const f of fallback) {
      if (picked.length >= FREE_TRIAL_QUESTION_COUNT) break;
      pushFamily(f, '기본 체험');
    }
  }

  return picked;
}

export function mockExamQuestionCount(mode: MockExamMode, difficulty: MockExamDifficulty): number {
  if (mode === 'half') return 6;
  return difficulty <= 2 ? 12 : 15;
}

export function mockExamDurationSeconds(mode: MockExamMode): number {
  return mode === 'half' ? 900 : 2400;
}

function shuffleWith<T>(items: readonly T[], random: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function buildMockExamQuestions(
  mode: MockExamMode,
  difficulty: MockExamDifficulty,
  surveyAnswers: SurveyAnswers | null,
  catalog: QuestionCatalog,
  random: () => number = Math.random,
): MockExamQuestionSeed[] {
  const targetCount = mockExamQuestionCount(mode, difficulty);
  const activeVariantsByFamily = new Map<string, typeof catalog.variants[number][]>();
  for (const v of catalog.variants) {
    if (v.selection_status !== 'active') continue;
    const list = activeVariantsByFamily.get(v.family_id) ?? [];
    list.push(v);
    activeVariantsByFamily.set(v.family_id, list);
  }
  const activeFamilies = catalog.families.filter(f =>
    f.selection_status === 'active' && (activeVariantsByFamily.get(f.id)?.length ?? 0) > 0,
  );
  const familyMap = new Map(activeFamilies.map(f => [f.id, f]));
  const used = new Set<string>();
  const picked: MockExamQuestionSeed[] = [];

  const pushFamily = (family: typeof activeFamilies[number] | undefined, sectionLabel: string): boolean => {
    if (!family || used.has(family.id) || picked.length >= targetCount) return false;
    const variants = activeVariantsByFamily.get(family.id) ?? [];
    if (!variants.length) return false;
    const chosen = variants[Math.floor(random() * variants.length) % variants.length];
    used.add(family.id);
    picked.push({
      orderIndex: picked.length,
      familyId: family.id,
      variantId: chosen.id,
      promptEn: chosen.prompt_en,
      meaningKo: chosen.meaning_ko,
      topic: family.topic,
      taskType: family.task_type,
      sectionLabel,
    });
    return true;
  };

  // Q1: Self-introduction
  const intro = familyMap.get('fam_free_time_self_introduction')
    ?? activeFamilies.find(f => f.topic === 'free_time' && f.task_type === 'description');
  pushFamily(intro, '자기소개');

  // Survey topic candidates
  const surveyIds = surveyAnswers ? new Set(surveyFamilyIds(surveyAnswers)) : null;
  const fallbackTopics = ['home', 'neighborhood', 'cafes', 'movies', 'travel', 'exercise', 'music', 'free_time'];
  const surveyPool = shuffleWith(
    activeFamilies.filter(f =>
      !used.has(f.id)
      && f.task_type !== 'roleplay'
      && (surveyIds ? surveyIds.has(f.id) : fallbackTopics.includes(f.topic)),
    ),
    random,
  );

  // Group survey candidates by topic for combo flow
  const byTopic = new Map<string, typeof activeFamilies[number][]>();
  for (const f of surveyPool) {
    const arr = byTopic.get(f.topic) ?? [];
    arr.push(f);
    byTopic.set(f.topic, arr);
  }
  const topicOrder = shuffleWith([...byTopic.keys()], random);
  const comboTopicsNeeded = mode === 'half' ? 1 : 2;
  let combosAdded = 0;
  for (const topic of topicOrder) {
    if (combosAdded >= comboTopicsNeeded || picked.length >= targetCount) break;
    const candidates = byTopic.get(topic) ?? [];
    let addedForTopic = 0;
    for (const f of candidates) {
      if (addedForTopic >= 3 || picked.length >= targetCount) break;
      if (pushFamily(f, combosAdded === 0 ? '서베이 콤보 A' : '서베이 콤보 B')) addedForTopic++;
    }
    if (addedForTopic > 0) combosAdded++;
  }
  // Top up survey slots if topic pools had fewer than 3 each
  const targetSurveyTotal = mode === 'half' ? 4 : 7;
  for (const f of surveyPool) {
    if (picked.length >= targetSurveyTotal || picked.length >= targetCount) break;
    pushFamily(f, '서베이 주제');
  }

  // Unexpected topic 3-combo in full mode
  if (mode === 'full') {
    const unexpectedPool = shuffleWith(
      activeFamilies.filter(f => !used.has(f.id) && f.task_type !== 'roleplay' && UNEXPECTED_PREP_TOPICS.has(f.topic)),
      random,
    );
    let added = 0;
    for (const f of unexpectedPool) {
      if (added >= 3 || picked.length >= targetCount) break;
      if (pushFamily(f, '돌발 콤보')) added++;
    }
  }

  // Roleplay combo
  const roleplayTarget = mode === 'half' ? 2 : 3;
  const roleplayPool = shuffleWith(
    activeFamilies.filter(f => !used.has(f.id) && f.task_type === 'roleplay'),
    random,
  );
  let rpAdded = 0;
  for (const f of roleplayPool) {
    if (rpAdded >= roleplayTarget || picked.length >= targetCount) break;
    if (pushFamily(f, '롤플레이 콤보')) rpAdded++;
  }

  // Opinion / comparison combo for remaining 15-question / shortfall slots
  const closingPool = shuffleWith(
    activeFamilies.filter(f => !used.has(f.id) && (f.task_type === 'opinion' || f.task_type === 'comparison')),
    random,
  );
  for (const f of closingPool) {
    if (picked.length >= targetCount) break;
    pushFamily(f, '이슈 · 비교');
  }

  // Final safeguard fill from any active non-used families
  for (const f of shuffleWith(activeFamilies.filter(x => !used.has(x.id)), random)) {
    if (picked.length >= targetCount) break;
    pushFamily(f, '추가 문항');
  }

  return picked;
}

export function summarizeMockExamFlow(
  session: MockExamSession,
  items: readonly MockExamItem[],
  goal?: PracticeGoal | null,
): MockExamFlowSummary {
  const totalCount = items.length || session.totalQuestions;
  const answeredItems = items.filter(i => ['recorded', 'analyzing', 'analyzed', 'retry_pending'].includes(i.status));
  const analyzedCount = items.filter(i => i.status === 'analyzed').length;
  const retryPendingCount = items.filter(i => i.status === 'retry_pending').length;
  const skippedCount = items.filter(i => i.status === 'skipped').length;

  const totalDurationSec = answeredItems.reduce(
    (sum, item) => sum + (item.durationMs && item.durationMs > 0 ? Math.round(item.durationMs / 1000) : 0),
    0,
  );
  const avgDurationSec = answeredItems.length ? Math.round(totalDurationSec / answeredItems.length) : 0;

  let sentenceItems = 0;
  let totalSentences = 0;
  for (const item of answeredItems) {
    const count = item.transcript ? estimateSpokenSentences(item.transcript) : null;
    if (count !== null) {
      sentenceItems++;
      totalSentences += count;
    }
  }
  const avgSentences = sentenceItems > 0 ? Math.round((totalSentences / sentenceItems) * 10) / 10 : null;

  const grouped = new Map<TaskType, MockExamItem[]>();
  for (const item of items) {
    const list = grouped.get(item.taskType) ?? [];
    list.push(item);
    grouped.set(item.taskType, list);
  }
  const byTaskType: MockExamTaskBreakdown[] = [...grouped.entries()].map(([taskType, list]) => {
    const answered = list.filter(i => ['recorded', 'analyzing', 'analyzed', 'retry_pending'].includes(i.status));
    const secSum = answered.reduce((s, i) => s + (i.durationMs && i.durationMs > 0 ? Math.round(i.durationMs / 1000) : 0), 0);
    const counts = answered.map(i => (i.transcript ? estimateSpokenSentences(i.transcript) : null)).filter((n): n is number => n !== null);
    return {
      taskType,
      total: list.length,
      answered: answered.length,
      avgDurationSec: answered.length ? Math.round(secSum / answered.length) : 0,
      avgSentences: counts.length ? Math.round((counts.reduce((a, b) => a + b, 0) / counts.length) * 10) / 10 : null,
    };
  });

  const coachingPoints: string[] = [];
  if (skippedCount > 0) {
    coachingPoints.push(`건너뛴 문항이 ${skippedCount}개 있어요. 시험장에서는 완벽하지 않아도 2~3문장이라도 이어서 답하는 습관이 중요해요.`);
  } else if (answeredItems.length === totalCount && totalCount > 0) {
    coachingPoints.push(`${totalCount}문항을 끝까지 건너뛰지 않고 모두 답했어요. 실전 지구력이 아주 좋습니다.`);
  }

  if (answeredItems.length > 0) {
    if (avgDurationSec < 50) {
      coachingPoints.push(`문항당 평균 발화 시간이 ${avgDurationSec}초로 짧은 편이에요. 4단계 뼈대에 이유·감정 2문장을 더 붙여서 1분 10초~1분 30초를 채워 보세요.`);
    } else if (avgDurationSec > 125) {
      coachingPoints.push(`문항당 평균 발화 시간이 ${avgDurationSec}초로 길어요. 실전에서는 1분 30초~2분 안팎으로 핵심만 또렷하게 마무리하는 연습이 효과적입니다.`);
    } else {
      coachingPoints.push(`문항당 평균 발화 시간이 ${avgDurationSec}초로 실전 권장 시간(1분~2분)에 잘 맞아요.`);
    }
  }

  if (goal && avgSentences !== null) {
    if (avgSentences < goal.sentences) {
      coachingPoints.push(`평균 약 ${avgSentences}문장으로 목표(${goal.sentences}문장)보다 조금 적어요. 답변노트 벼락치기 표현을 활용해 마무리 문장을 붙여 보세요.`);
    } else {
      coachingPoints.push(`평균 약 ${avgSentences}문장으로 목표 반(${goal.sentences}문장) 분량을 안정적으로 채웠어요.`);
    }
  }

  const weakType = [...byTaskType]
    .filter(entry => entry.answered > 0)
    .sort((a, b) => a.avgDurationSec - b.avgDurationSec)[0];
  if (weakType && weakType.avgDurationSec > 0 && weakType.avgDurationSec < 60) {
    const labels: Record<TaskType, string> = {
      description: '묘사', routine: '일상·절차', experience: '과거 경험', comparison: '비교',
      problem_solution: '문제 대응', change_over_time: '시간 변화', preference_reason: '선호·이유',
      roleplay: '롤플레이', opinion: '의견·이슈',
    };
    coachingPoints.push(`가장 짧게 답한 유형은 '${labels[weakType.taskType]}'(평균 ${weakType.avgDurationSec}초)입니다. 답변노트에서 이 유형을 집중 복습해 보세요.`);
  }

  if (!coachingPoints.length) {
    coachingPoints.push('응시한 문항들의 녹음이 답변노트에 저장됐어요. 각 문항 코칭을 확인하며 반복 연습해 보세요.');
  }

  return {
    totalCount,
    answeredCount: answeredItems.length,
    analyzedCount,
    retryPendingCount,
    skippedCount,
    totalDurationSec,
    avgDurationSec,
    totalSentences,
    avgSentences,
    byTaskType,
    coachingPoints,
  };
}
