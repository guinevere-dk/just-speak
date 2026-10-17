"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VERORY_PRIVACY_CONTACT_COPY = exports.VERORY_PRIVACY_OPERATOR_LABEL = exports.VERORY_PRIVACY_DEPARTMENT = exports.VERORY_REGISTERED_BUSINESS = exports.VERORY_MAIL_ORDER_AUTHORITY = exports.VERORY_MAIL_ORDER_REGISTRATION_NUMBER = exports.VERORY_BUSINESS_ADDRESS = exports.VERORY_BUSINESS_PHONE = exports.VERORY_BUSINESS_REPRESENTATIVE = exports.VERORY_BUSINESS_REGISTRATION_NUMBER = exports.VERORY_LEGAL_BUSINESS_NAME = exports.VERORY_OPERATOR_NAME = exports.VERORY_SUPPORT_CONTACT = void 0;
/** Public support contact explicitly supplied by the operator. No credentials. */
exports.VERORY_SUPPORT_CONTACT = 'support.dksoft@gmail.com';
exports.VERORY_OPERATOR_NAME = 'DKSoft';
/** Registered trade name and business number explicitly supplied by the operator. */
exports.VERORY_LEGAL_BUSINESS_NAME = '디케이 소프트(DK Soft)';
exports.VERORY_BUSINESS_REGISTRATION_NUMBER = '566-63-01071';
/** Representative from the provided FTC listing image; business contact supplied in chat. */
exports.VERORY_BUSINESS_REPRESENTATIVE = '신동권';
exports.VERORY_BUSINESS_PHONE = '010-5483-0311';
/** Business address transcribed from the operator-provided business registration certificate. */
exports.VERORY_BUSINESS_ADDRESS = '경기도 평택시 고덕국제1로 50, 825동 1502호(고덕동, 호반써밋고덕신도시)';
/** Mail-order registration and authority shown in the operator-provided FTC detail image. */
exports.VERORY_MAIL_ORDER_REGISTRATION_NUMBER = '2026-경기송탄-0137';
exports.VERORY_MAIL_ORDER_AUTHORITY = '경기도 평택시';
exports.VERORY_REGISTERED_BUSINESS = Object.freeze({ name: exports.VERORY_LEGAL_BUSINESS_NAME, businessRegistration: exports.VERORY_BUSINESS_REGISTRATION_NUMBER, representative: exports.VERORY_BUSINESS_REPRESENTATIVE, phone: exports.VERORY_BUSINESS_PHONE, address: exports.VERORY_BUSINESS_ADDRESS, email: exports.VERORY_SUPPORT_CONTACT, mailOrderRegistration: exports.VERORY_MAIL_ORDER_REGISTRATION_NUMBER, mailOrderAuthority: exports.VERORY_MAIL_ORDER_AUTHORITY });
exports.VERORY_PRIVACY_DEPARTMENT = 'DKSoft Support팀';
exports.VERORY_PRIVACY_OPERATOR_LABEL = '운영자: ' + exports.VERORY_LEGAL_BUSINESS_NAME + ' · 대표자: ' + exports.VERORY_BUSINESS_REPRESENTATIVE + ' · 사업자등록번호: ' + exports.VERORY_BUSINESS_REGISTRATION_NUMBER + ' · 사업장 주소: ' + exports.VERORY_BUSINESS_ADDRESS + ' · 연락처: ' + exports.VERORY_BUSINESS_PHONE + ' · 통신판매업 신고번호: ' + exports.VERORY_MAIL_ORDER_REGISTRATION_NUMBER + ' · 신고기관: ' + exports.VERORY_MAIL_ORDER_AUTHORITY + ' · 개인정보 문의 담당: ' + exports.VERORY_PRIVACY_DEPARTMENT;
exports.VERORY_PRIVACY_CONTACT_COPY = exports.VERORY_PRIVACY_OPERATOR_LABEL + '\n' + exports.VERORY_SUPPORT_CONTACT;
