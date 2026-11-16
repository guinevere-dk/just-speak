"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VerifiedInputTokenCounter = exports.OpenAiInputTokenCounter = exports.isVerifiedTokenMeasurement = exports.INPUT_TOKEN_ENDPOINT = void 0;
exports.generationEnvelope = generationEnvelope;
exports.assertGenerationBinding = assertGenerationBinding;
const crypto_1 = require("crypto");
const aiModels_1 = require("../../config/aiModels");
const serverOpenAiAdapters_1 = require("../serverOpenAiAdapters");
const accountCostAuthority_1 = require("./accountCostAuthority");
exports.INPUT_TOKEN_ENDPOINT = 'https://api.openai.com/v1/responses/input_tokens';
const verifiedCounts = new WeakSet();
const isVerifiedTokenMeasurement = (v) => !!v && typeof v === 'object' && verifiedCounts.has(v);
exports.isVerifiedTokenMeasurement = isVerifiedTokenMeasurement;
function generationEnvelope(input) {
    if (!input || ['promptEn', 'originalStoryText', 'requestedStyle'].some(k => typeof input[k] !== 'string' || !input[k].trim())
        || ['model', 'schema', 'system', 'instructions', 'text'].some(k => Object.hasOwn(input, k)))
        throw new accountCostAuthority_1.AccountCostError();
    const payload = (0, serverOpenAiAdapters_1.buildAnswerGenerationPayload)(input);
    // The count contract accepts input/reasoning/text (including the complete schema).
    // Output cap and response storage are not count endpoint parameters.
    const { store: _store, max_output_tokens: _cap, ...countBody } = payload;
    const revision = aiModels_1.ANSWER_PROMPT_REVISION;
    const inputHash = (0, crypto_1.createHash)('sha256').update(JSON.stringify({ revision, payload })).digest('hex');
    return { payload, countBody, binding: { model: payload.model, inputHash, revision } };
}
function assertGenerationBinding(input, binding) {
    const expected = generationEnvelope(input).binding;
    if (!binding || binding.model !== aiModels_1.PRODUCT_AI_MODELS.answerGeneration || binding.model !== expected.model || binding.inputHash !== expected.inputHash || binding.revision !== expected.revision)
        throw new accountCostAuthority_1.AccountCostError();
}
/** Explicit non-production adapter. No environment key/default fetch fallback.
 * A production transport/consent/model/tariff approval has NOT been implemented.
 * Timeout/abort poisons the instance so an uncooperative transport cannot create
 * unbounded overlapping requests by releasing its concurrency slot early. */
class OpenAiInputTokenCounter {
    config;
    active = 0;
    poisoned = false;
    timeoutMs;
    constructor(config) {
        this.config = config;
        this.timeoutMs = config?.timeoutMs ?? 5000;
        if (!Number.isInteger(this.timeoutMs) || this.timeoutMs < 1 || this.timeoutMs > 5000)
            throw new accountCostAuthority_1.AccountCostError();
    }
    async measure(input, signal) {
        if (process.env.NODE_ENV !== 'test' || !this.config || this.config.evidence !== 'MOCK_INPUT_TOKENS' || this.config.credential !== 'synthetic-count-credential' || typeof this.config.fetchImpl !== 'function' || this.poisoned || this.active >= 2 || signal?.aborted)
            throw new accountCostAuthority_1.AccountCostError();
        const envelope = generationEnvelope(input), wire = JSON.stringify(envelope.countBody);
        const controller = new AbortController();
        let reader;
        let rejectAbort;
        const cancelled = new Promise((_, reject) => { rejectAbort = reject; });
        const abort = () => { this.poisoned = true; controller.abort(); rejectAbort(new accountCostAuthority_1.AccountCostError()); };
        signal?.addEventListener('abort', abort, { once: true });
        const timer = setTimeout(abort, this.timeoutMs);
        this.active++;
        const bounded = (p) => Promise.race([p, cancelled]);
        try {
            const response = await bounded(this.config.fetchImpl(exports.INPUT_TOKEN_ENDPOINT, { method: 'POST', redirect: 'error', signal: controller.signal,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.config.credential}` }, body: wire }));
            if (controller.signal.aborted || response.status !== 200 || response.redirected || response.url !== exports.INPUT_TOKEN_ENDPOINT || !response.body)
                throw new accountCostAuthority_1.AccountCostError();
            const length = response.headers.get('content-length');
            if (length !== null && (!/^\d+$/.test(length) || Number(length) > 4096))
                throw new accountCostAuthority_1.AccountCostError();
            reader = response.body.getReader();
            let bytes = 0;
            const chunks = [];
            for (;;) {
                const item = await bounded(reader.read());
                if (controller.signal.aborted)
                    throw new accountCostAuthority_1.AccountCostError();
                if (item.done)
                    break;
                bytes += item.value.byteLength;
                if (bytes > 4096)
                    throw new accountCostAuthority_1.AccountCostError();
                chunks.push(item.value);
            }
            const raw = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
            const value = JSON.parse(raw);
            if (!value || Object.keys(value).sort().join(',') !== 'input_tokens,object' || (raw.match(/"(?:object|input_tokens)"\s*:/g) || []).length !== 2 || value.object !== 'response.input_tokens' || !Number.isSafeInteger(value.input_tokens) || value.input_tokens <= 0)
                throw new accountCostAuthority_1.AccountCostError();
            if (controller.signal.aborted || signal?.aborted)
                throw new accountCostAuthority_1.AccountCostError();
            assertGenerationBinding(input, envelope.binding);
            return { ...envelope.binding, evidence: 'MOCK_INPUT_TOKENS', complete: true, inputTokens: value.input_tokens, outputTokens: 1200, audioSeconds: 0 };
        }
        catch {
            throw new accountCostAuthority_1.AccountCostError();
        }
        finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
            controller.abort();
            void reader?.cancel().catch(() => { });
            this.active--;
        }
    }
}
exports.OpenAiInputTokenCounter = OpenAiInputTokenCounter;
/** Explicit project-scoped official counter. Full system prompt/schema is counted.
 * No retry, approximation, synthetic evidence promotion, logging or env fallback.
 * An abort poisons the transport until a deliberate runtime restart.
 */
class VerifiedInputTokenCounter {
    config;
    active = 0;
    poisoned = false;
    constructor(config) {
        this.config = config;
        if (!/^sk-[A-Za-z0-9_-]{8,512}$/.test(config.credential) || config.credential.startsWith('sk-admin-') || !/^proj_[A-Za-z0-9_-]{1,128}$/.test(config.projectId) || typeof config.fetchImpl !== 'function')
            throw new accountCostAuthority_1.AccountCostError();
    }
    async measure(input, signal) {
        if (this.poisoned || this.active >= 2 || signal?.aborted)
            throw new accountCostAuthority_1.AccountCostError();
        const envelope = generationEnvelope(input), controller = new AbortController();
        let reader;
        let rejectAbort;
        const cancellation = new Promise((_, reject) => { rejectAbort = reject; });
        const abort = () => { this.poisoned = true; controller.abort(); rejectAbort(new accountCostAuthority_1.AccountCostError()); };
        signal?.addEventListener('abort', abort, { once: true });
        const timer = setTimeout(abort, 5000);
        this.active++;
        const bounded = (p) => Promise.race([p, cancellation]);
        try {
            const response = await bounded(this.config.fetchImpl(exports.INPUT_TOKEN_ENDPOINT, { method: 'POST', redirect: 'error', signal: controller.signal,
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${this.config.credential}`, 'OpenAI-Project': this.config.projectId }, body: JSON.stringify(envelope.countBody) }));
            if (response.status !== 200 || response.redirected || response.url !== exports.INPUT_TOKEN_ENDPOINT || !response.body || controller.signal.aborted)
                throw new accountCostAuthority_1.AccountCostError();
            const length = response.headers.get('content-length');
            if (length !== null && (!/^\d+$/.test(length) || Number(length) > 4096))
                throw new accountCostAuthority_1.AccountCostError();
            reader = response.body.getReader();
            const chunks = [];
            let bytes = 0;
            for (;;) {
                const part = await bounded(reader.read());
                if (part.done)
                    break;
                bytes += part.value.length;
                if (bytes > 4096)
                    throw new accountCostAuthority_1.AccountCostError();
                chunks.push(part.value);
            }
            const raw = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)), value = JSON.parse(raw);
            if (Object.keys(value).sort().join(',') !== 'input_tokens,object' || (raw.match(/"(?:object|input_tokens)"\s*:/g) || []).length !== 2 || value.object !== 'response.input_tokens' || !Number.isSafeInteger(value.input_tokens) || value.input_tokens < 1 || value.input_tokens > 32768 || controller.signal.aborted || signal?.aborted)
                throw new accountCostAuthority_1.AccountCostError();
            assertGenerationBinding(input, envelope.binding);
            const result = Object.freeze({ ...envelope.binding, evidence: 'VERIFIED_INPUT_TOKENS', complete: true, inputTokens: value.input_tokens, outputTokens: 1200, audioSeconds: 0 });
            verifiedCounts.add(result);
            return result;
        }
        catch {
            throw new accountCostAuthority_1.AccountCostError();
        }
        finally {
            clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
            controller.abort();
            void reader?.cancel().catch(() => { });
            this.active--;
        }
    }
}
exports.VerifiedInputTokenCounter = VerifiedInputTokenCounter;
