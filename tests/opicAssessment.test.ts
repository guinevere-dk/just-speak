import Database from 'better-sqlite3';
import {
  aggregateMockExamAssessment,
  enforceKoreanMixGuardrail,
  extractOpicAssessmentFromJson,
  fixGradeParticlesInText,
  OpicAssessment,
  parseOpicAssessment,
  withKoreanParticle,
} from '../src/domain/opicAssessment';
import { NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { CURRENT_SCHEMA_VERSION, migrateDatabase } from '../src/data/migrations';
import {
  getMockExamSessionDetail,
  listMockExamSessions,
  updateMockExamItem,
  updateMockExamProgress,
} from '../src/data/mockExams';
import { processAnswerGenerationResponse } from '../src/server/answerGenerationDiagnostics';
import type { AnswerGenerationRequest } from '../src/ai/contracts';

const sampleAssessment = (overrides: Partial<OpicAssessment> = {}): OpicAssessment => ({
  estimatedGrade: 'IH',
  gradeSummary: '자연스러운 연결어와 구체적인 예시로 답변 흐름이 안정적이에요.',
  nextGradeTarget: 'AL',
  nextStepAction: '시제 전환 시 과거 시제 일관성만 더 신경 쓰면 AL에 가까워져요.',
  isMixedKorean: false,
  metrics: {
    volumeDetail: { score: 82, comment: '구체적인 상황과 이유가 잘 드러났어요.' },
    fluency: { score: 84, comment: '문장 연결이 매끄럽고 끊김이 적어요.' },
    accuracy: { score: 78, comment: '핵심 시제와 기본 문법이 안정적이에요.' },
    taskCompletion: { score: 86, comment: '질문 요구사항에 정확히 답했어요.' },
  },
  ...overrides,
});

const baseRequest = (originalStoryText: string, includeAssessment?: boolean): AnswerGenerationRequest => ({
  requestId: 'req_test_opic_1',
  submissionId: 'sub_test_opic_1',
  topicId: 'travel',
  questionFamilyId: 'fam_travel_1',
  variantId: 'var_travel_1',
  promptEn: 'Tell me about a memorable trip you took recently.',
  promptKo: '최근에 다녀온 기억에 남는 여행에 대해 말해 주세요.',
  taskType: 'past_experience',
  originalStoryText,
  requestedStyle: 'simple',
  ...(includeAssessment !== undefined ? { includeAssessment } : {}),
});

describe('OPIc assessment parser, guardrails, and SQLite compatibility', () => {
  test('1. parses valid assessment including AL with nextGradeTarget = null', () => {
    const al = parseOpicAssessment({
      ...sampleAssessment({ estimatedGrade: 'AL', nextGradeTarget: 'IH' as any }),
    });
    expect(al).not.toBeNull();
    expect(al?.estimatedGrade).toBe('AL');
    expect(al?.nextGradeTarget).toBeNull();

    const parsed = parseOpicAssessment(sampleAssessment());
    expect(parsed?.estimatedGrade).toBe('IH');
    expect(parsed?.nextGradeTarget).toBe('AL');
    expect(parsed?.metrics.fluency.score).toBe(84);
  });

  test('2. gracefully falls back to null on missing, legacy, or malformed assessment', () => {
    expect(parseOpicAssessment(null)).toBeNull();
    expect(parseOpicAssessment({ estimatedGrade: 'INVALID' })).toBeNull();
    expect(parseOpicAssessment({ estimatedGrade: 'IM2', gradeSummary: '' })).toBeNull();
    expect(extractOpicAssessmentFromJson(JSON.stringify({ schema_version: '1.1', status: 'ready', answer: 'Hello' }))).toBeNull();
    expect(extractOpicAssessmentFromJson('not-json')).toBeNull();

    // Gateway diagnostics: malformed assessment never breaks coaching output
    const envelope = JSON.stringify({
      output_text: JSON.stringify({
        schema_version: '1.1',
        status: 'ready',
        answer: 'I went to Busan last summer with my friends and had a great time.',
        question_alignment: 'on_question',
        feedback_cards: [
          { type: 'story_flow', title_ko: '이야기 흐름', message_ko: '여행 일정을 잘 설명했어요.' },
        ],
        expressions: [
          {
            english_expression: 'had a great time',
            meaning_ko: '즐거운 시간을 보내다',
            usage_example: 'I went to Busan last summer with my friends and had a great time.',
            source_type: 'ai_suggested_expression',
          },
        ],
        assessment: { estimatedGrade: 'BAD_GRADE' },
      }),
    });
    const res = processAnswerGenerationResponse(envelope, baseRequest('I went to Busan last summer with friends.', true));
    expect(res.diagnostic).toBeUndefined();
    expect(res.output?.answer).toContain('Busan');
    expect(res.output?.assessment).toBeUndefined();
    expect(res.softQualityIssues?.some(i => i.code === 'ASSESSMENT_MALFORMED_FALLBACK')).toBe(true);

    // Old app client without includeAssessment never receives assessment field
    const legacyEnvelope = JSON.stringify({
      output_text: JSON.stringify({
        schema_version: '1.1',
        status: 'ready',
        answer: 'I went to Busan last summer with my friends and had a great time.',
        question_alignment: 'on_question',
        feedback_cards: [
          { type: 'story_flow', title_ko: '이야기 흐름', message_ko: '여행 일정을 잘 설명했어요.' },
        ],
        expressions: [],
        assessment: sampleAssessment(),
      }),
    });
    const legacyRes = processAnswerGenerationResponse(legacyEnvelope, baseRequest('I went to Busan last summer.', undefined));
    expect(legacyRes.output?.assessment).toBeUndefined();
  });

  test('3. Korean-mixed guardrail caps mixed/short speech without false-positive on 2-3 Korean proper nouns', () => {
    // 2-3 Korean proper nouns inside a 35-word English answer should NOT be demoted
    const englishWithProperNouns =
      'Last weekend I visited 강남 with my close friends and we ate 삼겹살 at a famous restaurant near 홍대. After dinner we walked along the street, talked about our work, and had coffee together.';
    const kept = enforceKoreanMixGuardrail(sampleAssessment({ estimatedGrade: 'IH' }), englishWithProperNouns);
    expect(kept.estimatedGrade).toBe('IH');
    expect(kept.isMixedKorean).toBe(false);

    // High Korean ratio (>= 15%) caps at IM2 and adds encouraging summary
    const mixedSpeech =
      'Last weekend 저는 친구들과 함께 부산에 갔어요. The weather was nice 그리고 회를 많이 먹었어요.';
    const cappedMixed = enforceKoreanMixGuardrail(sampleAssessment({ estimatedGrade: 'AL' }), mixedSpeech);
    expect(cappedMixed.estimatedGrade).toBe('IM2');
    expect(cappedMixed.nextGradeTarget).toBe('IM3');
    expect(cappedMixed.isMixedKorean).toBe(true);
    expect(cappedMixed.gradeSummary).toContain('한국어 표현이 섞여 있어');
    expect(cappedMixed.gradeSummary).toContain('IM2');

    // Ultra-short (< 5 English words) caps at NH
    const ultraShort = enforceKoreanMixGuardrail(sampleAssessment({ estimatedGrade: 'IH' }), 'I like coffee.');
    expect(ultraShort.estimatedGrade).toBe('NH');
    expect(ultraShort.metrics.volumeDetail.score).toBeLessThanOrEqual(30);

    // Short English (5..14 words) caps at IM2
    const shortEnglish = enforceKoreanMixGuardrail(
      sampleAssessment({ estimatedGrade: 'AL' }),
      'I usually go to a nearby cafe on weekends and drink iced americano.',
    );
    expect(shortEnglish.estimatedGrade).toBe('IM2');
    expect(shortEnglish.metrics.volumeDetail.score).toBeLessThanOrEqual(55);
  });

  test('4. aggregates mock exam assessments without extra API calls', () => {
    expect(aggregateMockExamAssessment([{ assessment: null }])).toBeNull();

    const summary = aggregateMockExamAssessment([
      { assessment: sampleAssessment({ estimatedGrade: 'IM3', isMixedKorean: false }) },
      {
        assessment: sampleAssessment({
          estimatedGrade: 'IH',
          isMixedKorean: false,
          metrics: {
            volumeDetail: { score: 60, comment: '조금 짧아요.' },
            fluency: { score: 86, comment: '좋아요.' },
            accuracy: { score: 80, comment: '좋아요.' },
            taskCompletion: { score: 88, comment: '좋아요.' },
          },
        }),
      },
    ]);
    expect(summary).not.toBeNull();
    expect(summary?.assessedCount).toBe(2);
    expect(summary?.estimatedGrade).toBe('IH');
    expect(summary?.nextGradeTarget).toBe('AL');
    expect(summary?.metrics.volumeDetail.score).toBe(71);
  });

  test('5. SQLite migration adds nullable assessment columns on pre-P0-1 mock exam tables while keeping user_version=8', async () => {
    const rawDb = new Database(':memory:');
    const db = new NodeDatabaseAdapter(rawDb);
    try {
      await migrateDatabase(db);
      // Simulate pre-P0-1 mock_exam_sessions & mock_exam_items tables without assessment columns
      await db.execAsync(`
        CREATE TABLE mock_exam_sessions (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES local_profiles(id) ON DELETE RESTRICT,
          mode TEXT NOT NULL CHECK (mode IN ('half', 'full')),
          difficulty INTEGER NOT NULL CHECK (difficulty BETWEEN 1 AND 6),
          total_questions INTEGER NOT NULL CHECK (total_questions BETWEEN 1 AND 20),
          current_index INTEGER NOT NULL DEFAULT 0,
          remaining_sec INTEGER NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('in_progress', 'completed', 'canceled')),
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          completed_at TEXT
        );
        CREATE TABLE mock_exam_items (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL REFERENCES mock_exam_sessions(id) ON DELETE CASCADE,
          order_index INTEGER NOT NULL,
          family_id TEXT NOT NULL,
          variant_id TEXT NOT NULL,
          prompt_en TEXT NOT NULL,
          meaning_ko TEXT NOT NULL,
          topic TEXT NOT NULL,
          task_type TEXT NOT NULL,
          section_label TEXT NOT NULL,
          status TEXT NOT NULL CHECK (status IN ('pending', 'recorded', 'analyzing', 'analyzed', 'retry_pending', 'skipped')),
          note_id TEXT,
          learning_record_id TEXT,
          audio_asset_id TEXT,
          duration_ms INTEGER,
          transcript TEXT,
          coaching_summary TEXT,
          replay_count INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL,
          UNIQUE(session_id, order_index)
        );
      `);
      const now = new Date().toISOString();
      await db.runAsync(
        `INSERT INTO local_profiles (id, display_name, created_at, last_active_at) VALUES ('user_1', 'Test', ?, ?)`,
        [now, now],
      );
      await db.runAsync(
        `INSERT INTO mock_exam_sessions (id, user_id, mode, difficulty, total_questions, current_index, remaining_sec, status, created_at, updated_at, completed_at)
         VALUES ('exam_legacy', 'user_1', 'half', 3, 6, 6, 400, 'completed', ?, ?, ?)`,
        [now, now, now],
      );
      await db.runAsync(
        `INSERT INTO mock_exam_items (id, session_id, order_index, family_id, variant_id, prompt_en, meaning_ko, topic, task_type, section_label, status, coaching_summary, replay_count, updated_at)
         VALUES ('exam_legacy_q0', 'exam_legacy', 0, 'fam_1', 'var_1', 'Tell me about your home.', '집에 대해 말해 주세요.', 'home', 'description', '자기소개', 'analyzed', '기존 코칭 요약', 1, ?)`,
        [now],
      );

      // Re-run migrateDatabase idempotently
      await migrateDatabase(db);
      const versionRow = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
      expect(versionRow?.user_version).toBe(CURRENT_SCHEMA_VERSION);
      expect(CURRENT_SCHEMA_VERSION).toBe(8);

      // Legacy rows read cleanly with null assessment fields
      const detail = await getMockExamSessionDetail(db, 'user_1', 'exam_legacy');
      expect(detail?.session.summaryAssessment).toBeNull();
      expect(detail?.items[0].assessment).toBeNull();
      expect(detail?.items[0].coachingSummary).toBe('기존 코칭 요약');

      // New assessment data saves and loads cleanly
      const itemA = sampleAssessment({ estimatedGrade: 'IM3', nextGradeTarget: 'IH' });
      await updateMockExamItem(db, 'user_1', 'exam_legacy', 0, { assessment: itemA });
      const summary = aggregateMockExamAssessment([{ assessment: itemA }])!;
      await updateMockExamProgress(db, 'user_1', 'exam_legacy', { summaryAssessment: summary });

      const updated = await getMockExamSessionDetail(db, 'user_1', 'exam_legacy');
      expect(updated?.items[0].assessment?.estimatedGrade).toBe('IM3');
      expect(updated?.session.summaryAssessment?.estimatedGrade).toBe('IM3');

      const listed = await listMockExamSessions(db, 'user_1', 10);
      expect(listed[0].summaryAssessment?.estimatedGrade).toBe('IM3');
    } finally {
      rawDb.close();
    }
  });

  test('6. Korean batchim particles and auto-correction work for all 7 OPIc grades and metric labels', () => {
    expect(withKoreanParticle('NH', '을/를')).toBe('NH를');
    expect(withKoreanParticle('IL', '을/를')).toBe('IL을');
    expect(withKoreanParticle('IM1', '을/를')).toBe('IM1을');
    expect(withKoreanParticle('IM2', '을/를')).toBe('IM2를');
    expect(withKoreanParticle('IM3', '을/를')).toBe('IM3를');
    expect(withKoreanParticle('IH', '을/를')).toBe('IH를');
    expect(withKoreanParticle('AL', '을/를')).toBe('AL을');
    expect(withKoreanParticle('상위 등급', '을/를')).toBe('상위 등급을');
    expect(withKoreanParticle('발화량 · 상세도', '을/를')).toBe('발화량 · 상세도를');
    expect(withKoreanParticle('발화량 · 상세도', '이/가')).toBe('발화량 · 상세도가');
    expect(withKoreanParticle('유창성 · 연결성', '이/가')).toBe('유창성 · 연결성이');
    expect(withKoreanParticle('유창성 · 연결성', '은/는')).toBe('유창성 · 연결성은');
    expect(withKoreanParticle('과제 수행도', '은/는')).toBe('과제 수행도는');

    expect(
      fixGradeParticlesInText('아래 추천 답변을 익히면 IM2을 노릴 수 있어요. IH은 아직 멀었고 AL를 목표로 하세요.'),
    ).toBe('아래 추천 답변을 익히면 IM2를 노릴 수 있어요. IH는 아직 멀었고 AL을 목표로 하세요.');

    const parsed = parseOpicAssessment(
      sampleAssessment({
        estimatedGrade: 'IM1',
        nextGradeTarget: 'IM2',
        gradeSummary: '한국어 표현이 섞여 있어 현재 실전 기준은 IM1 수준이지만, 아래 추천 답변을 익히면 IM2을 노릴 수 있어요.',
      }),
    );
    expect(parsed?.gradeSummary).toContain('IM2를 노릴 수 있어요.');
  });
});
