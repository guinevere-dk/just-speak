import { IDatabase } from '../../data/databaseInterface';
import { QuestionFamily, QuestionVariant } from '../../domain/types';
import { getNoteCurrentAnswer, getUserNoteByFamily } from '../../data/repository';

export type SpeakingEntry =
  | { kind: 'initial'; family: QuestionFamily; variant: QuestionVariant }
  | { kind: 'recall'; family: QuestionFamily; variant: QuestionVariant; noteId: string; answerVersionId: string }
  | { kind: 'needs_answer'; family: QuestionFamily; variant: QuestionVariant; noteId: string };

export async function resolveSpeakingEntry(db: IDatabase, userId: string, family: QuestionFamily, variant: QuestionVariant): Promise<SpeakingEntry> {
  const note = await getUserNoteByFamily(db, userId, family.id);
  if (!note) return { kind: 'initial', family, variant };
  const answer = await getNoteCurrentAnswer(db, note.id);
  if (answer) return { kind: 'recall', family, variant, noteId: note.id, answerVersionId: answer.id };
  return { kind: 'needs_answer', family, variant, noteId: note.id };
}
