"use strict";
/**
 * answer-generation.v1.ts
 * 대본 생성 및 핵심 표현/코치 조언 독립 작업 계약 (v1.0)
 *
 * 제품 불변 규칙:
 * - answer는 1개, expressions는 최대 3개 (개수를 채우기 위한 억지 생성 금지).
 * - simple / rich 두 스타일은 표현 방식만 다르고 사실관계는 동일해야 함.
 * - 코치 조언의 evidence_quote는 실제 발화/대본에 존재하는 문자열이어야 함 (허위 인용 차단).
 * - UI ID, 횟수, 날짜, 결제 등의 관리 데이터는 AI가 생성하지 않는다.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateAnswerGenerationOutput = validateAnswerGenerationOutput;
exports.splitDeterministicSentences = splitDeterministicSentences;
exports.resolveEvidenceQuote = resolveEvidenceQuote;
exports.materializeAnswerGeneration = materializeAnswerGeneration;
const common_v1_1 = require("./common.v1");
const telemetry_v1_1 = require("./telemetry.v1");
function validateAnswerGenerationOutput(output, request) {
    const errors = [];
    if (!output || typeof output !== 'object') {
        return { valid: false, errors: ['AnswerGeneration output must be an object'] };
    }
    // 관리 필드 침범 검사
    errors.push(...(0, common_v1_1.checkNoAdministrativeFields)(output, 'AnswerGenerationOutput'));
    if (output.schema_version === '1.1')
        return validateCoachingOutput(output, errors, request);
    if (output.schema_version !== '1.0') {
        errors.push('schema_version must be "1.0"');
    }
    const allowedStatuses = [
        'ready',
        'needs_detail',
        'unable_to_analyze',
        'failed',
        'PROVIDER_NOT_CONNECTED',
    ];
    if (!allowedStatuses.includes(output.status)) {
        errors.push(`Invalid status: ${output.status}`);
    }
    if (output.status === 'ready') {
        if (typeof output.answer !== 'string' || !output.answer.trim()) {
            errors.push('answer must be a non-empty string when status is "ready"');
        }
    }
    if (output.expressions) {
        if (!Array.isArray(output.expressions)) {
            errors.push('expressions must be an array');
        }
        else {
            if (output.expressions.length > 3) {
                errors.push('expressions array cannot exceed 3 items');
            }
            for (let i = 0; i < output.expressions.length; i++) {
                const expr = output.expressions[i];
                if (!expr || typeof expr !== 'object') {
                    errors.push(`expressions[${i}] must be an object`);
                    continue;
                }
                if (typeof expr.english_expression !== 'string' || !expr.english_expression.trim()) {
                    errors.push(`expressions[${i}].english_expression must be a non-empty string`);
                }
                if (typeof expr.meaning_ko !== 'string' || !expr.meaning_ko.trim()) {
                    errors.push(`expressions[${i}].meaning_ko must be a non-empty string`);
                }
                if (typeof expr.usage_example !== 'string' || !expr.usage_example.trim()) {
                    errors.push(`expressions[${i}].usage_example must be a non-empty string`);
                }
                if (expr.source_type !== 'user_actual_expression' && expr.source_type !== 'ai_suggested_expression') {
                    errors.push(`expressions[${i}].source_type must be "user_actual_expression" or "ai_suggested_expression"`);
                }
            }
        }
    }
    if (output.coach_notes) {
        if (!Array.isArray(output.coach_notes)) {
            errors.push('coach_notes must be an array');
        }
        else {
            for (let i = 0; i < output.coach_notes.length; i++) {
                const note = output.coach_notes[i];
                if (!note || typeof note !== 'object') {
                    errors.push(`coach_notes[${i}] must be an object`);
                    continue;
                }
                const allowedKinds = ['story_flow', 'grammar_reason', 'expression_tip'];
                if (!allowedKinds.includes(note.kind)) {
                    errors.push(`coach_notes[${i}].kind must be one of: ${allowedKinds.join(', ')}`);
                }
                if (typeof note.message_ko !== 'string' || !note.message_ko.trim()) {
                    errors.push(`coach_notes[${i}].message_ko must be a non-empty string`);
                }
                if (note.evidence_source !== 'user_input' && note.evidence_source !== 'recommended_answer') {
                    errors.push(`coach_notes[${i}].evidence_source must be "user_input" or "recommended_answer"`);
                }
                if (note.origin !== 'user_expression' && note.origin !== 'ai_suggestion') {
                    errors.push(`coach_notes[${i}].origin must be "user_expression" or "ai_suggestion"`);
                }
                // 근거 인용(evidence_quote) 실존 검증
                if (note.evidence_quote && typeof note.evidence_quote === 'string' && note.evidence_quote.trim()) {
                    const quote = note.evidence_quote.trim();
                    if (request && note.evidence_source === 'user_input') {
                        if (!request.originalStoryText.toLowerCase().includes(quote.toLowerCase())) {
                            errors.push(`coach_notes[${i}].evidence_quote "${quote}" does not exist in user originalStoryText`);
                        }
                    }
                    else if (output.answer && note.evidence_source === 'recommended_answer') {
                        if (!output.answer.toLowerCase().includes(quote.toLowerCase())) {
                            errors.push(`coach_notes[${i}].evidence_quote "${quote}" does not exist in generated answer`);
                        }
                    }
                }
            }
        }
    }
    if (output.telemetry) {
        const teleRes = (0, telemetry_v1_1.validateTelemetryLog)(output.telemetry);
        if (!teleRes.valid) {
            errors.push(...teleRes.errors.map(e => `telemetry: ${e}`));
        }
    }
    return { valid: errors.length === 0, errors };
}
function validateCoachingOutput(output, errors, request) {
    const keys = new Set(['schema_version', 'status', 'answer', 'expressions', 'feedback_cards', 'question_alignment', 'assessment', 'provider_metadata', 'telemetry', 'beta_evaluation']);
    if (output.beta_evaluation !== undefined) {
        const ref = output.beta_evaluation;
        if (!ref || typeof ref !== 'object' || !/^eval_[a-f0-9-]{36}$/.test(ref.id || '') ||
            typeof ref.submission_id !== 'string' || !/^[A-Za-z0-9_:-]{1,128}$/.test(ref.submission_id) ||
            Object.keys(ref).some(key => !['id', 'submission_id', 'acknowledged', 'quality_metadata'].includes(key)) ||
            (ref.acknowledged !== undefined && typeof ref.acknowledged !== 'boolean'))
            errors.push('Invalid server evaluation reference');
        if (ref?.quality_metadata !== undefined) {
            const m = ref.quality_metadata;
            if (!m || typeof m !== 'object' || !/^[a-f0-9]{64}$/.test(m.prompt_hash || '') || typeof m.prompt_version !== 'string' ||
                !Number.isSafeInteger(m.generation_latency_ms) || m.generation_latency_ms < 0 ||
                ['input_tokens', 'output_tokens'].some(k => m[k] !== undefined && (!Number.isSafeInteger(m[k]) || m[k] < 0)) ||
                Object.keys(m).some(k => !['prompt_hash', 'prompt_version', 'generation_latency_ms', 'input_tokens', 'output_tokens'].includes(k)))
                errors.push('Invalid quality metadata');
        }
    }
    for (const key of Object.keys(output))
        if (!keys.has(key))
            errors.push(`Unexpected coaching field: ${key}`);
    if (output.status !== 'ready')
        errors.push('coaching status must be ready');
    if (typeof output.answer !== 'string' || !output.answer.trim())
        errors.push('answer must be a non-empty practice script');
    if (!['on_question', 'needs_redirect'].includes(output.question_alignment))
        errors.push('question_alignment is required');
    const cards = output.feedback_cards;
    if (!Array.isArray(cards) || cards.length < 1 || cards.length > 5)
        errors.push('feedback_cards must contain 1–5 useful cards');
    else
        cards.forEach((card, i) => {
            if (!card || typeof card !== 'object' || typeof card.title_ko !== 'string' || !card.title_ko.trim()) {
                errors.push(`feedback_cards[${i}] needs a title`);
                return;
            }
            if (card.type === 'corrections') {
                if (Object.keys(card).some(key => !['type', 'title_ko', 'corrections'].includes(key)))
                    errors.push(`feedback_cards[${i}] has an unexpected field`);
                if (!Array.isArray(card.corrections) || card.corrections.length < 1 || card.corrections.length > 5)
                    errors.push(`feedback_cards[${i}] needs 1–5 corrections`);
                else
                    card.corrections.forEach((correction, j) => {
                        if (Object.keys(correction || {}).some(key => !['original', 'improved', 'reason_ko'].includes(key)) ||
                            !['original', 'improved', 'reason_ko'].every(key => typeof correction?.[key] === 'string' && correction[key].trim()))
                            errors.push(`feedback_cards[${i}].corrections[${j}] is invalid`);
                        // A source quote is useful for UI linking, but a harmless punctuation or
                        // ASR normalization mismatch must not invalidate an otherwise safe result.
                        // The client performs deterministic, unambiguous matching and simply
                        // omits highlighting when the quote cannot be mapped.
                    });
            }
            else if (['core_diagnosis', 'intent_recovery', 'story_flow', 'next_practice'].includes(card.type)) {
                if (Object.keys(card).some(key => !['type', 'title_ko', 'message_ko'].includes(key)) || typeof card.message_ko !== 'string' || !card.message_ko.trim())
                    errors.push(`feedback_cards[${i}] needs a useful message`);
            }
            else
                errors.push(`feedback_cards[${i}] has an unknown type`);
        });
    if (output.question_alignment === 'needs_redirect' && cards?.[0]?.type !== 'core_diagnosis')
        errors.push('off-question feedback must start with core_diagnosis');
    if (Array.isArray(cards) && cards.filter((card) => card.type === 'next_practice').length > 1)
        errors.push('at most one next-practice point');
    if (typeof output.answer === 'string' && output.answer.trim() && Array.isArray(cards) &&
        cards.some((card) => typeof card?.message_ko === 'string' && card.message_ko.includes(output.answer.trim())))
        errors.push('practice script must not be repeated wholesale in a feedback card');
    const expressions = output.expressions;
    // Repertoire quality is soft: the gateway may omit weak sentence-like or
    // ungrounded items without rejecting the otherwise useful generation.
    if (!Array.isArray(expressions) || expressions.length > 3)
        errors.push('expressions must contain at most 3 takeaways');
    else
        expressions.forEach((expression, i) => {
            if (!expression || Object.keys(expression).some(key => !['english_expression', 'meaning_ko', 'usage_example', 'source_type'].includes(key)) ||
                !['english_expression', 'meaning_ko', 'usage_example'].every(key => typeof expression[key] === 'string' && expression[key].trim()) ||
                !['user_actual_expression', 'ai_suggested_expression'].includes(expression.source_type))
                errors.push(`expressions[${i}] is invalid`);
        });
    if (output.telemetry)
        errors.push(...(0, telemetry_v1_1.validateTelemetryLog)(output.telemetry).errors.map(e => `telemetry: ${e}`));
    return { valid: errors.length === 0, errors };
}
// =========================================================================
// Model-Facing Evidence Reference Contract V2 (Deterministic Grounding)
// =========================================================================
/**
 * Deterministic sentence segmenter.
 * Splits text into non-empty trimmed sentence segments based on sentence-ending
 * punctuation (. ! ?) followed by whitespace or line breaks, or line breaks alone.
 * Every returned sentence is a verbatim contiguous substring of the original text.
 */
function splitDeterministicSentences(text) {
    if (!text || typeof text !== 'string' || !text.trim()) {
        return [];
    }
    const normalized = text.trim();
    // Split on sentence boundaries: (?<=[.?!])\s+|\r?\n+
    const rawSegments = normalized.split(/(?<=[.?!])\s+|\r?\n+/);
    return rawSegments
        .map(s => s.trim())
        .filter(s => s.length > 0);
}
/**
 * Deterministic local evidence quote resolver.
 * The model only selects the reference; local code materializes the quote verbatim.
 */
function resolveEvidenceQuote(evidenceRef, recommendedAnswerSentences, userStorySentences) {
    if (!evidenceRef || typeof evidenceRef !== 'object') {
        return { valid: false, error: 'missing or non-object evidence_ref' };
    }
    const { source, sentence_index } = evidenceRef;
    if (source !== 'recommended_answer' && source !== 'user_story') {
        return {
            valid: false,
            error: `unknown evidence source: "${source}" (must be "recommended_answer" or "user_story")`,
        };
    }
    if (typeof sentence_index !== 'number' || !Number.isInteger(sentence_index) || sentence_index < 0) {
        return {
            valid: false,
            error: `invalid sentence_index: ${sentence_index} (must be an integer >= 0)`,
        };
    }
    const pool = source === 'recommended_answer' ? recommendedAnswerSentences : userStorySentences;
    if (sentence_index >= pool.length) {
        return {
            valid: false,
            error: `sentence_index ${sentence_index} out of range for source "${source}" (available length: ${pool.length})`,
        };
    }
    const sentence = pool[sentence_index];
    if (typeof sentence !== 'string' || !sentence.trim()) {
        return {
            valid: false,
            error: `referenced sentence at index ${sentence_index} in source "${source}" is empty`,
        };
    }
    return { valid: true, quote: sentence.trim() };
}
/**
 * Adapts ModelAnswerGenerationV2 into the product-facing AnswerGenerationOutput (v1.0 DTO).
 * Guarantees that every materialized coach_notes[*].evidence_quote is a strictly verbatim
 * contiguous substring of either recommended_answer or user_input (user story).
 */
function materializeAnswerGeneration(modelOutput, userStory, request) {
    const errors = [];
    if (!modelOutput || typeof modelOutput !== 'object') {
        return { valid: false, errors: ['Model output must be an object'] };
    }
    if (modelOutput.schema_version !== '2.0') {
        errors.push(`model schema_version must be "2.0", got "${modelOutput.schema_version}"`);
    }
    if (modelOutput.status !== 'ready') {
        errors.push(`model status must be "ready", got "${modelOutput.status}"`);
    }
    // Model must NOT output top-level evidence_quote
    if ('evidence_quote' in modelOutput) {
        errors.push('model output must not contain top-level evidence_quote');
    }
    const rawSentences = modelOutput.recommended_answer_sentences;
    if (!Array.isArray(rawSentences) || rawSentences.length === 0) {
        errors.push('recommended_answer_sentences must be a non-empty array of strings');
        return { valid: false, errors };
    }
    for (let i = 0; i < rawSentences.length; i++) {
        if (typeof rawSentences[i] !== 'string' || !rawSentences[i].trim()) {
            errors.push(`recommended_answer_sentences[${i}] must be a non-empty string`);
        }
    }
    if (errors.length > 0) {
        return { valid: false, errors };
    }
    const userStorySentences = typeof userStory === 'string'
        ? splitDeterministicSentences(userStory)
        : userStory;
    const recommendedAnswerSentences = rawSentences.map((s) => s.trim());
    const joinedAnswer = recommendedAnswerSentences.join(' ');
    const materializedCoachNotes = [];
    if (modelOutput.coach_notes) {
        if (!Array.isArray(modelOutput.coach_notes)) {
            errors.push('coach_notes must be an array');
        }
        else {
            for (let i = 0; i < modelOutput.coach_notes.length; i++) {
                const note = modelOutput.coach_notes[i];
                if (!note || typeof note !== 'object') {
                    errors.push(`coach_notes[${i}] must be an object`);
                    continue;
                }
                // Model must NOT output evidence_quote directly in V2 contract
                if ('evidence_quote' in note) {
                    errors.push(`coach_notes[${i}] must not contain evidence_quote in V2 contract; use evidence_ref`);
                }
                const resolveRes = resolveEvidenceQuote(note.evidence_ref, recommendedAnswerSentences, userStorySentences);
                if (!resolveRes.valid || !resolveRes.quote) {
                    errors.push(`coach_notes[${i}]: ${resolveRes.error ?? 'failed to resolve quote'}`);
                    continue;
                }
                const productEvidenceSource = note.evidence_ref.source === 'user_story' ? 'user_input' : 'recommended_answer';
                materializedCoachNotes.push({
                    kind: note.kind,
                    message_ko: note.message_ko,
                    evidence_source: productEvidenceSource,
                    evidence_quote: resolveRes.quote,
                    origin: note.origin,
                });
            }
        }
    }
    if (errors.length > 0) {
        return { valid: false, errors };
    }
    const productOutput = {
        schema_version: '1.0',
        status: 'ready',
        answer: joinedAnswer,
        expressions: modelOutput.expressions,
        coach_notes: materializedCoachNotes,
        follow_up_question: modelOutput.follow_up_question,
    };
    const rawUserStoryText = typeof userStory === 'string'
        ? userStory
        : userStory.join(' ');
    const effectiveRequest = request ?? (rawUserStoryText.trim() ? {
        requestId: 'req_materialize',
        promptEn: '',
        taskType: 'description',
        originalStoryText: rawUserStoryText,
        requestedStyle: 'rich',
    } : undefined);
    const productValidation = validateAnswerGenerationOutput(productOutput, effectiveRequest);
    if (!productValidation.valid) {
        errors.push(...productValidation.errors.map(e => `product validation: ${e}`));
        return { valid: false, errors };
    }
    return {
        valid: true,
        productOutput,
        errors: [],
    };
}
