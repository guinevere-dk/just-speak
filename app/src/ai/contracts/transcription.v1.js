"use strict";
/**
 * transcription.v1.ts
 * 음성 전사(ASR) 독립 작업 계약 (v1.0)
 *
 * 제품 불변 규칙:
 * - provider가 실제 language segment confidence를 지원하지 않는다면 가짜 confidence를 만들지 않는다.
 * - status != 'ready' 상태의 불완전한 결과는 정상 완료로 취급하지 않는다.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateTranscriptionOutput = validateTranscriptionOutput;
const common_v1_1 = require("./common.v1");
const telemetry_v1_1 = require("./telemetry.v1");
function validateTranscriptionOutput(output) {
    const errors = [];
    if (!output || typeof output !== 'object') {
        return { valid: false, errors: ['Transcription output must be an object'] };
    }
    // 관리 필드 침범 검사
    errors.push(...(0, common_v1_1.checkNoAdministrativeFields)(output, 'TranscriptionOutput'));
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
        if (typeof output.transcript_raw !== 'string' || !output.transcript_raw.trim()) {
            errors.push('transcript_raw must be a non-empty string when status is "ready"');
        }
    }
    if (output.detected_language_segments) {
        if (!Array.isArray(output.detected_language_segments)) {
            errors.push('detected_language_segments must be an array');
        }
        else {
            for (let i = 0; i < output.detected_language_segments.length; i++) {
                const seg = output.detected_language_segments[i];
                if (!seg || typeof seg !== 'object') {
                    errors.push(`detected_language_segments[${i}] must be an object`);
                    continue;
                }
                const allowedLangs = ['ko', 'en', 'mixed', 'unknown'];
                if (!allowedLangs.includes(seg.language)) {
                    errors.push(`detected_language_segments[${i}].language is invalid: ${seg.language}`);
                }
                if (seg.confidence !== undefined && (typeof seg.confidence !== 'number' || seg.confidence < 0 || seg.confidence > 1)) {
                    errors.push(`detected_language_segments[${i}].confidence must be between 0 and 1 if provided`);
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
