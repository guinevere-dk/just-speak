"use strict";
/**
 * aiProvider.ts
 * 공급사 독립적 AI 어댑터 인터페이스 (v1.0)
 *
 * 제품 불변 규칙:
 * - 음성 전사 provider와 텍스트 생성 provider가 반드시 같을 필요가 없도록 분리한다.
 * - 특정 상용 provider(Gemini, OpenAI 등)를 하드코딩하지 않고 인터페이스 기반으로 교체 가능하게 한다.
 * - 단일 거대 analyze()가 아닌 A. Transcription, B. AnswerGeneration, C. PracticeAnalysis로 세분화한다.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.CompositeAiPipelineProvider = void 0;
class CompositeAiPipelineProvider {
    transcriptionProvider;
    answerGenerationProvider;
    practiceAnalysisProvider;
    constructor(transcriptionProvider, answerGenerationProvider, practiceAnalysisProvider) {
        this.transcriptionProvider = transcriptionProvider;
        this.answerGenerationProvider = answerGenerationProvider;
        this.practiceAnalysisProvider = practiceAnalysisProvider;
    }
}
exports.CompositeAiPipelineProvider = CompositeAiPipelineProvider;
