import React,{useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,AppState,Modal,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import {AdminOperationsError,ADMIN_BUDGET_DEFAULTS} from '../../config/adminMonitor';
import type {AdminMonitorView,AdminMonitorViewV2,AdminBudgetReason,AdminBudgetAlertCode} from '../../config/adminMonitor';
import {ActionButton,Icon,PageScroll,SafeWindow,Screen,ScreenHeader,ui} from '../../ui/primitives';
import {colors,radius,space,type} from '../../ui/theme';
import {SettingsMenu,SettingsMenuRow} from './SettingsMenu';
const stamp=(ms:number|null)=>ms===null?'기록 없음':new Date(ms).toLocaleString('ko-KR',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const usd=(amount:number|null)=>amount===null?'확인 불가':amount!==0&&Math.abs(amount)<0.000001?(amount<0?'-':'')+'<$0.000001':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:6}).format(amount);
const budgetReasons:Record<AdminBudgetReason,string>={none:'정상',manual_stop:'관리자가 중단했어요',budget_exhausted:'사용 가능한 예산을 모두 사용했어요',provider_unavailable:'공급자 비용을 확인 중이에요',infrastructure_stale:'서버 비용 갱신이 필요해요',reconciliation_required:'사용량 대조가 필요해요',not_configured:'예산 연결이 필요해요',policy_pending:'예산 정책을 적용 중이에요'};
const alertNames:Record<AdminBudgetAlertCode,string>={budget_80_percent:'예산 80% 사용',budget_100_percent:'예산 한도 도달',ai_stopped:'AI 중단',provider_sync_failed:'공급자 비용 갱신 실패',infrastructure_stale:'서버 비용 갱신 필요',policy_changed:'예산 정책 변경',reconciliation_required:'사용량 대조 필요'};
const count=(n:number|null)=>n===null?'확인 불가':n.toLocaleString('ko-KR')+'회';
const money=(micros:number|null,fx:number|null)=>{if(micros===null)return '확인 불가';const dollars=micros/1e6,won=fx===null?null:Math.round(dollars*fx/1e6);return won!==null&&Number.isSafeInteger(won)?won.toLocaleString('ko-KR')+'원 · '+usd(dollars):usd(dollars);};
const operationMessage=(e:unknown)=>e instanceof AdminOperationsError?e.code==='OPERATIONS_REAUTH_REQUIRED'?'다시 로그인한 뒤 변경해 주세요.':e.code==='OPERATIONS_CONFLICT'?'다른 변경이 반영됐어요. 새로고침 후 다시 확인해 주세요.':'예산 상태를 확인할 수 없어요. 잠시 후 다시 확인해 주세요.':'불러오지 못했어요. 다시 확인해 주세요.';
const budgetInputStyle={borderWidth:1,borderColor:colors.line,borderRadius:radius.md,padding:space.md,color:colors.ink};
/** Server capability only; no email list, admin key, role grant or AI calls on the device. */
export function AdminMonitorSection({experience}:{experience?:AccountExperienceHandle}){
 const controller=experience?.controller,ready=experience?.state.phase==='ready';
 const [allowed,setAllowed]=useState(false),[budgetAdmin,setBudgetAdmin]=useState(false),[open,setOpen]=useState(false),[view,setView]=useState<AdminMonitorView|AdminMonitorViewV2|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
 const [info,setInfo]=useState(false);
 const [editing,setEditing]=useState(false),[capInput,setCapInput]=useState(String(ADMIN_BUDGET_DEFAULTS.freeMonthlyBudgetKrw)),[bufferInput,setBufferInput]=useState(String(ADMIN_BUDGET_DEFAULTS.safetyBufferBps/100)),[editingRevision,setEditingRevision]=useState(0);
 const ticket=useRef(0),mounted=useRef(true),working=useRef(false);
 const loadRef=useRef<()=>Promise<void>>(async()=>{});
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;ticket.current++;};},[]);
 useEffect(()=>{let active=true;ticket.current++;setAllowed(false);setBudgetAdmin(false);setOpen(false);setView(null);setError(null);setInfo(false);setEditing(false);if(controller&&ready)void (typeof controller.operationsCapabilities==='function'?controller.operationsCapabilities():controller.operationsAccess().then(admin=>({admin,budgetAdmin:false}))).then(v=>{if(active){setAllowed(v.admin);setBudgetAdmin(v.budgetAdmin);}}).catch(()=>{});return()=>{active=false;ticket.current++;};},[controller,ready]);
 const close=()=>{ticket.current++;setOpen(false);setView(null);setError(null);setInfo(false);setEditing(false);};
 const load=async()=>{
   if(!controller||working.current||!ready)return;const epoch=++ticket.current;working.current=true;setBusy(true);setError(null);
   try{const data=await (budgetAdmin?controller.operationsStatusV2():controller.operationsStatus());if(mounted.current&&epoch===ticket.current)setView(data);}
   catch(e){if(mounted.current&&epoch===ticket.current){setView(null);setError(operationMessage(e));}}
  finally{working.current=false;if(mounted.current)setBusy(false);}
 };
 loadRef.current=load;
 useEffect(()=>{
  if(!open||!allowed||!ready)return;
  let foreground=(AppState?.currentState??'active')==='active';
  const interval=setInterval(()=>{if(foreground)void loadRef.current();},30000);
  const subscription=AppState?.addEventListener?.('change',state=>{const was=foreground;foreground=state==='active';if(foreground&&!was)void loadRef.current();});
  return()=>{clearInterval(interval);subscription?.remove();};
 },[open,allowed,ready,controller]);
 const mutate=async(action:()=>Promise<AdminMonitorViewV2>)=>{
  if(!controller||working.current||!ready||!budgetAdmin||!open)return;const epoch=++ticket.current;working.current=true;setBusy(true);setError(null);
  try{const data=await action();if(mounted.current&&epoch===ticket.current){setView(data);setEditing(false);}}
  catch(e){if(mounted.current&&epoch===ticket.current)setError(operationMessage(e));}
  finally{working.current=false;if(mounted.current)setBusy(false);}
 };
 const budget=view?.version===2?view.budget:null;
 const savePolicy=()=>{
  if(!controller||!budget)return;
  const cap=Number(capInput),buffer=Number(bufferInput),bps=Math.round(buffer*100);
  if(!/^\d+$/.test(capInput)||!Number.isSafeInteger(cap)||cap>1e9||!/^\d+(?:\.\d{1,2})?$/.test(bufferInput)||!Number.isFinite(buffer)||bps<0||bps>10000){setError('월 무료 예산은 0~10억 원, 안전 여유는 0~100%로 입력해 주세요.');return;}
  const epoch=ticket.current;
  Alert.alert('예산 정책을 변경할까요?',`월 무료 예산 ${cap.toLocaleString('ko-KR')}원 · 안전 여유 ${buffer}%`,[{text:'취소',style:'cancel'},{text:'변경',onPress:()=>{if(epoch===ticket.current)void mutate(()=>controller.operationsUpdatePolicy({expectedRevision:editingRevision,freeMonthlyBudgetKrw:cap,safetyBufferBps:bps}));}}]);
 };
 const changeControl=(action:'stop'|'resume')=>{
  if(!controller||!budget)return;const revision=budget.policy.revision,epoch=ticket.current;
  Alert.alert(action==='stop'?'AI 요청을 중단할까요?':'AI 요청을 재개할까요?',action==='stop'?'새 AI 요청을 중단합니다. 이미 진행 중인 요청은 별도로 정산됩니다.':'서버가 예산과 연결 상태를 다시 확인한 뒤 재개합니다.',[{text:'취소',style:'cancel'},{text:action==='stop'?'중단':'재개',style:action==='stop'?'destructive':'default',onPress:()=>{if(epoch===ticket.current)void mutate(()=>controller.operationsControl({expectedRevision:revision,action}));}}]);
 };
 if(!allowed||!ready)return null;
 const total=view?.days.reduce((a,d)=>({calls:a.calls+d.calls,success:a.success+d.success,failure:a.failure+d.failure,unknown:a.unknown+d.unknown,retries:a.retries+d.retries,latencyMs:a.latencyMs+d.latencyMs}),{calls:0,success:0,failure:0,unknown:0,retries:0,latencyMs:0});
 return <>
  <SettingsMenu><SettingsMenuRow label="운영 현황" icon="bar-chart-2" testID="settings-operations" last onPress={()=>{setOpen(true);void load();}}/></SettingsMenu>
  <Modal visible={open} animationType="slide" onRequestClose={close} testID="operations-dialog"><SafeAreaProvider><SafeWindow><Screen focus>
   <ScreenHeader title="운영 현황" onBack={close}/><PageScroll contentContainerStyle={{gap:space.lg}}>
    {busy&&!view?<ActivityIndicator accessibilityLabel="운영 현황 확인 중"/>:null}
     {error?<Text accessibilityRole="alert" style={ui.body}>{error}</Text>:null}
    {view?<>
      {budget?<>
       <View testID="operations-budget" style={styles.card}><Text style={styles.caption}>현재 AI 예산 한도 · LIMIT · 이번 달 UTC</Text><Text testID="operations-effective-limit" style={styles.metricValue}>{money(budget.limits.effectiveLimitMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
        <Text style={styles.caption}>서버 적용 {money(budget.limits.appliedServerLimitMicros,budget.costs.fxKrwPerUsdMicros)} · {stamp(budget.limits.serverAppliedAtMs)}</Text>
        <Text style={styles.caption}>공급자 한도 {money(budget.limits.appliedProjectLimitMicros,budget.costs.fxKrwPerUsdMicros)} · {budget.limits.projectStatus==='applied'?'적용 확인':budget.limits.projectStatus==='pending'?'적용 대기':'확인 불가'} · {stamp(budget.limits.projectAppliedAtMs)}</Text>
        <Text style={styles.caption}>최근 확인 {stamp(budget.observedAtMs)}</Text>
       </View>
       <View style={styles.card}><Text style={styles.title}>사용량과 잔여 횟수</Text><Text style={styles.caption}>사용 횟수는 이번 달 KST, 남음·예약은 현재 잔여 제공 횟수입니다.</Text><Text style={ui.body}>음성 인식 {count(budget.usage.asrAttempts)} · 답변 생성 {count(budget.usage.generationAttempts)}</Text>
        <Text testID="operations-free-balance" style={ui.body}>무료 사용 {count(budget.usage.free.used)} · 남음 {count(budget.usage.free.remaining)} · 예약 {count(budget.usage.free.reserved)}</Text>
        <Text style={ui.body}>유료 사용 {count(budget.usage.paid.used)} · 남음 {count(budget.usage.paid.remaining)} · 예약 {count(budget.usage.paid.reserved)}</Text>
        <Text style={styles.caption}>이용권 횟수에는 시험·출처 미확인 구매가 포함될 수 있으며, 실제 구매만 잔여 제공 예산에 반영됩니다.</Text>
       </View>
       <View style={styles.card}><Text style={styles.title}>예상 비용과 예약액</Text><Text style={ui.body}>추정 사용액 · 이번 달 UTC {money(budget.costs.estimatedMicros,budget.costs.fxKrwPerUsdMicros)}</Text><Text style={ui.body}>진행 중 예약액 · 전체 기간 {money(budget.costs.reservedMicros,budget.costs.fxKrwPerUsdMicros)}</Text><Text style={ui.body}>실제 구매 잔여 제공 비용 {money(budget.costs.paidLiabilityMicros,budget.costs.fxKrwPerUsdMicros)}</Text><Text style={styles.caption}>예약액은 해당 요청의 추정 사용액에 이미 포함되므로 합산하지 않습니다. 이전 달에 시작한 요청도 예약액에 포함될 수 있습니다. 아래 OpenAI 보고 금액과는 별도입니다.</Text></View>
       <View style={styles.card}><Text style={styles.title}>자동 예산 상태</Text><Text testID="operations-control-state" style={styles.metricValue}>{budget.control.state==='running'?'운영 중':budget.control.state==='stopped'?'중단':budget.control.state==='held'?'보호를 위해 대기':'연결 필요'}</Text><Text style={ui.body}>{budgetReasons[budget.control.reason]}</Text>
        <Text style={styles.caption}>서버 월 예상 비용 {money(budget.infrastructure.monthlyEstimateMicros,budget.costs.fxKrwPerUsdMicros)} · {budget.infrastructure.status==='fresh'?'최신':budget.infrastructure.status==='stale'?'갱신 지연':'확인 불가'}</Text><Text style={styles.caption}>서버 비용 확인 {stamp(budget.infrastructure.observedAtMs)} · 유효 시각 {stamp(budget.infrastructure.expiresAtMs)}</Text>
        <Text style={ui.body}>월 무료 예산 {budget.policy.freeMonthlyBudgetKrw.toLocaleString('ko-KR')}원 · 안전 여유 {budget.policy.safetyBufferBps/100}%</Text>
        {editing?<><TextInput testID="operations-budget-cap-input" accessibilityLabel="월 무료 예산 원" value={capInput} onChangeText={setCapInput} keyboardType="number-pad" style={budgetInputStyle}/><TextInput testID="operations-budget-buffer-input" accessibilityLabel="안전 여유 퍼센트" value={bufferInput} onChangeText={setBufferInput} keyboardType="decimal-pad" style={budgetInputStyle}/><ActionButton label="예산 변경 저장" busy={busy} onPress={savePolicy}/><ActionButton label="편집 취소" variant="quiet" onPress={()=>setEditing(false)}/></>:<ActionButton label="예산 정책 편집" variant="quiet" onPress={()=>{setEditingRevision(budget.policy.revision);setCapInput(String(budget.policy.freeMonthlyBudgetKrw));setBufferInput(String(budget.policy.safetyBufferBps/100));setEditing(true);}}/>}
        <View style={styles.row}><ActionButton label="AI 중단" variant="quiet" busy={busy} onPress={()=>changeControl('stop')}/><ActionButton label="AI 재개" variant="quiet" busy={busy} onPress={()=>changeControl('resume')}/></View>
       </View>
       {budget.alerts.length?<View style={styles.card}><Text style={styles.title}>최근 알림</Text>{budget.alerts.map((a,i)=><Text key={i} style={styles.caption}>{alertNames[a.code]} · {a.delivery==='sent'?'발송 완료':a.delivery==='pending'?'발송 대기':'발송 실패'} · {stamp(a.occurredAtMs)}</Text>)}</View>:null}
      </>:null}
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
