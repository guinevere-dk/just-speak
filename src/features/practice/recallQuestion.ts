import { InitialStory, QuestionVariant } from '../../domain/types';

export function resolveRecallQuestion(override: QuestionVariant | undefined, initialStory: InitialStory | null) {
  if (override) return { questionVariantId: override.id, promptSnapshot: override.prompt_en, variantVersion: override.variant_version };
  if (initialStory) return {
    questionVariantId: initialStory.question_variant_id,
    promptSnapshot: initialStory.prompt_snapshot,
    variantVersion: initialStory.variant_version,
  };
  throw new Error('이 질문의 저장된 내용을 찾을 수 없습니다.');
}
