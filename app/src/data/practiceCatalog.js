"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PRACTICE_CATALOG = void 0;
const questions_1 = require("./questions");
const surveyQuestions_1 = require("./surveyQuestions");
const questionCatalog_1 = require("../domain/questionCatalog");
/** Both catalogs are retained in SQLite; discovery alone applies the survey. */
exports.PRACTICE_CATALOG = {
    families: [...questions_1.QUESTION_CATALOG.families, ...surveyQuestions_1.SURVEY_QUESTION_CATALOG.families],
    variants: [...questions_1.QUESTION_CATALOG.variants, ...surveyQuestions_1.SURVEY_QUESTION_CATALOG.variants],
};
(0, questionCatalog_1.assertQuestionCatalog)(exports.PRACTICE_CATALOG);
