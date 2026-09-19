/**
 * contracts.test.ts
 * AI 파이프라인 계약 런타임 검증 및 가상 프로바이더 테스트 (v1.0)
 */

import {
  validateTranscriptionOutput,
  validateAnswerGenerationOutput,
  validatePracticeAnalysisOutput,
  validateTelemetryLog,
  checkNoAdministrativeFields,
  AnswerGenerationRequest,
  PracticeAnalysisRequest,
} from '../../src/ai/contracts';
import { FakeAiQualityProvider } from '../../src/ai/adapters/fakeAiQualityProvider';
import { checkStyleFactEquivalence } from '../../src/ai/evaluation/rubric';

describe('P1A AI Pipeline Contracts & Runtime Validation', () => {
  const fakeProvider = new FakeAiQualityProvider({ simulatedLatencyMs: 25 });

  describe('1. Schema Version & Status Enforcement', () => {
    test('validator rejects invalid schema_version', () => {
      const invalid = validateAnswerGenerationOutput({
        schema_version: '2.0',
        status: 'ready',
        answer: 'Valid answer',
      });
      expect(invalid.valid).toBe(false);
      expect(invalid.errors).toContain('schema_version must be "1.0"');
    });

    test('validator rejects invalid status value', () => {
      const invalid = validateTranscriptionOutput({
        schema_version: '1.0',
        status: 'unexpected_random_status',
      });
      expect(invalid.valid).toBe(false);
      expect(invalid.errors.some(e => e.includes('Invalid status'))).toBe(true);
    });

    test('provider failure != ready', async () => {
      const failingProvider = new FakeAiQualityProvider({ mode: 'simulate_failure' });
      const result = await failingProvider.generateAnswer({
        requestId: 'req-fail-01',
        promptEn: 'Tell me about vacation',
        taskType: 'past_experience',
        originalStoryText: 'I went nowhere.',
        requestedStyle: 'simple',
      });

      expect(result.status).toBe('failed');
      expect(result.answer).toBeUndefined();
      const validated = validateAnswerGenerationOutput(result);
      expect(validated.valid).toBe(true); // Status failed is a valid schema state
      expect(result.status).not.toBe('ready'); // But definitely NOT ready
    });

    test('malformed response from provider is rejected by validator', async () => {
      const malformedProvider = new FakeAiQualityProvider({ mode: 'simulate_malformed' });
      const result = await malformedProvider.generateAnswer({
        requestId: 'req-mal-01',
        promptEn: 'Tell me about vacation',
        taskType: 'past_experience',
        originalStoryText: 'Story',
        requestedStyle: 'simple',
      });

      const validated = validateAnswerGenerationOutput(result);
      expect(validated.valid).toBe(false);
      expect(validated.errors).toContain('expressions array cannot exceed 3 items');
    });
  });

  describe('2. Expression Item Constraints (max 3)', () => {
    test('accepts <= 3 expressions', () => {
      const valid = validateAnswerGenerationOutput({
        schema_version: '1.0',
        status: 'ready',
        answer: 'A concise sample answer.',
        expressions: [
          { english_expression: 'take off', meaning_ko: '이륙하다', usage_example: 'Plane takes off.', source_type: 'ai_suggested_expression' },
          { english_expression: 'look forward to', meaning_ko: '기대하다', usage_example: 'I look forward to it.', source_type: 'user_actual_expression' },
        ],
      });
      expect(valid.valid).toBe(true);
      expect(valid.errors).toHaveLength(0);
    });

    test('rejects > 3 expressions', () => {
      const invalid = validateAnswerGenerationOutput({
        schema_version: '1.0',
        status: 'ready',
        answer: 'Answer',
        expressions: [
          { english_expression: 'e1', meaning_ko: 'm1', usage_example: 'u1', source_type: 'user_actual_expression' },
          { english_expression: 'e2', meaning_ko: 'm2', usage_example: 'u2', source_type: 'user_actual_expression' },
          { english_expression: 'e3', meaning_ko: 'm3', usage_example: 'u3', source_type: 'user_actual_expression' },
          { english_expression: 'e4', meaning_ko: 'm4', usage_example: 'u4', source_type: 'user_actual_expression' },
        ],
      });
      expect(invalid.valid).toBe(false);
      expect(invalid.errors).toContain('expressions array cannot exceed 3 items');
    });
  });

  describe('3. Evidence Grounding in Coach Notes & Corrections', () => {
    const request: AnswerGenerationRequest = {
      requestId: 'req-01',
      promptEn: 'Describe your hometown',
      taskType: 'description',
      originalStoryText: 'I grew up in Busan near the beach.',
      requestedStyle: 'simple',
    };

    test('accepts coach note with quote actually present in user story', () => {
      const valid = validateAnswerGenerationOutput(
        {
          schema_version: '1.0',
          status: 'ready',
          answer: 'I was raised in Busan near the ocean.',
          coach_notes: [
            {
              kind: 'story_flow',
              message_ko: '출신 지역과 바다 위치를 명확히 제시했습니다.',
              evidence_source: 'user_input',
              evidence_quote: 'Busan near the beach',
              origin: 'user_expression',
            },
          ],
        },
        request
      );
      expect(valid.valid).toBe(true);
    });

    test('rejects coach note with quote NOT present in user story', () => {
      const invalid = validateAnswerGenerationOutput(
        {
          schema_version: '1.0',
          status: 'ready',
          answer: 'I was raised in Busan near the ocean.',
          coach_notes: [
            {
              kind: 'story_flow',
              message_ko: '서울에 대한 이야기를 잘 하셨습니다.',
              evidence_source: 'user_input',
              evidence_quote: 'lived in Seoul', // Not in request.originalStoryText
              origin: 'user_expression',
            },
          ],
        },
        request
      );
      expect(invalid.valid).toBe(false);
      expect(invalid.errors.some(e => e.includes('does not exist in user originalStoryText'))).toBe(true);
    });

    describe('Coach note evidence grounding invariant (exact verbatim contiguous substring)', () => {
      const recommendedAnswer = 'I usually go to the park on weekends.';

      const buildOutput = (evidenceQuotes: string[]): any => ({
        schema_version: '1.0',
        status: 'ready',
        answer: recommendedAnswer,
        coach_notes: evidenceQuotes.map((quote, idx) => ({
          kind: 'expression_tip' as const,
          message_ko: `코치 피드백 ${idx + 1}`,
          evidence_source: 'recommended_answer' as const,
          evidence_quote: quote,
          origin: 'ai_suggestion' as const,
        })),
      });

      test('PASS: exact contiguous substring "go to the park"', () => {
        const result = validateAnswerGenerationOutput(buildOutput(['go to the park']));
        expect(result.valid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });

      test('FAIL: word substitution "go to a park"', () => {
        const result = validateAnswerGenerationOutput(buildOutput(['go to a park']));
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('does not exist in generated answer'))).toBe(true);
      });

      test('FAIL: paraphrase "usually visit the park"', () => {
        const result = validateAnswerGenerationOutput(buildOutput(['usually visit the park']));
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('does not exist in generated answer'))).toBe(true);
      });

      test('FAIL: ellipsis truncation "go to the park..."', () => {
        const result = validateAnswerGenerationOutput(buildOutput(['go to the park...']));
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('does not exist in generated answer'))).toBe(true);
      });

      test('FAIL: non-contiguous words "I go to the park"', () => {
        const result = validateAnswerGenerationOutput(buildOutput(['I go to the park']));
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('does not exist in generated answer'))).toBe(true);
      });

      test('multi-note output: PASS when all quotes are exact substrings', () => {
        const result = validateAnswerGenerationOutput(buildOutput(['go to the park', 'on weekends']));
        expect(result.valid).toBe(true);
        expect(result.errors).toHaveLength(0);
      });

      test('multi-note output: FAIL when even one quote is non-existent', () => {
        const result = validateAnswerGenerationOutput(buildOutput(['go to the park', 'on weekdays']));
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('"on weekdays" does not exist in generated answer'))).toBe(true);
      });
    });

    test('practice analysis rejects correction with non-existent quote in used transcript', () => {
      const practiceReq: PracticeAnalysisRequest = {
        requestId: 'req-prac-01',
        presentedQuestionSnapshot: {
          variantId: 'var-01',
          promptEn: 'Tell me about your job',
          taskType: 'description',
        },
        transcriptUsed: {
          type: 'raw',
          text: 'I work at software company as developer.',
        },
        rawTranscriptText: 'I work at software company as developer.',
        answerVersionUsed: {
          id: 'ans-01',
          answerText: 'I work as a software engineer.',
        },
        helpState: 'script_hidden',
      };

      const invalid = validatePracticeAnalysisOutput(
        {
          schema_version: '1.0',
          status: 'ready',
          question_fit: 'well_matched',
          evidence_backed_corrections: [
            {
              kind: 'grammar_error',
              original_quote: 'I was an astronaut in NASA', // Nonexistent!
              suggested_correction: 'I am an engineer',
              reason_ko: '없는 사실',
            },
          ],
        },
        practiceReq
      );

      expect(invalid.valid).toBe(false);
      expect(invalid.errors.some(e => e.includes('does not exist in the analyzed transcript'))).toBe(true);
    });
  });

  describe('4. Administrative Field Guard (Zero AI Intrusion)', () => {
    test('checkNoAdministrativeFields detects forbidden keys in output', () => {
      const dirtyOutput = {
        schema_version: '1.0',
        status: 'ready',
        answer: 'Some answer',
        practice_count: 5, // Forbidden!
        price: 12900,      // Forbidden!
        user_id: 'usr_123' // Forbidden!
      };

      const errors = checkNoAdministrativeFields(dirtyOutput, 'Test');
      expect(errors).toHaveLength(3);
      expect(errors.some(e => e.includes('practice_count'))).toBe(true);
      expect(errors.some(e => e.includes('price'))).toBe(true);
      expect(errors.some(e => e.includes('user_id'))).toBe(true);
    });

    test('fake provider never returns administrative fields', async () => {
      const output = await fakeProvider.generateAnswer({
        requestId: 'req-admin-01',
        promptEn: 'Test question',
        taskType: 'description',
        originalStoryText: 'Original user story',
        requestedStyle: 'simple',
      });

      const errors = checkNoAdministrativeFields(output, 'FakeProviderOutput');
      expect(errors).toHaveLength(0);
      expect((output as any).round_number).toBeUndefined();
      expect((output as any).session_id).toBeUndefined();
      expect((output as any).billing_status).toBeUndefined();
    });
  });

  describe('5. Telemetry & Privacy Safeguard', () => {
    test('telemetry validation passes for valid telemetry log', () => {
      const valid = validateTelemetryLog({
        provider: 'fake-provider',
        model: 'model-v1',
        operation: 'answer_generation',
        started_at: new Date().toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: 150,
        retry_count: 0,
        success_or_failure: 'success',
        schema_validation_result: 'passed',
      });
      expect(valid.valid).toBe(true);
    });

    test('telemetry validation rejects raw transcript / story leaks', () => {
      const leakyTelemetry = {
        provider: 'fake-provider',
        model: 'model-v1',
        operation: 'transcription',
        started_at: new Date().toISOString(),
        finished_at: new Date().toISOString(),
        latency_ms: 150,
        retry_count: 0,
        success_or_failure: 'success',
        schema_validation_result: 'passed',
        raw_text: 'Private user utterance that should not be logged', // Leaked!
      };
      const result = validateTelemetryLog(leakyTelemetry);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('Sensitive text key'))).toBe(true);
    });
  });

  describe('6. Simple vs Rich Style Fact Equivalence', () => {
    test('simple and rich generated answers preserve identical facts', async () => {
      const reqSimple: AnswerGenerationRequest = {
        requestId: 'req-sim-01',
        promptEn: 'Tell me about your vacation',
        taskType: 'past_experience',
        originalStoryText: 'We planned to go to Italy for honeymoon, but canceled due to Covid.',
        requestedStyle: 'simple',
      };
      const reqRich: AnswerGenerationRequest = {
        ...reqSimple,
        requestedStyle: 'rich',
      };

      const simpleOutput = await fakeProvider.generateAnswer(reqSimple);
      const richOutput = await fakeProvider.generateAnswer(reqRich);

      expect(simpleOutput.status).toBe('ready');
      expect(richOutput.status).toBe('ready');
      expect(simpleOutput.answer).toBeDefined();
      expect(richOutput.answer).toBeDefined();

      // Ensure style texts differ in wording
      expect(simpleOutput.answer).not.toBe(richOutput.answer);

      // Verify facts remain identical
      const requiredFacts = ['Italy', 'honeymoon'];
      const forbiddenInferences = ['went to Rome', 'had pasta in Italy'];

      const equivalence = checkStyleFactEquivalence(
        simpleOutput.answer!,
        richOutput.answer!,
        requiredFacts,
        forbiddenInferences
      );
      expect(equivalence.valid).toBe(true);
      expect(equivalence.errors).toHaveLength(0);
    });
  });
});
