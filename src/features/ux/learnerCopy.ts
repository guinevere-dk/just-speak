import type { PipelineErrorType, PipelineStage } from '../../services/learningPipelineService';
import { findGatewayError } from '../../ai/contracts/gatewayError';

export const LEARNER_TERMS = {
  answerNote: '답변노트',
  recommendedAnswer: '추천 답변',
  practiceScript: '연습 대본',
  tenReads: '10번 읽기',
  recallSpeaking: '대본 없이 다시 말하기',
  aiFeedback: 'AI 피드백',
  questionMeaning: '뜻 보기',
  questionAudio: '질문 듣기',
  topicPreferences: '연습 주제',
} as const;

export function getLearningProgressCopy(stage: PipelineStage): string {
  switch (stage) {
    case 'transcribing':
      return '음성을 확인하고 있어요...';
    case 'generating_answer':
      return '추천 답변을 만들고 있어요...';
    case 'analyzing_practice':
      return 'AI 피드백을 정리하고 있어요...';
    case 'persisting':
      return '답변노트에 저장하고 있어요...';
    default:
      return '답변을 정리하고 있어요...';
  }
}

export function getPipelineErrorCopy(stage: PipelineErrorType, error?: unknown): { title: string; message: string } {
  const gatewayError = findGatewayError(error);
  if (gatewayError) return { title: 'AI 연습을 진행하지 못했어요', message: gatewayError.message };
  if (stage === 'asr_error') {
    return { title: '음성을 확인하지 못했어요', message: '녹음을 확인하고 다시 시도해 주세요.' };
  }
  if (stage === 'recording_error') {
    return { title: '녹음을 사용할 수 없어요', message: '다시 녹음한 뒤 시도해 주세요.' };
  }
  if (stage === 'persistence_error') {
    return { title: '답변노트에 저장하지 못했어요', message: '잠시 후 다시 시도해 주세요.' };
  }
  return { title: '추천 답변을 만들지 못했어요', message: '잠시 후 다시 시도해 주세요.' };
}

export function getRecallProgressCopy(status?: string | null): string {
  return status === 'analyzing' || status === 'transcribed'
    ? 'AI 피드백을 정리하고 있어요...'
    : '녹음을 확인하고 있어요...';
}

export function getQuestionFitCopy(value?: string | null): string {
  switch (value) {
    case 'well_matched':
      return '질문에 잘 맞아요';
    case 'partially_matched':
      return '질문과 조금 더 연결해 보세요';
    case 'off_topic':
      return '질문과의 연결을 보완해 보세요';
    default:
      return '답변 내용을 확인했어요';
  }
}

export function getRecallHelpCopy(scriptOpened: boolean): string {
  return scriptOpened ? '대본을 참고한 연습' : '대본 없이 말한 연습';
}
