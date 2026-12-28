"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SUPPORT_PATH = void 0;
exports.supportPage = supportPage;
const support_1 = require("../../config/support");
exports.SUPPORT_PATH = '/support';
const html = (s) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Public support page for App Store & Google Play reviewers and users. */
function supportPage() {
    const mailto = `mailto:${support_1.VERORY_SUPPORT_CONTACT}?subject=${encodeURIComponent('매일 오픽(Maeil OPIc) 문의 / Support')}`;
    return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>매일 오픽 고객 지원 · Maeil OPIc Support</title><style>body{margin:0;background:#f7f7f7;color:#171717;font:16px/1.7 system-ui,sans-serif}main{max-width:660px;margin:40px auto;padding:28px;background:#fff;border-radius:20px}h1{font-size:26px;margin-bottom:8px}h2{font-size:18px;margin-top:24px;margin-bottom:8px}a{color:#087f6b;overflow-wrap:anywhere}.action{display:inline-block;padding:12px 20px;background:#171717;color:#fff;border-radius:12px;text-decoration:none;margin-top:4px}@media(max-width:680px){main{margin:16px;padding:24px}}small{color:#555;display:block;margin-top:16px}</style></head><body><main><h1>매일 오픽 고객 지원 (Maeil OPIc Support)</h1><p>영어 말하기 연습 앱 <strong>매일 오픽(Maeil OPIc)</strong>의 공식 지원 안내 페이지입니다.<br>Official support page for Maeil OPIc.</p><h2>문의하기 · Contact</h2><p>앱 이용, 결제·환불, 계정 관련 문의는 아래 이메일로 연락해 주세요. 비밀번호·인증번호·녹음 파일은 보내지 마세요.<br>For app, billing, or account inquiries, please email us below.</p><p><a class="action" href="${html(mailto)}">${html(support_1.VERORY_SUPPORT_CONTACT)}</a></p><h2>구매 복원 안내 · Restore Purchases</h2><p>iOS 기기를 변경했거나 앱을 다시 설치한 경우, 앱 내 <strong>내 정보 → AI 코칭 구매하기</strong> 화면 하단의 <strong>구매 복원(Restore Purchases)</strong> 버튼으로 보유 중인 이용권을 복원할 수 있습니다.<br>On iOS, go to <strong>Profile → Buy AI Coaching</strong> and tap <strong>Restore Purchases</strong> at the bottom of the sheet.</p><h2>관련 안내 · Links</h2><p><a href="/privacy-policy">개인정보처리방침 (Privacy Policy)</a> · <a href="/account-deletion">계정 삭제 요청 (Account Deletion)</a></p><small>${html(support_1.VERORY_PRIVACY_OPERATOR_LABEL)}</small></main></body></html>`;
}
