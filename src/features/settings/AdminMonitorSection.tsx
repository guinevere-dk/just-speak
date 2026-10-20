import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Modal,StyleSheet,Text,TouchableOpacity,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {AdminMonitorView} from '../../config/adminMonitor';
import {ActionButton,Icon,PageScroll,SafeWindow,Screen,ScreenHeader,ui} from '../../ui/primitives';
import {colors,radius,space,type} from '../../ui/theme';
import {SettingsMenu,SettingsMenuRow} from './SettingsMenu';
const stamp=(ms:number|null)=>ms===null?'기록 없음':new Date(ms).toLocaleString('ko-KR',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const usd=(amount:number|null)=>amount===null?'확인 불가':amount!==0&&Math.abs(amount)<0.000001?(amount<0?'-':'')+'<$0.000001':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:6}).format(amount);
/** Server capability only; no email list, admin key, role grant, auto polling or AI calls on the device. */
export function AdminMonitorSection({experience}:{experience?:AccountExperienceHandle}){
 const controller=experience?.controller,ready=experience?.state.phase==='ready';
 const [allowed,setAllowed]=useState(false),[open,setOpen]=useState(false),[view,setView]=useState<AdminMonitorView|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const [info,setInfo]=useState(false);
 const ticket=useRef(0),mounted=useRef(true),working=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;ticket.current++;};},[]);
 useEffect(()=>{let active=true;ticket.current++;setAllowed(false);setOpen(false);setView(null);setError(false);setInfo(false);if(controller&&ready)void controller.operationsAccess().then(v=>{if(active)setAllowed(v);}).catch(()=>{});return()=>{active=false;ticket.current++;};},[controller,ready]);
 const close=()=>{ticket.current++;setOpen(false);setView(null);setError(false);setInfo(false);};
 const load=async()=>{
  if(!controller||working.current||!ready)return;const epoch=++ticket.current;working.current=true;setBusy(true);setError(false);
  try{const data=await controller.operationsStatus();if(mounted.current&&epoch===ticket.current)setView(data);}
  catch{if(mounted.current&&epoch===ticket.current){setView(null);setError(true);}}
  finally{working.current=false;if(mounted.current)setBusy(false);}
 };
 if(!allowed||!ready)return null;
 const total=view?.days.reduce((a,d)=>({calls:a.calls+d.calls,success:a.success+d.success,failure:a.failure+d.failure,unknown:a.unknown+d.unknown,retries:a.retries+d.retries,latencyMs:a.latencyMs+d.latencyMs}),{calls:0,success:0,failure:0,unknown:0,retries:0,latencyMs:0});
 return <>
  <SettingsMenu><SettingsMenuRow label="운영 현황" icon="bar-chart-2" testID="settings-operations" last onPress={()=>{setOpen(true);void load();}}/></SettingsMenu>
  <Modal visible={open} animationType="slide" onRequestClose={close} testID="operations-dialog"><SafeAreaProvider><SafeWindow><Screen focus>
   <ScreenHeader title="운영 현황" onBack={close}/><PageScroll contentContainerStyle={{gap:space.lg}}>
    {busy&&!view?<ActivityIndicator accessibilityLabel="운영 현황 확인 중"/>:null}
    {error?<Text accessibilityRole="alert" style={ui.body}>불러오지 못했어요. 다시 확인해 주세요.</Text>:null}
    {view?<>
     <View style={styles.card}><Text style={styles.caption}>이번 달 OpenAI 비용 · USD</Text><Text testID="operations-actual-cost" style={styles.amount}>{usd(view.costs.total)}</Text>
      <Text style={styles.caption}>{view.costs.status==='available'?`갱신 ${stamp(view.costs.syncedAtMs)}`:view.costs.status==='stale'?`갱신 지연 · ${stamp(view.costs.syncedAtMs)}`:view.costs.status==='unconfigured'?'연결 필요':'조회 실패'}</Text>
     </View>
     {total?<View style={styles.card}><View style={styles.row}><Text style={styles.title}>AI 처리</Text><Text style={styles.caption}>최근 32일</Text></View>
      <View style={styles.grid}>{[['호출',total.calls+'회'],['실패',total.failure+'회'],['재시도',total.retries+'회'],['평균 시간',total.calls?(total.latencyMs/total.calls/1000).toFixed(1)+'초':'—']].map(([label,value])=><View key={label} style={styles.metric}><Text style={styles.caption}>{label}</Text><Text style={styles.metricValue}>{value}</Text></View>)}</View>
      {view.operationsDegraded?<Text accessibilityRole="alert" style={styles.caption}>집계 누락 가능</Text>:null}
     </View>:null}
     {view.costs.days.length?<View style={styles.card}><View style={styles.row}><Text style={styles.title}>일별 비용</Text><Text style={styles.caption}>UTC</Text></View>{view.costs.days.slice(-7).reverse().map(d=><View style={styles.row} key={d.dateUtc}><Text accessibilityLabel={d.dateUtc+' UTC'} style={ui.body}>{d.dateUtc.slice(5).replace('-','.')}</Text><Text style={styles.value}>{usd(d.amount)}</Text></View>)}</View>:null}
    </>:null}
    <View style={styles.row}><ActionButton label="새로고침" variant="quiet" busy={busy} onPress={()=>void load()}/>{view?<TouchableOpacity testID="operations-info-toggle" accessibilityRole="button" accessibilityLabel="집계 안내" accessibilityState={{expanded:info}} style={styles.infoButton} onPress={()=>setInfo(v=>!v)}><Icon name="info" size={16} color={colors.muted}/><Text style={styles.caption}>안내</Text><Icon name={info?'chevron-up':'chevron-down'} size={16} color={colors.muted}/></TouchableOpacity>:null}</View>
    {view&&info?<View testID="operations-info" style={styles.info}>
     <Text style={styles.caption}>OpenAI 보고 금액이며 UTC 기준으로 집계해요. 반영이 늦을 수 있어요. 서버 비용·세금은 제외되며 최종 결제액은 청구서에서 확인해 주세요.</Text>
     <Text style={styles.caption}>음성 인식·답변 생성 API 호출 기준이에요. 피드백 차감 횟수와는 달라요.</Text>
     {total?<Text style={styles.caption}>성공 {total.success}회 · 미확인 {total.unknown}회</Text>:null}
     <Text style={styles.caption}>수집 시작 {stamp(view.collectionStartedAtMs)}{`\n`}최근 기록 {stamp(view.operationsUpdatedAtMs)}</Text>
    </View>:null}
   </PageScroll></Screen></SafeWindow></SafeAreaProvider></Modal>
 </>;
}
const styles=StyleSheet.create({card:{padding:space.lg,gap:space.sm,borderWidth:1,borderColor:colors.line,borderRadius:radius.lg,backgroundColor:colors.surface},title:{...type.heading,fontSize:17,color:colors.ink},amount:{...type.heading,fontSize:36,color:colors.ink},caption:{...type.caption,color:colors.muted,lineHeight:20},grid:{flexDirection:'row',flexWrap:'wrap',gap:space.md},metric:{width:'45%',paddingVertical:space.sm,gap:space.xs},metricValue:{...type.heading,fontSize:26,color:colors.ink},value:{...type.heading,fontSize:18,color:colors.ink},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:space.sm,paddingVertical:space.xs},infoButton:{minHeight:48,paddingHorizontal:space.sm,flexDirection:'row',alignItems:'center',gap:space.xs},info:{gap:space.sm,paddingHorizontal:space.xs,paddingBottom:space.lg}});
