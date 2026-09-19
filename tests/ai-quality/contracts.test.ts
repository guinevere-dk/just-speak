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
  splitDeterministicSentences,
  resolveEvidenceQuote,
  materializeAnswerGeneration,
  ModelAnswerGenerationV2,
  EvidenceRef,
} from '../../src/ai/contracts';
import {
  ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2,
  normalizeStructuredOutputSchemaForProvider,
  buildProviderAnswerGenerationSchema,
} from '../../src/ai/benchmark/stage1Runner.v1';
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

    describe('Evidence Reference Contract V2 (Deterministic Grounding & Local Materialization)', () => {
      const userStory = '원래 작년에 이탈리아로 신혼여행 가려고 비행기표까지 끊었었는데, 갑자기 코로나가 심해져서 결국 취소했어요. 그래서 대신 제주도로 3박 4일 다녀왔습니다.';
      const recommendedSentences = [
        'I go to the park on weekends.',
        'It helps me relax.',
      ];

      test('splitDeterministicSentences: splits sentences into verbatim contiguous substrings', () => {
        const sentences = splitDeterministicSentences(userStory);
        expect(sentences).toHaveLength(2);
        expect(sentences[0]).toBe('원래 작년에 이탈리아로 신혼여행 가려고 비행기표까지 끊었었는데, 갑자기 코로나가 심해져서 결국 취소했어요.');
        expect(sentences[1]).toBe('그래서 대신 제주도로 3박 4일 다녀왔습니다.');
        expect(userStory.includes(sentences[0])).toBe(true);
        expect(userStory.includes(sentences[1])).toBe(true);

        expect(splitDeterministicSentences('')).toEqual([]);
        expect(splitDeterministicSentences('   ')).toEqual([]);
      });

      test('PASS: recommended_answer reference resolves to sentence index 0 verbatim', () => {
        const ref: EvidenceRef = { source: 'recommended_answer', sentence_index: 0 };
        const res = resolveEvidenceQuote(ref, recommendedSentences, []);
        expect(res.valid).toBe(true);
        expect(res.quote).toBe('I go to the park on weekends.');
      });

      test('PASS: user_story sentence reference resolves to user story sentence verbatim', () => {
        const userStorySentences = splitDeterministicSentences(userStory);
        const ref: EvidenceRef = { source: 'user_story', sentence_index: 1 };
        const res = resolveEvidenceQuote(ref, recommendedSentences, userStorySentences);
        expect(res.valid).toBe(true);
        expect(res.quote).toBe('그래서 대신 제주도로 3박 4일 다녀왔습니다.');
        expect(userStory.includes(res.quote!)).toBe(true);
      });

      test('FAIL: negative sentence_index is strictly rejected', () => {
        const ref = { source: 'recommended_answer', sentence_index: -1 };
        const res = resolveEvidenceQuote(ref, recommendedSentences, []);
        expect(res.valid).toBe(false);
        expect(res.error).toContain('invalid sentence_index');
      });

      test('FAIL: out-of-range sentence_index is strictly rejected', () => {
        const ref = { source: 'recommended_answer', sentence_index: 5 };
        const res = resolveEvidenceQuote(ref, recommendedSentences, []);
        expect(res.valid).toBe(false);
        expect(res.error).toContain('out of range');
      });

      test('FAIL: unknown evidence source is strictly rejected', () => {
        const ref = { source: 'external_knowledge', sentence_index: 0 };
        const res = resolveEvidenceQuote(ref, recommendedSentences, []);
        expect(res.valid).toBe(false);
        expect(res.error).toContain('unknown evidence source');
      });

      test('FAIL: empty referenced sentence is strictly rejected', () => {
        const ref = { source: 'recommended_answer', sentence_index: 1 };
        const res = resolveEvidenceQuote(ref, ['Non-empty sentence.', '   '], []);
        expect(res.valid).toBe(false);
        expect(res.error).toContain('empty');
      });

      test('materializeAnswerGeneration: successfully materializes V2 model output to product DTO', () => {
        const modelOutput: ModelAnswerGenerationV2 = {
          schema_version: '2.0',
          status: 'ready',
          recommended_answer_sentences: recommendedSentences,
          coach_notes: [
            {
              kind: 'expression_tip',
              message_ko: '주말에 공원에 간다는 표현입니다.',
              evidence_ref: { source: 'recommended_answer', sentence_index: 0 },
              origin: 'ai_suggestion',
            },
          ],
          follow_up_question: 'What do you usually do at the park?',
        };

        const result = materializeAnswerGeneration(modelOutput, userStory);
        expect(result.valid).toBe(true);
        expect(result.productOutput).toBeDefined();
        expect(result.productOutput?.schema_version).toBe('1.0');
        expect(result.productOutput?.answer).toBe('I go to the park on weekends. It helps me relax.');
        expect(result.productOutput?.coach_notes).toHaveLength(1);
        expect(result.productOutput?.coach_notes?.[0].evidence_quote).toBe('I go to the park on weekends.');
        expect(result.productOutput?.coach_notes?.[0].evidence_source).toBe('recommended_answer');

        // Grounding invariant: quote MUST be verbatim contiguous substring
        expect(result.productOutput?.answer?.includes(result.productOutput.coach_notes![0].evidence_quote!)).toBe(true);
      });

      test('model cannot inject alternate quote: rejects coach_notes containing evidence_quote', () => {
        const modelOutputWithInjectedQuote = {
          schema_version: '2.0',
          status: 'ready',
          recommended_answer_sentences: recommendedSentences,
          coach_notes: [
            {
              kind: 'expression_tip',
              message_ko: '임의 인용문 주입 시도',
              evidence_ref: { source: 'recommended_answer', sentence_index: 0 },
              evidence_quote: 'injected quote from model',
              origin: 'ai_suggestion',
            },
          ],
        };

        const result = materializeAnswerGeneration(modelOutputWithInjectedQuote, userStory);
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('must not contain evidence_quote in V2 contract'))).toBe(true);
      });

      test('model cannot inject top-level evidence_quote', () => {
        const modelOutputWithTopLevelQuote = {
          schema_version: '2.0',
          status: 'ready',
          recommended_answer_sentences: recommendedSentences,
          evidence_quote: 'top level injected quote',
        };

        const result = materializeAnswerGeneration(modelOutputWithTopLevelQuote, userStory);
        expect(result.valid).toBe(false);
        expect(result.errors.some(e => e.includes('must not contain top-level evidence_quote'))).toBe(true);
      });

      test('LLM schema does NOT contain evidence_quote anywhere', () => {
        const schemaStr = JSON.stringify(ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2);
        expect(schemaStr.includes('"evidence_quote"')).toBe(false);
        expect(schemaStr.includes('"evidence_ref"')).toBe(true);
        expect(schemaStr.includes('"recommended_answer_sentences"')).toBe(true);
      });

      test('materialized product DTO is 100% backward compatible and passes validateAnswerGenerationOutput', () => {
        const modelOutput: ModelAnswerGenerationV2 = {
          schema_version: '2.0',
          status: 'ready',
          recommended_answer_sentences: [
            'My spouse and I had planned to go to Italy.',
            'However, COVID got worse, so we canceled the trip.',
            'Instead, we went to Jeju Island for four days.',
          ],
          coach_notes: [
            {
              kind: 'story_flow',
              message_ko: '제주도 여행 사실을 언급한 문장입니다.',
              evidence_ref: { source: 'recommended_answer', sentence_index: 2 },
              origin: 'ai_suggestion',
            },
            {
              kind: 'grammar_reason',
              message_ko: '사용자가 원래 계획했던 이탈리아 여행 취소 부분입니다.',
              evidence_ref: { source: 'user_story', sentence_index: 0 },
              origin: 'user_expression',
            },
          ],
          follow_up_question: 'How was Jeju Island?',
        };

        const request: AnswerGenerationRequest = {
          requestId: 'req-back-compat',
          promptEn: 'Tell me about a memorable vacation.',
          taskType: 'past_experience',
          originalStoryText: userStory,
          requestedStyle: 'rich',
        };

        const matRes = materializeAnswerGeneration(modelOutput, userStory, request);
        expect(matRes.valid).toBe(true);

        const validateRes = validateAnswerGenerationOutput(matRes.productOutput, request);
        expect(validateRes.valid).toBe(true);
        expect(validateRes.errors).toHaveLength(0);
      });

      describe('Provider Structured Output Schema Normalization (DOMAIN CONTRACT != PROVIDER WIRE SCHEMA)', () => {
        test('canonical schema retains minimum: 0 domain constraint', () => {
          const sentenceIndexSchema = (ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2 as any)
            .properties.coach_notes.items.properties.evidence_ref.properties.sentence_index;
          expect(sentenceIndexSchema.type).toBe('integer');
          expect(sentenceIndexSchema.minimum).toBe(0);
        });

        test('OpenAI wire schema retains supported minimum: 0 constraint', () => {
          const openaiSchema = buildProviderAnswerGenerationSchema('openai', 'v2');
          const sentenceIndexSchema = openaiSchema
            .properties.coach_notes.items.properties.evidence_ref.properties.sentence_index;
          expect(sentenceIndexSchema.type).toBe('integer');
          expect(sentenceIndexSchema.minimum).toBe(0);
        });

        test('Anthropic wire schema contains NO minimum, maximum, or multipleOf', () => {
          const anthropicSchema = buildProviderAnswerGenerationSchema('anthropic', 'v2');
          const sentenceIndexSchema = anthropicSchema
            .properties.coach_notes.items.properties.evidence_ref.properties.sentence_index;
          expect(sentenceIndexSchema.type).toBe('integer');
          expect(sentenceIndexSchema.minimum).toBeUndefined();
          expect(sentenceIndexSchema.maximum).toBeUndefined();
          expect(sentenceIndexSchema.multipleOf).toBeUndefined();

          // Recursive check across entire schema
          const schemaStr = JSON.stringify(anthropicSchema);
          expect(schemaStr.includes('"minimum":')).toBe(false);
          expect(schemaStr.includes('"maximum":')).toBe(false);
          expect(schemaStr.includes('"multipleOf":')).toBe(false);
          expect(schemaStr.includes('"exclusiveMinimum":')).toBe(false);
          expect(schemaStr.includes('"exclusiveMaximum":')).toBe(false);
        });

        test('Anthropic wire schema updates sentence_index description with clear invariant guidelines', () => {
          const anthropicSchema = buildProviderAnswerGenerationSchema('anthropic', 'v2');
          const sentenceIndexSchema = anthropicSchema
            .properties.coach_notes.items.properties.evidence_ref.properties.sentence_index;
          expect(sentenceIndexSchema.description).toContain('Zero-based sentence index. Must be >= 0');
        });

        test('schema normalization does NOT mutate canonical schema object', () => {
          const canonicalBefore = JSON.stringify(ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2);
          const anthropicSchema = buildProviderAnswerGenerationSchema('anthropic', 'v2');
          const canonicalAfter = JSON.stringify(ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2);

          expect(canonicalBefore).toBe(canonicalAfter);
          expect(anthropicSchema).not.toBe(ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2);
          expect((ANSWER_GENERATION_MODEL_JSON_SCHEMA_V2 as any).properties.coach_notes.items.properties.evidence_ref.properties.sentence_index.minimum).toBe(0);
        });

        test('synthetic schema with multiple unsupported constraints strips them for Anthropic and keeps for OpenAI', () => {
          const syntheticSchema = {
            type: 'object',
            properties: {
              count: { type: 'integer', minimum: 1, maximum: 10, multipleOf: 2 },
              nested: {
                type: 'object',
                properties: {
                  score: { type: 'number', exclusiveMinimum: 0, exclusiveMaximum: 100 },
                },
              },
            },
          };

          const anthropicNormalized = normalizeStructuredOutputSchemaForProvider(syntheticSchema, 'anthropic');
          expect(anthropicNormalized.properties.count.minimum).toBeUndefined();
          expect(anthropicNormalized.properties.count.maximum).toBeUndefined();
          expect(anthropicNormalized.properties.count.multipleOf).toBeUndefined();
          expect(anthropicNormalized.properties.nested.properties.score.exclusiveMinimum).toBeUndefined();
          expect(anthropicNormalized.properties.nested.properties.score.exclusiveMaximum).toBeUndefined();

          const openaiNormalized = normalizeStructuredOutputSchemaForProvider(syntheticSchema, 'openai');
          expect(openaiNormalized.properties.count.minimum).toBe(1);
          expect(openaiNormalized.properties.count.maximum).toBe(10);
          expect(openaiNormalized.properties.count.multipleOf).toBe(2);
        });

        test('local validator invariant: negative sentence_index is strictly rejected even if wire schema omits minimum', () => {
          const invalidModelOutput: ModelAnswerGenerationV2 = {
            schema_version: '2.0',
            status: 'ready',
            recommended_answer_sentences: ['Valid sentence.'],
            coach_notes: [
              {
                kind: 'expression_tip',
                message_ko: '음수 인덱스 테스트',
                evidence_ref: { source: 'recommended_answer', sentence_index: -1 },
                origin: 'ai_suggestion',
              },
            ],
          };

          const result = materializeAnswerGeneration(invalidModelOutput, ['User story sentence.']);
          expect(result.valid).toBe(false);
          expect(result.errors.some(e => e.includes('must be an integer >= 0'))).toBe(true);
        });

        test('local validator invariant: out-of-range sentence_index is strictly rejected', () => {
          const invalidModelOutput: ModelAnswerGenerationV2 = {
            schema_version: '2.0',
            status: 'ready',
            recommended_answer_sentences: ['First.', 'Second.'],
            coach_notes: [
              {
                kind: 'expression_tip',
                message_ko: '범위 초과 인덱스 테스트',
                evidence_ref: { source: 'recommended_answer', sentence_index: 99 },
                origin: 'ai_suggestion',
              },
            ],
          };

          const result = materializeAnswerGeneration(invalidModelOutput, ['User story sentence.']);
          expect(result.valid).toBe(false);
          expect(result.errors.some(e => e.includes('out of range'))).toBe(true);
        });

        test('local validator invariant: missing evidence_ref fails materialization', () => {
          const invalidModelOutput: any = {
            schema_version: '2.0',
            status: 'ready',
            recommended_answer_sentences: ['First.'],
            coach_notes: [
              {
                kind: 'expression_tip',
                message_ko: 'evidence_ref 누락 테스트',
                origin: 'ai_suggestion',
              },
            ],
          };

          const result = materializeAnswerGeneration(invalidModelOutput, ['User story sentence.']);
          expect(result.valid).toBe(false);
          expect(result.errors.some(e => e.includes('missing or non-object evidence_ref'))).toBe(true);
        });

        test('local validator invariant: unknown source fails materialization', () => {
          const invalidModelOutput: any = {
            schema_version: '2.0',
            status: 'ready',
            recommended_answer_sentences: ['First.'],
            coach_notes: [
              {
                kind: 'expression_tip',
                message_ko: '알 수 없는 source 테스트',
                evidence_ref: { source: 'unknown_source_xyz', sentence_index: 0 },
                origin: 'ai_suggestion',
              },
            ],
          };

          const result = materializeAnswerGeneration(invalidModelOutput, ['User story sentence.']);
          expect(result.valid).toBe(false);
          expect(result.errors.some(e => e.includes('unknown evidence source'))).toBe(true);
        });

        test('local validator invariant: empty referenced sentence fails materialization', () => {
          const invalidModelOutput: ModelAnswerGenerationV2 = {
            schema_version: '2.0',
            status: 'ready',
            recommended_answer_sentences: ['First sentence.', 'Second sentence.'],
            coach_notes: [
              {
                kind: 'expression_tip',
                message_ko: '공백 문장 참조 테스트',
                evidence_ref: { source: 'user_story', sentence_index: 1 },
                origin: 'ai_suggestion',
              },
            ],
          };

          const result = materializeAnswerGeneration(invalidModelOutput, ['User story sentence.', '   ']);
          expect(result.valid).toBe(false);
          expect(result.errors.some(e => e.includes('is empty'))).toBe(true);
        });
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
