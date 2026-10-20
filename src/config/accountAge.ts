/** Coarse self-declaration, never identity or verified legal-guardian evidence. */
export const ACCOUNT_AGE_POLICY_VERSION=2;
export type AccountAgeBand='under16'|'16_18'|'19_plus';
export type AccountAgeChoice={band:AccountAgeBand;guardianPermission:boolean};
export type AccountAgeDeclaration={band:'16_18'|'19_plus';guardianPermission:boolean};
export type AccountAgeReceipt=AccountAgeDeclaration&{assurance:'self_declared';policyVersion:number;recordedAtMs:number};
export const AGE_BANDS=[{id:'under16',label:'만 16세 미만'},{id:'16_18',label:'만 16~18세'},{id:'19_plus',label:'만 19세 이상'}] as const;
export function eligibleAgeDeclaration(value:unknown):value is AccountAgeDeclaration{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='band,guardianPermission')return false;
 const v=value as AccountAgeChoice;return (v.band==='19_plus'&&v.guardianPermission===false)||(v.band==='16_18'&&v.guardianPermission===true);
}
export function validAgeReceipt(value:unknown,now:number):value is AccountAgeReceipt{
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).sort().join(',')!=='assurance,band,guardianPermission,policyVersion,recordedAtMs')return false;
 const v=value as AccountAgeReceipt;return eligibleAgeDeclaration({band:v.band,guardianPermission:v.guardianPermission})&&v.assurance==='self_declared'&&(v.policyVersion===ACCOUNT_AGE_POLICY_VERSION||(v.band==='19_plus'&&v.policyVersion===1))&&Number.isSafeInteger(v.recordedAtMs)&&v.recordedAtMs>=0&&v.recordedAtMs<=now;
}
export const AGE_COPY={child:'매일 오픽의 가입·온라인 이용은 만 16세 이상부터 가능해요. 기기에 저장한 기록과 로컬 연습은 계속 이용할 수 있어요.',
 guardian:'보호자와 이용 안내를 함께 읽고 AI 이용 허락을 받았어요.',
 explanation:'생년월일·신분증·보호자 연락처는 입력하지 않아요. 연령대와 허락 여부에 대한 본인 진술이며 보호자 신원 확인을 뜻하지 않습니다.',
 teen:'AI는 잘못된 답을 만들 수 있어요. 이름·주소·학교·연락처 등 개인정보를 녹음에 넣지 마세요. 불편하거나 위험한 결과는 믿고 따르지 말고 보호자나 믿을 수 있는 어른에게 알려 주세요.',
 purchase:'미성년자의 새 구독 결제는 별도의 보호자 결제 동의 절차를 준비 중이에요. 가능한 무료 AI와 로컬 연습은 계속 이용할 수 있어요.'} as const;
