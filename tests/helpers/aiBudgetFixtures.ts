import type {AccountAiBudgetConfig} from '../../src/server/accounts/accountAiBudget';
const DAY=86400000;
export const syntheticBudgetConfig=(now:number):AccountAiBudgetConfig=>({
  approvalId:'approval_synthetic_only',ownerAlias:'owner_synthetic_reviewer',currency:'XTS',validFromMs:now-DAY,validUntilMs:now+10*DAY,
  perRequestCapMicros:20,dailyCapMicros:40,operations:{
    transcription:{model:'gpt-transcribe',maxInputBytes:1024*1024,maxOutputTokens:0,estimateMicros:3,upperBoundMicros:10},
    answer_generation:{model:'gpt-5.6-terra',maxInputBytes:1024*1024,maxOutputTokens:1200,estimateMicros:7,upperBoundMicros:20}}});
