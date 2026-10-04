import { IDatabase } from './databaseInterface';
import * as notes from './repository';
import * as answers from './answerLearning';
import * as reveal from '../services/feedbackRevealService';
import { getSubmittedQuestions } from './questionDiscovery';
import { loadTopicPreferences, saveTopicPreferences } from './topicPreferences';
import { AudioAsset, PracticeAttemptAnalysis, QuestionLearningRecord } from '../domain/types';
import { QualityConsentState, QualitySignalReason, QualitySignalState } from '../config/qualitySignal';
import { LocalAudioIdentity, VaultAccessError, VaultRecordingDraft, VaultRecordingReservation } from '../accounts/contracts';

type CheckDraft=(identity:string,uri:string,requireReservation?:boolean)=>Promise<void>;
type Transactions = <T>(action: (db: IDatabase,checkDraft:CheckDraft) => Promise<T>) => Promise<T>;
const capture = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const deny = (): never => { throw new VaultAccessError('VAULT_ACCESS_DENIED'); };

/** Complete OFFLINE storage boundary. No raw DB, arbitrary SQL, provider, file
 * deletion or UI entrypoint is exposed. Legacy single-profile APIs stay unwired
 * from account scopes until integration is separately authorized.
 */
export class ScopedLearningRepository {
  #transaction: Transactions;
  #fileChecks=new WeakMap<IDatabase,CheckDraft>();
  #profileId: string;
  #audioIdentity: LocalAudioIdentity;
  #drafts=new WeakMap<VaultRecordingDraft,AudioAsset>();
  #draftIdentities=new WeakMap<AudioAsset,string>();
  #reservations=new WeakMap<VaultRecordingReservation,string>();
  #reserveDraft:(identity:string,uri:string,allowAbsent:boolean)=>Promise<void>;
  constructor(transaction: Transactions, profileId: string, audioIdentity:LocalAudioIdentity, reserveDraft:(identity:string,uri:string,allowAbsent:boolean)=>Promise<void>) {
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
  getLocalProfile() { return this.#transaction(db=>db.getFirstAsync('SELECT * FROM local_profiles WHERE id=?',[this.#profileId])); }
  getQuestionFamilies() { return this.#transaction(notes.getQuestionFamilies); }
  getQuestionVariantsByFamily(id:string) { return this.#transaction(db=>notes.getQuestionVariantsByFamily(db,id)); }
  getUserNoteByFamily(id:string) { return this.#transaction(db=>notes.getUserNoteByFamily(db,this.#profileId,id)); }
  getNoteCurrentAnswer(id:string) { return this.noteRead(id,db=>notes.getNoteCurrentAnswer(db,id)); }
  getAnswerVersionsByNote(id:string) { return this.noteRead(id,db=>notes.getAnswerVersionsByNote(db,id)); }
  getInitialStoryByNote(id:string) { return this.noteRead(id,async db=>{const row=await notes.getInitialStoryByNote(db,id);if(row?.audio_asset_id)await this.audio(db,row.audio_asset_id);return row;}); }
  getPracticeSummaryByNote(id:string) { return this.noteRead(id,db=>notes.getPracticeSummaryByNote(db,id)); }
  getNotePracticeAttempts(id:string) { return this.noteRead(id,db=>notes.getNotePracticeAttempts(db,id)); }
  getAllUserNotesWithSummary() { return this.#transaction(db=>notes.getAllUserNotesWithSummary(db,this.#profileId)); }
  getAnswerItems() { return this.#transaction(db=>answers.getAnswerItems(db,this.#profileId)); }
  getSubmittedQuestions() { return this.#transaction(db=>getSubmittedQuestions(db,this.#profileId)); }
  loadTopicPreferences() { return this.#transaction(db=>loadTopicPreferences(db,this.#profileId)); }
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
  registerAnswerScript(id:string) {return this.recordRead(id,(db,row)=>answers.registerAnswerScript(db,row));}
  getSelectedAnswerScript(id:string) {return this.recordRead(id,db=>answers.getSelectedAnswerScript(db,id));}
  getDefaultPracticeScript(id:string) {return this.recordRead(id,(db,row)=>answers.getDefaultPracticeScript(db,row));}
  selectAnswerScript(id:string,versionId:string) {return this.recordRead(id,async(db,row)=>{await this.owned(db,'version',versionId,row.note_id);return answers.selectAnswerScript(db,id,versionId);});}
  addAnswerScript(id:string,content:string) {return this.recordRead(id,(db,row)=>answers.addAnswerScript(db,row,content));}
  getAnswerAttempts(id:string) {return this.recordRead(id,db=>answers.getAnswerAttempts(db,id));}
  saveAnswerPractice(id:string,versionId:string,draft:VaultRecordingDraft,visible:boolean) {
    const asset=this.draft(draft);
    return this.recordRead(id,async(db,row,checkDraft)=>{await this.owned(db,'version',versionId,row.note_id);await checkDraft(this.#draftIdentities.get(asset)!,asset.file_uri);await this.recording(db,asset);return answers.saveAnswerPractice(db,id,versionId,asset,visible);});
  }
  getFeedbackRevealState(id:string) {return this.recordRead(id,db=>reveal.getFeedbackRevealState(db,id));}
  getPendingFeedbackRevealAnswer() {return this.#transaction(db=>reveal.getPendingFeedbackRevealAnswer(db,this.#profileId));}
  getFeedbackRevealAnswerData(id:string) {return this.recordRead(id,db=>reveal.getFeedbackRevealAnswerData(db,this.#profileId,id));}
  startFeedbackReveal(id:string) {return this.recordRead(id,db=>reveal.startFeedbackReveal(db,id));}
  saveFeedbackRevealProgress(id:string,index:number) {return this.recordRead(id,db=>reveal.saveFeedbackRevealProgress(db,id,index));}
  completeFeedbackReveal(id:string,index:number) {return this.recordRead(id,db=>reveal.completeFeedbackReveal(db,id,index));}
  getQualityConsent() {return this.#transaction(async db=>(await db.getFirstAsync<QualityConsentState>('SELECT * FROM quality_improvement_consents WHERE user_id=?',[this.#profileId]))??{user_id:this.#profileId,text_allowed:0,audio_allowed:0,first_prompt_state:'pending',updated_at:''});}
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
  getPracticeHistory(noteId:string,recordId?:string) {
    return this.noteRead(noteId,async db=>{
      if(recordId)await this.owned(db,'record',recordId,noteId);
      const attempts=recordId?await answers.getAnswerAttempts(db,recordId):await notes.getNotePracticeAttempts(db,noteId);
      const initial=await notes.getInitialStoryByNote(db,noteId);
      const assets:AudioAsset[]=[];
      for(const id of new Set([...attempts.map(a=>a.audio_asset_id),initial?.audio_asset_id].filter((id):id is string=>Boolean(id))))assets.push(await this.audio(db,id));
      return {attempts,assets,initial,scripts:await notes.getAnswerVersionsByNote(db,noteId),selected:await notes.getNoteCurrentAnswer(db,noteId),
        analyses:await notes.getPracticeAttemptAnalysesForNote(db,noteId)};
    });
  }
  getRecallAnalysisContext(id:string) {
    return this.#transaction(async db=>{
      const owned=await this.owned(db,'attempt',id);
      const attempt=await db.getFirstAsync<{answer_version_id:string;audio_asset_id:string}>('SELECT answer_version_id,audio_asset_id FROM practice_attempts WHERE id=?',[id]);
      await this.owned(db,'version',attempt!.answer_version_id,owned.note_id);
      return {attempt,answer:await db.getFirstAsync('SELECT * FROM answer_versions WHERE id=?',[attempt!.answer_version_id]),
        audio:await this.audio(db,attempt!.audio_asset_id),records:await notes.getLearningRecordsByNote(db,owned.note_id)};
    });
  }
  /** Owned local preparation only: no dispatch, no silent opt-in, no recording
   * URI in a quality export. The server adapter must retain 09C payload semantics.
   */
  prepareQualityCase(id:string) {
    return this.recordRead(id,async(db,record)=>{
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
}
