import { IDatabase } from '../../data/databaseInterface';
import { QuestionFamily, QuestionVariant } from '../../domain/types';
import { PRACTICE_CATALOG as QUESTION_CATALOG } from '../../data/practiceCatalog';
import { QuestionCatalog, assertVariantFamily, getActiveCatalogQuestion } from '../../domain/questionCatalog';

export type SpeakingEntry = { kind: 'new_answer'; family: QuestionFamily; variant: QuestionVariant };

export async function resolveSpeakingEntry(db: IDatabase, userId: string, family: QuestionFamily, variant: QuestionVariant, catalog: QuestionCatalog = QUESTION_CATALOG): Promise<SpeakingEntry> {
  const selected = getActiveCatalogQuestion(catalog, variant.id);
  assertVariantFamily(family.id, selected.variant);
  assertVariantFamily(family.id, variant);
  if (variant.prompt_en !== selected.variant.prompt_en || variant.variant_version !== selected.variant.variant_version) {
    throw new Error('선택한 질문의 내용이 변경되었습니다. 질문을 다시 선택해 주세요.');
  }
  return { kind: 'new_answer', family, variant };
}
