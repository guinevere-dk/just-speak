import React,{useEffect,useRef,useState} from 'react';
import {Linking,Text,View} from 'react-native';
import type {AiReporter} from '../../config/aiSafety';
import {getAppBuildInfo} from '../../config/appVersion';
import {VERORY_SUPPORT_CONTACT} from '../../config/support';
import {AiReportDraft} from '../../services/aiReportDraft';
import {ActionButton,ui} from '../../ui/primitives';
import {space} from '../../ui/theme';

export type FailureScreen='recording-feedback'|'saved-feedback'|'result-display'|'submission-recovery';
export function bugReportBody(screen:FailureScreen,code:string){
 const build=getAppBuildInfo();
 const safeCode=/^[A-Z_]{3,64}$/.test(code)?code:'FEEDBACK_UNAVAILABLE';
 return `매일 오픽 버그 신고\n앱: ${build.version} (${build.buildNumber})\n화면: ${screen}\n오류: ${safeCode}\n녹음·문장·계정정보는 첨부하지 않았습니다.`;
}
/** User-initiated, metadata-only support report. No automatic send or fabricated receipt. */
export function FeedbackBugReport({reporter,screen,code,contextKey}:{reporter?:AiReporter;screen:FailureScreen;code:string;contextKey:string}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(''),[received,setReceived]=useState(false);
 const lock=useRef(false),epoch=useRef(0),draft=useRef(new AiReportDraft());
 useEffect(()=>{epoch.current++;draft.current=new AiReportDraft();lock.current=false;setBusy(false);setMessage('');setReceived(false);return()=>{epoch.current++;};},[contextKey,reporter,code]);
 const available=!!reporter&&(reporter.aiReportsAvailable?.()??true);
 const send=async()=>{
  if(lock.current||received)return;lock.current=true;setBusy(true);const ticket=epoch.current;
  try{
   const body=bugReportBody(screen,code);
   if(available&&reporter){
    await draft.current.send(reporter,{kind:'feedback',reason:'other',excerpt:body});
    if(ticket===epoch.current){setReceived(true);setMessage('버그 신고를 접수했어요.');}
   }else{
    await Linking.openURL(`mailto:${VERORY_SUPPORT_CONTACT}?subject=${encodeURIComponent('매일 오픽 버그 신고')}&body=${encodeURIComponent(body)}`);
    if(ticket===epoch.current)setMessage('메일 앱에서 내용을 확인한 뒤 직접 전송해 주세요.');
   }
  }catch{if(ticket===epoch.current)setMessage(available?'신고 접수를 확인하지 못했어요. 같은 신고를 다시 보낼 수 있어요.':`메일 앱을 열지 못했어요. ${VERORY_SUPPORT_CONTACT}로 문의해 주세요.`);}
  finally{if(ticket===epoch.current){lock.current=false;setBusy(false);}}
 };
 return <View style={{gap:space.xs}} testID="feedback-bug-report">
  {!received?<Text style={[ui.muted,{textAlign:'center'}]}>문제가 계속되면 버그 신고로 알려주세요. 확인 후 조치하겠습니다.</Text>:null}
  <ActionButton testID="feedback-bug-report-send" label={received?'신고 접수됨':available?'버그 신고':'버그 신고 · 메일 열기'} variant="quiet" icon="flag" busy={busy} disabled={received} onPress={()=>void send()}/>
  {!received?<Text style={[ui.muted,{fontSize:12,lineHeight:18,textAlign:'center'}]}>앱 버전·오류 종류만 보내요. 녹음·문장은 포함하지 않아요.</Text>:null}
  {message?<Text testID="feedback-bug-report-status" accessibilityLiveRegion="polite" style={ui.muted}>{message}</Text>:null}
 </View>;
}
