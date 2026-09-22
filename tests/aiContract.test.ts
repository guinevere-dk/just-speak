import {
  DisconnectedAnalysisProvider,
  validateAnalysisOutputContract,
} from '../src/services/aiContract';
import { SEED_VARIANTS } from '../src/data/seedData';

describe('AI Contract & Fixture Boundaries (T12)', () => {
  test('DisconnectedAnalysisProvider returns explicit PROVIDER_NOT_CONNECTED', async () => {
    const provider = new DisconnectedAnalysisProvider();
    const result = await provider.analyzeStory({
      promptEn: 'Tell me about your vacation',
      taskType: 'description',
      storyText: 'I went to the beach.',
      requestedStyle: 'simple',
    });

    expect(result.schema_version).toBe('1.0');
    expect(result.status).toBe('PROVIDER_NOT_CONNECTED');
    expect(result.answer).toBeUndefined();
    expect(result.expressions).toBeUndefined();
    expect(result.error_message).toContain('실제 AI API가 연결되어 있지 않습니다');
  });

  test('validateAnalysisOutputContract validates schema correctly', () => {
    const valid = validateAnalysisOutputContract({
      schema_version: '1.0',
      status: 'ready',
      answer: 'This is an answer',
      expressions: [
        {
          english_expression: 'take a walk',
          meaning_ko: '산책하다',
          usage_example: 'I take a walk every morning.',
          source_type: 'user_actual_expression',
        },
      ],
    });
    expect(valid.valid).toBe(true);

    const invalidVer = validateAnalysisOutputContract({
      schema_version: '2.0',
      status: 'ready',
    });
    expect(invalidVer.valid).toBe(false);
    expect(invalidVer.errors).toContain('schema_version must be "1.0"');

    const tooManyExpr = validateAnalysisOutputContract({
      schema_version: '1.0',
      status: 'ready',
      expressions: [
        { english_expression: '1', meaning_ko: '1', usage_example: '1', source_type: 'user_actual_expression' },
        { english_expression: '2', meaning_ko: '2', usage_example: '2', source_type: 'user_actual_expression' },
        { english_expression: '3', meaning_ko: '3', usage_example: '3', source_type: 'user_actual_expression' },
        { english_expression: '4', meaning_ko: '4', usage_example: '4', source_type: 'user_actual_expression' },
      ],
    });
    expect(tooManyExpr.valid).toBe(false);
    expect(tooManyExpr.errors).toContain('expressions array cannot exceed 3 items');
  });

  test('Catalog keeps explicit source provenance and release eligibility follows editorial review', () => {
    for (const v of SEED_VARIANTS) {
      expect(['original_development_fixture', 'original_app_authored']).toContain(v.source_type);
      if (v.selection_status === 'retired') {
        expect(v.source_type).toBe('original_development_fixture');
        expect(v.review_status).toBe('development_only');
        expect(v.production_eligible).toBe(0);
      } else {
        expect(v.review_status).toBe('pilot_reviewed');
        expect(v.production_eligible).toBe(1);
      }
    }
  });
});
