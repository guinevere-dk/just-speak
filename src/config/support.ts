/** Public support contact explicitly supplied by the operator. No credentials. */
export const VERORY_SUPPORT_CONTACT='support.dksoft@gmail.com';
export const VERORY_OPERATOR_NAME='DKSoft';
/** Registered trade name and business number explicitly supplied by the operator. */
export const VERORY_LEGAL_BUSINESS_NAME='디케이 소프트(DK Soft)';
export const VERORY_BUSINESS_REGISTRATION_NUMBER='566-63-01071';
/** Representative from the provided FTC listing image; business contact supplied in chat. */
export const VERORY_BUSINESS_REPRESENTATIVE='신동권';
export const VERORY_BUSINESS_PHONE='010-5483-0311';
/** Business address transcribed from the operator-provided business registration certificate. */
export const VERORY_BUSINESS_ADDRESS='경기도 평택시 고덕국제1로 50, 825동 1502호(고덕동, 호반써밋고덕신도시)';
/** Mail-order registration and authority shown in the operator-provided FTC detail image. */
export const VERORY_MAIL_ORDER_REGISTRATION_NUMBER='2026-경기송탄-0137';
export const VERORY_MAIL_ORDER_AUTHORITY='경기도 평택시';
export const VERORY_REGISTERED_BUSINESS=Object.freeze({name:VERORY_LEGAL_BUSINESS_NAME,businessRegistration:VERORY_BUSINESS_REGISTRATION_NUMBER,representative:VERORY_BUSINESS_REPRESENTATIVE,phone:VERORY_BUSINESS_PHONE,address:VERORY_BUSINESS_ADDRESS,email:VERORY_SUPPORT_CONTACT,mailOrderRegistration:VERORY_MAIL_ORDER_REGISTRATION_NUMBER,mailOrderAuthority:VERORY_MAIL_ORDER_AUTHORITY});
export const VERORY_PRIVACY_DEPARTMENT='DKSoft Support팀';
export const VERORY_PRIVACY_OPERATOR_LABEL='운영자: '+VERORY_LEGAL_BUSINESS_NAME+' · 대표자: '+VERORY_BUSINESS_REPRESENTATIVE+' · 사업자등록번호: '+VERORY_BUSINESS_REGISTRATION_NUMBER+' · 사업장 주소: '+VERORY_BUSINESS_ADDRESS+' · 연락처: '+VERORY_BUSINESS_PHONE+' · 통신판매업 신고번호: '+VERORY_MAIL_ORDER_REGISTRATION_NUMBER+' · 신고기관: '+VERORY_MAIL_ORDER_AUTHORITY+' · 개인정보 문의 담당: '+VERORY_PRIVACY_DEPARTMENT;
export const VERORY_PRIVACY_CONTACT_COPY=VERORY_PRIVACY_OPERATOR_LABEL+'\n'+VERORY_SUPPORT_CONTACT;
