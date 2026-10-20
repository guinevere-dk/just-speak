/** Existing app signup bounds. No character-class restrictions or normalization. */
export const EMAIL_PASSWORD_MIN_LENGTH=8;
export const EMAIL_PASSWORD_MAX_LENGTH=128;
export const EMAIL_PASSWORD_GUIDANCE='8~128자 · 특수문자 사용 가능';
export function emailPasswordIssue(password:string):string|undefined {
 if(password.length<EMAIL_PASSWORD_MIN_LENGTH)return '8자 이상 입력해 주세요.';
 if(password.length>EMAIL_PASSWORD_MAX_LENGTH)return '128자 이하로 입력해 주세요.';
 return undefined;
}
