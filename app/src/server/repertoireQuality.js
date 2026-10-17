"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSentenceLikeRepertoire = isSentenceLikeRepertoire;
exports.normalizeRepertoireExpressions = normalizeRepertoireExpressions;
const normalize = (value) => value.normalize('NFKC').toLocaleLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
const wordCount = (value) => normalize(value).split(/\s+/).filter(Boolean).length;
const containsNormalizedSpan = (container, span) => {
    const normalizedContainer = normalize(container);
    const normalizedSpan = normalize(span);
    return Boolean(normalizedSpan) && ` ${normalizedContainer} `.includes(` ${normalizedSpan} `);
};
/** A preference signal, never a hard AnswerGeneration validity rule. */
function isSentenceLikeRepertoire(value) {
    const words = wordCount(value);
    return words > 8 || (words > 5 && /[.!?]$/.test(value.trim())) || /[,;:].+\b(and|but|because|when|while)\b/i.test(value);
}
function scriptSentences(answer) {
    return answer.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map(sentence => sentence.trim()).filter(Boolean) || [];
}
function uniqueNormalizedSentence(answer, example) {
    const target = normalize(example);
    if (!target)
        return null;
    const matches = scriptSentences(answer).filter(sentence => normalize(sentence) === target);
    return matches.length === 1 ? matches[0] : null;
}
function sentenceContainingExpression(answer, expression) {
    const target = normalize(expression);
    if (!target)
        return null;
    const matches = scriptSentences(answer).filter(sentence => containsNormalizedSpan(sentence, target));
    return matches.length === 1 ? matches[0] : null;
}
/**
 * Soft repertoire cleanup. It never manufactures a chunk from a sentence and
 * never rejects the surrounding AnswerGeneration result. Weak items are
 * omitted; safely normalized examples are mapped back to exact script text.
 */
function normalizeRepertoireExpressions(answer, expressions) {
    const issues = [];
    const cleaned = [];
    const seen = new Set();
    expressions.slice(0, 3).forEach((raw, index) => {
        const expression = raw.english_expression.trim();
        const meaning = raw.meaning_ko.trim();
        const example = raw.usage_example.trim();
        const key = normalize(expression);
        if (isSentenceLikeRepertoire(expression)) {
            issues.push({ code: 'REPERTOIRE_SENTENCE_LIKE', index });
            return;
        }
        if (seen.has(key)) {
            issues.push({ code: 'REPERTOIRE_DUPLICATE', index });
            return;
        }
        if (!containsNormalizedSpan(example, key)) {
            issues.push({ code: 'REPERTOIRE_EXPRESSION_NOT_IN_EXAMPLE', index });
            return;
        }
        const exactExample = answer.includes(example)
            ? example
            : uniqueNormalizedSentence(answer, example) || sentenceContainingExpression(answer, expression);
        if (!exactExample) {
            issues.push({ code: 'REPERTOIRE_EXAMPLE_NOT_IN_SCRIPT', index });
            return;
        }
        seen.add(key);
        cleaned.push({
            english_expression: expression,
            meaning_ko: meaning,
            usage_example: exactExample,
            source_type: raw.source_type,
        });
    });
    return { expressions: cleaned, issues };
}
