/** Korean e-commerce record categories. Applies only to necessary transaction evidence, not all learning data. */
export const STATUTORY_RETENTION_VERSION=1;
export const STATUTORY_RETENTION_MONTHS={contract:60,payment_supply:60,withdrawal:60,complaint:36,advertisement:6} as const;
export type StatutoryRecordCategory=keyof typeof STATUTORY_RETENTION_MONTHS;
export const STATUTORY_RETENTION_COPY='계약·청약철회 및 대금결제·공급 기록 5년, 소비자 불만·분쟁 처리 기록 3년, 표시·광고 기록 6개월을 필요한 범위에서 분리 보존한 뒤 파기합니다. 보존 중에는 해당 법정 목적에만 사용하며, 노트·녹음 전체를 거래기록으로 보존하지 않습니다.';
/** Calendar months, fixed from the record event; re-reading/importing never extends retention. */
export function statutoryRetentionDeadline(category:StatutoryRecordCategory,occurredAtMs:number){
 if(!Object.hasOwn(STATUTORY_RETENTION_MONTHS,category)||!Number.isSafeInteger(occurredAtMs)||occurredAtMs<0)throw Error('RETENTION_RECORD_INVALID');
 const event=new Date(occurredAtMs);if(!Number.isFinite(event.getTime()))throw Error('RETENTION_RECORD_INVALID');
 const month=event.getUTCMonth()+STATUTORY_RETENTION_MONTHS[category],year=event.getUTCFullYear()+Math.floor(month/12),m=month%12,day=event.getUTCDate();
 event.setUTCFullYear(year,m,1);const end=new Date(event.getTime());end.setUTCMonth(m+1,0);
 event.setUTCDate(Math.min(day,end.getUTCDate()));const expires=event.getTime();
 if(!Number.isSafeInteger(expires)||expires<=occurredAtMs)throw Error('RETENTION_RECORD_INVALID');return expires;
}
