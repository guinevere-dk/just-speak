"use strict";
/**
 * fakeAiQualityProvider.ts
 * P1A 테스트 및 무과금 시뮬레이션용 가상 AI 공급사 구현체 (v1.0)
 *
 * 제품 불변 규칙:
 * - 실제 외부 API(Gemini/OpenAI 등)를 호출하지 않는다.
 * - 관리 필드(UI ID, 결제, 횟수 등)를 반환하지 않는다.
 * - 텔레메트리에 민감한 원문을 복제하지 않는다.
 * - deterministic하게 동작하여 자동화 테스트의 재현성을 보장한다.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.FakeAiQualityProvider = void 0;
const contracts_1 = require("../contracts");
class FakeAiQualityProvider {
    providerName = 'fake-deterministic-provider';
    mode;
    latencyMs;
    asrCalls = 0;
    answerGenCalls = 0;
    practiceAnalysisCalls = 0;
    asrFailureCount = 0;
    answerGenFailureCount = 0;
    practiceAnalysisFailureCount = 0;
    asrMode;
    answerGenMode;
    practiceAnalysisMode;
    customTranscript;
    constructor(config = {}) {
        this.mode = config.mode || 'normal';
        this.latencyMs = config.simulatedLatencyMs ?? 50;
        this.asrFailureCount = config.asrFailureCount ?? 0;
        this.answerGenFailureCount = config.answerGenFailureCount ?? 0;
        this.practiceAnalysisFailureCount = config.practiceAnalysisFailureCount ?? 0;
        this.asrMode = config.asrMode;
        this.answerGenMode = config.answerGenMode;
        this.practiceAnalysisMode = config.practiceAnalysisMode;
        this.customTranscript = config.customTranscript;
    }
    setMode(mode) {
        this.mode = mode;
    }
    resetCounts() {
        this.asrCalls = 0;
        this.answerGenCalls = 0;
        this.practiceAnalysisCalls = 0;
    }
    createTelemetry(operation, status) {
        const now = new Date();
        const start = new Date(now.getTime() - this.latencyMs);
        return {
            provider: this.providerName,
            model: 'fake-spike-model-v1',
            operation,
            started_at: start.toISOString(),
            finished_at: now.toISOString(),
            latency_ms: this.latencyMs,
            input_units_or_tokens: 120,
            output_units_or_tokens: 85,
            retry_count: 0,
            success_or_failure: status,
            schema_validation_result: status === 'success' ? 'passed' : 'failed',
        };
    }
    // A. Transcription
    async transcribe(request) {
        this.asrCalls++;
        const effectiveMode = this.asrMode ?? this.mode;
        if (this.asrFailureCount > 0) {
            this.asrFailureCount--;
            return {
                schema_version: '1.0',
                status: 'failed',
                error_message: 'Simulated transient transcription error',
                telemetry: this.createTelemetry('transcription', 'failure'),
            };
        }
        if (effectiveMode === 'disconnected') {
            return {
                schema_version: '1.0',
                status: 'PROVIDER_NOT_CONNECTED',
                error_message: 'P1A에서는 실제 전사 API가 연결되어 있지 않습니다.',
            };
        }
        if (effectiveMode === 'simulate_failure') {
            return {
                schema_version: '1.0',
                status: 'failed',
                error_message: 'Simulated transcription network error',
                telemetry: this.createTelemetry('transcription', 'failure'),
            };
        }
        // Normal mock transcription
        const transcriptText = this.customTranscript || 'I planned to go to Italy for my honeymoon, but due to COVID-19, we postponed it.';
        return {
            schema_version: '1.0',
            status: 'ready',
            transcript_raw: transcriptText,
            detected_language_segments: [
                { language: 'en', text: transcriptText },
            ],
            provider_metadata: {
                provider: this.providerName,
                model: 'gpt-transcribe',
                requestId: request.requestId,
            },
            telemetry: this.createTelemetry('transcription', 'success'),
        };
    }
    // B. AnswerGeneration
    async generateAnswer(request) {
        this.answerGenCalls++;
        const effectiveMode = this.answerGenMode ?? this.mode;
        if (this.answerGenFailureCount > 0) {
            this.answerGenFailureCount--;
            return {
                schema_version: '1.0',
                status: 'failed',
                error_message: 'Simulated transient generation error',
                telemetry: this.createTelemetry('answer_generation', 'failure'),
            };
        }
        if (effectiveMode === 'disconnected') {
            return {
                schema_version: '1.0',
                status: 'PROVIDER_NOT_CONNECTED',
                error_message: 'P1A에서는 실제 AI 모델이 연결되어 있지 않습니다.',
            };
        }
        if (effectiveMode === 'simulate_failure') {
            return {
                schema_version: '1.0',
                status: 'failed',
                error_message: 'Simulated generation error',
                telemetry: this.createTelemetry('answer_generation', 'failure'),
            };
        }
        if (effectiveMode === 'simulate_malformed') {
            // 4 expressions violating contract
            return {
                schema_version: '1.0',
                status: 'ready',
                answer: 'Malformed response test',
                expressions: [
                    { english_expression: 'e1', meaning_ko: 'm1', usage_example: 'u1', source_type: 'user_actual_expression' },
                    { english_expression: 'e2', meaning_ko: 'm2', usage_example: 'u2', source_type: 'user_actual_expression' },
                    { english_expression: 'e3', meaning_ko: 'm3', usage_example: 'u3', source_type: 'user_actual_expression' },
                    { english_expression: 'e4', meaning_ko: 'm4', usage_example: 'u4', source_type: 'user_actual_expression' },
                ],
            };
        }
        // Determine deterministic answer based on requestedStyle while strictly preserving facts
        const isRich = request.requestedStyle === 'rich';
        const answer = isRich
            ? 'Originally, we had our hearts set on traveling to Italy for our honeymoon, but we ended up postponing the trip because of the pandemic.'
            : 'We planned to go to Italy for our honeymoon, but we delayed the trip because of Covid.';
        // Ensure coach note quote exists in original story if quote is specified
        const storyHasItaly = request.originalStoryText.toLowerCase().includes('italy') ||
            request.originalStoryText.includes('이탈리아');
        const quoteText = storyHasItaly
            ? (request.originalStoryText.toLowerCase().includes('italy') ? 'Italy' : '이탈리아')
            : undefined;
        return {
            schema_version: '1.0',
            status: 'ready',
            answer,
            expressions: [
                {
                    english_expression: isRich ? 'have our hearts set on' : 'plan to go',
                    meaning_ko: isRich ? '간절히 원하다/마음먹다' : '~하려고 계획하다',
                    usage_example: isRich ? 'We had our hearts set on traveling to Italy.' : 'We planned to go to Italy.',
                    source_type: 'ai_suggested_expression',
                },
                {
                    english_expression: isRich ? 'end up postponing' : 'delay the trip',
                    meaning_ko: isRich ? '결국 연기하게 되다' : '여행을 미루다',
                    usage_example: isRich ? 'We ended up postponing the trip.' : 'We delayed the trip.',
                    source_type: 'ai_suggested_expression',
                },
            ],
            coach_notes: [
                {
                    kind: 'story_flow',
                    message_ko: '계획했던 일과 취소/연기된 사유를 명확한 순서로 잘 연결했습니다.',
                    evidence_source: 'user_input',
                    evidence_quote: quoteText,
                    origin: 'user_expression',
                },
                {
                    kind: 'expression_tip',
                    message_ko: isRich ? 'had our hearts set on 표현으로 아쉬웠던 마음을 자연스럽게 살렸습니다.' : 'plan to 표현으로 의도를 명확하게 전달했습니다.',
                    evidence_source: 'recommended_answer',
                    evidence_quote: isRich ? 'had our hearts set on' : 'planned to go',
                    origin: 'ai_suggestion',
                },
            ],
            provider_metadata: {
                provider: this.providerName,
                model: 'gpt-5.6-luna',
                style: request.requestedStyle,
            },
            ...(request.includeAssessment ? {
                assessment: (0, contracts_1.enforceKoreanMixGuardrail)({
                    estimatedGrade: isRich ? 'IH' : 'IM2',
                    gradeSummary: '질문 의도에 맞게 경험을 설명했고, 연결어와 세부 묘사를 보강하면 다음 등급에 도달할 수 있어요.',
                    nextGradeTarget: isRich ? 'AL' : 'IM3',
                    nextStepAction: '답변에 당시 감정과 구체적 이유를 1~2문장 더 붙여 보세요.',
                    isMixedKorean: false,
                    metrics: {
                        volumeDetail: { score: isRich ? 82 : 66, comment: '핵심 사건은 전달됐지만 세부 묘사를 더 늘려 보세요.' },
                        fluency: { score: isRich ? 84 : 68, comment: '문장 연결이 전반적으로 자연스럽게 이어졌어요.' },
                        accuracy: { score: isRich ? 80 : 70, comment: '시제 일관성이 비교적 안정적으로 유지됐어요.' },
                        taskCompletion: { score: isRich ? 86 : 74, comment: '질문이 요구한 핵심 포인트에 잘 답했어요.' },
                    },
                }, request.originalStoryText),
            } : {}),
            telemetry: this.createTelemetry('answer_generation', 'success'),
        };
    }
    // C. PracticeAnalysis
    async analyzePractice(request) {
        this.practiceAnalysisCalls++;
        const effectiveMode = this.practiceAnalysisMode ?? this.mode;
        if (this.practiceAnalysisFailureCount > 0) {
            this.practiceAnalysisFailureCount--;
            return {
                schema_version: '1.0',
                status: 'failed',
                error_message: 'Simulated transient practice analysis error',
                telemetry: this.createTelemetry('practice_analysis', 'failure'),
            };
        }
        if (effectiveMode === 'disconnected') {
            return {
                schema_version: '1.0',
                status: 'PROVIDER_NOT_CONNECTED',
                error_message: 'P1A에서는 실제 연습 분석 API가 연결되어 있지 않습니다.',
            };
        }
        if (effectiveMode === 'simulate_failure') {
            return {
                schema_version: '1.0',
                status: 'failed',
                error_message: 'Simulated practice analysis error',
                telemetry: this.createTelemetry('practice_analysis', 'failure'),
            };
        }
        // Extract an actual word/subphrase from used transcript to ensure grounded quote
        const usedText = request.transcriptUsed.text;
        const firstWord = usedText.split(/\s+/)[0] || 'I';
        return {
            schema_version: '1.0',
            status: 'ready',
            question_fit: 'well_matched',
            evidence_backed_corrections: [
                {
                    kind: 'optional_refinement',
                    original_quote: firstWord,
                    suggested_correction: firstWord,
                    reason_ko: '실제 발화된 첫 어휘와 문장 연결이 자연스럽습니다.',
                },
            ],
            better_expressions: [
                {
                    english_expression: 'postpone the trip',
                    meaning_ko: '여행을 미루다',
                    usage_example: 'We had to postpone the trip due to unforeseen circumstances.',
                    source_type: 'ai_suggested_expression',
                },
            ],
            next_practice_suggestion: '질문에 대한 핵심 이유를 1문장 더 덧붙여 말하는 연습을 해보세요.',
            provider_metadata: {
                provider: this.providerName,
                model: 'gpt-5.6-luna',
            },
            telemetry: this.createTelemetry('practice_analysis', 'success'),
        };
    }
}
exports.FakeAiQualityProvider = FakeAiQualityProvider;
