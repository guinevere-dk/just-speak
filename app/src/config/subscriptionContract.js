"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUBSCRIPTION_TERMS = exports.PLAY_ORDERS_URL = exports.PLAY_REFUND_URL = exports.PLAY_SUBSCRIPTIONS_URL = exports.SUBSCRIPTION_TERMS_VERSION = void 0;
const support_1 = require("./support");
exports.SUBSCRIPTION_TERMS_VERSION = 1;
exports.PLAY_SUBSCRIPTIONS_URL = 'https://play.google.com/store/account/subscriptions?sku=verory_monthly_33&package=com.justspeak.app';
exports.PLAY_REFUND_URL = 'https://support.google.com/googleplay/workflow/9813244?hl=ko';
exports.PLAY_ORDERS_URL = 'https://play.google.com/store/account/orderhistory';
exports.SUBSCRIPTION_TERMS = {
    title: '구독 조건 확인',
    benefit: 'AI 답변 월 총 33회입니다. 무료 3회를 추가하지 않아요. 처음 또는 새 무료 이용기간에서 유료로 전환하면 해당 무료기간에 이미 쓴 횟수도 총 33회에 포함돼요. 갱신된 유료기간에는 총 33회로 다시 시작하며 남은 횟수는 이월되지 않아요. 구독 없이도 매월 무료 3회와 로컬 연습을 이용할 수 있어요.',
    supply: 'Google Play 결제 완료와 서버 구매 확인 후 유료 이용이 시작돼요. 결제 대기·확인 실패 중에는 유료 이용을 보장하지 않아요.',
    renewal: '매월 자동 갱신·결제됩니다. 다음 결제를 원하지 않으면 Google Play에서 다음 갱신 전에 취소해 주세요.',
    cancel: '갱신 취소 시 이미 결제한 기간의 만료일까지 이용하고 다음 결제는 중단됩니다. 취소만으로 현재 결제금이 자동 환불되지는 않아요.',
    refund: '환불·청약철회는 별도로 요청할 수 있어요. 관계 법령과 Google Play 정책에 따라 처리하며, 서비스 미제공·중복 또는 잘못된 결제 등도 문의할 수 있어요.',
    withdrawal: '원칙적으로 계약내용을 받은 날부터 7일 이내 청약철회를 요청할 수 있어요. 공급이 더 늦으면 공급 시작일부터 계산합니다. 디지털 서비스의 제공 개시·사용 여부에 따라 제한될 수 있지만, 분리 가능한 미제공 부분과 하자·표시 내용과 다른 제공 등 법정 권리는 제한하지 않아요.',
    rights: '이 확인은 즉시 서비스 제공에 따른 청약철회권의 일괄 포기나 환불 불가 동의가 아닙니다.',
    minor: '법정대리인 동의 없는 미성년자 계약은 본인 또는 법정대리인이 취소할 수 있어요. AI 이용 허락과 결제 동의는 다릅니다. 별도 결제 동의 확인 절차가 마련될 때까지 미성년자의 새 구독은 제공하지 않아요.',
    retention: '법령상 필요한 기록은 계약·청약철회 및 결제·공급 5년, 불만·분쟁 처리 3년, 표시·광고 6개월 동안 필요한 범위에서 분리 보존한 뒤 파기합니다. 계정 삭제로 구독이 취소되거나 거래기록이 즉시 모두 삭제되지는 않아요.',
    support: '환불·청약철회·거래기록 열람 문의: ' + support_1.VERORY_SUPPORT_CONTACT,
    unavailable: '유료 판매에 필요한 판매자 표시와 거래기록 처리 준비를 확인 중이에요.',
    checked: '가격·자동 갱신·취소와 환불 조건을 확인했어요.',
};
