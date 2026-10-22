import type {IDatabase} from './databaseInterface';
import type {AudioAsset,QuestionLearningRecord,UserQuestionNote} from '../domain/types';
import {assertStoredVariantFamily} from './questionProvenance';
import {createAudioAsset,saveQuestionLearningRecord} from './repository';
import { saveGoalSnapshot } from './practiceGoals';

export type LocalSpokenQuestion={familyId:string;variantId:string;promptSnapshot:string;variantVersion:number;practiceGoal?:import('../domain/practiceGoal').PracticeGoal|null};
/** Called only inside a captured vault transaction after native draft verification.
 * Audio-only answers never fabricate a transcript/script/analysis or count a practice. */
export async function persistLocalSpokenAnswer(db:IDatabase,userId:string,input:LocalSpokenQuestion,asset:AudioAsset){
 const variant=await assertStoredVariantFamily(db,input.familyId,input.variantId);
 if(variant.prompt_en!==input.promptSnapshot||variant.variant_version!==input.variantVersion)throw Error('LOCAL_QUESTION_CHANGED');
 const id='local_learning_'+asset.id;
 const existing=await db.getFirstAsync<QuestionLearningRecord>('SELECT * FROM question_learning_records WHERE id=?',[id]);
 if(existing){
  const note=await db.getFirstAsync<UserQuestionNote>('SELECT * FROM user_question_notes WHERE id=? AND user_id=? AND family_id=?',[existing.note_id,userId,input.familyId]);
  if(!note||existing.audio_asset_id!==asset.id||existing.question_variant_id!==input.variantId||existing.answer_version_id||existing.practice_attempt_id||existing.practice_session_id||existing.transcript_raw||existing.answer_generation_json!=='null'||existing.practice_analysis_json!=='null')throw Error('VAULT_ACCESS_DENIED');
  return {note,learningRecord:existing};
 }
 const now=new Date().toISOString();
 let note=await db.getFirstAsync<UserQuestionNote>('SELECT * FROM user_question_notes WHERE user_id=? AND family_id=?',[userId,input.familyId]);
 if(!note){note={id:'local_note_'+asset.id,user_id:userId,family_id:input.familyId,created_at:now,updated_at:now};await db.runAsync('INSERT INTO user_question_notes (id,user_id,family_id,created_at,updated_at) VALUES (?,?,?,?,?)',[note.id,userId,input.familyId,now,now]);}
 await createAudioAsset(db,asset);
 await saveGoalSnapshot(db,'audio',asset.id,input.practiceGoal??null);
 const initial=await db.getFirstAsync('SELECT id FROM initial_stories WHERE note_id=?',[note.id]);
 if(!initial)await db.runAsync(`INSERT INTO initial_stories (id,note_id,question_variant_id,prompt_snapshot,variant_version,input_type,story_text,audio_asset_id,created_at) VALUES (?,?,?,?,?,'audio',NULL,?,?)`,['local_story_'+asset.id,note.id,input.variantId,input.promptSnapshot,input.variantVersion,asset.id,now]);
 const learningRecord:QuestionLearningRecord={id,note_id:note.id,question_variant_id:input.variantId,audio_asset_id:asset.id,answer_version_id:null,practice_session_id:null,practice_attempt_id:null,transcript_raw:'',answer_generation_json:'null',practice_analysis_json:'null',created_at:now,completed_at:now};
 await saveQuestionLearningRecord(db,learningRecord);
 await db.runAsync('UPDATE user_question_notes SET updated_at=? WHERE id=?',[now,note.id]);
 return {note:{...note,updated_at:now},learningRecord};
}
