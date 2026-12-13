import type {IDatabase} from '../data/databaseInterface';
import type {AudioAsset,QuestionFamily,QuestionVariant} from '../domain/types';
import {GatewayError,findGatewayError} from '../ai/contracts/gatewayError';
import { isPracticeGoal, PracticeGoal } from '../domain/practiceGoal';

export type SubmissionOperation='transcription'|'answer_generation';
export type SubmissionRecovery={state:'ready';output:unknown}|{state:'not_started'|'pending'|'failed'|'expired'};
export interface SubmissionResultProvider{recover(jobId:string,operation:SubmissionOperation):Promise<SubmissionRecovery>}
export interface PipelineCheckpoint{run<T>(stage:SubmissionOperation,invoke:()=>Promise<T>,valid:(value:T)=>boolean):Promise<T>}
export type SubmissionInput={practiceGoal?:PracticeGoal|null;sourceRecordId?:string;family:QuestionFamily;variant:QuestionVariant;requestedStyle?:'simple'|'rich';costInvocationId?:string;costRetryKind?:'initial'|'manual';costRetryOfInvocationId?:string;retryAttempt?:number};
export function serverSubmissionId(jobId:string,retryAttempt?:number):string{
 return retryAttempt&&Number.isSafeInteger(retryAttempt)&&retryAttempt>0?`${jobId}_r${retryAttempt}`:jobId;
}
export type SubmissionRow={job_id:string;profile_id:string;owner_key:string;audio_id:string;file_uri:string;file_identity:string;status:'pending'|'archived'|'saved';
 asr_dispatched:number;answer_dispatched:number;input_json:string;audio_json:string;asr_json:string|null;answer_json:string|null;created_at:string;updated_at:string};
export type SubmissionSummary={jobId:string;question:string;topic:string;familyId?:string;topicId?:string;sourceRecordId?:string;createdAt:string;archived:boolean;readyToSave:boolean;stage:'prepared'|'asr_pending'|'answer_prepared'|'answer_pending'|'save_pending'};
export const SUBMISSION_TABLE_SQL=`CREATE TABLE vault_submissions (
 job_id TEXT NOT NULL,profile_id TEXT NOT NULL REFERENCES vault_bindings(profile_id) ON DELETE RESTRICT,owner_key TEXT NOT NULL,
 audio_id TEXT NOT NULL,file_uri TEXT NOT NULL,file_identity TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('pending','archived','saved')),
 asr_dispatched INTEGER NOT NULL CHECK(asr_dispatched IN(0,1)),answer_dispatched INTEGER NOT NULL CHECK(answer_dispatched IN(0,1)),
 input_json TEXT NOT NULL,audio_json TEXT NOT NULL,asr_json TEXT,answer_json TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,
 PRIMARY KEY(profile_id,job_id),UNIQUE(profile_id,audio_id))`;
export type SubmissionStore=<T>(work:(db:IDatabase)=>Promise<T>)=>Promise<T>;
const json=(value:unknown)=>{const text=JSON.stringify(value);if(!text||text.length>262144)throw Error('SUBMISSION_PAYLOAD_INVALID');return text;};
const parse=<T>(text:string):T=>{if(typeof text!=='string'||text.length>262144)throw Error('SUBMISSION_PAYLOAD_INVALID');try{return JSON.parse(text);}catch{throw Error('SUBMISSION_PAYLOAD_INVALID');}};
export class SubmissionJournal{
 constructor(private readonly store:SubmissionStore,private readonly profileId:string,private readonly ownerKey:string){if(ownerKey==='guest')throw Error('SUBMISSION_ACCOUNT_REQUIRED');}
 private async row(db:IDatabase,job:string){
  if(!/^[A-Za-z0-9_:-]{1,128}$/.test(job))throw Error('SUBMISSION_ID_INVALID');
  return db.getFirstAsync<SubmissionRow>('SELECT * FROM vault_submissions WHERE profile_id=? AND owner_key=? AND job_id=?',[this.profileId,this.ownerKey,job]);
 }
 async load(job:string){return this.store(async db=>{const row=await this.row(db,job);if(!row)throw Error('SUBMISSION_NOT_FOUND');return row;});}
 input(row:SubmissionRow){return parse<SubmissionInput>(row.input_json);}
 audio(row:SubmissionRow){const audio=parse<AudioAsset>(row.audio_json);if(audio.id!==row.audio_id||audio.file_uri!==row.file_uri||row.job_id!=='learning_'+audio.id)throw Error('SUBMISSION_PAYLOAD_INVALID');return audio;}
 async prepare(input:SubmissionInput,audio:AudioAsset,identity:string){
  if(input.practiceGoal!=null&&!isPracticeGoal(input.practiceGoal))throw Error('PRACTICE_GOAL_INVALID');
  const job='learning_'+audio.id;
  return this.store(async db=>{
   const existing=await this.row(db,job);
   if(existing){const saved=this.input(existing);if(existing.file_identity!==identity||json(this.audio(existing))!==json(audio)||saved.sourceRecordId!==input.sourceRecordId||saved.family.id!==input.family.id||saved.variant.id!==input.variant.id||(saved.requestedStyle??'simple')!==(input.requestedStyle??'simple'))throw Error('SUBMISSION_INPUT_MISMATCH');return existing;}
   const now=new Date().toISOString();
   await db.runAsync(`INSERT INTO vault_submissions VALUES(?,?,?,?,?,?,'pending',0,0,?,?,NULL,NULL,?,?)`,[job,this.profileId,this.ownerKey,audio.id,audio.file_uri,identity,json(input),json(audio),now,now]);
   return (await this.row(db,job))!;
  });
 }
 async list(includeArchived=false):Promise<SubmissionSummary[]>{return this.store(async db=>{
  const rows=await db.getAllAsync<SubmissionRow>(`SELECT * FROM vault_submissions WHERE profile_id=? AND owner_key=? AND status ${includeArchived?"IN('pending','archived')":"='pending'"} ORDER BY created_at,job_id`,[this.profileId,this.ownerKey]);
  return rows.map(row=>{const input=this.input(row);this.audio(row);return {jobId:row.job_id,question:input.variant.prompt_en,topic:input.family.title_ko,familyId:input.family.id,topicId:input.family.topic,sourceRecordId:input.sourceRecordId,createdAt:row.created_at,archived:row.status==='archived',readyToSave:!!row.asr_json&&!!row.answer_json,stage:row.asr_json&&row.answer_json?'save_pending':row.answer_dispatched?'answer_pending':row.asr_json?'answer_prepared':row.asr_dispatched?'asr_pending':'prepared'};});
 });}
 async archive(job:string){await this.store(async db=>{if(!await this.row(db,job))throw Error('SUBMISSION_NOT_FOUND');await db.runAsync("UPDATE vault_submissions SET status='archived',updated_at=? WHERE profile_id=? AND owner_key=? AND job_id=? AND status='pending'",[new Date().toISOString(),this.profileId,this.ownerKey,job]);});}
 async reopen(job:string){await this.store(async db=>{if(!await this.row(db,job))throw Error('SUBMISSION_NOT_FOUND');await db.runAsync("UPDATE vault_submissions SET status='pending',updated_at=? WHERE profile_id=? AND owner_key=? AND job_id=? AND status='archived'",[new Date().toISOString(),this.profileId,this.ownerKey,job]);});}
 async discard(job:string){await this.store(async db=>{const row=await this.row(db,job);if(!row)throw Error('SUBMISSION_NOT_FOUND');if(row.status==='saved')throw Error('SUBMISSION_ALREADY_SAVED');await db.runAsync("DELETE FROM vault_submissions WHERE profile_id=? AND owner_key=? AND job_id=? AND status IN('pending','archived')",[this.profileId,this.ownerKey,job]);});}
 async resetForManualRetry(job:string,resultProvider?:SubmissionResultProvider):Promise<void>{
  const row=await this.load(job),input=this.input(row),serverJob=serverSubmissionId(job,input.retryAttempt);
  if(row.status==='saved')throw Error('SUBMISSION_ALREADY_SAVED');
  if(row.asr_json&&row.answer_json){if(row.status==='archived')await this.reopen(job);return;}
  const stage:SubmissionOperation=row.asr_json?'answer_generation':'transcription';
  const flag=row.asr_json?'answer_dispatched':'asr_dispatched';
  if(resultProvider&&(row[flag]||stage==='answer_generation')){
   const recovered=await resultProvider.recover(serverJob,stage);
   if(recovered.state==='ready'){if(row.status==='archived')await this.reopen(job);return;}
   if(recovered.state==='pending')throw new GatewayError('ACCOUNT_RESULT_PENDING');
   if(recovered.state==='expired')throw new GatewayError('ACCOUNT_RESULT_EXPIRED');
   if(recovered.state==='failed'){
    const nextInput:SubmissionInput={...input,retryAttempt:(input.retryAttempt??0)+1};
    await this.store(async db=>{const fresh=await this.row(db,job);if(!fresh)throw Error('SUBMISSION_NOT_FOUND');if(fresh.status==='saved')throw Error('SUBMISSION_ALREADY_SAVED');
     await db.runAsync(`UPDATE vault_submissions SET input_json=?,${flag}=0,status='pending',updated_at=? WHERE profile_id=? AND owner_key=? AND job_id=? AND status IN('pending','archived')`,[json(nextInput),new Date().toISOString(),this.profileId,this.ownerKey,job]);});
    return;
   }
   if(recovered.state!=='not_started')throw new GatewayError('ACCOUNT_RESULT_PENDING');
  }
  if(row[flag]){
   await this.store(async db=>{const fresh=await this.row(db,job);if(!fresh)throw Error('SUBMISSION_NOT_FOUND');if(fresh.status==='saved')throw Error('SUBMISSION_ALREADY_SAVED');
    await db.runAsync(`UPDATE vault_submissions SET ${flag}=0,status='pending',updated_at=? WHERE profile_id=? AND owner_key=? AND job_id=? AND status IN('pending','archived')`,[new Date().toISOString(),this.profileId,this.ownerKey,job]);});
  }else if(row.status==='archived'){await this.reopen(job);}
 }
 async saved(job:string){await this.store(async db=>{if(!await this.row(db,job))throw Error('SUBMISSION_NOT_FOUND');await db.runAsync("UPDATE vault_submissions SET status='saved',asr_json=NULL,answer_json=NULL,updated_at=? WHERE profile_id=? AND owner_key=? AND job_id=?",[new Date().toISOString(),this.profileId,this.ownerKey,job]);});}
 checkpoint(job:string,resultProvider?:SubmissionResultProvider):PipelineCheckpoint{
  return {run:async<T>(stage:SubmissionOperation,invoke:()=>Promise<T>,valid:(value:T)=>boolean)=>{
   const key=stage==='transcription'?'asr_json':'answer_json',flag=stage==='transcription'?'asr_dispatched':'answer_dispatched';
   const read=(row:SubmissionRow)=>{const value=parse<T>(row[key]!);if(!valid(value))throw new GatewayError('INVALID_UPSTREAM_OUTPUT');return value;};
   const retain=async(value:T)=>{
    if(!valid(value))throw new GatewayError('INVALID_UPSTREAM_OUTPUT');
    await this.store(async db=>{const row=await this.row(db,job);if(!row||row.status!=='pending')throw Error('SUBMISSION_NOT_PENDING');
     await db.runAsync(`UPDATE vault_submissions SET ${key}=?,updated_at=? WHERE profile_id=? AND owner_key=? AND job_id=?`,[json(value),new Date().toISOString(),this.profileId,this.ownerKey,job]);});return value;
   };
   let row=await this.load(job);if(row[key])return read(row);
   if(row.status!=='pending')throw Error('SUBMISSION_NOT_PENDING');
   // A previous dispatch is uncertain until an authenticated result lookup proves completion.
   // Even a missing server record is never permission to repeat an earlier upload.
   if(row[flag]||stage==='answer_generation'&&resultProvider){
    if(!resultProvider)throw new GatewayError('ACCOUNT_RESULT_PENDING');
    const recovered=await resultProvider.recover(serverSubmissionId(job,this.input(row).retryAttempt),stage);
    if(recovered.state==='ready')return retain(recovered.output as T);
    if(recovered.state==='failed')throw new GatewayError('ACCOUNT_RESULT_FAILED');
    if(recovered.state==='expired')throw new GatewayError('ACCOUNT_RESULT_EXPIRED');
    if(row[flag]||recovered.state!=='not_started')throw new GatewayError('ACCOUNT_RESULT_PENDING');
   }
   const claimed=await this.store(async db=>{row=(await this.row(db,job))!;if(!row||row.status!=='pending')throw Error('SUBMISSION_NOT_PENDING');
    if(row[key]||row[flag])return false;
    return (await db.runAsync(`UPDATE vault_submissions SET ${flag}=1,updated_at=? WHERE profile_id=? AND owner_key=? AND job_id=? AND ${flag}=0`,[new Date().toISOString(),this.profileId,this.ownerKey,job])).changes===1;
   });
   if(!claimed){row=await this.load(job);if(row[key])return read(row);throw new GatewayError('ACCOUNT_RESULT_PENDING');}
   let output:T;
   try{output=await invoke();}catch(error){
    const code=findGatewayError(error)?.code;
    if(resultProvider&&code&&['REQUEST_TIMEOUT','UPSTREAM_TIMEOUT','CONNECTION_ERROR'].includes(code)){
     // A durable dispatch marker permits lookup only, never another upload.
     let recovered:SubmissionRecovery;
     try{recovered=await resultProvider.recover(serverSubmissionId(job,this.input(row).retryAttempt),stage);}catch{throw error;}
     if(recovered.state==='ready')return retain(recovered.output as T);
     if(recovered.state==='failed')throw new GatewayError('ACCOUNT_RESULT_FAILED');
     if(recovered.state==='expired')throw new GatewayError('ACCOUNT_RESULT_EXPIRED');
     throw new GatewayError('ACCOUNT_RESULT_PENDING');
    }
    throw error;
   }
   return retain(output);
  }};
 }
}
