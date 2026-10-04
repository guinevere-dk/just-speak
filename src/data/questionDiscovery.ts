import { getVaultLearning, getScopedRecording } from '../accounts/learningAccess';
import { IDatabase } from './databaseInterface';
import { SubmittedQuestion } from '../domain/questionDiscovery';

/** Committed Submitted Answers only. No note/practice/quality/reveal inference or writes. */
export async function getSubmittedQuestions(db: IDatabase, userId: string): Promise<SubmittedQuestion[]> {
  const scoped=getVaultLearning(db,userId);if(scoped)return scoped.getSubmittedQuestions();

  return db.getAllAsync<SubmittedQuestion>(`SELECT DISTINCT n.family_id AS familyId,r.question_variant_id AS variantId
    FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id
    WHERE n.user_id=? ORDER BY n.family_id,r.question_variant_id`, [userId]);
}
