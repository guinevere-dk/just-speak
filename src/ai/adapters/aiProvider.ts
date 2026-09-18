/**
 * aiProvider.ts
 * 공급사 독립적 AI 어댑터 인터페이스 (v1.0)
 * 
 * 제품 불변 규칙:
 * - 음성 전사 provider와 텍스트 생성 provider가 반드시 같을 필요가 없도록 분리한다.
 * - 특정 상용 provider(Gemini, OpenAI 등)를 하드코딩하지 않고 인터페이스 기반으로 교체 가능하게 한다.
 * - 단일 거대 analyze()가 아닌 A. Transcription, B. AnswerGeneration, C. PracticeAnalysis로 세분화한다.
 */

import {
  TranscriptionRequest,
  TranscriptionOutput,
  AnswerGenerationRequest,
  AnswerGenerationOutput,
  PracticeAnalysisRequest,
  PracticeAnalysisOutput,
} from '../contracts';

export interface TranscriptionProvider {
  readonly providerName: string;
  transcribe(request: TranscriptionRequest): Promise<TranscriptionOutput>;
}

export interface AnswerGenerationProvider {
  readonly providerName: string;
  generateAnswer(request: AnswerGenerationRequest): Promise<AnswerGenerationOutput>;
}

export interface PracticeAnalysisProvider {
  readonly providerName: string;
  analyzePractice(request: PracticeAnalysisRequest): Promise<PracticeAnalysisOutput>;
}

export interface AiPipelineProvider {
  readonly transcriptionProvider: TranscriptionProvider;
  readonly answerGenerationProvider: AnswerGenerationProvider;
  readonly practiceAnalysisProvider: PracticeAnalysisProvider;
}

export class CompositeAiPipelineProvider implements AiPipelineProvider {
  constructor(
    public readonly transcriptionProvider: TranscriptionProvider,
    public readonly answerGenerationProvider: AnswerGenerationProvider,
    public readonly practiceAnalysisProvider: PracticeAnalysisProvider
  ) {}
}
