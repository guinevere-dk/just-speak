import { IDatabase } from '../../data/databaseInterface';
import { QuestionFamily, QuestionVariant } from '../../domain/types';
import { getNoteCurrentAnswer, getUserNoteByFamily } from '../../data/repository';
import { QUESTION_CATALOG } from '../../data/seedData';
import { QuestionCatalog, assertVariantFamily, getActiveCatalogQuestion } from '../../domain/questionCatalog';

export type SpeakingEntry =
  | { kind: 'initial'; family: QuestionFamily; variant: QuestionVariant }
  | { kind: 'recall'; family: QuestionFamily; variant: QuestionVariant; noteId: string; answerVersionId: string }
  | { kind: 'needs_answer'; family: QuestionFamily; variant: QuestionVariant; noteId: string };

export async function resolveSpeakingEntry(db: IDatabase, userId: string, family: QuestionFamily, variant: QuestionVariant, catalog: QuestionCatalog = QUESTION_CATALOG): Promise<SpeakingEntry> {
  const selected = getActiveCatalogQuestion(catalog, variant.id);
  assertVariantFamily(family.id, selected.variant);
  assertVariantFamily(family.id, variant);
  if (variant.prompt_en !== selected.variant.prompt_en || variant.variant_version !== selected.variant.variant_version) {
    throw new Error('선택한 질문의 내용이 변경되었습니다. 질문을 다시 선택해 주세요.');
  }
  const note = await getUserNoteByFamily(db, userId, variant.family_id);
  if (!note) return { kind: 'initial', family, variant };
  if (note.family_id !== variant.family_id || note.user_id !== userId) throw new Error('Question note identity mismatch.');
  const answer = await getNoteCurrentAnswer(db, note.id);
  if (answer && answer.note_id !== note.id) throw new Error('AnswerVersion belongs to another note.');
  if (answer) return { kind: 'recall', family, variant, noteId: note.id, answerVersionId: answer.id };
  return { kind: 'needs_answer', family, variant, noteId: note.id };
}
