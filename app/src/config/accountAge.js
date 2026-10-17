"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AGE_COPY = exports.AGE_BANDS = exports.ACCOUNT_AGE_POLICY_VERSION = void 0;
exports.eligibleAgeDeclaration = eligibleAgeDeclaration;
exports.validAgeReceipt = validAgeReceipt;
/** Coarse self-declaration, never identity or verified legal-guardian evidence. */
exports.ACCOUNT_AGE_POLICY_VERSION = 1;
exports.AGE_BANDS = [{ id: 'under14', label: '만 14세 미만' }, { id: '14_18', label: '만 14~18세' }, { id: '19_plus', label: '만 19세 이상' }];
function eligibleAgeDeclaration(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'band,guardianPermission')
        return false;
    const v = value;
    return (v.band === '19_plus' && v.guardianPermission === false) || (v.band === '14_18' && v.guardianPermission === true);
}
function validAgeReceipt(value, now) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'assurance,band,guardianPermission,policyVersion,recordedAtMs')
        return false;
    const v = value;
    return eligibleAgeDeclaration({ band: v.band, guardianPermission: v.guardianPermission }) && v.assurance === 'self_declared' && v.policyVersion === exports.ACCOUNT_AGE_POLICY_VERSION && Number.isSafeInteger(v.recordedAtMs) && v.recordedAtMs >= 0 && v.recordedAtMs <= now;
}
exports.AGE_COPY = { child: '만 14세 미만의 온라인 이용은 법정대리인 확인 절차를 준비 중이에요. 지금은 로그인·AI 전송을 진행하지 않아요. 로컬 연습은 계속 이용할 수 있어요.',
    guardian: '보호자와 이용 안내를 함께 읽고 AI 이용 허락을 받았어요.',
    explanation: '생년월일·신분증·보호자 연락처는 입력하지 않아요. 연령대와 허락 여부에 대한 본인 진술이며 보호자 신원 확인을 뜻하지 않습니다.',
    teen: 'AI는 잘못된 답을 만들 수 있어요. 이름·주소·학교·연락처 등 개인정보를 녹음에 넣지 마세요. 불편하거나 위험한 결과는 믿고 따르지 말고 보호자나 믿을 수 있는 어른에게 알려 주세요.',
    purchase: '미성년자의 새 구독 결제는 별도의 보호자 결제 동의 절차를 준비 중이에요. 가능한 무료 AI와 로컬 연습은 계속 이용할 수 있어요.' };
