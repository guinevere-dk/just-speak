import React,{useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,TouchableOpacity,View} from 'react-native';
import type {IDatabase} from '../../data/databaseInterface';
import {QualityConsentState,qualityConsentStatusCopy} from '../../config/qualitySignal';
import {getQualityConsent,setQualityConsent} from '../../services/qualitySignalService';
import {ActionButton,ui} from '../../ui/primitives';
import {colors as designColors,radius as designRadius,shadows} from '../../theme/tokens';
import {colors,radius,space} from '../../ui/theme';

export function QualityImprovementSection({db,userId,active}:{db:IDatabase;userId:string;active?:boolean}){
 const [state,setState]=useState<QualityConsentState|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const current=useRef({db,userId}),pending=useRef(false),alive=useRef(true),loadId=useRef(0);current.current={db,userId};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;loadId.current++;};},[]);
 const same=(captured:typeof current.current)=>alive.current&&captured.db===current.current.db&&captured.userId===current.current.userId;
 const load=async()=>{const captured=current.current,id=++loadId.current;setState(null);setError('');
  try{const saved=await getQualityConsent(captured.db,captured.userId);if(same(captured)&&id===loadId.current)setState(saved);}
  catch{if(same(captured)&&id===loadId.current)setError('선택 상태를 읽지 못했어요. 다시 확인해 주세요.');}
 };
 useEffect(()=>{if(active!==false)void load();return()=>{loadId.current++;};},[db,userId,active]);
 const change=async(retry=false)=>{
  if(pending.current||!state)return;pending.current=true;setBusy(true);setError('');loadId.current++;const captured=current.current;
  const allowed=retry?Boolean(state.text_allowed):!state.text_allowed;
  try{const saved=await setQualityConsent(captured.db,captured.userId,allowed,false,allowed?'allowed':state.first_prompt_state);
   if(same(captured))setState(saved);
  }catch{if(same(captured))setError('선택을 저장하지 못했어요. 기존 선택과 학습 기록은 유지됩니다.');}
  finally{pending.current=false;if(alive.current)setBusy(false);}
 };
 const text=Boolean(state?.text_allowed),disabled=busy||!state||active===false;
 return <View style={styles.card} testID="quality-improvement-settings">
  <Text style={ui.heading}>매일 오픽 품질 개선</Text>
  <TouchableOpacity style={styles.option} accessibilityRole="switch" accessibilityState={{checked:text,disabled}}
   onPress={()=>void change()} disabled={disabled} testID="quality-text-consent">
   <View style={styles.copy}><Text style={styles.label}>학습 데이터 사용 허용</Text><Text style={ui.muted}>질문·전사·AI 결과·평가 사본을 품질 개선에 사용합니다. 내용에 개인정보가 남을 수 있습니다.</Text></View>
   <View style={[styles.switchTrack,text&&styles.switchTrackActive,disabled&&styles.switchTrackDisabled]} accessible={false}>
    <View style={[styles.switchThumb,text&&styles.switchThumbActive]}/>
   </View>
  </TouchableOpacity>
  <Text style={ui.muted}>음성 원본은 품질 개선 자료로 수집하지 않습니다.</Text>
  <Text style={ui.muted}>선택 사항이며 허용하지 않아도 AI 기능을 사용할 수 있어요. 연결된 베타의 평가 사본은 기본 180일 보관하며, 서버가 철회를 확인하면 정리합니다.</Text>
  {state?<Text testID="quality-consent-status" style={ui.muted} accessibilityLiveRegion="polite">{qualityConsentStatusCopy(state)}</Text>:!error?<Text style={ui.muted}>선택 상태를 확인 중이에요.</Text>:null}
  {error?<Text testID="quality-consent-error" accessibilityRole="alert" style={ui.muted}>{error}</Text>:null}
  {!state&&error?<ActionButton testID="quality-consent-reload" label="다시 읽기" variant="quiet" disabled={busy} onPress={()=>void load()}/>:null}
  {state&&state.remote_status!=='local_only'?<ActionButton testID="quality-consent-retry" label="현재 선택 서버 반영 재시도" variant="quiet" disabled={disabled} onPress={()=>void change(true)}/>:null}
 </View>;
}
const styles=StyleSheet.create({card:{backgroundColor:designColors.bgSurface,borderRadius:radius.lg,borderWidth:0,padding:space.lg,marginVertical:space.xs,gap:space.md,...shadows.card},
 option:{minHeight:54,flexDirection:'row',alignItems:'center',gap:space.md},copy:{flex:1,gap:2},label:{fontSize:15,fontWeight:'600',color:colors.ink},
 switchTrack:{width:46,height:26,borderRadius:designRadius.full,backgroundColor:designColors.border,padding:2,justifyContent:'center',alignItems:'flex-start'},
 switchTrackActive:{backgroundColor:designColors.brandPrimary,alignItems:'flex-end'},
 switchTrackDisabled:{opacity:0.5},
 switchThumb:{width:22,height:22,borderRadius:designRadius.full,backgroundColor:designColors.bgSurface,...shadows.pill},
 switchThumbActive:{}});
