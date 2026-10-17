"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AI_REPORT_COPY = exports.AI_REPORT_REASONS = exports.AI_REPORT_PATH = void 0;
exports.captureAiReport = captureAiReport;
exports.validAiReportReceipt = validAiReportReceipt;
/** AI safety reports are deliberate user submissions, independent of optional quality/UX research. */
exports.AI_REPORT_PATH = '/api/v1/account/ai-report';
exports.AI_REPORT_REASONS = { harmful: '유해하거나 위험한 내용', discrimination: '차별·괴롭힘', sexual: '부적절한 성적 내용', privacy: '개인정보 노출', misleading: '잘못되거나 오해를 부르는 내용', other: '기타' };
function captureAiReport(value) {
    const r = value;
    if (!r || typeof r !== 'object' || Array.isArray(r) || Object.keys(r).sort().join(',') !== 'excerpt,kind,reason,requestId'
        || typeof r.requestId !== 'string' || !/^airq_[a-f0-9]{24,64}$/.test(r.requestId) || !['answer', 'feedback'].includes(r.kind) || !Object.hasOwn(exports.AI_REPORT_REASONS, r.reason)
        || typeof r.excerpt !== 'string' || Array.from(r.excerpt).length > 2000 || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(r.excerpt))
        throw Error('AI_REPORT_INVALID');
    return Object.freeze({ requestId: r.requestId, kind: r.kind, reason: r.reason, excerpt: r.excerpt });
}
function validAiReportReceipt(r, requestId, now = Date.now()) {
    return !!r && r.requestId === requestId && r.status === 'received' && /^air_[a-f0-9]{64}$/.test(r.receiptId) && Number.isSafeInteger(r.receivedAtMs) && r.receivedAtMs >= 0 && r.receivedAtMs <= now;
}
exports.AI_REPORT_COPY = { title: 'AI 결과 신고', details: '신고 사유를 DKSoft Support팀에 전송합니다. 결과 내용을 포함할지는 직접 선택할 수 있어요. 개인정보가 들어 있다면 내용을 포함하지 마세요. 녹음·입력 원문은 첨부하지 않습니다.', retention: '신고는 검토를 위해 최대 90일 보관 후 삭제합니다. 별도 민원·분쟁으로 처리할 기록은 필요한 범위와 기간을 따로 안내합니다.', unavailable: '신고 전송 연결이 준비되지 않았어요. 아직 접수되지 않았습니다.', failed: '접수를 확인하지 못했어요. 같은 신고를 다시 전송할 수 있어요.', received: '신고를 접수했어요. 검토 완료나 조치 완료를 뜻하지는 않습니다.' };
