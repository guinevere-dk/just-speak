import {findGatewayError} from '../../ai/contracts/gatewayError';

export type FeedbackFailure = {code:string;message:string;action:'account'|'recover'|'keep';};
/** Public categories only. Never display or report exception text, SQL, request bodies or tokens. */
export function feedbackFailure(error:unknown):FeedbackFailure {
 const gateway=findGatewayError(error);
 const code=gateway?.code??((error as {stage?:string})?.stage==='persistence_error'?'LOCAL_SAVE_FAILED':'FEEDBACK_UNAVAILABLE');
 if(['AUTH_REQUIRED','AUTH_INVALID','AUTH_EXPIRED','AUTH_REVOKED','AUTH_EMAIL_UNVERIFIED','ACCOUNT_PURCHASE_REVOKED','PLAY_VERIFICATION_FAILED','ACCOUNT_SERVICE_CONSENT_REQUIRED','ACCOUNT_ALLOWANCE_EXHAUSTED','DAILY_QUOTA_EXCEEDED'].includes(code))
  return {code,message:'계정이나 이용 상태를 확인해 주세요. 녹음은 안전하게 보관돼요.',action:'account'};
 if(['ACCOUNT_RESULT_PENDING','REQUEST_TIMEOUT','UPSTREAM_TIMEOUT','CONNECTION_ERROR'].includes(code))
  return {code,message:'처리 결과를 아직 확인하지 못했어요. 녹음은 안전하게 보관됐으니 새로 요청하지 않고 기존 결과를 확인할 수 있어요.',action:'recover'};
 if(['RATE_LIMITED','CONCURRENCY_LIMIT'].includes(code))
  return {code,message:'요청이 잠시 몰렸어요. 녹음은 안전하게 보관됐으니 잠시 후 다시 시도해 주세요.',action:'keep'};
 if(code==='REQUEST_TOO_LARGE')return {code,message:'녹음이 너무 길어 처리하지 못했어요. 녹음은 안전하게 보관해 두고, 다음 답변은 조금 짧게 녹음해 주세요.',action:'keep'};
 if(code==='UNSUPPORTED_MEDIA')return {code,message:'이 녹음 형식을 처리하지 못했어요. 녹음은 안전하게 보관해 두고 새 녹음으로 진행해 주세요.',action:'keep'};
 if(['SERVICE_NOT_READY','PLAY_BOOTSTRAP_UNAVAILABLE'].includes(code))return {code,message:'지금은 AI 코칭을 이용할 수 없어요. 녹음은 안전하게 보관하고 기존 답변노트에서 연습을 이어가세요.',action:'keep'};
 if(code==='ACCOUNT_RESULT_EXPIRED')return {code,message:'서버의 결과 보관 기간이 끝났어요. 기기에 저장된 녹음과 기록은 그대로예요.',action:'keep'};
 if(code==='LOCAL_SAVE_FAILED')return {code,message:'결과 저장을 마치지 못했어요. 녹음을 보관한 뒤 저장된 결과를 확인해 주세요.',action:'recover'};
 return {code,message:'AI 코칭을 마치지 못했어요. 녹음은 안전하게 보관되며, 기존 답변노트에서 연습을 이어갈 수 있어요.',action:'keep'};
}

