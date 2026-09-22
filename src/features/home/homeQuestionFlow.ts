import { QuestionFamily, QuestionVariant } from '../../domain/types';

export function getSelectedQuestion(selectedId: string, families: readonly QuestionFamily[], variants: readonly QuestionVariant[]): { family: QuestionFamily; variant: QuestionVariant } {
  const variant = variants.find((item) => item.id === selectedId) || variants[0];
  if (!variant) throw new Error('No active questions available');
  const family = families.find((item) => item.id === variant.family_id);
  if (!family) throw new Error(`Question family missing for ${variant.id}`);
  return { family, variant };
}

export function getNextQuestionId(currentId: string, variants: readonly QuestionVariant[]): string {
  if (variants.length === 0) throw new Error('No questions available');
  const currentIndex = variants.findIndex((item) => item.id === currentId);
  return variants[(currentIndex + 1) % variants.length].id;
}
