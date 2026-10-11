import { getVaultLearning, getInternalServiceSession } from '../accounts/learningAccess';
import { GatewayTransport } from '../ai/adapters/gatewayTransport';
import { GATEWAY_BASE_URL } from '../config/gateway';
import { BETA_TERMS_VERSION, BetaParticipationStatus } from '../config/closedBeta';
import { IDatabase } from '../data/databaseInterface';
import { AnswerGenerationOutput } from '../ai/contracts';
import { GatewayError } from '../ai/contracts/gatewayError';

const transport = (session?:import('../accounts/localVaultCoordinator').VaultSession|null) => new GatewayTransport({gatewayBaseUrl:GATEWAY_BASE_URL,session:session??undefined});
const listeners = new Set<() => void>();
export const notifyBetaChange = () => listeners.forEach(fn=>fn());
export const onBetaChange = (fn:()=>void) => { listeners.add(fn); return ()=>{listeners.delete(fn);}; };
export async function getBetaParticipation(): Promise<BetaParticipationStatus> { return transport().json('/api/v1/beta/status'); }
export async function acceptBetaParticipation() {
  const result=await transport().json('/api/v1/beta/consent',{accepted:true,terms_version:BETA_TERMS_VERSION}); notifyBetaChange(); return result;
}
export async function ensureBetaParticipation() {
  const status=await getBetaParticipation();
  if(status.status==='consent_required')return acceptBetaParticipation();
  if(status.status==='withdrawn')throw new GatewayError('BETA_CONSENT_REQUIRED');
  return status;
}
export async function withdrawBetaParticipation() {
  const result=await transport().json('/api/v1/beta/withdraw',{confirmed:true}); notifyBetaChange(); return result;
}
export async function completeBetaAnswer(db:IDatabase, recordId:string, output:AnswerGenerationOutput):Promise<boolean> {
  const scoped=getVaultLearning(db);if(scoped){await scoped.getLearningRecordById(recordId);return !output.beta_evaluation;}
  const ref=output.beta_evaluation; if(!ref) return true;
  try {
    const session=getInternalServiceSession(db);
    await transport(session).json('/api/v1/beta/complete',ref);
    session?.assertActive();
    await db.runAsync('UPDATE question_learning_records SET answer_generation_json=? WHERE id=?',
      [JSON.stringify({...output,beta_evaluation:{...ref,acknowledged:true}}),recordId]);
    notifyBetaChange(); return true;
  } catch { return false; } // Durable local answer remains usable; retry its receipt on next app open/detail/submit.
}
export async function syncBetaCompletions(db:IDatabase) {
  const scoped=getVaultLearning(db);if(scoped){await scoped.getPendingBetaCompletions();return;}
  const rows=await db.getAllAsync<{id:string;answer_generation_json:string}>("SELECT id,answer_generation_json FROM question_learning_records WHERE answer_generation_json LIKE '%beta_evaluation%'");
  for(const row of rows) {
    let output:AnswerGenerationOutput; try { output=JSON.parse(row.answer_generation_json); } catch { continue; }
    if(output.beta_evaluation && !output.beta_evaluation.acknowledged && !await completeBetaAnswer(db,row.id,output)) break;
  }
}
export async function sendBetaSignal(ref:NonNullable<AnswerGenerationOutput['beta_evaluation']>, signal:Record<string,unknown>) {
  await transport().json('/api/v1/beta/signal',{id:ref.id,submission_id:ref.submission_id,...signal});
}
export async function getBetaVote(ref:NonNullable<AnswerGenerationOutput['beta_evaluation']>) {
  return transport().json('/api/v1/beta/vote',{id:ref.id,submission_id:ref.submission_id});
}
/** Only aggregate counts leave the device, after a successful local practice transaction. */
export async function reportBetaPractice(db:IDatabase, recordId:string) {
  const scoped=getVaultLearning(db);if(scoped){await scoped.getPracticeReportingData(recordId);return;}
  try {
    const row=await db.getFirstAsync<{answer_generation_json:string}>('SELECT answer_generation_json FROM question_learning_records WHERE id=?',[recordId]);
    const output:AnswerGenerationOutput=JSON.parse(row?.answer_generation_json||'{}');
    if(!output.beta_evaluation) return;
    const counts=await db.getFirstAsync<{reading_count:number;speaking_count:number;last_practiced_at:string}>(`SELECT
      SUM(CASE WHEN s.type='reading' THEN 1 ELSE 0 END) reading_count,
      SUM(CASE WHEN s.type='speaking' THEN 1 ELSE 0 END) speaking_count,MAX(a.completed_at) last_practiced_at
      FROM answer_practice_attempts o JOIN practice_attempts a ON a.id=o.attempt_id
      JOIN practice_sessions s ON s.id=a.session_id WHERE o.learning_record_id=?`,[recordId]);
    if(!counts?.last_practiced_at) return;
    await sendBetaSignal(output.beta_evaluation,{kind:'practice',...counts});
  } catch { /* Best effort; never changes saved local counts, recordings, or the practice result. */ }
}
