"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.privacyPolicyPage = privacyPolicyPage;
const privacyPolicy_1 = require("../../config/privacyPolicy");
const html = (s) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** Public static policy; no cookies, tracking, account lookup or client scripts. */
function privacyPolicyPage() { return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>매일 오픽 개인정보처리방침</title><style>body{margin:0;background:#f7f9f7;color:#192c25;font:16px/1.85 system-ui,sans-serif}main{max-width:800px;margin:24px auto;background:white;padding:32px;border-radius:20px}h1{font-size:28px;line-height:1.4}h2{font-size:20px;margin-top:32px}p{white-space:pre-line;overflow-wrap:anywhere}a{color:#087f6b}@media(max-width:680px){main{margin:12px;padding:22px}}</style></head><body><main><h1>매일 오픽 개인정보처리방침</h1><p>시행일: ' + html(privacyPolicy_1.PRIVACY_POLICY_DATE) + '</p>' + (0, privacyPolicy_1.privacyPolicySections)().map(s => '<section><h2>' + html(s.title) + '</h2><p>' + html(s.body) + '</p></section>').join('') + '<p><a href="/account-deletion">계정 삭제 요청 안내</a></p></main></body></html>'; }
