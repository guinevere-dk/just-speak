export const OPIC_GRADES = ['NH', 'IL', 'IM1', 'IM2', 'IM3', 'IH', 'AL'] as const;
export type OpicGrade = (typeof OPIC_GRADES)[number];

export type OpicMetricKey = 'volumeDetail' | 'fluency' | 'accuracy' | 'taskCompletion';

export interface OpicMetricScore {
  score: number;
  comment: string;
}

export interface OpicAssessmentMetrics {
  volumeDetail: OpicMetricScore;
  fluency: OpicMetricScore;
  accuracy: OpicMetricScore;
  taskCompletion: OpicMetricScore;
}

export interface OpicAssessment {
  estimatedGrade: OpicGrade;
  gradeSummary: string;
  nextGradeTarget: OpicGrade | null;
  nextStepAction: string;
  isMixedKorean: boolean;
  metrics: OpicAssessmentMetrics;
}

export interface MockExamAssessmentSummary extends OpicAssessment {
  assessedCount: number;
}

export const OPIC_METRIC_LABELS: Record<OpicMetricKey, { title: string; subtitle: string }> = {
  volumeDetail: { title: '발화량 · 상세도', subtitle: '답변 길이, 구체적 예시·묘사' },
  fluency: { title: '유창성 · 연결성', subtitle: '문장 연결, 자연스러운 흐름' },
  accuracy: { title: '문법 · 시제 일관성', subtitle: '과거/현재/미래 시제 및 문법' },
  taskCompletion: { title: '과제 수행도', subtitle: '질문 핵심 요구사항 충족' },
};

export const OPIC_METRIC_ORDER: readonly OpicMetricKey[] = [
  'volumeDetail',
  'fluency',
  'accuracy',
  'taskCompletion',
];

export function hasKoreanBatchim(term: string): boolean {
  const cleaned = term.trim().replace(/[)\]"'”’.,!?~\s]+$/g, '');
  if (!cleaned) return false;
  const upper = cleaned.toUpperCase();
  if (upper === 'IL' || upper === 'IM1' || upper === 'AL') return true;
  if (upper === 'NH' || upper === 'IM2' || upper === 'IM3' || upper === 'IH') return false;
  for (let i = cleaned.length - 1; i >= 0; i--) {
    const code = cleaned.charCodeAt(i);
    if (code >= 0xac00 && code <= 0xd7a3) {
      return (code - 0xac00) % 28 !== 0;
    }
    if (/[0-9]/.test(cleaned[i])) {
      return '013678'.includes(cleaned[i]);
    }
  }
  return false;
}

export function withKoreanParticle(term: string, pair: '을/를' | '이/가' | '은/는'): string {
  const batchim = hasKoreanBatchim(term);
  const [withBatchim, withoutBatchim] = pair.split('/') as [string, string];
  return `${term}${batchim ? withBatchim : withoutBatchim}`;
}

export function fixGradeParticlesInText(text: string): string {
  return text.replace(
    /\b(NH|IL|IM1|IM2|IM3|IH|AL)(을|를|이|가|은|는)(?=[\s.,!?'"”’)\]]|$)/g,
    (_match, grade: OpicGrade, particle: string) => {
      if (particle === '을' || particle === '를') return withKoreanParticle(grade, '을/를');
      if (particle === '이' || particle === '가') return withKoreanParticle(grade, '이/가');
      return withKoreanParticle(grade, '은/는');
    },
  );
}

export function isOpicGrade(value: unknown): value is OpicGrade {
  return typeof value === 'string' && (OPIC_GRADES as readonly string[]).includes(value);
}

export function opicGradeIndex(grade: OpicGrade): number {
  return OPIC_GRADES.indexOf(grade);
}

export function nextOpicGrade(grade: OpicGrade): OpicGrade | null {
  const idx = opicGradeIndex(grade);
  if (idx < 0 || idx >= OPIC_GRADES.length - 1) return null;
  return OPIC_GRADES[idx + 1];
}

function clampScore(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function parseMetric(raw: unknown): OpicMetricScore | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const score = clampScore(obj.score);
  const comment = typeof obj.comment === 'string' ? obj.comment.trim() : '';
  if (score === null || !comment) return null;
  return { score, comment };
}

/**
 * Strict runtime parser with safe null fallback.
 * Never throws; returns null if any required field is missing or malformed.
 */
export function parseOpicAssessment(raw: unknown): OpicAssessment | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!isOpicGrade(obj.estimatedGrade)) return null;

  const rawSummary = typeof obj.gradeSummary === 'string' ? obj.gradeSummary.trim() : '';
  const rawAction = typeof obj.nextStepAction === 'string' ? obj.nextStepAction.trim() : '';
  const gradeSummary = fixGradeParticlesInText(rawSummary);
  const nextStepAction = fixGradeParticlesInText(rawAction);
  if (!gradeSummary || !nextStepAction) return null;
  if (typeof obj.isMixedKorean !== 'boolean') return null;

  let nextGradeTarget: OpicGrade | null;
  if (obj.estimatedGrade === 'AL') {
    nextGradeTarget = null;
  } else if (isOpicGrade(obj.nextGradeTarget) && opicGradeIndex(obj.nextGradeTarget) > opicGradeIndex(obj.estimatedGrade)) {
    nextGradeTarget = obj.nextGradeTarget;
  } else if (obj.nextGradeTarget === null || obj.nextGradeTarget === undefined || isOpicGrade(obj.nextGradeTarget)) {
    nextGradeTarget = nextOpicGrade(obj.estimatedGrade);
  } else {
    return null;
  }

  if (!obj.metrics || typeof obj.metrics !== 'object' || Array.isArray(obj.metrics)) return null;
  const metricsObj = obj.metrics as Record<string, unknown>;
  const volumeDetail = parseMetric(metricsObj.volumeDetail);
  const fluency = parseMetric(metricsObj.fluency);
  const accuracy = parseMetric(metricsObj.accuracy);
  const taskCompletion = parseMetric(metricsObj.taskCompletion);
  if (!volumeDetail || !fluency || !accuracy || !taskCompletion) return null;

  return {
    estimatedGrade: obj.estimatedGrade,
    gradeSummary,
    nextGradeTarget,
    nextStepAction,
    isMixedKorean: obj.isMixedKorean,
    metrics: { volumeDetail, fluency, accuracy, taskCompletion },
  };
}

export function extractOpicAssessmentFromJson(answerGenerationJson: string | null | undefined): OpicAssessment | null {
  if (!answerGenerationJson || answerGenerationJson === 'null') return null;
  try {
    const parsed = JSON.parse(answerGenerationJson);
    return parseOpicAssessment(parsed?.assessment);
  } catch {
    return null;
  }
}

export function parseMockExamAssessmentSummary(raw: unknown): MockExamAssessmentSummary | null {
  if (typeof raw === 'string') {
    if (!raw.trim() || raw === 'null') return null;
    try {
      return parseMockExamAssessmentSummary(JSON.parse(raw));
    } catch {
      return null;
    }
  }
  const base = parseOpicAssessment(raw);
  if (!base) return null;
  const obj = raw as Record<string, unknown>;
  const assessedCount = typeof obj.assessedCount === 'number' && Number.isSafeInteger(obj.assessedCount) && obj.assessedCount > 0
    ? obj.assessedCount
    : 1;
  return { ...base, assessedCount };
}

export interface SpeechLanguageStats {
  hangulChars: number;
  latinChars: number;
  koreanCharRatio: number;
  koreanWordCount: number;
  englishWordCount: number;
  totalWordCount: number;
}

const HANGUL_CHAR_RE = /[\uAC00-\uD7A3\u3131-\u318E]/g;
const LATIN_CHAR_RE = /[A-Za-z]/g;
const HAS_HANGUL_RE = /[\uAC00-\uD7A3\u3131-\u318E]/;
const HAS_LATIN_RE = /[A-Za-z]/;

export function analyzeSpeechLanguage(text: string | null | undefined): SpeechLanguageStats {
  const safe = typeof text === 'string' ? text.trim() : '';
  if (!safe) {
    return { hangulChars: 0, latinChars: 0, koreanCharRatio: 0, koreanWordCount: 0, englishWordCount: 0, totalWordCount: 0 };
  }
  const hangulChars = (safe.match(HANGUL_CHAR_RE) ?? []).length;
  const latinChars = (safe.match(LATIN_CHAR_RE) ?? []).length;
  const letterTotal = hangulChars + latinChars;
  const koreanCharRatio = letterTotal > 0 ? hangulChars / letterTotal : 0;

  const words = safe.split(/\s+/).filter(Boolean);
  let koreanWordCount = 0;
  let englishWordCount = 0;
  for (const w of words) {
    if (HAS_HANGUL_RE.test(w)) {
      koreanWordCount++;
    } else if (HAS_LATIN_RE.test(w)) {
      englishWordCount++;
    }
  }

  return {
    hangulChars,
    latinChars,
    koreanCharRatio,
    koreanWordCount,
    englishWordCount,
    totalWordCount: words.length,
  };
}

/**
 * Deterministic guardrail for Korean-mixed or ultra-short learner speech:
 * - Ratio-based check avoids false-positive demotion on 2-3 Korean proper nouns in English.
 * - Ultra-short (< 5 English words): caps grade at NH.
 * - Korean-mixed (koreanCharRatio >= 0.15 OR (koreanWordCount >= 4 && koreanWordRatio >= 0.12))
 *   OR short English (< 15 English words): caps grade at IM2.
 */
export function enforceKoreanMixGuardrail(
  assessment: OpicAssessment,
  originalStoryText: string | null | undefined,
): OpicAssessment {
  const stats = analyzeSpeechLanguage(originalStoryText);
  const koreanWordRatio = stats.totalWordCount > 0 ? stats.koreanWordCount / stats.totalWordCount : 0;
  const isKoreanMixedByRatio =
    stats.koreanCharRatio >= 0.15 || (stats.koreanWordCount >= 4 && koreanWordRatio >= 0.12);
  const isUltraShort = stats.englishWordCount < 5;
  const isShortEnglish = stats.englishWordCount < 15;

  const isMixedKorean = assessment.isMixedKorean || isKoreanMixedByRatio || (stats.koreanWordCount > 0 && isUltraShort);

  let maxAllowedIndex = OPIC_GRADES.length - 1;
  if (isUltraShort) {
    maxAllowedIndex = opicGradeIndex('NH');
  } else if (isKoreanMixedByRatio || isShortEnglish) {
    maxAllowedIndex = opicGradeIndex('IM2');
  }

  const currentIdx = opicGradeIndex(assessment.estimatedGrade);
  const wasCapped = currentIdx > maxAllowedIndex;
  const estimatedGrade: OpicGrade = wasCapped ? OPIC_GRADES[maxAllowedIndex] : assessment.estimatedGrade;
  const nextGradeTarget = nextOpicGrade(estimatedGrade);

  let gradeSummary = assessment.gradeSummary;
  if (isMixedKorean && (wasCapped || !gradeSummary.includes('한국어'))) {
    const targetLabel = nextGradeTarget ?? '상위 등급';
    gradeSummary = `한국어 표현이 섞여 있어 현재 실전 기준은 ${estimatedGrade} 수준이지만, 아래 추천 답변을 익히면 ${withKoreanParticle(targetLabel, '을/를')} 노릴 수 있어요.`;
  } else if (isUltraShort && wasCapped) {
    gradeSummary = `영어 발화량이 매우 짧아 현재 실전 기준은 ${estimatedGrade} 수준이지만, 아래 추천 답변으로 문장을 늘리면 ${withKoreanParticle(nextGradeTarget ?? 'IL', '을/를')} 노릴 수 있어요.`;
  } else if (isShortEnglish && wasCapped) {
    gradeSummary = `영어 발화량이 짧아 현재 실전 기준은 ${estimatedGrade} 수준이에요. 아래 추천 답변처럼 이유와 예시를 덧붙이면 ${withKoreanParticle(nextGradeTarget ?? 'IM3', '을/를')} 노릴 수 있어요.`;
  }

  const metrics: OpicAssessmentMetrics = {
    volumeDetail: {
      ...assessment.metrics.volumeDetail,
      score: isUltraShort
        ? Math.min(assessment.metrics.volumeDetail.score, 30)
        : isShortEnglish
          ? Math.min(assessment.metrics.volumeDetail.score, 55)
          : assessment.metrics.volumeDetail.score,
    },
    fluency: { ...assessment.metrics.fluency },
    accuracy: { ...assessment.metrics.accuracy },
    taskCompletion: { ...assessment.metrics.taskCompletion },
  };

  return {
    estimatedGrade,
    gradeSummary,
    nextGradeTarget,
    nextStepAction: assessment.nextStepAction,
    isMixedKorean,
    metrics,
  };
}

const WEAKEST_METRIC_ACTIONS: Record<OpicMetricKey, string> = {
  volumeDetail: '모든 답변에 구체적인 예시 1가지와 이유·느낌 1문장을 덧붙여 발화량을 늘려 보세요.',
  fluency: '문장 사이를 because, actually, so 같은 연결어로 이어 끊김 없이 말해 보세요.',
  accuracy: '과거 경험 질문에서는 과거 시제, 일상·묘사 질문에서는 현재 시제를 끝까지 유지해 보세요.',
  taskCompletion: '질문이 묻는 핵심(묘사·경험·비교·요청)에 첫 두 문장 안에서 바로 답해 보세요.',
};

const METRIC_TIER_COMMENTS: Record<OpicMetricKey, { high: string; mid: string; low: string }> = {
  volumeDetail: {
    high: '구체적인 묘사와 예시가 전반적으로 풍부해요.',
    mid: '핵심 내용은 담겼지만 예시·느낌을 조금 더 늘리면 좋아요.',
    low: '답변 길이가 짧아 구체적인 상황·이유 보강이 필요해요.',
  },
  fluency: {
    high: '문장 연결과 말하기 흐름이 자연스럽게 이어졌어요.',
    mid: '전반적으로 무난하지만 연결어 활용을 늘리면 더 매끄러워요.',
    low: '발화 끊김이나 한국어 혼용을 줄이고 짧은 영어 덩어리로 이어 보세요.',
  },
  accuracy: {
    high: '시제와 핵심 문법이 전반적으로 안정적이에요.',
    mid: '의미 전달은 되지만 시제 일치와 기본 문법을 다듬으면 좋아요.',
    low: '핵심 동사 시제와 기본 어순을 짧은 문장으로 정확히 연습해 보세요.',
  },
  taskCompletion: {
    high: '질문 유형별 핵심 요구사항을 잘 충족했어요.',
    mid: '대체로 질문에 맞지만 요구 포인트를 더 선명하게 짚으면 좋아요.',
    low: '질문이 요구하는 핵심 내용에 먼저 답하는 연습이 필요해요.',
  },
};

function commentForScore(key: OpicMetricKey, score: number): string {
  const tier = METRIC_TIER_COMMENTS[key];
  if (score >= 78) return tier.high;
  if (score >= 55) return tier.mid;
  return tier.low;
}

/**
 * Deterministic aggregation of per-item assessments into a single mock exam diagnosis
 * with zero extra LLM calls.
 */
export function aggregateMockExamAssessment(
  items: readonly { assessment?: OpicAssessment | null }[],
): MockExamAssessmentSummary | null {
  const valid = items
    .map(item => item.assessment ?? null)
    .filter((a): a is OpicAssessment => a !== null);
  if (!valid.length) return null;

  const avgGradeIdx = valid.reduce((sum, a) => sum + opicGradeIndex(a.estimatedGrade), 0) / valid.length;
  let finalIdx = Math.max(0, Math.min(OPIC_GRADES.length - 1, Math.round(avgGradeIdx)));

  const mixedCount = valid.filter(a => a.isMixedKorean).length;
  const isMixedKorean = mixedCount > 0 && mixedCount / valid.length >= 0.3;
  if (isMixedKorean && finalIdx > opicGradeIndex('IM2')) {
    finalIdx = opicGradeIndex('IM2');
  }

  const estimatedGrade = OPIC_GRADES[finalIdx];
  const nextGradeTarget = nextOpicGrade(estimatedGrade);

  const avgMetric = (key: OpicMetricKey): OpicMetricScore => {
    const score = Math.round(valid.reduce((sum, a) => sum + a.metrics[key].score, 0) / valid.length);
    return { score, comment: commentForScore(key, score) };
  };

  const metrics: OpicAssessmentMetrics = {
    volumeDetail: avgMetric('volumeDetail'),
    fluency: avgMetric('fluency'),
    accuracy: avgMetric('accuracy'),
    taskCompletion: avgMetric('taskCompletion'),
  };

  let weakest: OpicMetricKey = 'volumeDetail';
  let strongest: OpicMetricKey = 'taskCompletion';
  for (const key of OPIC_METRIC_ORDER) {
    if (metrics[key].score < metrics[weakest].score) weakest = key;
    if (metrics[key].score > metrics[strongest].score) strongest = key;
  }

  const strongestLabel = OPIC_METRIC_LABELS[strongest].title;
  const weakestLabel = OPIC_METRIC_LABELS[weakest].title;

  let gradeSummary: string;
  if (isMixedKorean) {
    gradeSummary = `일부 문항에 한국어 표현이 섞여 현재 종합 기준은 ${estimatedGrade} 수준이지만, 추천 답변을 익히면 ${withKoreanParticle(nextGradeTarget ?? '상위 등급', '을/를')} 노릴 수 있어요.`;
  } else if (estimatedGrade === 'AL') {
    gradeSummary = `분석된 ${valid.length}문항 전반에서 ${withKoreanParticle(strongestLabel, '이/가')} 뛰어나 최고 등급(AL) 수준을 유지하고 있어요.`;
  } else {
    gradeSummary = `분석된 ${valid.length}문항 기준 ${withKoreanParticle(strongestLabel, '은/는')} 안정적이며, ${withKoreanParticle(weakestLabel, '을/를')} 보강하면 ${nextGradeTarget} 달성에 가까워져요.`;
  }

  const nextStepAction =
    estimatedGrade === 'AL'
      ? '돌발·롤플레이 문항에서도 지금처럼 구체적 예시와 자연스러운 연결어를 꾸준히 유지해 보세요.'
      : WEAKEST_METRIC_ACTIONS[weakest];

  return {
    estimatedGrade,
    gradeSummary,
    nextGradeTarget,
    nextStepAction,
    isMixedKorean,
    assessedCount: valid.length,
    metrics,
  };
}
