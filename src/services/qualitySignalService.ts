import { getVaultLearning, getInternalServiceSession } from '../accounts/learningAccess';
import { AnswerGenerationOutput } from '../ai/contracts';
import { GatewayTransport } from '../ai/adapters/gatewayTransport';
import { GATEWAY_BASE_URL } from '../config/gateway';
import { QualityConsentState, QualitySignalReason, QualitySignalState } from '../config/qualitySignal';
import { IDatabase } from '../data/databaseInterface';

const transport=(session?:import('../accounts/localVaultCoordinator').VaultSession|null)=>new GatewayTransport({gatewayBaseUrl:GATEWAY_BASE_URL,session:session??undefined});
const now=()=>new Date().toISOString();

export async function getQualityConsent(db:IDatabase,userId:string):Promise<QualityConsentState> {
  const scoped=getVaultLearning(db,userId);if(scoped)return {...await scoped.getQualityConsent(),remote_status:'local_only'};
  const row=await db.getFirstAsync<QualityConsentState>('SELECT * FROM quality_improvement_consents WHERE user_id=?',[userId]);
  return {...(row??{user_id:userId,text_allowed:0,audio_allowed:0,first_prompt_state:'pending' as const,updated_at:''}),remote_status:'unconfirmed'};
}

/** Local OFF stops future collection immediately. A saved preference is never proof of remote consent/withdrawal. */
export async function setQualityConsent(db:IDatabase,userId:string,textAllowed:boolean,audioAllowed:boolean,firstPromptState?:QualityConsentState['first_prompt_state']) {
  const scoped=getVaultLearning(db,userId);if(scoped){await scoped.setQualityConsent(textAllowed,audioAllowed,firstPromptState);return {...await scoped.getQualityConsent(),remote_status:'local_only' as const};}
  if(audioAllowed&&!textAllowed) throw new Error('AUDIO_CONSENT_REQUIRES_TEXT_CONSENT');
  const client=transport(getInternalServiceSession(db));
  const current=await getQualityConsent(db,userId),updated=now();
  const prompt=firstPromptState??(textAllowed?'allowed':current.first_prompt_state);
  await db.runAsync(`INSERT INTO quality_improvement_consents VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
    text_allowed=excluded.text_allowed,audio_allowed=excluded.audio_allowed,first_prompt_state=excluded.first_prompt_state,updated_at=excluded.updated_at`,
    [userId,textAllowed?1:0,audioAllowed?1:0,prompt,updated]);
  let confirmed=false;
  try{const result=await client.json('/api/v1/quality/consent',{text_allowed:textAllowed,audio_allowed:audioAllowed});
    confirmed=result?.text_allowed===textAllowed&&result?.audio_allowed===audioAllowed;
  }catch{/* Keep the durable local choice; never claim that remote revocation/deletion completed. */}
  const saved=await getQualityConsent(db,userId);
  return {...saved,remote_status:confirmed&&saved.updated_at===updated&&Boolean(saved.text_allowed)===textAllowed&&Boolean(saved.audio_allowed)===audioAllowed?'confirmed' as const:'unconfirmed' as const};
}

export async function dismissQualityConsentPrompt(db:IDatabase,userId:string) {
  const current=await getQualityConsent(db,userId);
  return setQualityConsent(db,userId,Boolean(current.text_allowed),Boolean(current.audio_allowed),'dismissed');
}

export async function getQualitySignal(db:IDatabase,recordId:string) {
  const scoped=getVaultLearning(db);if(scoped)return scoped.getQualitySignal(recordId);
  return db.getFirstAsync<QualitySignalState>('SELECT * FROM quality_signals WHERE submitted_answer_id=?',[recordId]);
}

interface QualityCaseRow {
  id:string;created_at:string;transcript_raw:string;duration_ms:number|null;answer_generation_json:string;
  topic_id:string;topic_display_name:string;family_id:string;family_display_name:string;variant_id:string;question_text:string;
  asr_provider:string|null;asr_model:string|null;answer_provider:string|null;answer_model:string|null;prompt_hash:string|null;prompt_version:string|null;
  feedback_schema_version:string;app_version:string|null;app_version_code:number|null;asr_latency_ms:number|null;generation_latency_ms:number|null;
  input_tokens:number|null;output_tokens:number|null;asr_retry_count:number;generation_retry_count:number;success_state:string;
}

async function qualityCasePayload(db:IDatabase,recordId:string) {
  const row=await db.getFirstAsync<QualityCaseRow>(`SELECT r.id,r.created_at,r.transcript_raw,a.duration_ms,r.answer_generation_json,
    COALESCE(m.topic_id,f.topic) topic_id,COALESCE(m.topic_display_name,f.topic) topic_display_name,
    COALESCE(m.question_family_id,f.id) family_id,COALESCE(m.question_family_display_name,f.title_ko) family_display_name,
    COALESCE(m.question_variant_id,v.id) variant_id,COALESCE(m.question_snapshot,v.prompt_en) question_text,
    m.asr_provider,m.asr_model,COALESCE(m.answer_provider,json_extract(r.answer_generation_json,'$.provider_metadata.provider')) answer_provider,
    COALESCE(m.answer_model,json_extract(r.answer_generation_json,'$.provider_metadata.model')) answer_model,m.prompt_hash,m.prompt_version,
    COALESCE(m.feedback_schema_version,json_extract(r.answer_generation_json,'$.schema_version')) feedback_schema_version,
    m.app_version,m.app_version_code,m.asr_latency_ms,m.generation_latency_ms,m.input_tokens,m.output_tokens,
    COALESCE(m.asr_retry_count,0) asr_retry_count,COALESCE(m.generation_retry_count,0) generation_retry_count,COALESCE(m.success_state,'success') success_state
    FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id
    JOIN question_families f ON f.id=n.family_id JOIN question_variants v ON v.id=r.question_variant_id
    LEFT JOIN audio_assets a ON a.id=r.audio_asset_id LEFT JOIN quality_case_metadata m ON m.submitted_answer_id=r.id
    WHERE r.id=?`,[recordId]);
  if(!row) throw new Error('QUALITY_CASE_NOT_FOUND');
  const output:AnswerGenerationOutput=JSON.parse(row.answer_generation_json);
  if(output.status!=='ready'||!output.answer) throw new Error('QUALITY_CASE_NOT_SUCCESSFUL');
  return {schema_version:'1.0',submitted_answer_id:row.id,created_at:row.created_at,
    question:{topic_id:row.topic_id,topic_display_name:row.topic_display_name,family_id:row.family_id,
      family_display_name:row.family_display_name,variant_id:row.variant_id,text:row.question_text},
    answer:{transcript:row.transcript_raw,recording_duration_ms:row.duration_ms??0,original_recording_local:true},
    ai_config:{asr_provider:row.asr_provider,asr_model:row.asr_model,answer_provider:row.answer_provider,answer_model:row.answer_model,
      prompt_hash:row.prompt_hash,prompt_version:row.prompt_version,feedback_schema_version:row.feedback_schema_version,
      app_version:row.app_version,app_version_code:row.app_version_code},
    ai_output:{practice_script:output.answer,feedback_cards:output.feedback_cards??[],takeaway_expressions:output.expressions??[]},
    operational:{asr_latency_ms:row.asr_latency_ms,generation_latency_ms:row.generation_latency_ms,input_tokens:row.input_tokens,
      output_tokens:row.output_tokens,asr_retry_count:row.asr_retry_count,generation_retry_count:row.generation_retry_count,success_state:row.success_state}};
}

export async function uploadQualityCaseIfConsented(db:IDatabase,userId:string,recordId:string):Promise<boolean> {
  const scoped=getVaultLearning(db,userId);if(scoped){await scoped.prepareQualityCase(recordId);return false;} // Remote account collection requires verified account transport.
  const consent=await getQualityConsent(db,userId);if(!consent.text_allowed)return false;
  try{const session=getInternalServiceSession(db);const payload=await qualityCasePayload(db,recordId);session?.assertActive();await transport(session).json('/api/v1/quality/case',payload);session?.assertActive();return true;}catch{return false;}
}

export async function saveQualitySignal(db:IDatabase,userId:string,recordId:string,helpful:boolean,reason:QualitySignalReason|null) {
  const scoped=getVaultLearning(db,userId);if(scoped)return scoped.saveQualitySignal(recordId,helpful,reason);
  if(helpful&&reason)throw new Error('HELPFUL_SIGNAL_HAS_REASON');
  const timestamp=now();
  await db.runAsync(`INSERT INTO quality_signals VALUES(?,?,?,?,?) ON CONFLICT(submitted_answer_id) DO UPDATE SET
    helpful=excluded.helpful,reason_code=excluded.reason_code,updated_at=excluded.updated_at`,
    [recordId,helpful?1:0,helpful?null:reason,timestamp,timestamp]);
  const consent=await getQualityConsent(db,userId);
  if(consent.text_allowed)try{
    if(await uploadQualityCaseIfConsented(db,userId,recordId))await transport().json('/api/v1/quality/signal',{
      submitted_answer_id:recordId,helpful,reason_code:helpful?null:reason});
  }catch{/* The local reaction and Answer Note remain durable. */}
  return getQualitySignal(db,recordId);
}

export async function reportQualityPractice(db:IDatabase,userId:string,recordId:string) {
  const scoped=getVaultLearning(db,userId);if(scoped){await scoped.getPracticeReportingData(recordId);return;}
  const consent=await getQualityConsent(db,userId);if(!consent.text_allowed)return;
  try{
    if(!await uploadQualityCaseIfConsented(db,userId,recordId))return;
    const counts=await db.getFirstAsync<{reading_count:number;speaking_count:number;practice_attempt_count:number;latest_practice_at:string|null}>(`SELECT
      SUM(CASE WHEN s.type='reading' THEN 1 ELSE 0 END) reading_count,SUM(CASE WHEN s.type='speaking' THEN 1 ELSE 0 END) speaking_count,
      COUNT(*) practice_attempt_count,MAX(a.completed_at) latest_practice_at FROM answer_practice_attempts o
      JOIN practice_attempts a ON a.id=o.attempt_id JOIN practice_sessions s ON s.id=a.session_id WHERE o.learning_record_id=?`,[recordId]);
    await transport().json('/api/v1/quality/practice',{submitted_answer_id:recordId,reading_count:counts?.reading_count??0,
      speaking_count:counts?.speaking_count??0,practice_attempt_count:counts?.practice_attempt_count??0,latest_practice_at:counts?.latest_practice_at??null});
  }catch{/* Practice persistence is independent. */}
}

export async function deleteRemoteQualityCase(recordId:string) {
  try{await transport().json('/api/v1/quality/case/delete',{submitted_answer_id:recordId});}catch{/* Deletion can be retried by the owning workflow. */}
}

export function isRealAiResult(answer:AnswerGenerationOutput|null) {
  return Boolean(answer?.status==='ready'&&answer.provider_metadata?.provider&&answer.provider_metadata.provider!=='gateway_mock');
}
