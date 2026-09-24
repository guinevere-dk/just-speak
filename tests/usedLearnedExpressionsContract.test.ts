import { PracticeAnalysisRequest, deriveUsedLearnedExpressions, validatePracticeAnalysisOutput } from '../src/ai/contracts';
import { mockRecallAnalysis } from '../src/server/mockRecallAnalysis';
import { practiceValidationDiagnostic } from '../src/server/practiceAnalysisDiagnostics';
import { RECALL_COACHING_INSTRUCTIONS, RECALL_PRACTICE_ANALYSIS_JSON_SCHEMA } from '../src/server/serverOpenAiAdapters';

const request: PracticeAnalysisRequest = {
  requestId: 'synthetic-expression-contract', isRecallSpeaking: true,
  presentedQuestionSnapshot: { variantId: 'synthetic', promptEn: 'Describe your home.', taskType: 'description' },
  transcriptUsed: { type: 'raw', text: 'I TEND TO go there. I live close to work, too.' },
  rawTranscriptText: 'I TEND TO go there. I live close to work, too.',
  answerVersionUsed: { id: 'historical-answer', answerText: 'I tend to walk close to work.' },
  recommendedExpressions: ['I tend to', 'close to work', 'take a walk'],
  helpState: 'script_hidden',
};

function check(expressions: unknown, input = request) {
  return validatePracticeAnalysisOutput({
    ...mockRecallAnalysis(input),
    used_learned_expressions: expressions,
  }, input);
}

describe('used learned expressions: one historical bank and literal recall evidence', () => {
  test('exact historical candidate is accepted with case changes and surrounding punctuation', () => {
    expect(check(['I tend to', 'close to work']).valid).toBe(true);
  });

  test('candidate outside the learned bank is rejected separately from recall grounding', () => {
    const result = check(['I live']); // In the transcript, but not taught by this AnswerVersion.
    expect(result.errors).toContain('Expression is not in the learned expression bank');
    expect(result.errors).not.toContain('Learned expression is not present in the recall transcript');
    expect(practiceValidationDiagnostic(result.errors, true).issues).toContainEqual({
      code: 'EXPRESSION_NOT_IN_LEARNED_BANK', path: 'used_learned_expressions[]',
    });
  });

  test('taught candidate absent from recall is rejected separately', () => {
    const result = check(['take a walk']);
    expect(result.errors).toContain('Learned expression is not present in the recall transcript');
    expect(practiceValidationDiagnostic(result.errors, true).issues).toContainEqual({
      code: 'EXPRESSION_NOT_PRESENT_IN_RECALL', path: 'used_learned_expressions[]',
    });
  });

  test('no reused expression is a valid empty array, including an empty bank', () => {
    expect(check([]).valid).toBe(true);
    expect(check([], { ...request, recommendedExpressions: [] }).valid).toBe(true);
  });

  test('existing contract allows duplicate canonical candidates; it does not invent new evidence', () => {
    expect(check(['I tend to', 'I tend to']).valid).toBe(true);
  });

  test('literal matching does not treat paraphrase, inflection, or interior punctuation as reuse', () => {
    expect(check(['I usually']).valid).toBe(false); // Paraphrase, not in bank.
    const inflected = { ...request, transcriptUsed: { type: 'raw' as const, text: 'I took a walk yesterday.' } };
    expect(check(['take a walk'], inflected).valid).toBe(false);
    const punctuated = { ...request, transcriptUsed: { type: 'raw' as const, text: 'I tend, to go there.' } };
    expect(check(['I tend to'], punctuated).valid).toBe(false);
  });

  test('diagnostic metadata cannot contain a rejected expression or transcript text', () => {
    const privateText = 'PRIVATE_USER_EXPRESSION';
    const result = check([privateText]);
    const diagnostic = practiceValidationDiagnostic(result.errors, true);
    expect(diagnostic.failureClass).toBe('UPSTREAM_SEMANTIC_VALIDATION_FAILED');
    expect(JSON.stringify(diagnostic)).not.toContain(privateText);
    expect(JSON.stringify(diagnostic)).not.toContain(request.transcriptUsed.text);
  });

  test('Luna schema and prompt no longer ask for a server-derived field', () => {
    expect(RECALL_PRACTICE_ANALYSIS_JSON_SCHEMA.properties).not.toHaveProperty('used_learned_expressions');
    expect(RECALL_PRACTICE_ANALYSIS_JSON_SCHEMA.required).not.toContain('used_learned_expressions');
    expect(RECALL_COACHING_INSTRUCTIONS).not.toContain('used_learned_expressions');
    expect(RECALL_COACHING_INSTRUCTIONS).not.toContain('recommendedExpressions');
  });

  test('derivation preserves canonical strings and bank order with case-only matching', () => {
    expect(deriveUsedLearnedExpressions(request.recommendedExpressions, request.transcriptUsed.text))
      .toEqual(['I tend to', 'close to work']);
    expect(deriveUsedLearnedExpressions(['close to work', 'I tend to'], request.transcriptUsed.text))
      .toEqual(['close to work', 'I tend to']);
  });

  test('absent taught candidate is omitted instead of rejecting the whole analysis', () => {
    const selected = deriveUsedLearnedExpressions(['take a walk', 'I tend to'], request.transcriptUsed.text);
    expect(selected).toEqual(['I tend to']);
    expect(check(selected).valid).toBe(true);
  });

  test('derivation keeps literal punctuation and inflection policy unchanged', () => {
    expect(deriveUsedLearnedExpressions(['I tend to'], 'I TEND TO go.')).toEqual(['I tend to']);
    expect(deriveUsedLearnedExpressions(['I tend to'], 'I tend, to go.')).toEqual([]);
    expect(deriveUsedLearnedExpressions(['take a walk'], 'I took a walk.')).toEqual([]);
    expect(deriveUsedLearnedExpressions(['I tend to'], 'I  tend to go.')).toEqual([]);
    expect(deriveUsedLearnedExpressions(['can’t go'], "I can't go.")).toEqual([]);
    expect(deriveUsedLearnedExpressions(['café'], 'cafe\u0301')).toEqual([]);
    expect(deriveUsedLearnedExpressions(['in'], 'inside')).toEqual(['in']); // No token boundary rule.
  });

  test('empty bank/transcript produce []; duplicate bank entries keep existing source order', () => {
    expect(deriveUsedLearnedExpressions([], request.transcriptUsed.text)).toEqual([]);
    expect(deriveUsedLearnedExpressions(['I tend to'], '')).toEqual([]);
    expect(deriveUsedLearnedExpressions(['I tend to', 'I tend to'], request.transcriptUsed.text))
      .toEqual(['I tend to', 'I tend to']);
  });

  test('local MOCK producer and validator agree on canonical candidates', () => {
    const output = mockRecallAnalysis(request);
    expect(output.used_learned_expressions).toEqual(['I tend to', 'close to work']);
    expect(validatePracticeAnalysisOutput(output, request).valid).toBe(true);
  });
});
