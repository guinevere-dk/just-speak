"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.GatewayError = exports.GATEWAY_ERRORS = void 0;
exports.isGatewayErrorCode = isGatewayErrorCode;
exports.findGatewayError = findGatewayError;
/** Public wire contract. Never put provider/SQL messages in this envelope. */
exports.GATEWAY_ERRORS = {
    AUTH_EMAIL_UNVERIFIED: [403, false, '이메일 인증을 완료한 뒤 인증 상태를 다시 확인해 주세요.'],
    ACCOUNT_SERVICE_CONSENT_REQUIRED: [403, false, '계정 서비스 이용 안내를 확인하고 동의해 주세요. 품질 연구 동의는 선택 사항입니다.'],
    ACCOUNT_ALLOWANCE_EXHAUSTED: [429, false, '이번 이용 횟수를 모두 사용했어요. 내 정보에서 잔여 횟수·무료 갱신일·횟수권을 확인해 주세요.'],
    ACCOUNT_RESULT_PENDING: [409, false, '이 요청의 처리 결과를 확인 중이에요. 중복 실행하지 않고 보관된 결과를 확인합니다.'],
    ACCOUNT_RESULT_FAILED: [409, false, '이 요청은 완료되지 않았어요. 새 요청으로 다시 시작해 주세요.'],
    ACCOUNT_RESULT_CONFLICT: [409, false, '이 요청의 내용이나 계정 세션이 변경되었어요.'],
    ACCOUNT_RESULT_EXPIRED: [410, false, '서버의 결과 보관 기간이 끝났어요. 기기에 저장된 기록은 계속 볼 수 있어요.'],
    ACCOUNT_PURCHASE_REVOKED: [403, false, '구매 횟수를 확인할 수 없어요. 설정에서 구매 상태를 확인해 주세요.'],
    BETA_CONSENT_REQUIRED: [403, false, '설정에서 베타 테스트 참여 안내에 동의해 주세요.'],
    BETA_QUOTA_EXHAUSTED: [429, false, '이번 베타에서 제공된 피드백 50회를 모두 사용했어요. 저장된 노트와 연습은 계속 이용할 수 있어요.'],
    BETA_COMPLETION_PENDING: [409, false, '저장된 답변의 완료 확인이 필요해요. 답변노트를 연 뒤 다시 시도해 주세요.'],
    BETA_RESULT_EXPIRED: [410, false, '이 답변의 서버 보관 기간이 끝났어요. 기기에 저장된 답변은 계속 볼 수 있어요.'],
    DATA_PROCESSING_DISCLOSURE_REQUIRED: [400, false, 'AI 처리 안내를 먼저 확인해 주세요.'],
    DATA_PROCESSING_DISCLOSURE_SAVE_FAILED: [500, false, '안내 확인을 저장하지 못했어요. 다시 시도해 주세요.'],
    AUTH_REQUIRED: [401, false, '이용 권한을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'],
    AUTH_INVALID: [401, false, '이용 권한을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'],
    AUTH_REVOKED: [403, false, '베타 이용 권한이 종료됐어요. 저장된 학습 기록은 계속 볼 수 있어요.'],
    AUTH_EXPIRED: [401, false, '이용 권한을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'],
    ACTIVATION_INVALID: [401, false, '이용 권한을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'],
    PLAY_VERIFICATION_FAILED: [403, true, '이용 권한을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'],
    PLAY_BOOTSTRAP_UNAVAILABLE: [503, true, '이용 권한을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'],
    RATE_LIMITED: [429, false, '요청이 잠시 많아졌어요. 잠시 후 다시 시도해 주세요.'],
    DAILY_QUOTA_EXCEEDED: [429, false, '오늘 사용할 수 있는 AI 연습 횟수를 모두 사용했습니다.'],
    CONCURRENCY_LIMIT: [429, false, '다른 AI 요청이 진행 중이에요. 잠시 후 다시 시도해 주세요.'],
    REQUEST_TOO_LARGE: [413, false, '녹음이나 답변이 너무 깁니다. 조금 짧게 다시 시도해 주세요.'],
    UNSUPPORTED_MEDIA: [415, false, '이 녹음을 사용할 수 없어요. 앱에서 다시 녹음해 주세요.'],
    INVALID_REQUEST: [400, false, '요청을 확인하지 못했어요. 다시 시도해 주세요.'],
    REQUEST_TIMEOUT: [408, true, '전송 시간이 길어졌어요. 연결을 확인하고 다시 시도해 주세요.'],
    UPSTREAM_TIMEOUT: [504, true, 'AI 응답이 늦어지고 있어요. 잠시 후 다시 시도해 주세요.'],
    UPSTREAM_ERROR: [502, true, 'AI 처리를 마치지 못했어요. 잠시 후 다시 시도해 주세요.'],
    PROJECT_SPEND_LIMIT_EXCEEDED: [429, false, 'AI 서비스 비용 한도에 도달했어요. 운영자가 확인한 뒤 다시 이용할 수 있어요.'],
    ORGANIZATION_SPEND_LIMIT_EXCEEDED: [429, false, 'AI 서비스 비용 한도에 도달했어요. 운영자가 확인한 뒤 다시 이용할 수 있어요.'],
    INVALID_UPSTREAM_OUTPUT: [502, true, 'AI 결과를 확인하지 못했어요. 다시 시도해 주세요.'],
    SERVICE_NOT_READY: [503, false, 'AI 서비스를 준비 중이에요. 잠시 후 다시 시도해 주세요.'],
    CONNECTION_ERROR: [503, true, 'AI 서비스에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.'],
    INTERNAL_ERROR: [500, false, '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.'],
};
class GatewayError extends Error {
    code;
    requestId;
    status;
    retryable;
    constructor(code, requestId) {
        const [status, retryable, message] = exports.GATEWAY_ERRORS[code];
        super(message);
        this.code = code;
        this.requestId = requestId;
        this.name = 'GatewayError';
        this.status = status;
        this.retryable = retryable;
    }
    toJSON() {
        // Frozen v88 maps unknown wire codes to retryable CONNECTION_ERROR. Preserve
        // precise server classification/logging while using its known nonretryable
        // contract for every client, without guessing an installed app version.
        const wireCode = this.code === 'PROJECT_SPEND_LIMIT_EXCEEDED' || this.code === 'ORGANIZATION_SPEND_LIMIT_EXCEEDED' ? 'SERVICE_NOT_READY' : this.code;
        const [, retryable, message] = exports.GATEWAY_ERRORS[wireCode];
        return { error_code: wireCode, message, request_id: this.requestId, retryable };
    }
}
exports.GatewayError = GatewayError;
function isGatewayErrorCode(value) {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(exports.GATEWAY_ERRORS, value);
}
function findGatewayError(error) {
    if (error instanceof GatewayError)
        return error;
    if (error && typeof error === 'object' && 'originalError' in error && error.originalError instanceof GatewayError)
        return error.originalError;
    return undefined;
}
