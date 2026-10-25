import { mkdirSync, writeFileSync } from 'fs';
import { isAbsolute, relative, resolve } from 'path';
import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from '../src/data/questions';
import { validateQuestionCatalog } from '../src/domain/questionCatalog';
import { TASK_TYPES } from '../src/domain/types';
import { getAnswerFlowHint } from '../src/data/answerFlowHints';
import { getQuestionPresentation } from '../src/data/questionPresentation';
import { QUESTION_BANK_TARGET, QUESTION_SOURCES, QUESTION_SOURCES_CHECKED_AT } from '../src/data/questionSources';
import { REPORTED_QUESTIONS } from '../src/data/questions/reported';

const errors = validateQuestionCatalog(QUESTION_CATALOG);
const missingHints = ACTIVE_QUESTION_VARIANTS.filter(item => !getAnswerFlowHint(item.family_id, item)).map(item => item.id);
if (errors.length || missingHints.length) throw new Error(JSON.stringify({ errors, missingHints }));
const count = (familyIds: Set<string>) => ACTIVE_QUESTION_VARIANTS.filter(item => familyIds.has(item.family_id)).length;
const topics = [...new Set(ACTIVE_QUESTION_FAMILIES.map(item => item.topic))].map(topic => {
  const families = ACTIVE_QUESTION_FAMILIES.filter(item => item.topic === topic);
  return { topic, label: getQuestionPresentation(families[0]).topicLabel, answerTasks: families.length,
    questions: count(new Set(families.map(item => item.id))), taskTypes: [...new Set(families.map(item => item.task_type))] };
});
const questions = ACTIVE_QUESTION_VARIANTS.map(variant => {
  const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === variant.family_id)!;
  return { id: variant.id, familyId: family.id, title: family.title_ko, topic: family.topic,
    ...getQuestionPresentation(family, variant), prompt: variant.prompt_en, meaning: variant.meaning_ko,
    evidence: REPORTED_QUESTIONS.find(entry => `var_${entry.key}_1` === variant.id)?.evidence ?? null,
    hint: getAnswerFlowHint(family.id, variant) };
});
const report = {
  checkedAt: QUESTION_SOURCES_CHECKED_AT, target: QUESTION_BANK_TARGET,
  activeQuestions: questions.length, distinctAnswerTasks: ACTIVE_QUESTION_FAMILIES.length,
  topicCount: topics.length, reportedPracticeQuestions: questions.filter(item => item.source).length,
  originalPracticeQuestions: questions.filter(item => !item.source).length,
  officialPastQuestionsVerified: 0, remainingToTarget: Math.max(0, QUESTION_BANK_TARGET - questions.length),
  sourceCount: Object.keys(QUESTION_SOURCES).length, missingHints,
  taskTypes: TASK_TYPES.map(type => ({ type, questions: count(new Set(ACTIVE_QUESTION_FAMILIES.filter(item => item.task_type === type).map(item => item.id))) })),
  topics, questions,
};
const workspace = resolve(__dirname, '..');
const directory = resolve(workspace, process.argv[2] ?? 'artifacts/question-bank-growth-20261025');
const relativeDirectory = relative(workspace, directory);
if (isAbsolute(relativeDirectory) || relativeDirectory === '..' || relativeDirectory.startsWith('../') || relativeDirectory.startsWith('..\\')) {
  throw new Error('Audit output must remain inside the workspace.');
}
mkdirSync(directory, { recursive: true });
writeFileSync(resolve(directory, 'catalog-audit.json'), JSON.stringify(report, null, 2) + '\n');
const { questions: _, ...summary } = report;
console.log(JSON.stringify(summary, null, 2));
