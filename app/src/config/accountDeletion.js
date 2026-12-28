"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ACCOUNT_DELETION_COPY = exports.ACCOUNT_DELETION_PATH = void 0;
exports.accountDeletionMailto = accountDeletionMailto;
const statutoryRetention_1 = require("./statutoryRetention");
const support_1 = require("./support");
exports.ACCOUNT_DELETION_PATH = '/account-deletion';
exports.ACCOUNT_DELETION_COPY = {
    title: '계정 삭제 요청',
    body: '매일 오픽 계정과 연결된 서버 자료의 삭제를 요청합니다. 본인 확인과 필요한 보존 기록 확인을 거쳐 처리하며, 요청 접수는 삭제 완료와 다릅니다.',
    local: '기기의 노트·녹음과 이미 내보낸 백업은 자동으로 지워지지 않습니다. 탈퇴 후 계정 기록을 다시 열지 못할 수 있으니 필요한 자료를 먼저 백업해 주세요.',
    billing: '현재는 무료 월 3회와 일회성 5·15·30회권을 제공하며 자동결제는 없습니다. 계정 삭제 요청만으로 구매 내역이 환불되거나 남은 구매 횟수의 처리가 확정되지는 않습니다. 남은 횟수와 환불 안내를 먼저 확인해 주세요. App Store 또는 Google Play의 구독·결제 내역이 남아 있다면 계정 삭제와 별도로 각 스토어의 구독 취소·환불 절차를 확인해 주세요.',
    retained: '삭제한 계정의 이전 로그인 응답을 막는 식별값 해시와 완료된 요청 기록은 24시간 뒤 정리 대상이 되며 서버 재시작 또는 정기 정리에서 제거합니다. ' + statutoryRetention_1.STATUTORY_RETENTION_COPY + ' 실제 이관·파기 범위가 확인되지 않으면 삭제 완료로 표시하지 않습니다.',
    email: '앱을 다시 설치하지 않아도 아래 이메일로 계정과 자료 삭제를 요청할 수 있습니다. 계정 이메일과 요청 내용을 보내 주세요. 비밀번호·인증번호·녹음·백업 파일은 보내지 마세요.',
    operator: support_1.VERORY_PRIVACY_OPERATOR_LABEL,
    support: support_1.VERORY_SUPPORT_CONTACT,
};
function accountDeletionMailto() { return 'mailto:' + support_1.VERORY_SUPPORT_CONTACT + '?subject=' + encodeURIComponent('매일 오픽 계정 및 연결자료 삭제 요청') + '&body=' + encodeURIComponent('매일 오픽 계정 및 연결자료의 삭제를 요청합니다.\n계정 이메일: 직접 입력해 주세요.\n\n비밀번호, 인증번호, 녹음 또는 백업 파일은 보내지 마세요.'); }
