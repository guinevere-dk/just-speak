import React,{useState} from 'react';
import {Text,View} from 'react-native';
import type {IDatabase} from '../data/databaseInterface';
import {SpeakingFeedbackRevealModal} from '../features/story/SpeakingFeedbackRevealModal';
import {ActionButton,ui} from '../ui/primitives';
import {space} from '../ui/theme';
import type {AiReporter} from '../config/aiSafety';

const recordId='dev-presentation-feedback',noteId='dev-presentation-note';
const answer={schema_version:'1.1',status:'ready',answer:'This movie made me think about my family.',feedback_cards:[
 {type:'corrections',title_ko:'더 자연스러운 표현',corrections:[{original:'I remember shocking time',improved:'I remember being shocked',reason_ko:'영화를 보고 내가 놀랐다는 뜻으로 말하면 자연스러워요.'}]},
 {type:'next_practice',title_ko:'다음 연습',message_ko:'기억에 남은 장면을 한 문장 덧붙여 보세요.'},
]};
/** Explicit, in-memory presentation fixture. Never opens a real DB or provider. */
function previewDatabase(fail:boolean):IDatabase{
 const state={submitted_answer_id:recordId,progress_index:0,feedback_reveal_started_at:null as string|null,feedback_reveal_completed_at:null as string|null,created_at:'dev',updated_at:'dev'};
 const db:IDatabase={
  execAsync:async()=>{throw Error('DEV_SQL_FORBIDDEN');},getAllAsync:async()=>[],
  getFirstAsync:async<T,>(sql:string)=>{
   if(fail)throw Error('DEV_EXPECTED_READ_FAILURE');
   if(sql.includes('FROM feedback_reveal_state'))return {...state} as T;
   if(sql.includes('FROM question_learning_records'))return {id:recordId,note_id:noteId,transcript_raw:'[DEV SAMPLE] I remember shocking time when I watched Inside Out. The movie made me think about my family. I talked about my favorite scene with a friend.',answer_generation_json:JSON.stringify(answer)} as T;
   throw Error('DEV_SQL_FORBIDDEN');
  },
  runAsync:async(sql,params=[])=>{
   if(!sql.startsWith('UPDATE feedback_reveal_state'))throw Error('DEV_SQL_FORBIDDEN');
   if(sql.includes('feedback_reveal_started_at=COALESCE'))state.feedback_reveal_started_at='dev-start';
   if(sql.includes('SET progress_index='))state.progress_index=Number(params[0]);
   if(sql.includes('feedback_reveal_completed_at=COALESCE'))state.feedback_reveal_completed_at='dev-complete';
   return {changes:1,lastInsertRowId:0};
  },
  withExclusiveTransactionAsync:async work=>work(db),
 };return db;
}
const inertReporter:AiReporter={aiReportsAvailable:()=>true,submitAiReport:async()=>{throw Error('DEV_REPORT_TRANSMISSION_DISABLED');}};
export function FeedbackFlowPreview(){
 const [db,setDb]=useState<IDatabase|null>(null);
 return <View style={{gap:space.sm}}>
  <Text style={ui.muted}>DEV 합성 피드백 · 실제 생성·전송·DB 저장 없음</Text>
  <ActionButton label="말풍선 피드백 미리보기" variant="secondary" onPress={()=>setDb(previewDatabase(false))}/>
  <ActionButton label="피드백 오류 미리보기" variant="quiet" onPress={()=>setDb(previewDatabase(true))}/>
  {db?<SpeakingFeedbackRevealModal db={db} reporter={inertReporter} userId="dev-presentation-owner" pending={{recordId,noteId}} onCompleted={()=>setDb(null)} onDefer={()=>setDb(null)}/>:null}
 </View>;
}
