"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MOCK_ASR_USAGE = exports.containerM4aParser = exports.MAX_ACCOUNT_ASR_SECONDS = void 0;
exports.isVerifiedDecodedAsrMeasurement = isVerifiedDecodedAsrMeasurement;
exports.assertAccountAsrBinding = assertAccountAsrBinding;
exports.measureAccountAsr = measureAccountAsr;
exports.compareMockAsrUsage = compareMockAsrUsage;
const crypto_1 = require("crypto");
const m4aContainer_1 = require("./m4aContainer");
const aiModels_1 = require("../../config/aiModels");
const gatewayError_1 = require("../../ai/contracts/gatewayError");
const upstreamDeadline_1 = require("../upstreamDeadline");
const maintenanceWork_1 = require("./maintenanceWork");
const recordingLimits_1 = require("../../config/recordingLimits");
const verifiedFfmpegDecoder_1 = require("./verifiedFfmpegDecoder");
exports.MAX_ACCOUNT_ASR_SECONDS = recordingLimits_1.MAX_DECODED_RECORDING_SECONDS;
const MAX_TABLE_ENTRIES = 65_536;
const MODEL = aiModels_1.PRODUCT_AI_MODELS.transcription;
exports.containerM4aParser = {
    kind: 'M4A_CONTAINER',
    inspect: async (bytes, signal) => (0, m4aContainer_1.inspectM4aContainer)(bytes, signal),
};
function isContainer(parser) {
    return 'kind' in parser && parser.kind === 'M4A_CONTAINER';
}
const verifiedMeasurements = new WeakSet();
function isVerifiedDecodedAsrMeasurement(value) {
    return typeof value === 'object' && value !== null && verifiedMeasurements.has(value);
}
function containerSeconds(inspection) {
    if (inspection.evidence !== 'M4A_CONTAINER_TIMELINE' || !positiveInteger(inspection.ticks)
        || !positiveInteger(inspection.timescale) || inspection.ticks > exports.MAX_ACCOUNT_ASR_SECONDS * inspection.timescale
        || inspection.seconds !== inspection.ticks / inspection.timescale)
        invalidMedia();
    return inspection.seconds;
}
function invalidMedia(stage) {
    const err = new gatewayError_1.GatewayError('UNSUPPORTED_MEDIA');
    throw stage ? (0, verifiedFfmpegDecoder_1.tagServerFailureStage)(err, stage) : err;
}
function positiveInteger(value) {
    return Number.isSafeInteger(value) && value > 0;
}
// A deliberately narrow envelope. Unknown, extended, zero-size and repeated
// boxes are rejected rather than assuming their payload has no extra audio.
function mediaRange(bytes) {
    const seen = new Set();
    let media;
    for (let offset = 0; offset < bytes.length;) {
        if (bytes.length - offset < 8)
            invalidMedia();
        const size = bytes.readUInt32BE(offset);
        const kind = bytes.toString('latin1', offset + 4, offset + 8);
        if (!['ftyp', 'moov', 'mdat'].includes(kind) || seen.has(kind))
            invalidMedia();
        if (offset === 0 && kind !== 'ftyp')
            invalidMedia();
        const end = offset + size;
        if (size <= 8 || end > bytes.length)
            invalidMedia();
        if (kind === 'ftyp' && (size < 16 || size % 4 !== 0))
            invalidMedia();
        if (kind === 'mdat')
            media = { start: offset + 8, end };
        seen.add(kind);
        offset = end;
    }
    if (!media || !seen.has('moov'))
        invalidMedia();
    return media;
}
function validatedSeconds(inspection, media) {
    if (inspection?.evidence !== 'MOCK_M4A_INSPECTION' || inspection.selfContained !== true || inspection.tracks?.length !== 1)
        invalidMedia();
    const track = inspection.tracks[0];
    if (track?.kind !== 'audio' || track.codec !== 'mp4a' || !positiveInteger(track.timescale) || track.timescale > 0xffffffff)
        invalidMedia();
    const { timing, chunks } = track;
    if (!Array.isArray(timing) || !timing.length || timing.length > MAX_TABLE_ENTRIES
        || !Array.isArray(chunks) || !chunks.length || chunks.length > MAX_TABLE_ENTRIES)
        invalidMedia();
    let ticks = 0n;
    let timedSamples = 0n;
    const timescale = BigInt(track.timescale);
    const maxTicks = timescale * BigInt(exports.MAX_ACCOUNT_ASR_SECONDS);
    for (const run of timing) {
        if (!run || !positiveInteger(run.sampleCount) || !positiveInteger(run.deltaTicks))
            invalidMedia();
        ticks += BigInt(run.sampleCount) * BigInt(run.deltaTicks);
        if (ticks > maxTicks)
            invalidMedia();
        timedSamples += BigInt(run.sampleCount);
    }
    if (!positiveInteger(track.declaredTicks) || ticks !== BigInt(track.declaredTicks))
        invalidMedia();
    let end = media.start;
    let mappedSamples = 0n;
    for (const chunk of chunks) {
        if (!chunk || chunk.offset !== end || !positiveInteger(chunk.bytes)
            || chunk.bytes > media.end - end || !positiveInteger(chunk.sampleCount)
            || chunk.sampleCount > chunk.bytes)
            invalidMedia();
        end += chunk.bytes;
        mappedSamples += BigInt(chunk.sampleCount);
    }
    if (end !== media.end || mappedSamples !== timedSamples)
        invalidMedia();
    return Number(ticks) / track.timescale;
}
const sha256 = (bytes) => (0, crypto_1.createHash)('sha256').update(bytes).digest('hex');
function assertAccountAsrBinding(input, measured) {
    if (!Buffer.isBuffer(input.audioBuffer) || input.audioBuffer.length !== measured.bytes
        || input.audioAsset?.file_size_bytes !== measured.bytes || input.audioAsset.duration_ms !== measured.reportedMs
        || input.audioAsset.uri !== '' || input.audioAsset.mime_type !== 'audio/m4a'
        || input.filename !== 'recording.m4a' || input.model !== MODEL || measured.model !== MODEL
        || sha256(input.audioBuffer) !== measured.sha256)
        throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
}
async function measureAccountAsr(input, parser, signal) {
    const verified = (0, verifiedFfmpegDecoder_1.isVerifiedFfmpegDecoder)(parser);
    if ((!verified && process.env.NODE_ENV !== 'test') || typeof parser?.inspect !== 'function'
        || ('kind' in parser && parser.kind === 'VERIFIED_FFMPEG_DECODE' && !verified))
        throw (0, verifiedFfmpegDecoder_1.tagServerFailureStage)(new gatewayError_1.GatewayError('SERVICE_NOT_READY'), 'asr_parser_unverified');
    const timeoutMs = parser.timeoutMs ?? 2000;
    if (!positiveInteger(timeoutMs) || timeoutMs > (verified ? 30_000 : 5000))
        throw (0, verifiedFfmpegDecoder_1.tagServerFailureStage)(new gatewayError_1.GatewayError('SERVICE_NOT_READY'), 'asr_parser_timeout_config');
    // Whole, positive, safely represented milliseconds are required as telemetry.
    // No comparison to the file timeline: priming/padding can exceed the UI clock.
    // Even 1 or MAX_SAFE_INTEGER cannot alter the decoder cap or the 185s reserve.
    if (!positiveInteger(input.audioAsset?.duration_ms))
        throw (0, verifiedFfmpegDecoder_1.tagServerFailureStage)(new gatewayError_1.GatewayError('INVALID_REQUEST'), 'asr_duration_invalid');
    if (!Buffer.isBuffer(input.audioBuffer) || !input.audioBuffer.length || input.audioBuffer.length > 16 * 1024 * 1024)
        invalidMedia('asr_buffer_invalid');
    const media = isContainer(parser) || verified ? undefined : mediaRange(input.audioBuffer);
    const digest = sha256(input.audioBuffer);
    const reportedMs = input.audioAsset.duration_ms;
    const copy = Buffer.from(input.audioBuffer);
    const deadline = (0, upstreamDeadline_1.upstreamDeadline)(timeoutMs, signal);
    let abort;
    try {
        if (deadline.signal.aborted)
            throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT');
        if ((0, verifiedFfmpegDecoder_1.isVerifiedFfmpegDecoder)(parser)) {
            // Await process close and temporary-copy cleanup even on cancellation.
            const decoded = await (0, maintenanceWork_1.trackMaintenanceWork)(() => parser.inspect(copy, deadline.signal));
            if (deadline.signal.aborted)
                throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT');
            if (decoded.evidence !== 'VERIFIED_DECODED' || decoded.originalSha256 !== digest || sha256(copy) !== digest
                || !positiveInteger(decoded.decodedFrames) || !positiveInteger(decoded.sampleRate)
                || decoded.decodedFrames > exports.MAX_ACCOUNT_ASR_SECONDS * decoded.sampleRate
                || decoded.seconds !== decoded.decodedFrames / decoded.sampleRate)
                invalidMedia();
            const { seconds, originalSha256, ...proof } = decoded;
            const measured = Object.freeze({ ...proof, complete: true, model: MODEL,
                inputTokens: 0, outputTokens: 0, audioSeconds: seconds, sha256: originalSha256, bytes: copy.length, reportedMs });
            assertAccountAsrBinding(input, measured);
            verifiedMeasurements.add(measured);
            return measured;
        }
        const cancelled = new Promise((_, reject) => {
            abort = () => reject(new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT'));
            deadline.signal.addEventListener('abort', abort, { once: true });
        });
        const timeline = await Promise.race([
            cancelled,
            (0, maintenanceWork_1.trackMaintenanceWork)(async () => {
                if (isContainer(parser)) {
                    const inspection = await parser.inspect(copy, deadline.signal);
                    return { evidence: 'M4A_CONTAINER_TIMELINE', seconds: containerSeconds(inspection) };
                }
                if (!media)
                    invalidMedia();
                const inspection = await parser.inspect(copy, deadline.signal);
                return { evidence: 'MOCK_ASR_TIMELINE', seconds: validatedSeconds(inspection, media) };
            }),
        ]);
        if (deadline.signal.aborted)
            throw new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT');
        if (sha256(copy) !== digest)
            throw new gatewayError_1.GatewayError('SERVICE_NOT_READY');
        const measured = Object.freeze({
            evidence: timeline.evidence, complete: true, model: MODEL, inputTokens: 0, outputTokens: 0,
            audioSeconds: timeline.seconds,
            sha256: digest, bytes: copy.length, reportedMs,
        });
        assertAccountAsrBinding(input, measured);
        return measured;
    }
    catch (error) {
        const stage = (0, verifiedFfmpegDecoder_1.getServerFailureStage)(error);
        if (deadline.signal.aborted) {
            const err = new gatewayError_1.GatewayError('UPSTREAM_TIMEOUT');
            throw stage ? (0, verifiedFfmpegDecoder_1.tagServerFailureStage)(err, stage) : err;
        }
        // Only relay the allowlisted local gate codes, never parser details.
        if (error instanceof gatewayError_1.GatewayError && ['UNSUPPORTED_MEDIA', 'INVALID_REQUEST'].includes(error.code)) {
            const err = new gatewayError_1.GatewayError(error.code);
            throw stage ? (0, verifiedFfmpegDecoder_1.tagServerFailureStage)(err, stage) : err;
        }
        const err = new gatewayError_1.GatewayError('SERVICE_NOT_READY');
        throw stage ? (0, verifiedFfmpegDecoder_1.tagServerFailureStage)(err, stage) : err;
    }
    finally {
        if (abort)
            deadline.signal.removeEventListener('abort', abort);
        deadline.dispose();
    }
}
// A server-side symbol keeps the mock receipt out of the client contract and
// retained JSON. Provider responses have no way to create this evidence.
exports.MOCK_ASR_USAGE = Symbol('mock ASR usage receipt');
function compareMockAsrUsage(receipt, measured) {
    const evidence = { evidence: 'MOCK_ASR_USAGE', model: MODEL };
    if (receipt === undefined)
        return { ...evidence, status: 'MISSING' };
    if (receipt?.evidence !== evidence.evidence || receipt.model !== measured.model)
        return { ...evidence, status: 'INCONSISTENT' };
    if (receipt.usage === undefined)
        return { ...evidence, status: 'MISSING' };
    const { type, seconds } = receipt.usage ?? {};
    if (type !== 'duration' || !Number.isFinite(seconds) || seconds <= 0
        || seconds > exports.MAX_ACCOUNT_ASR_SECONDS || seconds !== measured.audioSeconds)
        return { ...evidence, status: 'INCONSISTENT' };
    return { ...evidence, status: 'MATCHED', seconds };
}
