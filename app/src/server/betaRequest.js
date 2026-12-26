"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readBoundedBody = readBoundedBody;
exports.parseBetaRequest = parseBetaRequest;
const gatewayError_1 = require("../ai/contracts/gatewayError");
const multipartParser_1 = require("./multipartParser");
const practiceCatalog_1 = require("../data/practiceCatalog");
const costTrace_1 = require("../ai/contracts/costTrace");
const practiceGoal_1 = require("../domain/practiceGoal");
function readBoundedBody(req, max, timeoutMs) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let bytes = 0, ended = false;
        const finish = (error) => {
            if (ended)
                return;
            ended = true;
            clearTimeout(timer);
            req.off('data', onData);
            req.off('end', onEnd);
            req.off('aborted', onAbort);
            if (error) {
                chunks.length = 0;
                req.pause();
                reject(error);
            }
            else
                resolve(Buffer.concat(chunks, bytes));
        };
        const onData = (chunk) => { bytes += chunk.length; if (bytes > max)
            finish(new gatewayError_1.GatewayError('REQUEST_TOO_LARGE'));
        else
            chunks.push(chunk); };
        const onEnd = () => finish(), onAbort = () => finish(new gatewayError_1.GatewayError('REQUEST_TIMEOUT'));
        const timer = setTimeout(() => finish(new gatewayError_1.GatewayError('REQUEST_TIMEOUT')), timeoutMs);
        req.on('data', onData);
        req.on('end', onEnd);
        req.on('aborted', onAbort);
        req.on('error', onAbort); // Absorb late socket errors after rejection too.
    });
}
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const str = (value, max = 16000) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
function parseBetaRequest(operation, raw, contentType, config) {
    if (operation === 'transcription') {
        const boundary = (0, multipartParser_1.extractBoundary)(contentType);
        if (!boundary)
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        const parsed = (0, multipartParser_1.parseMultipartFormData)(raw, boundary), file = parsed.files.file;
        if (!file || !file.size || !str(parsed.fields.requestId, 128))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        if (Object.keys(parsed.fields).some(k => !['requestId', 'submissionId', 'costTrace', 'duration_ms', 'file_size_bytes', 'mime_type'].includes(k)))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        if (!['audio/m4a', 'audio/mp4'].includes(file.mimeType.toLowerCase()) || file.size < 12 || file.data.subarray(4, 8).toString('ascii') !== 'ftyp')
            throw new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA');
        if (file.size > config.maxAudioBytes)
            throw new gatewayError_1.GatewayError('REQUEST_TOO_LARGE');
        const duration = Number(parsed.fields.duration_ms);
        if (!Number.isFinite(duration) || duration <= 0)
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        if (parsed.fields.submissionId && !/^[A-Za-z0-9_:-]{1,128}$/.test(parsed.fields.submissionId))
            throw new gatewayError_1.GatewayError('INVALID_REQUEST');
        let costTrace;
        try {
            costTrace = (0, costTrace_1.parseCostTrace)(JSON.parse(parsed.fields.costTrace || 'null'));
        }
        catch { /* Optional diagnostics only. */ }
        return { requestId: parsed.fields.requestId, submissionId: parsed.fields.submissionId, costTrace, audioAsset: { uri: '', duration_ms: duration, file_size_bytes: file.size, mime_type: 'audio/m4a' }, audioBuffer: file.data, filename: 'recording.m4a' };
    }
    let value;
    try {
        value = JSON.parse(raw.toString('utf8'));
    }
    catch {
        throw new gatewayError_1.GatewayError('INVALID_REQUEST');
    }
    let valid = object(value) && str(value.requestId, 128);
    if (operation === 'answer_generation') {
        valid = valid && str(value.promptEn, 4000) && str(value.taskType, 64) && str(value.originalStoryText)
            && ['simple', 'rich'].includes(value.requestedStyle) && (value.promptKo == null || str(value.promptKo, 4000))
            && (value.includeAssessment == null || typeof value.includeAssessment === 'boolean')
            && (value.durationMs == null || (typeof value.durationMs === 'number' && Number.isFinite(value.durationMs) && value.durationMs > 0 && value.durationMs <= 1800000))
            && (value.spokenSentenceCount == null || (Number.isSafeInteger(value.spokenSentenceCount) && value.spokenSentenceCount >= 0 && value.spokenSentenceCount <= 500));
        const variant = practiceCatalog_1.PRACTICE_CATALOG.variants.find(v => v.id === value?.variantId);
        const family = practiceCatalog_1.PRACTICE_CATALOG.families.find(f => f.id === value?.questionFamilyId);
        valid = valid && str(value.submissionId, 128) && /^[A-Za-z0-9_:-]+$/.test(value.submissionId)
            && !!variant && !!family && variant.family_id === family.id && variant.prompt_en === value.promptEn && family.topic === value.topicId;
    }
    else {
        valid = valid && object(value.presentedQuestionSnapshot) && str(value.presentedQuestionSnapshot.promptEn, 4000)
            && str(value.presentedQuestionSnapshot.variantId, 128) && str(value.presentedQuestionSnapshot.taskType, 64)
            && object(value.transcriptUsed) && str(value.transcriptUsed.text) && str(value.rawTranscriptText)
            && object(value.answerVersionUsed) && str(value.answerVersionUsed.id, 128) && str(value.answerVersionUsed.answerText)
            && ['script_hidden', 'script_peeked', 'script_visible'].includes(value.helpState);
        if (value?.isRecallSpeaking)
            valid = valid && object(value.recallContext)
                && ['ASSISTED_RECALL', 'UNAIDED_RECALL'].includes(value.recallContext.assistance)
                && (value.baselineTranscriptText == null || str(value.baselineTranscriptText))
                && (value.recommendedExpressions == null || (Array.isArray(value.recommendedExpressions) && value.recommendedExpressions.length <= 3 && value.recommendedExpressions.every((v) => str(v, 1000))));
    }
    if (value?.practiceGoal != null && !(0, practiceGoal_1.isPracticeGoal)(value.practiceGoal))
        valid = false;
    if (!valid)
        throw new gatewayError_1.GatewayError('INVALID_REQUEST');
    return value;
}
