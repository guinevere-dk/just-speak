import { QUESTION_CATALOG } from './questions';
import { SURVEY_QUESTION_CATALOG } from './surveyQuestions';
import { assertQuestionCatalog, QuestionCatalog } from '../domain/questionCatalog';
/** Both catalogs are retained in SQLite; discovery alone applies the survey. */
export const PRACTICE_CATALOG: QuestionCatalog = {
  families: [...QUESTION_CATALOG.families, ...SURVEY_QUESTION_CATALOG.families],
  variants: [...QUESTION_CATALOG.variants, ...SURVEY_QUESTION_CATALOG.variants],
};
assertQuestionCatalog(PRACTICE_CATALOG);
