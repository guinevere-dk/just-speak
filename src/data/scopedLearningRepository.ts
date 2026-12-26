import {persistLocalSpokenAnswer,LocalSpokenQuestion} from './localSpokenAnswer';
import {BackupJournal} from '../services/backupState';
import {SubmissionJournal,SubmissionStore,SubmissionSummary,serverSubmissionId} from '../services/submissionJournal';
import { IDatabase } from './databaseInterface';
import * as notes from './repository';
import * as answers from './answerLearning';
import * as reveal from '../services/feedbackRevealService';
import { getSubmittedQuestions } from './questionDiscovery';
import { loadTopicPreferences, saveTopicPreferences } from './topicPreferences';
import { getVocabularyProgress, saveVocabularyRating } from './vocabularyStudy';
import { getSavedGuideExpressionIds, toggleSavedGuideExpression, getSavedGuideVocabularyItems } from './guideVocabulary';
import { getUnreadCoachedRecordIds, markAnswerSeen, markAnswerUnread } from './noteIndicators';
import * as dailyStudy from './dailyStudy';
import * as mockExams from './mockExams';
import { loadSurvey, mutateSurvey, offerSurveyAfterFeedback } from './opicSurvey';
import * as goals from './practiceGoals';
import type { PracticeClassId } from '../domain/practiceGoal';
import { AudioAsset, PracticeAttemptAnalysis, QuestionLearningRecord, LocalProfile, UserQuestionNote, AnswerVersion, QuestionFamily } from '../domain/types';
import { QualityConsentState, QualitySignalReason, QualitySignalState } from '../config/qualitySignal';
import { LocalAudioIdentity, VaultAccessError, VaultRecordingDraft, VaultRecordingReservation } from '../accounts/contracts';
import {captureLearningTransfer,restoreLearningTransfer,TransferAudio} from '../accounts/learningTransfer';

type CheckDraft=(identity:string,uri:string,requireReservation?:boolean)=>Promise<void>;
type Lifecycle={assertActive():void;request<T>(work:()=>Promise<T>):Promise<T>;bindServices(db:IDatabase):void;ownerKey():string;submissions:SubmissionStore};
type Transactions = <T>(action: (db: IDatabase,checkDraft:CheckDraft) => Promise<T>) => Promise<T>;
const capture = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const deny = (): never => { throw new VaultAccessError('VAULT_ACCESS_DENIED'); };

/** Scoped learning boundary. UI callers receive vetted operations and opaque
 * recording handles. Pipeline SQL ports remain private to the existing vetted
 * orchestrator; network stages release storage locks and capture this session.
 * No arbitrary SQL or file deletion is exposed to UI callers.
 */
export class ScopedLearningRepository {
  async previewTransfer(data:unknown,digest:string){
    if(this.#lifecycle.ownerKey()==='guest')throw Error('TRANSFER_OWNER_REQUIRED');
    const raw=data as import('../accounts/learningTransfer').LearningTransfer;
    require('../accounts/learningTransfer').validateTransferShape(raw);
    const files=raw.rows.audio_assets.map(a=>({id:String(a.id),fileUri:'file:///transfer-preview/'+a.id,size:Number(a.file_size_bytes)}));
    const ready=Symbol('transfer-preview');let result:Awaited<ReturnType<typeof restoreLearningTransfer>>|undefined;
    try{await this.#transaction(async db=>{result=await restoreLearningTransfer(db,this.#profileId,raw,digest,files,()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2),this.#lifecycle.ownerKey());throw ready;});}
    catch(error){if(error!==ready)throw error;}
    this.#lifecycle.assertActive();return result!;
  }
  private backupJournal(){return new BackupJournal(this.#lifecycle.submissions,this.#profileId,this.#lifecycle.ownerKey());}
  readBackupState(){return this.backupJournal().read();}
  recordBackupSaved(fingerprint:string){return this.backupJournal().saved(fingerprint);}
  recordBackupVerified(fingerprint:string,digest:string,revision:number){return this.backupJournal().verified(fingerprint,digest,revision);}
  async captureTransfer(){if(this.#lifecycle.ownerKey()==='guest')throw Error('TRANSFER_OWNER_REQUIRED');return this.#transaction(async db=>{
    const snapshot=await captureLearningTransfer(db,this.#profileId,this.#lifecycle.ownerKey());
    for(const asset of snapshot.audio)await this.audio(db,asset.id);
    return snapshot;
  });}
  async restoreTransfer(data:unknown,digest:string,audio:TransferAudio[],newId:()=>string){
    if(this.#lifecycle.ownerKey()==='guest')throw Error('TRANSFER_OWNER_REQUIRED');
    if((data as any)?.owner!==this.#lifecycle.ownerKey())throw Error('TRANSFER_OWNER_MISMATCH');
    const files=audio.map(a=>({...a}));
    for(const file of files){this.#lifecycle.assertActive();if(!await this.#audioIdentity.isRecorded(file.fileUri))deny();
      await this.#reserveDraft(await this.#audioIdentity.identity(file.fileUri),file.fileUri,false);}
    return this.#transaction(async(db,check)=>{
      for(const file of files)await check(await this.#audioIdentity.identity(file.fileUri),file.fileUri,true);
      return restoreLearningTransfer(db,this.#profileId,data,digest,files,newId,this.#lifecycle.ownerKey());
    });
  }
  #submissionRuns=new Map<string,{signature:string;work:Promise<import('../services/learningPipelineService').LearningPipelineResult>}>();
  private journal(){return new SubmissionJournal(this.#lifecycle.submissions,this.#profileId,this.#lifecycle.ownerKey());}
  listSubmissions(includeArchived=false):Promise<SubmissionSummary[]>{if(this.#lifecycle.ownerKey()==='guest')return Promise.resolve([]);return this.journal().list(includeArchived);}
  archiveSubmission(job:string){return this.journal().archive(job);}
  reopenSubmission(job:string){return this.journal().reopen(job);}
  async discardUncoachedRecord(recordId:string):Promise<void>{
    const audioAssetId=await this.#transaction(async db=>{
      const rec=await this.record(db,recordId);
      await answers.discardUncoachedAnswerRecord(db,this.#profileId,recordId);
      return rec.audio_asset_id;
    });
    if(this.#lifecycle.ownerKey()!=='guest'&&audioAssetId){
      try{await this.journal().discard('learning_'+audioAssetId);}
      catch(error){const msg=(error as Error)?.message;if(msg!=='SUBMISSION_NOT_FOUND'&&msg!=='SUBMISSION_ALREADY_SAVED')throw error;}
    }
  }
  async discardSubmission(job:string):Promise<void>{
    const row=await this.journal().load(job);
    const sourceRecordId=this.journal().input(row).sourceRecordId;
    await this.journal().discard(job);
    if(sourceRecordId){
      try{await this.discardUncoachedRecord(sourceRecordId);}
      catch(error){const msg=(error as Error)?.message;if(msg!=='RECORD_NOT_FOUND'&&msg!=='RECORD_ALREADY_COACHED'&&msg!=='VAULT_ACCESS_DENIED')throw error;}
    }
  }
  async retrySubmission(job:string,providers:NonNullable<import('../services/learningPipelineService').ExecuteLearningPipelineParams['providers']>,onProgress?:import('../services/learningPipelineService').ExecuteLearningPipelineParams['onProgress']){
    await this.getSubmissionAudio(job);
    const wrappedResultProvider=providers.resultProvider?{recover:(...args:Parameters<NonNullable<typeof providers.resultProvider>['recover']>)=>this.#lifecycle.request(async()=>{await this.getSubmissionAudio(job);const result=await providers.resultProvider!.recover(...args);this.#lifecycle.assertActive();return result;})}:undefined;
    await this.journal().resetForManualRetry(job,wrappedResultProvider);
    try {
      return await this.resumeSubmission(job,providers,onProgress);
    } catch (error) {
      try { await this.journal().archive(job); } catch {}
      throw error;
    }
  }
  async getSubmissionAudio(job:string){const row=await this.journal().load(job),asset=this.journal().audio(row);await this.#transaction(async(db,check)=>{await check(row.file_identity,asset.file_uri,true);await this.recording(db,asset);});return asset;}
  async resumeSubmission(job:string,providers:NonNullable<import('../services/learningPipelineService').ExecuteLearningPipelineParams['providers']>,onProgress?:import('../services/learningPipelineService').ExecuteLearningPipelineParams['onProgress']){
    const journal=this.journal(),row=await journal.load(job);if(row.status!=='pending')throw Error('SUBMISSION_NOT_PENDING');
    const asset=await this.getSubmissionAudio(job),handle=Object.freeze({kind:'vault_recording_draft' as const});
    this.#drafts.set(handle,Object.freeze(asset));this.#draftIdentities.set(asset,row.file_identity);
    return this.executeNewAnswer({...journal.input(row),recording:handle,providers,onProgress});
  }
  #transaction: Transactions;
  #lifecycle:Lifecycle;
  #fileChecks=new WeakMap<IDatabase,CheckDraft>();
  #profileId: string;
  #audioIdentity: LocalAudioIdentity;
  #drafts=new WeakMap<VaultRecordingDraft,AudioAsset>();
  #draftIdentities=new WeakMap<AudioAsset,string>();
  #reservations=new WeakMap<VaultRecordingReservation,string>();
  #reserveDraft:(identity:string,uri:string,allowAbsent:boolean)=>Promise<void>;
  constructor(transaction: Transactions, profileId: string, audioIdentity:LocalAudioIdentity, reserveDraft:(identity:string,uri:string,allowAbsent:boolean)=>Promise<void>,lifecycle:Lifecycle) {
    this.#lifecycle=lifecycle;
    this.#transaction=action=>transaction((db,checkFile)=>{
      this.#fileChecks.set(db,checkFile);return action(db,checkFile);
    });this.#profileId=profileId;this.#audioIdentity=audioIdentity;this.#reserveDraft=reserveDraft;
  }
  private async owned(db: IDatabase, kind: 'note'|'record'|'version'|'session'|'attempt', id: string, noteId?: string) {
    const sources = {
      note: 'user_question_notes x JOIN user_question_notes n ON n.id=x.id',
      record: 'question_learning_records x JOIN user_question_notes n ON n.id=x.note_id',
      version: 'answer_versions x JOIN user_question_notes n ON n.id=x.note_id',
      session: 'practice_sessions x JOIN user_question_notes n ON n.id=x.note_id',
      attempt: 'practice_attempts x JOIN practice_sessions s ON s.id=x.session_id JOIN user_question_notes n ON n.id=s.note_id',
    };
    const row = await db.getFirstAsync<{ id:string; note_id:string }>(`SELECT x.id,n.id note_id FROM ${sources[kind]} WHERE x.id=? AND n.user_id=?`, [id,this.#profileId]);
    if (!row || (noteId!==undefined && row.note_id!==noteId)) deny();
    return row!;
  }
  private async audio(db:IDatabase,id:string):Promise<AudioAsset> {
    const asset=await db.getFirstAsync<AudioAsset>('SELECT * FROM audio_assets WHERE id=?',[id]);
    if (!asset) return deny();
    // Ownership applies to ALL references and ALL aliases of the file URI.
    // A shared/foreign alias is quarantined rather than exposing or deleting it.
    const owners=await this.audioOwners(db,asset);
    if (!owners.length || owners.some(o=>o.user_id!==this.#profileId)) return deny();
    const checkFile=this.#fileChecks.get(db);
    if(!checkFile)return deny();
    await checkFile(await this.#audioIdentity.identity(asset.file_uri),asset.file_uri,false);
    return asset;
  }
  private async audioOwners(db:IDatabase,asset:AudioAsset) {
    let identity:string;try{identity=await this.#audioIdentity.identity(asset.file_uri);}catch{return deny();}
    if(!identity)return deny();
    const all=await db.getAllAsync<AudioAsset>('SELECT * FROM audio_assets');
    const ids:string[]=[];
    for(const other of all) {
      // A damaged/unresolvable path is quarantined. It cannot be safely ruled
      // out as an alias of the requested file until platform recovery runs.
      let otherIdentity:string;try{otherIdentity=await this.#audioIdentity.identity(other.file_uri);}catch{return deny();}
      if(otherIdentity===identity)ids.push(other.id);
    }
    if(!ids.length)return [];
    const slots=ids.map(()=>'?').join(',');
    return db.getAllAsync<{user_id:string}>(`SELECT n.user_id FROM initial_stories i JOIN user_question_notes n ON n.id=i.note_id WHERE i.audio_asset_id IN (${slots})
      UNION ALL SELECT n.user_id FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id WHERE r.audio_asset_id IN (${slots})
      UNION ALL SELECT n.user_id FROM practice_attempts a JOIN practice_sessions s ON s.id=a.session_id JOIN user_question_notes n ON n.id=s.note_id WHERE a.audio_asset_id IN (${slots})`,[...ids,...ids,...ids]);
  }
  private async recording(db:IDatabase,asset:AudioAsset) {
    if (!asset || typeof asset.id!=='string' || !asset.id || typeof asset.file_uri!=='string' || !asset.file_uri.startsWith('file://')
      || asset.state!=='verified' || !Number.isSafeInteger(asset.file_size_bytes) || asset.file_size_bytes<=0
      || !asset.duration_ms || asset.duration_ms<=0) deny();
    if(!await this.#audioIdentity.isRecorded(asset.file_uri))deny();
    const existing=await db.getFirstAsync<AudioAsset>('SELECT * FROM audio_assets WHERE id=?',[asset.id]);
    if (existing) {
      const owned=await this.audio(db,asset.id);
      if (JSON.stringify(owned)!==JSON.stringify(asset)) {
        // Property order is not evidence; compare contracted primitive fields.
        if ((Object.keys(owned) as (keyof AudioAsset)[]).some(k=>owned[k]!==asset[k])) deny();
      }
    } else {
      // New recordings cannot adopt an existing physical file by another URI.
      const owners=await this.audioOwners(db,asset);
      if(owners.length)deny();
      const physical=await this.#audioIdentity.identity(asset.file_uri);
      for(const other of await db.getAllAsync<AudioAsset>('SELECT * FROM audio_assets'))
        if(await this.#audioIdentity.identity(other.file_uri)===physical)deny();
    }
  }
  /** Reserve a contained recording URI BEFORE starting the trusted recorder.
   * A file created by a stale callback is still durably owned by this vault.
   */
  async beginRecordingDraft(fileUri:string):Promise<VaultRecordingReservation> {
    if(typeof fileUri!=='string')return deny();
    const identity=await this.#audioIdentity.identity(fileUri);
    // Only a fresh absent output may start a recorder. Existing published or
    // unpublished bytes, including this account's own history, cannot be overwritten.
    if(await this.#audioIdentity.isRecorded(fileUri))return deny();
    await this.#transaction(async db=>{
      for(const asset of await db.getAllAsync<AudioAsset>('SELECT * FROM audio_assets'))
        if(await this.#audioIdentity.identity(asset.file_uri)===identity)deny();
    });
    await this.#reserveDraft(identity,fileUri,true);
    const reservation=Object.freeze({kind:'vault_recording_reservation' as const});
    this.#reservations.set(reservation,fileUri);return reservation;
  }
  /** Finish only the originating session's reservation; never accept raw audio
   * for a save. Neither token permits another account to adopt an unsaved file.
   */
  async finishRecordingDraft(reservation:VaultRecordingReservation,raw:AudioAsset):Promise<VaultRecordingDraft> {
    const asset=capture(raw);
    if(!this.#reservations.has(reservation) || this.#reservations.get(reservation)!==asset.file_uri)return deny();
    await this.#transaction(db=>this.recording(db,asset));
    const identity=await this.#audioIdentity.identity(asset.file_uri);
    await this.#reserveDraft(identity,asset.file_uri,false);
    const draft=Object.freeze({kind:'vault_recording_draft' as const});
    this.#draftIdentities.set(asset,identity);this.#drafts.set(draft,Object.freeze(asset));return draft;
  }
  getRecordingDraftAudio(handle:VaultRecordingDraft) {const asset=this.draft(handle);return this.#transaction(async(db,checkFile)=>{await checkFile(this.#draftIdentities.get(asset)!,asset.file_uri);await this.recording(db,asset);return asset;});}
  private draft(handle:VaultRecordingDraft):AudioAsset {return this.#drafts.get(handle)??deny();}
  private async record(db:IDatabase,id:string) { await this.owned(db,'record',id); return (await notes.getLearningRecordById(db,id))!; }
  private async inputRecord(db:IDatabase,raw:QuestionLearningRecord) {
    await this.owned(db,'note',raw.note_id);
    if(raw.answer_version_id)await this.owned(db,'version',raw.answer_version_id,raw.note_id);
    if(raw.practice_session_id)await this.owned(db,'session',raw.practice_session_id,raw.note_id);
    if(raw.practice_attempt_id)await this.owned(db,'attempt',raw.practice_attempt_id,raw.note_id);
    if(raw.audio_asset_id)await this.audio(db,raw.audio_asset_id);
    const exists=await db.getFirstAsync('SELECT id FROM question_learning_records WHERE id=?',[raw.id]);
    if(exists)await this.owned(db,'record',raw.id,raw.note_id);
  }
  private noteRead<T>(noteId:string,read:(db:IDatabase,checkDraft:CheckDraft)=>Promise<T>) {
    return this.#transaction(async(db,checkDraft)=>{await this.owned(db,'note',noteId);return read(db,checkDraft);});
  }
  private recordRead<T>(recordId:string,read:(db:IDatabase,record:QuestionLearningRecord,checkDraft:CheckDraft)=>Promise<T>) {
    return this.#transaction(async(db,checkDraft)=>{const record=await this.record(db,recordId);return read(db,record,checkDraft);});
  }
  /** Resolve only this account's saved audio-only answer; callers supply no URI or question. */
  async prepareSavedAnswer(recordId:string){
    if(this.#lifecycle.ownerKey()==='guest')return deny();
    const saved=await this.#transaction(async db=>{
      const record=await this.record(db,recordId);
      if(record.id!=='local_learning_'+record.audio_asset_id||record.answer_version_id||record.practice_session_id||record.practice_attempt_id||record.transcript_raw||record.answer_generation_json!=='null'||record.practice_analysis_json!=='null')return deny();
      const asset=await this.audio(db,record.audio_asset_id!);
      const task=await answers.getAnswerTaskContext(db,this.#profileId,record.id);
      return {asset,task,identity:await this.#audioIdentity.identity(asset.file_uri)};
    });
    await this.#reserveDraft(saved.identity,saved.asset.file_uri,false);
    const practiceGoal=await this.#transaction(db=>goals.readGoalSnapshot(db,'audio',saved.asset.id));
    const row=await this.journal().prepare({family:saved.task.family,variant:saved.task.variant,sourceRecordId:recordId,requestedStyle:'simple',practiceGoal},saved.asset,saved.identity);
    if(row.status==='archived')await this.journal().reopen(row.job_id);
    if(row.status==='saved')throw Error('SUBMISSION_ALREADY_SAVED');
    return row.job_id;
  }
  async prepareNewAnswer(input:import('../services/submissionJournal').SubmissionInput&{recording:VaultRecordingDraft}){
    if(input.sourceRecordId)return deny();
    const {recording,...value}=input,asset=this.draft(recording);
    await this.#transaction(async(db,check)=>{await check(this.#draftIdentities.get(asset)!,asset.file_uri,true);await this.recording(db,asset);});
    if(this.#lifecycle.ownerKey()==='guest')return null;
    return (await this.journal().prepare(capture(value),asset,this.#draftIdentities.get(asset)!)).job_id;
  }
  executeNewAnswer(raw:Omit<import('../services/learningPipelineService').ExecuteLearningPipelineParams,'db'|'userId'|'audioAsset'|'checkpoint'> & {recording:VaultRecordingDraft}):Promise<import('../services/learningPipelineService').LearningPipelineResult> {
    if('checkpoint' in raw)deny();
    const asset=this.draft(raw.recording),signature=JSON.stringify([raw.family.id,raw.variant.id,raw.requestedStyle??'simple',raw.sourceRecordId??null,raw.practiceGoal??null,asset]);
    const existing=this.#submissionRuns.get(asset.id);if(existing){if(existing.signature!==signature)deny();return existing.work;}
    const work=this.runNewAnswer(raw);this.#submissionRuns.set(asset.id,{signature,work});
    void work.finally(()=>{if(this.#submissionRuns.get(asset.id)?.work===work)this.#submissionRuns.delete(asset.id);}).catch(()=>{});return work;
  }
  private runNewAnswer(raw:Omit<import('../services/learningPipelineService').ExecuteLearningPipelineParams,'db'|'userId'|'audioAsset'|'checkpoint'> & {recording:VaultRecordingDraft}):Promise<import('../services/learningPipelineService').LearningPipelineResult> {
    const {recording,providers,onProgress,...input}=raw,asset=this.draft(recording),value=capture(input);
    if(!providers?.transcriptionProvider||!providers.answerGenerationProvider)throw Error('VAULT_EXPLICIT_PROVIDERS_REQUIRED');
    if(value.practiceSessionId||value.practiceAttemptId)throw Error('VAULT_NEW_ANSWER_PRACTICE_LINK_DENIED');
    const authorize=()=>this.#transaction(async(db,checkFile)=>{
      await checkFile(this.#draftIdentities.get(asset)!,asset.file_uri);await this.recording(db,asset);
      if(value.sourceRecordId){const source=await this.record(db,value.sourceRecordId);if(source.id!=='local_learning_'+asset.id||source.audio_asset_id!==asset.id||source.question_variant_id!==value.variant.id||source.practice_attempt_id||source.practice_session_id||!source.answer_version_id&&(source.transcript_raw||source.answer_generation_json!=='null'||source.practice_analysis_json!=='null'))return deny();}
    });
    // This private port is used ONLY by the existing vetted orchestrator. Each
    // operation uses a short owner transaction; network work holds no DB locks.
    const db:IDatabase={
      execAsync:async()=>{throw Error('VAULT_PIPELINE_DDL_DENIED');},
      getFirstAsync:<T>(sql:string,params?:any[])=>this.#transaction(txn=>txn.getFirstAsync<T>(sql,params)),
      getAllAsync:<T>(sql:string,params?:any[])=>this.#transaction(txn=>txn.getAllAsync<T>(sql,params)),
      runAsync:(sql,params)=>this.#transaction(txn=>txn.runAsync(sql,params)),
      withExclusiveTransactionAsync:<T>(action:(txn:IDatabase)=>Promise<T>)=>this.#transaction(async(txn,checkFile)=>{
        await checkFile(this.#draftIdentities.get(asset)!,asset.file_uri);await this.recording(txn,asset);return action(txn);
      }),
    };
    this.#lifecycle.bindServices(db);
    const transcription=providers.transcriptionProvider,generation=providers.answerGenerationProvider;
    return this.#lifecycle.request(async()=>{
      await authorize();this.#lifecycle.assertActive();
      const journal=this.#lifecycle.ownerKey()==='guest'?null:this.journal();
      const saved=journal?await journal.prepare(value,asset,this.#draftIdentities.get(asset)!):null;
      const resultProvider=providers.resultProvider?{recover:(...args:Parameters<NonNullable<typeof providers.resultProvider>['recover']>)=>this.#lifecycle.request(async()=>{await authorize();const result=await providers.resultProvider!.recover(...args);this.#lifecycle.assertActive();return result;})}:undefined;
      const checkpoint=journal?journal.checkpoint(saved!.job_id,resultProvider):undefined;
      const guardedProviders={transcriptionProvider:{providerName:transcription.providerName,transcribe:(request:Parameters<typeof transcription.transcribe>[0])=>this.#lifecycle.request(async()=>{
        await authorize();this.#lifecycle.assertActive();const result=await transcription.transcribe(request);this.#lifecycle.assertActive();return result;
      })},answerGenerationProvider:{providerName:generation.providerName,generateAnswer:(request:Parameters<typeof generation.generateAnswer>[0])=>this.#lifecycle.request(async()=>{
        await authorize();this.#lifecycle.assertActive();const result=await generation.generateAnswer(request);this.#lifecycle.assertActive();return result;
      })}};
      const pipeline=await import('../services/learningPipelineService');this.#lifecycle.assertActive();
      const frozenGoal=saved?journal!.input(saved).practiceGoal??null:value.practiceGoal??null;
      const serverSubmission=saved?serverSubmissionId(saved.job_id,journal!.input(saved).retryAttempt):undefined;
      const result=await pipeline.executeLearningPipeline({...value,submissionId:serverSubmission,practiceGoal:frozenGoal,checkpoint,providers:guardedProviders,onProgress:(...args)=>{this.#lifecycle.assertActive();onProgress?.(...args);},db,userId:this.#profileId,audioAsset:asset});
      if(journal)await journal.saved(saved!.job_id);return result;
    });
  }
  authorizeAudioUri(uri:string):Promise<void> {
    return this.#transaction(async(db,checkFile)=>{
      const identity=await this.#audioIdentity.identity(uri);
      const assets=await db.getAllAsync<AudioAsset>('SELECT * FROM audio_assets');
      const matching:AudioAsset[]=[];
      for(const asset of assets)if(await this.#audioIdentity.identity(asset.file_uri)===identity)matching.push(asset);
      if(matching.length){for(const asset of matching)await this.audio(db,asset.id);await checkFile(identity,uri,false);}
      else await checkFile(identity,uri,true);
    });
  }
  getNoteById(id:string) {return this.noteRead(id,db=>db.getFirstAsync<UserQuestionNote>('SELECT * FROM user_question_notes WHERE id=?',[id]));}
  getAnswerVersionForNote(noteId:string,id:string) {return this.noteRead(noteId,async db=>{await this.owned(db,'version',id,noteId);return db.getFirstAsync<AnswerVersion>('SELECT * FROM answer_versions WHERE id=?',[id]);});}
  getQuestionFamilyForNote(noteId:string) {return this.noteRead(noteId,db=>db.getFirstAsync<QuestionFamily>('SELECT f.* FROM question_families f JOIN user_question_notes n ON n.family_id=f.id WHERE n.id=?',[noteId]));}
  getLegacyNotes() {return this.#transaction(db=>db.getAllAsync<{id:string;family_id:string;updated_at:string;topic:string;title_ko:string}>(`SELECT n.id,n.family_id,n.updated_at,f.topic,f.title_ko FROM user_question_notes n JOIN question_families f ON f.id=n.family_id WHERE n.user_id=? AND NOT EXISTS(SELECT 1 FROM question_learning_records r WHERE r.note_id=n.id) ORDER BY n.updated_at DESC`,[this.#profileId]));}
  getRecallQuestionContext(noteId:string,answerVersionId:string,override?:import('../domain/types').QuestionVariant) {
    const selected=override?capture(override):undefined;
    return this.noteRead(noteId,async db=>{
      await this.owned(db,'version',answerVersionId,noteId);
      return import('../features/practice/recallQuestion').then(m=>m.loadRecallQuestionContext(db,noteId,answerVersionId,selected));
    });
  }
  getLocalProfile() { return this.#transaction(db=>db.getFirstAsync<LocalProfile>('SELECT * FROM local_profiles WHERE id=?',[this.#profileId])); }
  getQuestionFamilies() { return this.#transaction(notes.getQuestionFamilies); }
  getQuestionVariantsByFamily(id:string) { return this.#transaction(db=>notes.getQuestionVariantsByFamily(db,id)); }
  getUserNoteByFamily(id:string) { return this.#transaction(db=>notes.getUserNoteByFamily(db,this.#profileId,id)); }
  getNoteCurrentAnswer(id:string) { return this.noteRead(id,db=>notes.getNoteCurrentAnswer(db,id)); }
  getAnswerVersionsByNote(id:string) { return this.noteRead(id,db=>notes.getAnswerVersionsByNote(db,id)); }
  getInitialStoryByNote(id:string) { return this.noteRead(id,async db=>{const row=await notes.getInitialStoryByNote(db,id);if(row?.audio_asset_id)await this.audio(db,row.audio_asset_id);return row;}); }
  getPracticeSummaryByNote(id:string) { return this.noteRead(id,db=>notes.getPracticeSummaryByNote(db,id)); }
  getNotePracticeAttempts(id:string) { return this.noteRead(id,db=>notes.getNotePracticeAttempts(db,id)); }
  getAllUserNotesWithSummary() { return this.#transaction(db=>notes.getAllUserNotesWithSummary(db,this.#profileId)); }
  async saveLocalSpokenAnswer(raw:LocalSpokenQuestion&{recording:VaultRecordingDraft}){
    const {recording,...input}=raw,value=capture(input),asset=this.draft(recording);
    return this.#transaction(async(db,check)=>{
      await check(this.#draftIdentities.get(asset)!,asset.file_uri,true);await this.recording(db,asset);
      return persistLocalSpokenAnswer(db,this.#profileId,value,asset);
    });
  }
  getAnswerItems() { return this.#transaction(db=>answers.getAnswerItems(db,this.#profileId)); }
  getSubmittedQuestions() { return this.#transaction(db=>getSubmittedQuestions(db,this.#profileId)); }
  loadTopicPreferences() { return this.#transaction(db=>loadTopicPreferences(db,this.#profileId)); }
  loadSurvey() { return this.#transaction(db=>loadSurvey(db,this.#profileId)); }
  mutateSurvey(revision:number, change:Parameters<typeof mutateSurvey>[3]) {
    const input=capture(change); return this.#transaction(db=>mutateSurvey(db,this.#profileId,revision,input));
  }
  offerSurveyAfterFeedback(recordId:string) {
    return this.#transaction(async db=>{await this.owned(db,'record',recordId);return offerSurveyAfterFeedback(db,this.#profileId,recordId);});
  }
  getVocabularyProgress(): ReturnType<typeof getVocabularyProgress> { return this.#transaction(db=>getVocabularyProgress(db,this.#profileId)); }
  getSavedGuideExpressionIds(): ReturnType<typeof getSavedGuideExpressionIds> { return this.#transaction(db=>getSavedGuideExpressionIds(db,this.#profileId)); }
  toggleSavedGuideExpression(expressionId:string): ReturnType<typeof toggleSavedGuideExpression> { return this.#transaction(db=>toggleSavedGuideExpression(db,this.#profileId,expressionId)); }
  getSavedGuideVocabularyItems(): ReturnType<typeof getSavedGuideVocabularyItems> { return this.#transaction(db=>getSavedGuideVocabularyItems(db,this.#profileId)); }
  getUnreadCoachedRecordIds(): ReturnType<typeof getUnreadCoachedRecordIds> { return this.#transaction(db=>getUnreadCoachedRecordIds(db,this.#profileId)); }
  markAnswerUnread(recordId:string): ReturnType<typeof markAnswerUnread> { return this.#transaction(async db=>{await this.owned(db,'record',recordId);return markAnswerUnread(db,this.#profileId,recordId);}); }
  markAnswerSeen(recordId:string): ReturnType<typeof markAnswerSeen> { return this.#transaction(async db=>{await this.owned(db,'record',recordId);return markAnswerSeen(db,this.#profileId,recordId);}); }
  createMockExamSession(input:Parameters<typeof mockExams.createMockExamSession>[2]) { return this.#transaction(db=>mockExams.createMockExamSession(db,this.#profileId,input)); }
  getActiveMockExamSession() { return this.#transaction(db=>mockExams.getActiveMockExamSession(db,this.#profileId)); }
  listMockExamSessions(limit=20) { return this.#transaction(db=>mockExams.listMockExamSessions(db,this.#profileId,limit)); }
  getMockExamSessionDetail(sessionId:string) { return this.#transaction(db=>mockExams.getMockExamSessionDetail(db,this.#profileId,sessionId)); }
  updateMockExamProgress(sessionId:string,patch:Parameters<typeof mockExams.updateMockExamProgress>[3]) { return this.#transaction(db=>mockExams.updateMockExamProgress(db,this.#profileId,sessionId,patch)); }
  updateMockExamItem(sessionId:string,orderIndex:number,patch:Parameters<typeof mockExams.updateMockExamItem>[4]) { return this.#transaction(db=>mockExams.updateMockExamItem(db,this.#profileId,sessionId,orderIndex,patch)); }
  getPracticeGoal():Promise<import('../domain/practiceGoal').PracticeGoal|null> {return this.#transaction(db=>goals.getPracticeGoal(db,this.#profileId));}
  setPracticeClass(id:PracticeClassId) {return this.#transaction(db=>goals.setPracticeClass(db,this.#profileId,id));}
  getAudioPracticeGoal(id:string):Promise<import('../domain/practiceGoal').PracticeGoal|null> {return this.#transaction(async db=>{await this.audio(db,id);return goals.readGoalSnapshot(db,'audio',id);});}
  getAnswerPracticeGoal(id:string):Promise<import('../domain/practiceGoal').PracticeGoal|null> {return this.#transaction(async db=>{await this.owned(db,'version',id);return goals.readGoalSnapshot(db,'version',id);});}
  getRecentClassPerformance(classId:PracticeClassId,limit=3) {return this.#transaction(db=>goals.getRecentClassPerformance(db,this.#profileId,classId,limit));}
  saveVocabularyRating(key:string, exposureId:string, rating:Parameters<typeof saveVocabularyRating>[4]):ReturnType<typeof saveVocabularyRating> {
    return this.#transaction(db=>saveVocabularyRating(db,this.#profileId,key,exposureId,rating));
  }
  saveTopicPreferences(raw:Parameters<typeof saveTopicPreferences>[2]) {const value=capture(raw);return this.#transaction(db=>saveTopicPreferences(db,this.#profileId,value));}
  saveInitialStoryAndNote(raw:Omit<Parameters<typeof notes.saveInitialStoryAndNote>[1],'userId'|'audioAsset'|'audioAssetId'> & {recording?:VaultRecordingDraft}) {
    const {recording,...input}=raw;
    if('audioAsset' in input || 'audioAssetId' in input)deny();
    const value=capture(input),asset=recording?this.draft(recording):undefined;
    return this.#transaction(async(db,checkDraft)=>{
      if(asset){await checkDraft(this.#draftIdentities.get(asset)!,asset.file_uri);await this.recording(db,asset);}
      return notes.saveInitialStoryAndNote(db,{...value,audioAsset:asset,userId:this.#profileId});
    });
  }
  createAnswerVersion(noteId:string,...args:Parameters<typeof notes.createAnswerVersion> extends [unknown,unknown,...infer P]?P:never) {
    return this.noteRead(noteId,db=>notes.createAnswerVersion(db,noteId,...args));
  }
  switchCurrentAnswerVersion(noteId:string,versionId:string) {return this.noteRead(noteId,async db=>{await this.owned(db,'version',versionId,noteId);return notes.switchCurrentAnswerVersion(db,noteId,versionId);});}
  getOrCreateReadingSession(noteId:string,versionId:string) {return this.noteRead(noteId,async db=>{await this.owned(db,'version',versionId,noteId);return notes.getOrCreateReadingSession(db,noteId,versionId);});}
  getActiveReadingSession(noteId:string,versionId:string) {return this.noteRead(noteId,async db=>{await this.owned(db,'version',versionId,noteId);return notes.getActiveReadingSession(db,noteId,versionId);});}
  getReadingProgress(recordId:string,versionId:string){return this.recordRead(recordId,async(db,record)=>{await this.owned(db,'version',versionId,record.note_id);return answers.getReadingProgress(db,recordId,versionId);});}
  getAnswerTaskContext(recordId:string){return this.recordRead(recordId,db=>answers.getAnswerTaskContext(db,this.#profileId,recordId));}
  getSessionAttempts(id:string) {return this.#transaction(async db=>{await this.owned(db,'session',id);return notes.getSessionAttempts(db,id);});}
  completeReadingRound(raw:Parameters<typeof notes.completeReadingRound>[1]) {
    const value=capture(raw);
    return this.#transaction(async db=>{
      const session=await this.owned(db,'session',value.sessionId);await this.owned(db,'version',value.answerVersionId,session.note_id);
      const retry=await db.getFirstAsync<{id:string;session_id:string;answer_version_id:string}>('SELECT id,session_id,answer_version_id FROM practice_attempts WHERE completion_id=?',[value.completionId]);
      if(retry && (retry.session_id!==value.sessionId || retry.answer_version_id!==value.answerVersionId))deny();
      return notes.completeReadingRound(db,value);
    });
  }
  completeSpeakingAttempt(raw:Omit<Parameters<typeof notes.completeSpeakingAttempt>[1],'audioAsset'> & {recording:VaultRecordingDraft}) {
    const {recording,...input}=raw;if('audioAsset' in input)deny();
    const value={...capture(input),audioAsset:this.draft(recording)};
    return this.noteRead(value.noteId,async(db,checkDraft)=>{await this.owned(db,'version',value.answerVersionId,value.noteId);await checkDraft(this.#draftIdentities.get(value.audioAsset)!,value.audioAsset.file_uri);await this.recording(db,value.audioAsset);return notes.completeSpeakingAttempt(db,value);});
  }
  getAudioAssetById(id:string) {return this.#transaction(db=>this.audio(db,id));}
  // Standalone orphan assets have no durable owner in DB8. Persist them only
  // in an owned story/practice transaction; never expose createAudioAsset.
  saveQuestionLearningRecord(raw:QuestionLearningRecord) {const value=capture(raw);return this.#transaction(async db=>{await this.inputRecord(db,value);return notes.saveQuestionLearningRecord(db,value);});}
  getLatestLearningRecordByNote(id:string) {return this.noteRead(id,db=>notes.getLatestLearningRecordByNote(db,id));}
  getLearningRecordsByNote(id:string) {return this.noteRead(id,db=>notes.getLearningRecordsByNote(db,id));}
  getLearningRecordForNote(noteId:string,id:string) {return this.noteRead(noteId,async db=>{await this.owned(db,'record',id,noteId);return notes.getLearningRecordForNote(db,noteId,id);});}
  getLearningRecordById(id:string) {return this.recordRead(id,async(_db,row)=>row);}
  savePracticeAttemptAnalysis(raw:PracticeAttemptAnalysis) {const value=capture(raw);return this.#transaction(async db=>{const attempt=await this.owned(db,'attempt',value.practice_attempt_id);await this.owned(db,'version',value.answer_version_id,attempt.note_id);return notes.savePracticeAttemptAnalysis(db,value);});}
  getPracticeAttemptAnalysis(id:string,version?:string) {return this.#transaction(async db=>{await this.owned(db,'attempt',id);return notes.getPracticeAttemptAnalysis(db,id,version);});}
  getPracticeAttemptAnalysesForNote(id:string) {return this.noteRead(id,db=>notes.getPracticeAttemptAnalysesForNote(db,id));}
  updatePracticeAttemptAnalysisStatus(id:string,...args:Parameters<typeof notes.updatePracticeAttemptAnalysisStatus> extends [unknown,unknown,...infer P]?P:never) {
    const values=capture(args);return this.#transaction(async db=>{await this.owned(db,'attempt',id);return notes.updatePracticeAttemptAnalysisStatus(db,id,...values);});
  }
  registerAnswerScript(id:string):Promise<void> {return this.recordRead(id,(db,row)=>answers.registerAnswerScript(db,row));}
  getSelectedAnswerScript(id:string) {return this.recordRead(id,db=>answers.getSelectedAnswerScript(db,id));}
  getDefaultPracticeScript(id:string) {return this.recordRead(id,(db,row)=>answers.getDefaultPracticeScript(db,row));}
  selectAnswerScript(id:string,versionId:string):Promise<void> {return this.recordRead(id,async(db,row)=>{await this.owned(db,'version',versionId,row.note_id);return answers.selectAnswerScript(db,id,versionId);});}
  addAnswerScript(id:string,content:string):Promise<AnswerVersion> {return this.recordRead(id,(db,row)=>answers.addAnswerScript(db,row,content));}
  getAnswerAttempts(id:string) {return this.recordRead(id,db=>answers.getAnswerAttempts(db,id));}
  saveAnswerPractice(id:string,versionId:string,draft:VaultRecordingDraft,visible:boolean) {
    const asset=this.draft(draft);
    return this.recordRead(id,async(db,row,checkDraft)=>{await this.owned(db,'version',versionId,row.note_id);await checkDraft(this.#draftIdentities.get(asset)!,asset.file_uri);await this.recording(db,asset);return answers.saveAnswerPractice(db,id,versionId,asset,visible);});
  }
  getFeedbackRevealState(id:string):Promise<reveal.FeedbackRevealState|null> {return this.recordRead(id,db=>reveal.getFeedbackRevealState(db,id));}
  getPendingFeedbackRevealAnswer() {return this.#transaction(db=>reveal.getPendingFeedbackRevealAnswer(db,this.#profileId));}
  getFeedbackRevealAnswerData(id:string):Promise<reveal.FeedbackRevealAnswerData|null> {return this.recordRead(id,db=>reveal.getFeedbackRevealAnswerData(db,this.#profileId,id));}
  startFeedbackReveal(id:string):Promise<reveal.FeedbackRevealState|null> {return this.recordRead(id,db=>reveal.startFeedbackReveal(db,id));}
  saveFeedbackRevealProgress(id:string,index:number):Promise<reveal.FeedbackRevealState|null> {return this.recordRead(id,db=>reveal.saveFeedbackRevealProgress(db,id,index));}
  completeFeedbackReveal(id:string,index:number):Promise<reveal.FeedbackRevealState|null> {return this.recordRead(id,db=>reveal.completeFeedbackReveal(db,id,index));}
  getQualityConsent():Promise<QualityConsentState> {return this.#transaction(async db=>(await db.getFirstAsync<QualityConsentState>('SELECT * FROM quality_improvement_consents WHERE user_id=?',[this.#profileId]))??{user_id:this.#profileId,text_allowed:0,audio_allowed:0,first_prompt_state:'pending',updated_at:''});}
  setQualityConsent(text:boolean,audio:boolean,prompt?:QualityConsentState['first_prompt_state']) {
    if(audio&&!text)throw Error('AUDIO_CONSENT_REQUIRES_TEXT_CONSENT');
    if(prompt!==undefined&&!['pending','allowed','dismissed'].includes(prompt))throw Error('INVALID_QUALITY_PROMPT');
    return this.#transaction(async db=>{
      const current=await db.getFirstAsync<QualityConsentState>('SELECT * FROM quality_improvement_consents WHERE user_id=?',[this.#profileId]);
      await db.runAsync(`INSERT INTO quality_improvement_consents VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET
        text_allowed=excluded.text_allowed,audio_allowed=excluded.audio_allowed,first_prompt_state=excluded.first_prompt_state,updated_at=excluded.updated_at`,
      [this.#profileId,text?1:0,audio?1:0,prompt??(text?'allowed':current?.first_prompt_state??'pending'),new Date().toISOString()]);
    });
  }
  getQualitySignal(id:string) {return this.recordRead(id,db=>db.getFirstAsync<QualitySignalState>('SELECT * FROM quality_signals WHERE submitted_answer_id=?',[id]));}
  saveQualitySignal(id:string,helpful:boolean,reason:QualitySignalReason|null) {
    if(helpful&&reason)throw Error('HELPFUL_SIGNAL_HAS_REASON');
    return this.recordRead(id,async db=>{const now=new Date().toISOString();await db.runAsync(`INSERT INTO quality_signals VALUES(?,?,?,?,?) ON CONFLICT(submitted_answer_id) DO UPDATE SET
      helpful=excluded.helpful,reason_code=excluded.reason_code,updated_at=excluded.updated_at`,[id,helpful?1:0,reason,now,now]);return db.getFirstAsync<QualitySignalState>('SELECT * FROM quality_signals WHERE submitted_answer_id=?',[id]);});
  }
  /** Local queue only. Dispatch needs independently configured authenticated transport. */
  getPendingBetaCompletions() {return this.#transaction(db=>db.getAllAsync<QuestionLearningRecord>(`SELECT r.* FROM question_learning_records r JOIN user_question_notes n ON n.id=r.note_id
    WHERE n.user_id=? AND r.answer_generation_json LIKE '%beta_evaluation%' ORDER BY r.id`,[this.#profileId]));}
  getPracticeReportingData(id:string) {return this.recordRead(id,async(db,record)=>({record,counts:await db.getFirstAsync(`SELECT
    SUM(CASE WHEN s.type='reading' THEN 1 ELSE 0 END) reading_count,SUM(CASE WHEN s.type='speaking' THEN 1 ELSE 0 END) speaking_count,
    COUNT(*) practice_attempt_count,MAX(a.completed_at) latest_practice_at FROM answer_practice_attempts o JOIN practice_attempts a ON a.id=o.attempt_id
    JOIN practice_sessions s ON s.id=a.session_id WHERE o.learning_record_id=?`,[id])}));}
  getPracticeHistory(noteId:string,recordId?:string,legacy=false) {
    return this.noteRead(noteId,async db=>{
      const selectedRecord=recordId?await this.record(db,recordId):null;
      if(selectedRecord&&selectedRecord.note_id!==noteId)throw Error('VAULT_ACCESS_DENIED');
      const attempts=legacy?await db.getAllAsync<import('../domain/types').PracticeAttempt & {type:string}>(`SELECT a.*,s.type FROM practice_attempts a JOIN practice_sessions s ON s.id=a.session_id WHERE s.note_id=? AND NOT EXISTS(SELECT 1 FROM answer_practice_attempts o WHERE o.attempt_id=a.id) ORDER BY a.completed_at DESC`,[noteId]):recordId?await answers.getAnswerAttempts(db,recordId):await notes.getNotePracticeAttempts(db,noteId);
      const initial=await notes.getInitialStoryByNote(db,noteId);
      const assets:AudioAsset[]=[];
      for(const id of new Set([...attempts.map(a=>a.audio_asset_id),initial?.audio_asset_id,selectedRecord?.audio_asset_id].filter((id):id is string=>Boolean(id))))assets.push(await this.audio(db,id));
      return {attempts,assets,initial,scripts:await notes.getAnswerVersionsByNote(db,noteId),selected:await notes.getNoteCurrentAnswer(db,noteId),
        analyses:await notes.getPracticeAttemptAnalysesForNote(db,noteId)};
    });
  }
  getRecallAnalysisContext(id:string):Promise<{attempt:import('../domain/types').PracticeAttempt & {note_id:string;family_id:string;task_type:string};answer:AnswerVersion;audio:AudioAsset;baseline:string|undefined;expressions:string[]}> {
    return this.#transaction(async db=>{
      await this.owned(db,'attempt',id);
      const attempt=await db.getFirstAsync<{audio_asset_id:string}>('SELECT audio_asset_id FROM practice_attempts WHERE id=?',[id]);
      if(!attempt?.audio_asset_id)throw Error('VAULT_ACCESS_DENIED');await this.audio(db,attempt.audio_asset_id);
      return import('../services/recallAnalysisService').then(m=>m.getRecallAnalysisContext(db,id));
    });
  }
  /** Owned local preparation only: no dispatch, no silent opt-in, no recording
   * URI in a quality export. The server adapter must retain 09C payload semantics.
   */
  prepareQualityCase(id:string) {
    return this.recordRead(id,async(db,record)=>{
      if(record.audio_asset_id)await this.audio(db,record.audio_asset_id);
      const consent=await db.getFirstAsync<QualityConsentState>('SELECT * FROM quality_improvement_consents WHERE user_id=?',[this.#profileId]);
      if(!consent?.text_allowed)return null;
      return {record,metadata:await db.getFirstAsync('SELECT * FROM quality_case_metadata WHERE submitted_answer_id=?',[id]),
        textAllowed:true,audioAllowed:Boolean(consent.audio_allowed)};
    });
  }
  acknowledgeBetaCompletion(id:string,raw:{id:string;submission_id:string}) {
    const reference=capture(raw);
    return this.recordRead(id,async(db,record)=>{
      const output=JSON.parse(record.answer_generation_json),expected=output.beta_evaluation;
      if(!expected || expected.id!==reference.id || expected.submission_id!==reference.submission_id)deny();
      await db.runAsync('UPDATE question_learning_records SET answer_generation_json=? WHERE id=?',[JSON.stringify({...output,beta_evaluation:{...expected,acknowledged:true}}),id]);
    });
  }
  getExamTargetDate() {
    return this.#transaction(db => dailyStudy.getExamTargetDate(db, this.#profileId));
  }
  setExamTargetDate(examDate: string | null) {
    return this.#transaction(db => dailyStudy.setExamTargetDate(db, this.#profileId, examDate));
  }
  getDailyStudyActivityTimestamps() {
    return this.#transaction(db => dailyStudy.getDailyStudyActivityTimestamps(db, this.#profileId));
  }
  getDailyStudySummary(now?: Date, tzOffsetMinutes?: number) {
    return this.#transaction(db => dailyStudy.getDailyStudySummary(db, this.#profileId, now, tzOffsetMinutes));
  }
}
