import { getVaultLearning } from '../../accounts/learningAccess';
import { AnswerVersion, InitialStory, QuestionVariant } from '../../domain/types';
import { IDatabase } from '../../data/databaseInterface';
import { assertQuestionForNote } from '../../data/questionProvenance';

export function resolveRecallQuestion(override: QuestionVariant | undefined, initialStory: InitialStory | null) {
  if (override) return { questionVariantId: override.id, promptSnapshot: override.prompt_en, variantVersion: override.variant_version };
  if (initialStory) return {
    questionVariantId: initialStory.question_variant_id,
    promptSnapshot: initialStory.prompt_snapshot,
    variantVersion: initialStory.variant_version,
  };
  throw new Error('이 질문의 저장된 내용을 찾을 수 없습니다.');
}

export async function loadRecallQuestionContext(db: IDatabase, noteId: string, answerVersionId: string, override?: QuestionVariant):Promise<{answer:AnswerVersion;story:InitialStory|null;question:{questionVariantId:string;promptSnapshot:string;variantVersion:number}}> {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getRecallQuestionContext(noteId,answerVersionId,override);
  const answer = await db.getFirstAsync<AnswerVersion>(
    'SELECT * FROM answer_versions WHERE id = ? AND note_id = ?;', [answerVersionId, noteId]
  );
  if (!answer) throw new Error('이 질문노트에 해당하는 대본을 찾을 수 없습니다.');
  const story = await db.getFirstAsync<InitialStory>('SELECT * FROM initial_stories WHERE note_id = ?;', [noteId]);
  const question = resolveRecallQuestion(override, story);
  const { variant } = await assertQuestionForNote(db, noteId, question.questionVariantId, answerVersionId);
  if (override && (override.family_id !== variant.family_id || override.prompt_en !== variant.prompt_en || override.variant_version !== variant.variant_version)) {
    throw new Error('선택한 질문과 저장된 질문이 일치하지 않습니다.');
  }
  return { answer, story, question };
}
