import { IDatabase } from './databaseInterface';
import { AnswerVersion, InitialStory, QuestionVariant, UserQuestionNote } from '../domain/types';
import { assertVariantFamily } from '../domain/questionCatalog';
import { QUESTION_CATALOG } from './seedData';

export async function assertStoredVariantFamily(db: IDatabase, familyId: string, variantId: string): Promise<QuestionVariant> {
  const variant = await db.getFirstAsync<QuestionVariant>('SELECT * FROM question_variants WHERE id = ?;', [variantId]);
  if (!variant) throw new Error(`QuestionVariant ${variantId} does not exist.`);
  assertVariantFamily(familyId, variant);
  return variant;
}

/** Used at the recording-screen boundary and inside accepted-write transactions. */
export async function assertQuestionForNote(db: IDatabase, noteId: string, variantId: string, answerVersionId?: string | null) {
  const note = await db.getFirstAsync<UserQuestionNote>('SELECT * FROM user_question_notes WHERE id = ?;', [noteId]);
  if (!note) throw new Error(`Question note ${noteId} does not exist.`);
  const variant = await assertStoredVariantFamily(db, note.family_id, variantId);
  if (answerVersionId) {
    const answer = await db.getFirstAsync<AnswerVersion>('SELECT * FROM answer_versions WHERE id = ? AND note_id = ?;', [answerVersionId, noteId]);
    if (!answer) throw new Error('AnswerVersion does not belong to this question note.');
  }
  if (QUESTION_CATALOG.families.find(family => family.id === note.family_id)?.selection_status === 'retired') {
    const story = await db.getFirstAsync<InitialStory>('SELECT * FROM initial_stories WHERE note_id = ?;', [noteId]);
    if (!story || story.question_variant_id !== variantId) {
      throw new Error('기존 질문노트에서는 처음 답한 질문으로만 연습할 수 있습니다.');
    }
  }
  return { note, variant };
}
