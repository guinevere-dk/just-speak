import type {IDatabase} from '../data/databaseInterface';
import { loadSurvey, writeSurvey } from '../data/opicSurvey';
import { assertSurveyState, SurveyState } from '../domain/opicSurvey';
import { isPracticeGoal, PracticeGoal } from '../domain/practiceGoal';
import { getPracticeGoal, setPracticeClass, saveGoalSnapshot } from '../data/practiceGoals';
type Row=Record<string,string|number|null>;
export const TRANSFER_TABLES=['audio_assets','user_question_notes','initial_stories','answer_versions','note_current_answers','practice_sessions','practice_attempts','question_learning_records','practice_attempt_analyses','submitted_answer_scripts','submitted_answer_selections','answer_practice_sessions','answer_practice_attempts','feedback_reveal_state','quality_signals','topic_preferences'] as const;
type Table=typeof TRANSFER_TABLES[number];
export type LearningTransfer={format:1;schema:8;owner:string;catalog:{question_families:Row[];question_variants:Row[]};rows:Record<Table,Row[]>;survey?:SurveyState;
 practiceGoals?:{version:1;preference:PracticeGoal|null;snapshots:{kind:'audio'|'version';entityId:string;goal:PracticeGoal|null}[]}};
export type TransferAudio={id:string;fileUri:string;size:number};
function fail():never{throw Error('TRANSFER_INVALID');}
const id=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const select=async(db:IDatabase,table:string,column:string,ids:string[])=>ids.length?db.getAllAsync<Row>(`SELECT * FROM ${table} WHERE ${column} IN (${ids.map(()=>'?').join(',')}) ORDER BY 1`,ids):[];
const ids=(rows:Row[],key='id')=>rows.map(r=>String(r[key]));
const scrub=(value:any):any=>Array.isArray(value)?value.map(scrub):value&&typeof value==='object'?Object.fromEntries(Object.entries(value)
  .filter(([key])=>!/(token|credential|private_key|password|beta_evaluation|account_evaluation|receipt|purchase|subscription|entitlement|costTrace|run_owner)/i.test(key))
  .map(([key,v])=>[key,scrub(v)])):value;
function portableRow(source:Row){
  const row={...source};
  for(const key of ['answer_generation_json','practice_analysis_json'])if(typeof row[key]==='string')row[key]=JSON.stringify(scrub(JSON.parse(String(row[key]))));
  if('run_owner' in row){row.run_owner=null;if(row.status==='transcribing'||row.status==='analyzing')row.status=typeof row.recall_transcript_raw==='string'&&row.recall_transcript_raw.trim()?'transcribed':'not_started';}
  return row;
}
export async function captureLearningTransfer(db:IDatabase,profile:string,owner:string){
  if((await db.getFirstAsync<{user_version:number}>('PRAGMA user_version'))?.user_version!==8)fail();
  const rows={} as LearningTransfer['rows'];
  rows.user_question_notes=await select(db,'user_question_notes','user_id',[profile]);const notes=ids(rows.user_question_notes);
  for(const table of ['initial_stories','answer_versions','note_current_answers','practice_sessions','question_learning_records'] as const)rows[table]=await select(db,table,'note_id',notes);
  rows.practice_attempts=await select(db,'practice_attempts','session_id',ids(rows.practice_sessions));
  rows.practice_attempt_analyses=await select(db,'practice_attempt_analyses','practice_attempt_id',ids(rows.practice_attempts));
  for(const table of ['submitted_answer_scripts','submitted_answer_selections','answer_practice_sessions','answer_practice_attempts'] as const)rows[table]=await select(db,table,'learning_record_id',ids(rows.question_learning_records));
  for(const table of ['feedback_reveal_state','quality_signals'] as const)rows[table]=await select(db,table,'submitted_answer_id',ids(rows.question_learning_records));
  rows.topic_preferences=await select(db,'topic_preferences','user_id',[profile]);
  const audioIds=[...new Set([...rows.initial_stories,...rows.practice_attempts,...rows.question_learning_records].map(r=>r.audio_asset_id).filter((v):v is string=>typeof v==='string'))];
  rows.audio_assets=await select(db,'audio_assets','id',audioIds);if(rows.audio_assets.length!==audioIds.length)fail();
  const audio=rows.audio_assets.map(r=>({id:String(r.id),fileUri:String(r.file_uri),size:Number(r.file_size_bytes)}));
  const variants=await select(db,'question_variants','id',[...new Set([...rows.initial_stories,...rows.practice_attempts,...rows.question_learning_records].map(r=>String(r.question_variant_id)))]);
  const families=await select(db,'question_families','id',[...new Set([...rows.user_question_notes.map(r=>String(r.family_id)),...variants.map(r=>String(r.family_id))])]);
  for(const r of [...rows.user_question_notes,...rows.topic_preferences])r.user_id='OWNER';
  for(const r of rows.audio_assets){r.file_uri='AUDIO:'+r.id;r.relative_path='AUDIO:'+r.id;}
  rows.question_learning_records=rows.question_learning_records.map(portableRow);
  rows.practice_attempt_analyses=rows.practice_attempt_analyses.map(portableRow);
  const data:LearningTransfer={format:1,schema:8,owner,catalog:{question_families:families,question_variants:variants},rows};
  if(await db.getFirstAsync("SELECT name FROM sqlite_master WHERE type='table' AND name='practice_goal_snapshots'")){
    const ownedAudio=new Set(ids(rows.audio_assets)),ownedVersions=new Set(ids(rows.answer_versions));
    const stored=await db.getAllAsync<{kind:'audio'|'version';entity_id:string;goal_json:string}>('SELECT * FROM practice_goal_snapshots ORDER BY kind,entity_id');
    const snapshots=stored.filter(row=>(row.kind==='audio'?ownedAudio:ownedVersions).has(row.entity_id)).map(row=>({kind:row.kind,entityId:row.entity_id,goal:JSON.parse(row.goal_json) as PracticeGoal|null}));
    const preference=await getPracticeGoal(db,profile);
    if(preference||snapshots.length)data.practiceGoals={version:1,preference,snapshots};
  }
  const survey=await loadSurvey(db,profile);
  if(survey.revision>0)data.survey={...survey,prompt:'dismissed',promptRecordId:null};
  validateTransferShape(data);return {data,audio};
}
export function validateTransferShape(raw:unknown):asserts raw is LearningTransfer{
  const value=raw as LearningTransfer;
  if(!value||JSON.stringify(Object.keys(value).sort())!==JSON.stringify(['catalog','format','owner','rows','schema',...(Object.hasOwn(value,'survey')?['survey']:[]),...(Object.hasOwn(value,'practiceGoals')?['practiceGoals']:[])].sort())||value.format!==1||value.schema!==8||typeof value.owner!=='string'||value.owner==='guest'||value.owner.length>1024||!value.rows||!value.catalog)fail();
  if(Object.hasOwn(value,'survey')){assertSurveyState(value.survey);if(value.survey!.prompt!=='dismissed'||value.survey!.promptRecordId!==null)fail();}
  if(JSON.stringify(Object.keys(value.rows).sort())!==JSON.stringify([...TRANSFER_TABLES].sort())||JSON.stringify(Object.keys(value.catalog).sort())!==JSON.stringify(['question_families','question_variants']))fail();
  let count=0;
  for(const list of [...Object.values(value.rows),...Object.values(value.catalog)]){
    if(!Array.isArray(list)||list.length>20000)fail();count+=list.length;
    for(const row of list){if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length>40)fail();
      for(const [key,v] of Object.entries(row))if(!/^[a-z][a-z0-9_]*$/.test(key)||(v!==null&&typeof v!=='string'&&typeof v!=='number')||typeof v==='number'&&!Number.isFinite(v))fail();
    }
  }
  if(count>50000||JSON.stringify(value).length>4*1024*1024)fail();
  for(const row of [...value.rows.user_question_notes,...value.rows.topic_preferences])if(row.user_id!=='OWNER')fail();
  for(const row of value.rows.audio_assets)if(!id(row.id)||row.file_uri!=='AUDIO:'+row.id||row.relative_path!=='AUDIO:'+row.id||!Number.isSafeInteger(row.file_size_bytes)||Number(row.file_size_bytes)<=0)fail();
  const familyIds=new Set(value.catalog.question_families.map(r=>r.id)),variantIds=new Set(value.catalog.question_variants.map(r=>r.id));
  if(familyIds.size!==value.catalog.question_families.length||variantIds.size!==value.catalog.question_variants.length)fail();
  for(const row of [...value.rows.user_question_notes,...value.catalog.question_variants])if(!familyIds.has(row.family_id))fail();
  for(const row of [...value.rows.initial_stories,...value.rows.practice_attempts,...value.rows.question_learning_records])if(!variantIds.has(row.question_variant_id))fail();
  if(Object.hasOwn(value,'practiceGoals')){
    const goals=value.practiceGoals;
    if(!goals||Object.keys(goals).sort().join('|')!=='preference|snapshots|version'||goals.version!==1||goals.preference!==null&&!isPracticeGoal(goals.preference)||!Array.isArray(goals.snapshots)||goals.snapshots.length>20000)fail();
    const audioIds=new Set(ids(value.rows.audio_assets)),versionIds=new Set(ids(value.rows.answer_versions)),seen=new Set<string>();
    for(const snapshot of goals.snapshots){
      if(!snapshot||Object.keys(snapshot).sort().join('|')!=='entityId|goal|kind'||!['audio','version'].includes(snapshot.kind)||!id(snapshot.entityId)||snapshot.goal!==null&&!isPracticeGoal(snapshot.goal)||!(snapshot.kind==='audio'?audioIds:versionIds).has(snapshot.entityId))fail();
      const key=snapshot.kind+':'+snapshot.entityId;if(seen.has(key))fail();seen.add(key);
    }
  }
}
export function canonicalTransferJson(value:unknown):string{
 const canonical=(v:any):any=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 return JSON.stringify(canonical(value));
}
export function sameLearningTransfer(left:LearningTransfer,right:LearningTransfer){return canonicalTransferJson(left)===canonicalTransferJson(right);}
const REFERENCES:Record<string,Table>={note_id:'user_question_notes',audio_asset_id:'audio_assets',answer_version_id:'answer_versions',session_id:'practice_sessions',practice_session_id:'practice_sessions',practice_attempt_id:'practice_attempts',attempt_id:'practice_attempts',learning_record_id:'question_learning_records',submitted_answer_id:'question_learning_records'};
const RECEIPT_SQL='CREATE TABLE local_transfer_receipts (digest TEXT PRIMARY KEY NOT NULL, profile_id TEXT NOT NULL REFERENCES local_profiles(id), counts_json TEXT NOT NULL, completed_at TEXT NOT NULL)';
/** Called only inside the existing binding + learning exclusive transaction.
 * A fresh owner profile is required. Existing records/answers are never merged.
 * The receipt and every learning row commit together; filesystem staging is
 * resumable and remains invisible to learning screens until that commit. */
export async function restoreLearningTransfer(db:IDatabase,profile:string,raw:unknown,digest:string,audio:TransferAudio[],newId:()=>string,expectedOwner:string){
  validateTransferShape(raw);const data=raw;if(!/^[a-f0-9]{64}$/.test(digest)||!id(profile))fail();
  if(data.owner!==expectedOwner||expectedOwner==='guest')throw Error('TRANSFER_OWNER_MISMATCH');
  if((await db.getFirstAsync<{user_version:number}>('PRAGMA user_version'))?.user_version!==8)fail();
  const existing=await db.getFirstAsync<{sql:string}>("SELECT sql FROM sqlite_master WHERE name='local_transfer_receipts'");
  if(existing&&existing.sql.replace(/\s+/g,' ').trim()!==RECEIPT_SQL)fail();
  if(!existing)await db.execAsync(RECEIPT_SQL);
  const receipt=await db.getFirstAsync<{profile_id:string;counts_json:string}>('SELECT profile_id,counts_json FROM local_transfer_receipts WHERE digest=?',[digest]);
  if(receipt){if(receipt.profile_id!==profile)throw Error('TRANSFER_OWNER_MISMATCH');return {repeated:true,counts:JSON.parse(receipt.counts_json)};}
  if((await db.getFirstAsync<{n:number}>('SELECT COUNT(*) n FROM user_question_notes WHERE user_id=?',[profile]))!.n!==0)throw Error('TRANSFER_TARGET_NOT_EMPTY');
  for(const table of ['question_families','question_variants'] as const)for(const row of data.catalog[table]){
    if(!id(row.id))fail();const target=await db.getFirstAsync<Row>(`SELECT * FROM ${table} WHERE id=?`,[row.id]);
    if(!target||Object.keys(target).length!==Object.keys(row).length||Object.keys(target).some(k=>target[k]!==row[k]))throw Error('TRANSFER_CATALOG_MISMATCH');
  }
  const mappings=new Map<Table,Map<string,string>>();const generated=new Set<string>();
  const claim=(value:string)=>{if(!id(value)||generated.has(value))fail();generated.add(value);return value;};
  const fresh=()=>claim('tr_'+newId());
  for(const table of TRANSFER_TABLES){
    const map=new Map<string,string>();
    for(const row of data.rows[table])if('id' in row){
      if(!id(row.id)||map.has(row.id))fail();
      // Preserve the original recording/answer identity relationship ONLY for
      // canonical, untouched local-only answers. Both identities are still new.
      // Opaque legacy IDs and completed feedback are never rebound or adopted.
      const localOnly=table==='question_learning_records'&&typeof row.audio_asset_id==='string'
        &&row.id==='local_learning_'+row.audio_asset_id&&row.answer_version_id===null
        &&row.practice_session_id===null&&row.practice_attempt_id===null&&row.transcript_raw===''
        &&row.answer_generation_json==='null'&&row.practice_analysis_json==='null';
      if(localOnly){
        const audioId=mappings.get('audio_assets')!.get(String(row.audio_asset_id));if(!audioId)fail();
        map.set(row.id,claim('local_learning_'+audioId));
      }else map.set(row.id,fresh());
    }
    mappings.set(table,map);
  }
  const assets=new Map(audio.map(a=>[a.id,a]));if(assets.size!==audio.length||assets.size!==data.rows.audio_assets.length)fail();
  const counts:Record<string,number>={};
  for(const table of TRANSFER_TABLES){
    const columns=await db.getAllAsync<{name:string;type:string;notnull:number}>(`PRAGMA table_info(${table})`);counts[table]=data.rows[table].length;
    for(const source of data.rows[table]){
      if(columns.length!==Object.keys(source).length||columns.some(c=>!(c.name in source)||source[c.name]===null&&c.notnull||source[c.name]!==null&&typeof source[c.name]!== (c.type==='INTEGER'?'number':'string')))fail();
      const row=portableRow(source);if('id' in row)row.id=mappings.get(table)!.get(String(row.id))!;
      for(const [key,kind] of Object.entries(REFERENCES))if(key in row&&row[key]!==null){const mapped=mappings.get(kind)!.get(String(row[key]));if(!mapped)fail();row[key]=mapped;}
      if('user_id' in row)row.user_id=profile;
      for(const key of ['completion_id','idempotency_key'])if(key in row)row[key]=fresh();
      if(table==='audio_assets'){
        const file=assets.get(String(source.id));if(!file||!file.fileUri.startsWith('file:///')||file.size!==source.file_size_bytes)fail();
        row.file_uri=file.fileUri;row.relative_path=file.fileUri.split('/').pop()!;
      }
      if(table==='topic_preferences'){
        const old=await db.getFirstAsync('SELECT user_id FROM topic_preferences WHERE user_id=?',[profile]);
        if(old)throw Error('TRANSFER_TARGET_PREFERENCES_EXIST');
      }
      await db.runAsync(`INSERT INTO ${table}(${columns.map(c=>c.name).join(',')}) VALUES(${columns.map(()=>'?').join(',')})`,columns.map(c=>row[c.name]));
    }
  }
  if(data.practiceGoals){
    if(data.practiceGoals.preference){if(await getPracticeGoal(db,profile))throw Error('TRANSFER_TARGET_PREFERENCES_EXIST');await setPracticeClass(db,profile,data.practiceGoals.preference.classId);}
    for(const snapshot of data.practiceGoals.snapshots){const mapped=mappings.get(snapshot.kind==='audio'?'audio_assets':'answer_versions')!.get(snapshot.entityId);if(!mapped)fail();await saveGoalSnapshot(db,snapshot.kind,mapped,snapshot.goal);}
  }
  if(data.survey){
    if((await loadSurvey(db,profile)).revision>0)throw Error('TRANSFER_TARGET_SURVEY_EXISTS');
    await writeSurvey(db,profile,data.survey);
  }
  if((await db.getFirstAsync<{integrity_check:string}>('PRAGMA integrity_check'))?.integrity_check!=='ok'||(await db.getAllAsync('PRAGMA foreign_key_check')).length)fail();
  await db.runAsync('INSERT INTO local_transfer_receipts VALUES(?,?,?,?)',[digest,profile,JSON.stringify(counts),new Date().toISOString()]);
  return {repeated:false,counts};
}
