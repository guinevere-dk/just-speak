"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MOCK_RECALL_TRANSCRIPT = void 0;
exports.mockRecallAnalysis = mockRecallAnalysis;
const contracts_1 = require("../ai/contracts");
exports.MOCK_RECALL_TRANSCRIPT = 'Unlike my childhood home, my current home is close to work. For example, I can walk to my office in ten minutes. This gives me more free time.';
/** Deterministic transport fixture, not a model-quality evaluation. */
function mockRecallAnalysis(request) {
    const before = request.baselineTranscriptText?.trim();
    const after = request.transcriptUsed.text;
    const example = after.match(/For example,[^.]*\./i)?.[0];
    const newExample = before && example && !/for example/i.test(before);
    const assisted = request.helpState === 'script_peeked';
    return {
        schema_version: '1.1', status: 'ready',
        comparison_mode: before ? 'baseline_comparison' : 'standalone',
        assistance: assisted ? 'ASSISTED_RECALL' : 'UNAIDED_RECALL',
        assistance_note: assisted ? '대본을 일부 참고한 연습입니다.' : '대본 없이 다시 말한 답변입니다.',
        question_fit: /home|house/i.test(request.presentedQuestionSnapshot.promptEn) && /home|house/i.test(after) ? 'well_matched' : 'partially_matched',
        attempt_summary: '검증용 예시 전사에 포함된 문장과 표현을 확인해 보세요.',
        improvements_from_baseline: newExample ? ['처음 답변에는 없던 “For example” 문장으로 구체적인 사례를 덧붙였습니다.'] : [],
        comparison_evidence: newExample ? [{ before_quote: before.slice(0, 100), after_quote: example }] : [],
        maintained_strengths: example ? ['“For example”로 사례를 연결했습니다.'] : ['이번 전사에 담긴 핵심 내용을 중심으로 다음 답변을 준비해 보세요.'],
        used_learned_expressions: (0, contracts_1.deriveUsedLearnedExpressions)(request.recommendedExpressions, after),
        evidence_backed_corrections: [],
        next_focus_point: request.presentedQuestionSnapshot.taskType === 'comparison'
            ? '두 대상의 차이가 나에게 어떤 의미인지 이유를 한 문장 덧붙여 보세요.'
            : '질문의 핵심에 답한 뒤 구체적인 이유를 한 문장 덧붙여 보세요.',
        provider_metadata: { provider: 'gateway_mock', model: 'deterministic-recall-v1.1' },
    };
}
