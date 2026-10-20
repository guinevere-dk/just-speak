import React,{useState} from 'react';
import {Text,View} from 'react-native';
import {AiResultSafety} from '../features/notes/AiResultSafety';
import type {AnswerGenerationOutput} from '../ai/contracts';
import type {AiReporter} from '../config/aiSafety';
import {ActionButton,ui} from '../ui/primitives';
import {space} from '../ui/theme';
const example:AnswerGenerationOutput={schema_version:'1.0',status:'ready',answer:'개발용 신고 화면 예시입니다. 실제 생성 결과가 아닙니다.'};
// Presentation only: this reporter cannot send, authenticate or create receipts.
const inertReporter:AiReporter={aiReportsAvailable:()=>true,submitAiReport:async()=>{throw Error('DEV_REPORT_TRANSMISSION_DISABLED');}};
export function ReportSafetyPreview(){
 const [available,setAvailable]=useState(false);
 return <View style={{gap:space.sm}}>
  <Text style={ui.muted}>신고 UI 합성 미리보기 · 실제 전송·접수 없음</Text>
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:space.sm}}>
   <ActionButton label="신고 미연결 상태" variant="quiet" onPress={()=>setAvailable(false)}/>
   <ActionButton label="신고 전송 화면 미리보기" variant="quiet" onPress={()=>setAvailable(true)}/>
  </View>
  <AiResultSafety contextKey="dev-report-presentation" answer={example} reporter={available?inertReporter:undefined}/>
 </View>;
}
