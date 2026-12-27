import React,{useEffect,useRef,useState} from 'react';
import {Modal,ScrollView,Text,TouchableOpacity,View} from 'react-native';
import type {AnswerGenerationOutput,PracticeAnalysisOutput} from '../../ai/contracts';
import {AI_REPORT_COPY,AI_REPORT_REASONS,AiReporter,AiReportReason} from '../../config/aiSafety';
import {AiReportDraft} from '../../services/aiReportDraft';
import {ActionButton,Icon,ModalSafeAreaProvider,SafeWindow,ui} from '../../ui/primitives';
import {colors,radius,space} from '../../ui/theme';
export function answerOriginLabel(source:string,provider?:string){if(source==='user_written')return '내가 쓴 대본';if(source==='development_fixture'||/mock|fixture|fake/i.test(provider??''))return '예시 대본';return source==='ai_generated'?'AI가 만든 추천 답변':'기준 대본';}
export function aiResultExcerpt(answer:AnswerGenerationOutput|null,analysis:PracticeAnalysisOutput|null){
 try{const text=answer?[answer.answer,...(answer.feedback_cards??[]).map(c=>c.type==='corrections'?c.corrections.map(v=>v.improved+' '+v.reason_ko).join('\n'):c.message_ko),...(answer.coach_notes??[]).map(c=>c.message_ko)].filter(Boolean).join('\n'):'';
 const feedback=analysis?[analysis.attempt_summary,analysis.next_focus_point,...(analysis.evidence_backed_corrections??[]).map(c=>c.suggested_correction+' '+c.reason_ko)].filter(Boolean).join('\n'):'';
 return Array.from([text,feedback].filter(Boolean).join('\n')).slice(0,2000).join('');}catch{return '';}
}
export function AiResultSafety({answer=null,analysis=null,reporter,active=true,contextKey,compact=false}:{answer?:AnswerGenerationOutput|null;analysis?:PracticeAnalysisOutput|null;reporter?:AiReporter;active?:boolean;contextKey:string;compact?:boolean}){
 const [open,setOpen]=useState(false),[reason,setReason]=useState<AiReportReason|null>(null),[include,setInclude]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const epoch=useRef(0),draft=useRef(new AiReportDraft()),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;epoch.current++;draft.current=new AiReportDraft();setOpen(false);setReason(null);setInclude(false);setBusy(false);setMessage('');return()=>{mounted.current=false;epoch.current++;};},[contextKey,reporter,active]);
 if((answer?.status!=='ready'&&analysis?.status!=='ready')||!active)return null;
 const example=/mock|fixture|fake/i.test((answer?.provider_metadata?.provider??analysis?.provider_metadata?.provider)??'');
 const available=!!reporter&&(reporter.aiReportsAvailable?.()??true);
 const text=aiResultExcerpt(answer,analysis),locked=draft.current.locked();
 const close=()=>{epoch.current++;setOpen(false);setBusy(false);};
 const send=async()=>{if(busy||!reason)return;if(!reporter||!available||(reporter.aiReportsAvailable?.()??true)!==true){setMessage(AI_REPORT_COPY.unavailable);return;}const ticket=epoch.current;setBusy(true);setMessage('');try{await draft.current.send(reporter,{kind:answer?'answer':'feedback',reason,excerpt:include?text:''});if(mounted.current&&epoch.current===ticket)setMessage(AI_REPORT_COPY.received);}catch{if(mounted.current&&epoch.current===ticket)setMessage(AI_REPORT_COPY.failed);}finally{if(mounted.current&&epoch.current===ticket)setBusy(false);}};
 return <View testID="ai-result-safety" style={{gap:space.xs}}>
  <View style={{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:space.sm}}><Text testID="ai-result-label" style={[ui.muted,{flex:1},compact?{fontSize:11,lineHeight:16}:null]}>{example?'예시 AI 결과':'AI가 만든 답변·코칭 · 오류가 있을 수 있어요'}</Text>{!example?<TouchableOpacity testID="ai-report-open" accessibilityRole="button" accessibilityLabel="AI 결과 신고" onPress={()=>{epoch.current++;setMessage(value=>value===AI_REPORT_COPY.received?value:'');setOpen(true);}} style={{minHeight:44,justifyContent:'center',paddingHorizontal:space.sm}}><Text style={[ui.muted,compact?{fontSize:11,lineHeight:16}:null]}>신고</Text></TouchableOpacity>:null}</View>
  <Modal visible={open} transparent animationType="fade" onRequestClose={close}><ModalSafeAreaProvider><SafeWindow><View style={styles.scrim}>
   <View testID="ai-report-dialog" accessibilityViewIsModal style={styles.sheet}>
    <View style={styles.header}><Text accessibilityRole="header" style={[ui.heading,{flex:1}]}>{AI_REPORT_COPY.title}</Text><TouchableOpacity testID="ai-report-close" accessibilityRole="button" accessibilityLabel="신고 닫기" style={ui.iconButton} onPress={close}><Icon name="x" color={colors.ink}/></TouchableOpacity></View>
    {!available?<View style={styles.message}><Text testID="ai-report-unavailable" accessibilityRole="alert" style={ui.body}>{AI_REPORT_COPY.unavailable}</Text></View>
     :message===AI_REPORT_COPY.received?<View style={styles.message}><Text testID="ai-report-status" accessibilityLiveRegion="polite" style={ui.body}>{message}</Text></View>
     :<>
      <ScrollView testID="ai-report-options" style={{flexShrink:1}} contentContainerStyle={{padding:space.md,gap:space.md}}>
       <Text style={ui.body}>{AI_REPORT_COPY.details}</Text>
       {Object.entries(AI_REPORT_REASONS).map(([key,label])=><TouchableOpacity key={key} testID={'ai-report-reason-'+key} accessibilityRole="radio" accessibilityState={{checked:reason===key,disabled:locked||busy}} disabled={locked||busy} onPress={()=>setReason(key as AiReportReason)} style={{minHeight:44,flexDirection:'row',gap:space.sm,alignItems:'center'}}><Icon name={reason===key?'check-circle':'circle'}/><Text style={[ui.body,{flex:1}]}>{label}</Text></TouchableOpacity>)}
       <TouchableOpacity testID="ai-report-include" accessibilityRole="checkbox" accessibilityState={{checked:include,disabled:locked||busy||!text}} disabled={locked||busy||!text} onPress={()=>setInclude(v=>!v)} style={{minHeight:44,flexDirection:'row',gap:space.sm,alignItems:'center'}}><Icon name={include?'check-square':'square'}/><Text style={[ui.body,{flex:1}]}>표시된 AI 결과 내용 포함</Text></TouchableOpacity>
       {include?<Text testID="ai-report-preview" selectable style={ui.body}>{text}</Text>:null}<Text style={ui.muted}>{AI_REPORT_COPY.retention}</Text>
      </ScrollView>
      <View testID="ai-report-actions" style={styles.footer}>
       {message?<Text testID="ai-report-status" accessibilityLiveRegion="polite" style={ui.body}>{message}</Text>:null}
       <ActionButton testID="ai-report-send" label={busy?'전송 중':locked?'접수 다시 확인':'신고 전송'} disabled={busy||!reason} busy={busy} onPress={()=>void send()}/>
      </View>
     </>}
   </View>
  </View></SafeWindow></ModalSafeAreaProvider></Modal>
 </View>;
}

const styles={
 scrim:{flex:1,justifyContent:'center' as const,padding:space.md,backgroundColor:'rgba(0,0,0,0.28)'},
 sheet:{maxHeight:'90%' as const,width:'100%' as const,maxWidth:560,alignSelf:'center' as const,flexShrink:1,borderRadius:radius.lg,backgroundColor:colors.surface,overflow:'hidden' as const},
 header:{flexDirection:'row' as const,alignItems:'center' as const,gap:space.sm,padding:space.md,borderBottomWidth:1,borderBottomColor:colors.lineSubtle},
 footer:{padding:space.md,gap:space.sm,borderTopWidth:1,borderTopColor:colors.lineSubtle},
 message:{padding:space.md},
};
