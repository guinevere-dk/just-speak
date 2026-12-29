import React,{useEffect,useRef,useState} from 'react';
import {Alert,AppState,Modal,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {BrandLoader} from '../../components/ui/BrandLoader';
import {DocumentHeader} from '../../components/ui/DocumentHeader';
import {colors as designColors,shadows} from '../../theme/tokens';
import type {ScrollView} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import type {AccountViewState,VaultAccountController} from '../../accounts/vaultAccountController';
import {AdminOperationsError} from '../../config/adminMonitor';
import type {AdminMonitorView,AdminMonitorViewV2,AdminBudgetReason,AdminBudgetAlertCode} from '../../config/adminMonitor';
import {ActionButton,Icon,PageScroll,SafeWindow,Screen,ui} from '../../ui/primitives';
import {colors,radius,space,type} from '../../ui/theme';
import {SettingsMenu,SettingsMenuRow} from './SettingsMenu';
const stamp=(ms:number|null)=>ms===null?'기록 없음':new Date(ms).toLocaleString('ko-KR',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const usd=(amount:number|null)=>amount===null?'확인 불가':amount!==0&&Math.abs(amount)<0.000001?(amount<0?'-':'')+'<$0.000001':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:6}).format(amount);
const budgetReasons:Record<AdminBudgetReason,string>={none:'정상',manual_stop:'관리자가 중단했어요',budget_exhausted:'사용 가능한 예산을 모두 사용했어요',provider_unavailable:'공급자 비용을 확인 중이에요',infrastructure_stale:'서버 비용 갱신이 필요해요',reconciliation_required:'사용량 대조가 필요해요',not_configured:'예산 연결이 필요해요',policy_pending:'예산 정책을 적용 중이에요'};
const budgetNextSteps:Record<AdminBudgetReason,string>={none:'가입자·구매 잔여 횟수에 따른 필요 예산과 적용 한도를 함께 확인해 주세요.',manual_stop:'중단 원인을 확인한 뒤 AI 재개를 요청해 주세요. 서버의 안전 확인을 통과해야 재개돼요.',budget_exhausted:'사용액과 남은 제공 횟수를 확인해 주세요. 정책을 변경해도 실제 한도 적용 전에는 재개되지 않아요.',provider_unavailable:'공급자 비용·한도 연결을 확인해 주세요. 확인되지 않은 금액을 0원으로 간주하지 않아요.',infrastructure_stale:'운영 서버 비용 자료를 갱신한 뒤 다시 확인해 주세요.',reconciliation_required:'미정산 요청과 사용액 대조를 완료해야 해요. 새로고침만으로 대기를 해제하지 않아요.',not_configured:'운영 서버의 예산·비용 연결이 필요해요. 연결 전에는 비용 통제가 작동한다고 판단할 수 없어요.',policy_pending:'정책은 저장됐지만 적용 확인을 기다리고 있어요. 서버·공급자 확인 시각과 상태를 다시 확인해 주세요.'};
const alertNames:Record<AdminBudgetAlertCode,string>={budget_80_percent:'예산 80% 사용',budget_100_percent:'예산 한도 도달',ai_stopped:'AI 중단',provider_sync_failed:'공급자 비용 갱신 실패',infrastructure_stale:'서버 비용 갱신 필요',policy_changed:'예산 정책 변경',reconciliation_required:'사용량 대조 필요'};
const count=(n:number|null)=>n===null?'확인 불가':n.toLocaleString('ko-KR')+'회';
const diskSize=(n:number|null|undefined)=>n==null?'확인 불가':n>0&&n<0.001?'<0.001 GB':n.toLocaleString('ko-KR',{maximumFractionDigits:3})+' GB';
const money=(micros:number|null,fx:number|null)=>{if(micros===null)return '확인 불가';const dollars=micros/1e6,won=fx===null?null:Math.round(dollars*fx/1e6);return won!==null&&Number.isSafeInteger(won)?won.toLocaleString('ko-KR')+'원 · '+usd(dollars):usd(dollars);};
const operationMessage=(e:unknown)=>e instanceof AdminOperationsError?e.code==='OPERATIONS_REAUTH_REQUIRED'?'다시 로그인한 뒤 변경해 주세요.':e.code==='OPERATIONS_CONFLICT'?'다른 변경이 반영됐어요. 새로고침 후 다시 확인해 주세요.':'예산 상태를 확인할 수 없어요. 잠시 후 다시 확인해 주세요.':'불러오지 못했어요. 다시 확인해 주세요.';
const budgetInputStyle={borderWidth:1,borderColor:colors.line,borderRadius:radius.md,padding:space.md,color:colors.ink};
const renderLimitMeter=({testID,label,valueText,ratio,warnAt=0.8,secondaryRatio=null}:{testID:string;label:string;valueText:string;ratio:number|null;warnAt?:number;secondaryRatio?:number|null})=>{
 if(ratio===null||!Number.isFinite(ratio))return null;
 const pct=Math.max(0,Math.round(ratio*100));
 const fillPct=Math.min(100,pct);
 const warnPct=Math.min(99,Math.max(1,Math.round(warnAt*100)));
 const barColor=ratio>=1?colors.danger:ratio>=warnAt?'#D97706':colors.primary;
 const secPct=secondaryRatio!==null&&Number.isFinite(secondaryRatio)?Math.min(100,Math.max(0,Math.round(secondaryRatio*100))):null;
 return <View testID={testID} style={styles.meterWrap}>
  <View style={styles.row}><Text style={styles.caption}>{label}</Text><Text style={styles.meterMeta}>{`${valueText} · ${pct}%`}</Text></View>
  <View style={styles.meterTrack}>
   <View style={[styles.meterFill,{width:`${fillPct}%`,backgroundColor:barColor}]}/>
   {secPct!==null?<View style={[styles.meterSecondaryLine,{left:`${secPct}%`}]}/>:null}
   <View style={[styles.meterWarnLine,{left:`${warnPct}%`}]}/>
   <View style={styles.meterLimitLine}/>
  </View>
 </View>;
};
/** Server capability only; no email list, admin key, role grant or AI calls on the device. */
export function AdminMonitorSection({experience,accountAccess}:{experience?:AccountExperienceHandle;accountAccess?:{controller:VaultAccountController;state:AccountViewState}}){
 const controller=experience?.controller,ready=experience?.state.phase==='ready';
 const [allowed,setAllowed]=useState(false),[budgetAdmin,setBudgetAdmin]=useState(false),[open,setOpen]=useState(false),[view,setView]=useState<AdminMonitorView|AdminMonitorViewV2|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState<string|null>(null);
 const [info,setInfo]=useState(false),[showDetails,setShowDetails]=useState(false),[showTrial,setShowTrial]=useState(false);
 const [reauthNeeded,setReauthNeeded]=useState(false),[secret,setSecret]=useState('');
 const [editing,setEditing]=useState(false),[capInput,setCapInput]=useState(''),[maximumInput,setMaximumInput]=useState(''),[bufferInput,setBufferInput]=useState(''),[editingRevision,setEditingRevision]=useState(0);
 const [trialBudgetInput,setTrialBudgetInput]=useState(''),[trialMinutesInput,setTrialMinutesInput]=useState('15');
 const ticket=useRef(0),session=useRef(0),confirmation=useRef(0),mounted=useRef(true),working=useRef<{kind:'read'|'write'|'auth';id:number}|null>(null);
 const loadRef=useRef<()=>Promise<void>>(async()=>{});
 const scrollRef=useRef<ScrollView|null>(null);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;ticket.current++;session.current++;};},[]);
 useEffect(()=>{let active=true;ticket.current++;session.current++;setAllowed(false);setBudgetAdmin(false);setOpen(false);setView(null);setError(null);setInfo(false);setShowDetails(false);setShowTrial(false);setEditing(false);setReauthNeeded(false);setSecret('');setCapInput('');setMaximumInput('');setBufferInput('');setTrialBudgetInput('');setTrialMinutesInput('15');if(controller&&ready)void (typeof controller.operationsCapabilities==='function'?controller.operationsCapabilities():controller.operationsAccess().then(admin=>({admin,budgetAdmin:false}))).then(v=>{if(active){setAllowed(v.admin);setBudgetAdmin(v.budgetAdmin);}}).catch(()=>{});return()=>{active=false;ticket.current++;session.current++;};},[controller,ready]);
 const close=()=>{ticket.current++;session.current++;setOpen(false);setView(null);setError(null);setInfo(false);setShowDetails(false);setShowTrial(false);setEditing(false);setReauthNeeded(false);setSecret('');setCapInput('');setMaximumInput('');setBufferInput('');setTrialBudgetInput('');setTrialMinutesInput('15');};
 const load=async(clearError=false)=>{
   if(!controller||working.current||!ready)return;const epoch=++ticket.current,operation={kind:'read' as const,id:epoch};working.current=operation;setBusy(true);if(clearError)setError(null);
   try{const data=await (budgetAdmin?controller.operationsStatusV2():controller.operationsStatus());if(mounted.current&&epoch===ticket.current)setView(data);}
   catch(e){if(mounted.current&&epoch===ticket.current){setView(null);setError(operationMessage(e));}}
  finally{if(working.current===operation){working.current=null;if(mounted.current)setBusy(false);}}
 };
 loadRef.current=load;
 useEffect(()=>{
  if(!open||!allowed||!ready)return;
  let foreground=(AppState?.currentState??'active')==='active';
  const interval=setInterval(()=>{if(foreground)void loadRef.current();},30000);
  const subscription=AppState?.addEventListener?.('change',state=>{const was=foreground;foreground=state==='active';if(!foreground)setSecret('');if(foreground&&!was)void loadRef.current();});
  return()=>{clearInterval(interval);subscription?.remove();};
 },[open,allowed,ready,controller]);
 const mutate=async(action:()=>Promise<AdminMonitorViewV2>)=>{
  if(!controller||(working.current&&working.current.kind!=='read')||!ready||!budgetAdmin||!open||reauthNeeded)return;const epoch=++ticket.current,operation={kind:'write' as const,id:epoch};working.current=operation;setBusy(true);setError(null);
  // Commands are near the page bottom. Bring their authoritative result or
  // safe error/reauthentication controls into view; polling never moves it.
  try{const data=await action();if(mounted.current&&epoch===ticket.current){setView(data);setEditing(false);scrollRef.current?.scrollTo({y:0,animated:true});}}
  catch(e){if(mounted.current&&epoch===ticket.current){setError(operationMessage(e));if(e instanceof AdminOperationsError&&e.code==='OPERATIONS_REAUTH_REQUIRED')setReauthNeeded(true);scrollRef.current?.scrollTo({y:0,animated:true});}}
  finally{if(working.current===operation){working.current=null;if(mounted.current)setBusy(false);}}
 };
 const reauthenticate=async(method:'google'|'password')=>{
  if(!accountAccess||!reauthNeeded||!open||!ready||working.current)return;
  const {controller:auth,state}=accountAccess,current=auth.snapshot();
  if(!state.configured||current.phase!=='ready'||current.generation!==state.generation||!current.account||!current.account.providers?.includes(method==='google'?'google.com':'password')||method==='password'&&!secret)return;
  const input=secret,epoch=++ticket.current,operation={kind:'auth' as const,id:epoch};session.current++;confirmation.current++;working.current=operation;setBusy(true);setSecret('');setError(null);
  try{await (method==='google'?auth.signInGoogle():auth.reauthenticateEmail(input));if(mounted.current&&epoch===ticket.current)close();}
  catch{if(mounted.current&&epoch===ticket.current)setError('로그인을 확인하지 못했어요. 같은 계정으로 다시 확인해 주세요.');}
  finally{if(working.current===operation){working.current=null;if(mounted.current)setBusy(false);}}
 };
 // Background reads may advance ticket, but only closing/changing account invalidates
 // an open confirmation. The captured revision is still checked by the server.
 const confirmAction=(title:string,message:string,label:string,action:()=>Promise<AdminMonitorViewV2>,destructive=false)=>{
  const generation=session.current,id=++confirmation.current;
  Alert.alert(title,message,[{text:'취소',style:'cancel',onPress:()=>{if(id===confirmation.current)confirmation.current++;}},{text:label,style:destructive?'destructive':'default',onPress:()=>{if(!mounted.current||generation!==session.current||id!==confirmation.current)return;confirmation.current++;void mutate(action);}}]);
 };
 const budget=view?.version===2?view.budget:null;
 const automation=budget?.automation,policyReady=budget?.policy.totalMonthlyBudgetKrw!==undefined;
 const nextBudgetStep=budget?.control.reason==='policy_pending'&&budget.limits.projectStatus==='applied'&&automation?.syncState==='idle'
  ?'새 정책의 한도 적용을 확인했어요. 내용을 확인한 뒤 AI 재개를 눌러 주세요.':budget?budgetNextSteps[budget.control.reason]:'';
 const savePolicy=()=>{
  if(!controller||!budget||!policyReady||automation&&automation.syncState!=='idle')return;
  const cap=Number(capInput),maximum=Number(maximumInput),buffer=Number(bufferInput),bps=Math.round(buffer*100);
  if(!/^\d+$/.test(maximumInput)||!Number.isSafeInteger(maximum)||maximum<1||maximum>1e9||!/^\d+$/.test(capInput)||!Number.isSafeInteger(cap)||cap>maximum||!/^\d+(?:\.\d{1,2})?$/.test(bufferInput)||!Number.isFinite(buffer)||bps<0||bps>10000){setError('월 최대액은 1~10억 원, 무료 예산은 최대액 이내, 안전 여유는 0~100%로 입력해 주세요.');return;}
  const revision=editingRevision;
  confirmAction('예산 정책을 변경할까요?',`월 최대액 ${maximum.toLocaleString('ko-KR')}원 · 무료 예산 ${cap.toLocaleString('ko-KR')}원 · 안전 여유 ${buffer}%\n무료·실구매·시험을 모두 최대액 안에서 처리합니다. 저장 후 적용 확인까지 대기할 수 있어요.`,'변경',()=>controller.operationsUpdatePolicy({expectedRevision:revision,freeMonthlyBudgetKrw:cap,safetyBufferBps:bps,totalMonthlyBudgetKrw:maximum}));
 };
 const changeTrial=(action:'start'|'stop')=>{
  if(!controller||!budget||!automation||!policyReady||automation.syncState!=='idle'||typeof controller.operationsTrial!=='function'||(action==='stop')!==(automation.trial.state==='active'))return;
  const revision=budget.policy.revision;
  if(action==='stop'){
   confirmAction('시험을 종료할까요?','시험 몫을 제거하고 현재 사용액과 실구매 잔액을 보호하는 한도로 돌아갑니다. 결과 확인 전에는 종료 완료로 표시하지 않아요.','시험 종료',()=>controller.operationsTrial({expectedRevision:revision,action:'stop'}));return;
  }
  const amount=Number(trialBudgetInput),minutes=Number(trialMinutesInput);
  if(!/^\d+$/.test(trialBudgetInput)||!Number.isSafeInteger(amount)||amount<1||amount>budget.policy.totalMonthlyBudgetKrw!||!/^\d+$/.test(trialMinutesInput)||!Number.isSafeInteger(minutes)||minutes<1||minutes>60){setError('시험 예산은 월 최대액 이내의 원 단위 금액, 시간은 1~60분으로 입력해 주세요. 서버의 승인된 시험 한도도 적용됩니다.');return;}
  confirmAction('소액 한도 시험을 시작할까요?',`시험 예산 ${amount.toLocaleString('ko-KR')}원 · ${minutes}분\n현재 관리자 계정의 검증된 테스트 구매만 반영합니다. 실제 OpenAI 한도가 바뀔 수 있으며, 이 조작 자체는 AI를 호출하지 않아요.`,'시험 시작',()=>controller.operationsTrial({expectedRevision:revision,action:'start',budgetKrw:amount,durationMinutes:minutes}));
 };
 const changeControl=(action:'stop'|'resume')=>{
  if(!controller||!budget||action==='resume'&&(!policyReady||automation&&automation.syncState!=='idle'))return;const revision=budget.policy.revision;
  confirmAction(action==='stop'?'AI 요청을 중단할까요?':'AI 요청을 재개할까요?',action==='stop'?'새 AI 요청을 중단합니다. 이미 진행 중인 요청은 별도로 정산됩니다.':'서버가 예산과 연결 상태를 다시 확인한 뒤 재개합니다.',action==='stop'?'중단':'재개',()=>controller.operationsControl({expectedRevision:revision,action}),action==='stop');
 };
  if(!allowed||!ready)return null;
  const total=view?.days.reduce((a,d)=>({calls:a.calls+d.calls,success:a.success+d.success,failure:a.failure+d.failure,unknown:a.unknown+d.unknown,retries:a.retries+d.retries,latencyMs:a.latencyMs+d.latencyMs}),{calls:0,success:0,failure:0,unknown:0,retries:0,latencyMs:0});
  const editDisabled=busy||reauthNeeded||!policyReady||automation?.syncState==='uncertain'||automation?.syncState==='syncing';
  const resumeDisabled=reauthNeeded||!policyReady||automation?.syncState==='uncertain'||automation?.syncState==='syncing';
  const startEdit=()=>{if(!budget||!policyReady)return;setEditingRevision(budget.policy.revision);setCapInput(String(budget.policy.freeMonthlyBudgetKrw));setMaximumInput(String(budget.policy.totalMonthlyBudgetKrw));setBufferInput(String(budget.policy.safetyBufferBps/100));setEditing(true);};
  const syncText=automation?.syncState==='syncing'?'한도 변경을 확인 중이에요.':automation?.syncState==='uncertain'?'변경 결과를 확인할 수 없어 추가 변경을 멈췄어요.':'한도 동기화 대기 작업 없음';
  const projectText=budget?`공급자 한도 ${money(budget.limits.appliedProjectLimitMicros,budget.costs.fxKrwPerUsdMicros)} · ${budget.limits.projectStatus==='applied'?'적용 확인':budget.limits.projectStatus==='pending'?'적용 대기':budget.limits.projectStatus==='failed'?'적용 실패':'확인 불가'} · ${stamp(budget.limits.projectAppliedAtMs)}`:'';
  const providerStale=Boolean(budget?.provider?.observedAtMs!==null&&budget?.provider?.observedAtMs!==undefined&&view&&view.generatedAtMs-budget.provider.observedAtMs>900000);
  const issues:string[]=[];
  if(budget){
   if(budget.control.state!=='running')issues.push(`${budget.control.state==='stopped'?'AI 중단됨':'확인 필요'}: ${budgetReasons[budget.control.reason]}`);
   if(automation?.monthlyMaximumMicros&&automation.monthlyMaximumMicros>0){
    if(budget.costs.estimatedMicros!==null&&budget.costs.estimatedMicros*100>=automation.monthlyMaximumMicros*80)issues.push('월 AI 사용액이 월 최대액의 80% 이상입니다.');
    if(automation.requiredMicros!==null&&automation.requiredMicros*100>=automation.monthlyMaximumMicros*80)issues.push('필요 예산이 월 최대액의 80% 이상입니다. 한도 증액을 검토해 주세요.');
   }
   if(budget.capacity&&budget.capacity.freeDailyLimit>0&&budget.capacity.freeDailyUsed*100>=budget.capacity.freeDailyLimit*80)issues.push('오늘 무료 일일 횟수가 80% 이상 사용되었습니다.');
   if(budget.infrastructure.status==='fresh'&&budget.infrastructure.diskAlert==='disk_90_percent')issues.push('주의: 연결 디스크 사용량 90% 이상');
   if(view&&(view.costs.status==='unavailable'||view.costs.status==='unconfigured'))issues.push('OpenAI 공식 비용 조회 확인 필요');
   if(providerStale)issues.push('공급자 응답 갱신이 필요합니다.');
  }
  const trialExpanded=showTrial||automation?.trial.state==='active';
  return <>
   <SettingsMenu><SettingsMenuRow label="운영 현황" icon="bar-chart-2" testID="settings-operations" last onPress={()=>{setOpen(true);void load(true);}}/></SettingsMenu>
   <Modal visible={open} animationType="slide" onRequestClose={close} testID="operations-dialog"><SafeAreaProvider><SafeWindow><Screen focus>
    <DocumentHeader safeAreaTop={false} title="운영 현황" onBack={close} actions={view?<TouchableOpacity testID="operations-info-toggle" accessibilityRole="button" accessibilityLabel="운영 현황 도움말" accessibilityState={{expanded:info}} style={ui.iconButton} onPress={()=>setInfo(v=>!v)}><Icon name="help-circle" size={22} color={info?colors.primary:colors.muted}/></TouchableOpacity>:null}/>
    <PageScroll scrollRef={scrollRef} contentContainerStyle={{gap:space.lg}}>
     {busy&&!view?<BrandLoader centered accessibilityLabel="운영 현황 확인 중"/>:null}
      {error?<Text accessibilityRole="alert" style={ui.body}>{error}</Text>:null}
      {reauthNeeded?<View testID="operations-reauth" style={styles.card}><Text style={styles.title}>관리자 로그인을 다시 확인해 주세요</Text><Text style={ui.body}>확인 후 운영 현황을 다시 열고 원하는 변경을 눌러 주세요. 이전 변경은 자동 실행하지 않아요.</Text>
       {accountAccess?.state.account?.providers?.includes('google.com')?<ActionButton testID="operations-reauth-google" label="Google 로그인 다시 확인" busy={busy} onPress={()=>void reauthenticate('google')}/>:null}
       {accountAccess?.state.account?.providers?.includes('password')?<><TextInput testID="operations-reauth-password" accessibilityLabel="현재 계정 비밀번호" value={secret} onChangeText={setSecret} secureTextEntry autoCapitalize="none" autoCorrect={false} textContentType="password" maxLength={128} editable={!busy} style={budgetInputStyle}/><ActionButton testID="operations-reauth-email" label="현재 비밀번호 확인" disabled={!secret} busy={busy} onPress={()=>void reauthenticate('password')}/></>:null}
       {!accountAccess?.state.account?.providers?.some(p=>p==='google.com'||p==='password')?<Text style={styles.caption}>이 화면을 닫고 계정 메뉴에서 같은 계정으로 다시 로그인해 주세요.</Text>:null}
      </View>:null}
      {view&&info?<View testID="operations-info" style={[styles.card,styles.infoCard]}>
       <Text style={styles.title}>운영 현황 안내</Text>
       <Text style={styles.caption}>• 예산·한도: 사용한 비용과 진행 중 예약을 보호하면서 남은 필요 예산에 맞춰 조정합니다. 필요 예산이 바뀌어도 실제 적용 확인 전에는 한도가 변경됐다고 보지 않아요.</Text>
       <Text style={styles.caption}>• 공급자 응답: 응답 상태와 실제 요청 차단 여부는 별도로 검증합니다.</Text>
       <Text style={styles.caption}>• 사용량·유료 잔여: 사용 횟수는 이번 달 KST, 남음·예약은 현재 잔여 제공 횟수입니다. 유료 합계에는 시험·출처 미확인 구매가 포함될 수 있으며, 테스트 구매는 승인된 시험 예산 안에서만 반영하고 출처 미확인 구매는 예산 증액에 사용하지 않아요.</Text>
       <Text style={styles.caption}>• 예상 비용·예약액: 예약액은 해당 요청의 추정 사용액에 이미 포함되므로 합산하지 않습니다. 이전 달에 시작한 요청도 예약액에 포함될 수 있으며 아래 OpenAI 보고 금액과는 별도입니다.</Text>
       <Text style={styles.caption}>• 테스트 구매·시험: 테스트 구매는 실제 매출이 아닙니다. 출처 미확인 구매는 제외하며, 시험 미연결 시 이 금액으로 운영 한도를 자동 증액하지 않습니다. 월 상한·시험 예산·센트 단위 반올림 때문에 테스트 구매마다 한도가 바뀌지는 않을 수 있으며, 종료 후에도 사용 비용과 실제 구매 이용권은 보존합니다.</Text>
       <Text style={styles.caption}>• 디스크: 연결된 저장소의 합계이며 DB 파일만의 크기는 아닙니다. 화면 알림이며 메일 발송 여부를 뜻하지 않습니다.</Text>
       <Text style={styles.caption}>• OpenAI 보고·집계: OpenAI 보고 금액이며 UTC 기준으로 집계해요. 반영이 늦을 수 있고 서버 비용·세금은 제외되며 최종 결제액은 청구서에서 확인해 주세요. AI 처리는 음성 인식·답변 생성 API 호출 기준이며 AI 코칭 차감 횟수와 달라요.</Text>
       {total?<Text style={styles.caption}>• AI 처리 세부: 성공 {total.success}회 · 미확인 {total.unknown}회</Text>:null}
       <Text style={styles.caption}>• 수집 시작 {stamp(view.collectionStartedAtMs)} · 최근 기록 {stamp(view.operationsUpdatedAtMs)}</Text>
      </View>:null}
      {!budget?<View style={styles.row}><ActionButton label="새로고침" variant="quiet" busy={busy} onPress={()=>void load(true)}/></View>:null}
     {view?<>
       {budget?<>
        <View testID="operations-budget" style={styles.card}>
         <View style={styles.row}><Text style={styles.title}>AI 운영 제어</Text><Text testID="operations-control-state" style={styles.statusBadge}>{budget.control.state==='running'?'운영 중':budget.control.state==='stopped'?'중단':budget.control.state==='held'?'보호를 위해 대기':'연결 필요'}</Text></View>
         <Text style={ui.body}>{budgetReasons[budget.control.reason]}</Text>
         <Text testID="operations-next-step" style={styles.caption}>{nextBudgetStep}</Text>
         {issues.length?<View testID="operations-issues" style={styles.issueBox}>{issues.map((msg,i)=><Text key={i} style={styles.issueText}>• {msg}</Text>)}</View>:<Text testID="operations-ok" style={styles.okText}>현재 이상 없음</Text>}
         {!policyReady?<Text testID="operations-upgrade-required" style={styles.caption}>월 총상한 연결이 필요합니다. 확인 전에는 정책 변경·시험·AI 재개를 할 수 없어요.</Text>:null}
         <View style={styles.actionGrid}>
          {automation?.syncState==='uncertain'?<ActionButton testID="operations-reconcile-sync" label="동기화 다시 확인 후 재개" variant="primary" disabled={reauthNeeded||!policyReady} busy={busy} onPress={()=>{if(!controller||!budget||!policyReady)return;const revision=budget.policy.revision;confirmAction('동기화 상태를 다시 확인하고 재개할까요?','서버가 OpenAI 한도와 서버 비용을 새로 확인한 뒤 AI 요청을 재개합니다.','확인 후 재개',()=>controller.operationsControl({expectedRevision:revision,action:'resume'}));}}/>:null}
          <ActionButton label="AI 재개" variant="secondary" disabled={resumeDisabled} busy={busy} onPress={()=>changeControl('resume')}/>
          <ActionButton label="AI 중단" variant="quiet" disabled={reauthNeeded} busy={busy} onPress={()=>changeControl('stop')}/>
          {!editing?<ActionButton label="예산 정책 편집" variant="quiet" disabled={editDisabled} onPress={startEdit}/>:null}
          <ActionButton label="새로고침" variant="quiet" busy={busy} onPress={()=>void load(true)}/>
         </View>
         {editing?<View style={styles.editorBox}>
          <Text style={styles.caption}>월 AI 최대액 (무료·실구매·시험 합계, 원)</Text>
          <TextInput testID="operations-budget-maximum-input" accessibilityLabel="월 AI 최대액 원" value={maximumInput} onChangeText={setMaximumInput} keyboardType="number-pad" editable={!busy&&!reauthNeeded} style={budgetInputStyle}/>
          <Text style={styles.caption}>월 무료 예산 (최대액 내 배정, 원)</Text>
          <TextInput testID="operations-budget-cap-input" accessibilityLabel="월 무료 예산 원" value={capInput} onChangeText={setCapInput} keyboardType="number-pad" editable={!busy&&!reauthNeeded} style={budgetInputStyle}/>
          <Text style={styles.caption}>안전 여유 (%)</Text>
          <TextInput testID="operations-budget-buffer-input" accessibilityLabel="안전 여유 퍼센트" value={bufferInput} onChangeText={setBufferInput} keyboardType="decimal-pad" editable={!busy&&!reauthNeeded} style={budgetInputStyle}/>
          <View style={styles.row}><ActionButton label="예산 변경 저장" disabled={editDisabled} busy={busy} onPress={savePolicy}/><ActionButton label="편집 취소" variant="quiet" onPress={()=>setEditing(false)}/></View>
         </View>:null}
         <View style={styles.divider}/>
         <Text testID="operations-monthly-maximum" style={ui.body}>관리자 월 최대액 {budget.policy.totalMonthlyBudgetKrw===undefined?'확인 불가':budget.policy.totalMonthlyBudgetKrw.toLocaleString('ko-KR')+'원'}</Text>
         {automation?.monthlyMaximumMicros&&automation.monthlyMaximumMicros>0?<>
          <Text style={styles.caption}>한도 도달 현황 (주황선 80% 경고 · 빨간선 100% 리밋)</Text>
          {renderLimitMeter({
           testID:'operations-meter-monthly-spend',
           label:'월 AI 사용액 vs 월 최대액',
           valueText:`${money(budget.costs.estimatedMicros,budget.costs.fxKrwPerUsdMicros)} / ${budget.policy.totalMonthlyBudgetKrw?.toLocaleString('ko-KR')??'-'}원`,
           ratio:budget.costs.estimatedMicros!==null?budget.costs.estimatedMicros/automation.monthlyMaximumMicros:null,
           secondaryRatio:budget.limits.appliedServerLimitMicros!==null?budget.limits.appliedServerLimitMicros/automation.monthlyMaximumMicros:null,
          })}
          {renderLimitMeter({
           testID:'operations-meter-required',
           label:'남은 횟수 대비 필요 예산 vs 월 최대액',
           valueText:`${money(automation.requiredMicros,budget.costs.fxKrwPerUsdMicros)}`,
           ratio:automation.requiredMicros!==null?automation.requiredMicros/automation.monthlyMaximumMicros:null,
          })}
         </>:null}
         {budget.capacity?<>
          {renderLimitMeter({
           testID:'operations-meter-free-daily',
           label:'오늘 무료 일일 횟수 한도',
           valueText:`${budget.capacity.freeDailyUsed.toLocaleString('ko-KR')} / ${budget.capacity.freeDailyLimit.toLocaleString('ko-KR')}회`,
           ratio:budget.capacity.freeDailyUsed/budget.capacity.freeDailyLimit,
          })}
          <Text testID="operations-capacity-limits" style={styles.caption}>동시 처리 한도 {budget.capacity.globalConcurrencyLimit}건 · 전체 일일 {budget.capacity.globalDailyUsed}/{budget.capacity.globalDailyLimit}회 · 분당 {budget.capacity.accountRequestsPerMinute}회/계정</Text>
         </>:null}
         {budget.infrastructure.status==='fresh'&&budget.infrastructure.diskUsedGb!=null&&budget.infrastructure.diskCapacityGb?renderLimitMeter({testID:'operations-meter-disk',label:'연결 디스크 사용률',valueText:`${diskSize(budget.infrastructure.diskUsedGb)} / ${diskSize(budget.infrastructure.diskCapacityGb)}`,ratio:budget.infrastructure.diskUsedGb/budget.infrastructure.diskCapacityGb,warnAt:0.9}):null}
        </View>
        <View testID="operations-overview" style={styles.card}><Text style={styles.title}>이번 달 한눈에 보기</Text>
         <View style={styles.grid}>
          <View style={styles.metric}><Text style={styles.caption}>OpenAI 청구</Text><Text testID="operations-actual-cost" style={styles.metricValue}>{usd(view.costs.total)}</Text></View>
          <View style={styles.metric}><Text style={styles.caption}>서버 월 예상</Text><Text style={styles.metricValue}>{money(budget.infrastructure.monthlyEstimateMicros,budget.costs.fxKrwPerUsdMicros)}</Text></View>
          <View style={styles.metric}><Text style={styles.caption}>전체 무료 잔여</Text><Text style={styles.metricValue}>{count(budget.usage.free.remaining)}</Text></View>
          <View style={styles.metric}><Text style={styles.caption}>전체 실구매 잔여</Text><Text style={styles.metricValue}>{count(budget.usage.paidReal?.remaining??budget.usage.paid.remaining)}</Text></View>
          {total?<View style={styles.metric}><Text style={styles.caption}>AI 호출 · 실패</Text><Text style={styles.metricValue}>{`${total.calls}회 · ${total.failure}회`}</Text></View>:null}
          {total?<View style={styles.metric}><Text style={styles.caption}>평균 응답 시간</Text><Text style={styles.metricValue}>{total.calls?(total.latencyMs/total.calls/1000).toFixed(1)+'초':'—'}</Text></View>:null}
         </View>
         {view.operationsDegraded?<Text accessibilityRole="alert" style={styles.caption}>집계 누락 가능</Text>:null}
        </View>
        <TouchableOpacity testID="operations-details-toggle" accessibilityRole="button" accessibilityState={{expanded:showDetails}} style={styles.subToggle} onPress={()=>setShowDetails(v=>!v)}>
         <Text style={styles.title}>상세 운영 · 동기화 · 알림 보기</Text>
         <Icon name={showDetails?'chevron-up':'chevron-down'} size={18} color={colors.muted}/>
        </TouchableOpacity>
        {showDetails?<View testID="operations-details" style={{gap:space.lg}}>
         <View style={styles.card}><Text style={styles.title}>한도 · 공급자 동기화</Text>
          <Text style={styles.caption}>서버 적용 AI 한도 · LIMIT · 이번 달 UTC</Text>
          <Text testID="operations-applied-limit" style={styles.metricValue}>{money(budget.limits.appliedServerLimitMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
          <Text testID="operations-effective-limit" style={ui.body}>남은 횟수 대비 필요 예산 {money(automation?automation.requiredMicros:budget.limits.effectiveLimitMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
          {automation?<>
           <Text testID="operations-target-limit" style={ui.body}>월 상한 내 적용 목표 {money(budget.limits.effectiveLimitMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
           <Text testID="operations-budget-shortfall" style={styles.caption}>필요 예산 부족액 {money(automation.shortfallMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
           <Text testID="operations-sync-state" style={styles.caption}>{syncText}</Text>
           {automation.shortfallMicros!==null&&automation.shortfallMicros>0?<Text style={styles.caption}>월 최대액 때문에 필요한 예산을 모두 적용하지 못했어요. 남은 이용권은 보존됩니다.</Text>:null}
          </>:null}
          <Text style={styles.caption}>월 무료 예산 {budget.policy.freeMonthlyBudgetKrw.toLocaleString('ko-KR')}원 · 안전 여유 {budget.policy.safetyBufferBps/100}%</Text>
          <Text testID="operations-project-limit" style={styles.caption}>{projectText}</Text>
          <Text testID="operations-provider-observation" style={styles.caption}>공급자 조회 금액 {money(budget.provider?.thresholdMicros??null,budget.costs.fxKrwPerUsdMicros)} · 응답 상태 {budget.provider?.enforcement??'unknown'} · {stamp(budget.provider?.observedAtMs??null)}{providerStale?' · 공급자 응답 갱신이 필요합니다.':''}</Text>
          <Text style={styles.caption}>서버 적용 확인 {stamp(budget.limits.serverAppliedAtMs)} · 최근 확인 {stamp(budget.observedAtMs)}</Text>
         </View>
         <View style={styles.card}><Text style={styles.title}>사용량 · 비용 상세</Text>
          <Text style={ui.body}>음성 인식 {count(budget.usage.asrAttempts)} · 답변 생성 {count(budget.usage.generationAttempts)}</Text>
          <Text testID="operations-free-balance" style={ui.body}>무료 사용 {count(budget.usage.free.used)} · 남음 {count(budget.usage.free.remaining)} · 예약 {count(budget.usage.free.reserved)}</Text>
          <Text style={ui.body}>유료 사용 {count(budget.usage.paid.used)} · 남음 {count(budget.usage.paid.remaining)} · 예약 {count(budget.usage.paid.reserved)}</Text>
          <Text testID="operations-real-paid-balance" style={styles.caption}>실구매 남음 {count(budget.usage.paidReal?.remaining??null)} · 예약 {count(budget.usage.paidReal?.reserved??null)}</Text>
          <Text testID="operations-test-paid-balance" style={styles.caption}>테스트 구매 남음 {count(budget.usage.paidTest?.remaining??null)} · 예약 {count(budget.usage.paidTest?.reserved??null)}</Text>
          <View style={styles.divider}/>
          <Text style={styles.caption}>OpenAI 비용 상태: {view.costs.status==='available'?`갱신 ${stamp(view.costs.syncedAtMs)}`:view.costs.status==='stale'?`갱신 지연 · ${stamp(view.costs.syncedAtMs)}`:view.costs.status==='unconfigured'?'연결 필요':'조회 실패'}</Text>
          <Text style={ui.body}>추정 사용액 · 이번 달 UTC {money(budget.costs.estimatedMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
          <Text style={ui.body}>진행 중 예약액 · 전체 기간 {money(budget.costs.reservedMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
          <Text style={ui.body}>실제 구매 잔여 제공 비용 {money(budget.costs.paidLiabilityMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
         </View>
         <View style={styles.card}><Text style={styles.title}>서버 · 연결 디스크 상세</Text>
          <Text style={styles.caption}>서버 월 예상 비용 {money(budget.infrastructure.monthlyEstimateMicros,budget.costs.fxKrwPerUsdMicros)} · {budget.infrastructure.status==='fresh'?'최신':budget.infrastructure.status==='stale'?'갱신 지연':'확인 불가'}</Text>
          <Text style={styles.caption}>서버 비용 확인 {stamp(budget.infrastructure.observedAtMs)} · 유효 시각 {stamp(budget.infrastructure.expiresAtMs)}</Text>
          <Text testID="operations-disk-usage" style={ui.body}>사용량 {diskSize(budget.infrastructure.status==='fresh'?budget.infrastructure.diskUsedGb:null)} / 용량 {diskSize(budget.infrastructure.status==='fresh'?budget.infrastructure.diskCapacityGb:null)}</Text>
          <Text testID="operations-disk-alert" style={styles.caption}>{budget.infrastructure.status==='fresh'&&budget.infrastructure.diskAlert==='disk_90_percent'?'주의: 연결 디스크 사용량 90% 이상':budget.infrastructure.status==='fresh'&&budget.infrastructure.diskAlert==='none'?'연결 디스크 사용량 90% 미만':'디스크 사용 상태 확인 불가'}</Text>
         </View>
         {budget.alerts.length?<View style={styles.card}><Text style={styles.title}>최근 알림</Text>{budget.alerts.slice(0,5).map((a,i)=><Text key={i} style={styles.caption}>{alertNames[a.code]} · {a.delivery==='sent'?'발송 완료':a.delivery==='pending'?'발송 대기':'발송 실패'} · {stamp(a.occurredAtMs)}</Text>)}</View>:null}
         {view.costs.days.length?<View style={styles.card}><View style={styles.row}><Text style={styles.title}>일별 비용</Text><Text style={styles.caption}>UTC</Text></View>{view.costs.days.slice(-7).reverse().map(d=><View style={styles.row} key={d.dateUtc}><Text accessibilityLabel={d.dateUtc+' UTC'} style={ui.body}>{d.dateUtc.slice(5).replace('-','.')}</Text><Text style={styles.value}>{usd(d.amount)}</Text></View>)}</View>:null}
        </View>:null}
        <TouchableOpacity testID="operations-trial-toggle" accessibilityRole="button" accessibilityState={{expanded:trialExpanded}} style={styles.subToggle} onPress={()=>setShowTrial(v=>!v)}>
         <Text style={styles.title}>소액 시험 · 테스트 구매</Text>
         <Icon name={trialExpanded?'chevron-up':'chevron-down'} size={18} color={colors.muted}/>
        </TouchableOpacity>
        {trialExpanded?<View testID="operations-trial" style={styles.card}>
         <Text testID="operations-test-purchase-projection" style={ui.body}>테스트 구매 예상 필요 예산 {money(budget.costs.testPurchaseProjectedMicros??null,budget.costs.fxKrwPerUsdMicros)}</Text>
         {automation?<><Text testID="operations-trial-state" style={ui.body}>{automation.trial.state==='active'?'시험 진행 중':automation.trial.state==='expired'?'시험 시간 만료':automation.trial.state==='stopped'?'시험 종료':'진행 중인 시험 없음'} · 종료 시각 {stamp(automation.trial.expiresAtMs)}</Text>
          <Text style={styles.caption}>시험 승인액 {money(automation.trial.budgetMicros,budget.costs.fxKrwPerUsdMicros)} · 잔여액 {money(automation.trial.remainingMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
          <Text testID="operations-trial-contribution" style={ui.body}>시험 반영 요청액 (월 최대액 적용 전) {money(automation.trial.projectedMicros,budget.costs.fxKrwPerUsdMicros)}</Text>
          {automation.trial.state==='active'?<ActionButton testID="operations-trial-stop" label="시험 종료" variant="quiet" disabled={busy||reauthNeeded||automation.syncState!=='idle'} onPress={()=>changeTrial('stop')}/>:<><Text style={styles.caption}>시험 예산 (원)</Text><TextInput testID="operations-trial-budget-input" accessibilityLabel="시험 예산 원" value={trialBudgetInput} onChangeText={setTrialBudgetInput} keyboardType="number-pad" editable={!busy&&!reauthNeeded&&automation.syncState==='idle'} style={budgetInputStyle}/><Text style={styles.caption}>시험 시간 (분 · 최대 60분)</Text><TextInput testID="operations-trial-minutes-input" accessibilityLabel="시험 시간 분" value={trialMinutesInput} onChangeText={setTrialMinutesInput} keyboardType="number-pad" editable={!busy&&!reauthNeeded&&automation.syncState==='idle'} style={budgetInputStyle}/><ActionButton testID="operations-trial-start" label="소액 시험 시작" disabled={busy||reauthNeeded||automation.syncState!=='idle'||!policyReady} onPress={()=>changeTrial('start')}/></>}
         </>:<Text style={styles.caption}>소액 시험 연결을 확인해야 시작할 수 있어요.</Text>}
        </View>:null}
       </>:null}
      {!budget?<View style={styles.card}><Text style={styles.caption}>이번 달 OpenAI 비용 · USD</Text><Text testID="operations-actual-cost" style={styles.amount}>{usd(view.costs.total)}</Text>
       <Text style={styles.caption}>{view.costs.status==='available'?`갱신 ${stamp(view.costs.syncedAtMs)}`:view.costs.status==='stale'?`갱신 지연 · ${stamp(view.costs.syncedAtMs)}`:view.costs.status==='unconfigured'?'연결 필요':'조회 실패'}</Text>
      </View>:null}
      {!budget&&total?<View style={styles.card}><View style={styles.row}><Text style={styles.title}>AI 처리</Text><Text style={styles.caption}>최근 32일</Text></View>
       <View style={styles.grid}>{[['호출',total.calls+'회'],['실패',total.failure+'회'],['재시도',total.retries+'회'],['평균 시간',total.calls?(total.latencyMs/total.calls/1000).toFixed(1)+'초':'—']].map(([label,value])=><View key={label} style={styles.metric}><Text style={styles.caption}>{label}</Text><Text style={styles.metricValue}>{value}</Text></View>)}</View>
       {view.operationsDegraded?<Text accessibilityRole="alert" style={styles.caption}>집계 누락 가능</Text>:null}
      </View>:null}
      {!budget&&view.costs.days.length?<View style={styles.card}><View style={styles.row}><Text style={styles.title}>일별 비용</Text><Text style={styles.caption}>UTC</Text></View>{view.costs.days.slice(-7).reverse().map(d=><View style={styles.row} key={d.dateUtc}><Text accessibilityLabel={d.dateUtc+' UTC'} style={ui.body}>{d.dateUtc.slice(5).replace('-','.')}</Text><Text style={styles.value}>{usd(d.amount)}</Text></View>)}</View>:null}
     </>:null}
    </PageScroll></Screen></SafeWindow></SafeAreaProvider></Modal>
  </>;
}
const styles=StyleSheet.create({card:{padding:space.lg,gap:space.sm,borderWidth:0,borderRadius:radius.lg,backgroundColor:designColors.bgSurface,...shadows.card},infoCard:{backgroundColor:designColors.bgCanvas},title:{...type.heading,fontSize:17,color:colors.ink},statusBadge:{...type.heading,fontSize:18,color:colors.primary},amount:{...type.heading,fontSize:34,color:colors.ink},caption:{...type.caption,color:colors.muted,lineHeight:20},issueBox:{padding:space.md,borderRadius:radius.md,backgroundColor:designColors.dangerSoft,borderWidth:0,gap:space.xs},issueText:{...type.caption,color:colors.danger,fontWeight:'700'},okText:{...type.caption,color:colors.success,fontWeight:'700'},subToggle:{padding:space.md,borderWidth:0,borderRadius:radius.lg,backgroundColor:designColors.bgSurface,flexDirection:'row',justifyContent:'space-between',alignItems:'center',...shadows.card},grid:{flexDirection:'row',flexWrap:'wrap',gap:space.md},metric:{width:'45%',paddingVertical:space.sm,gap:space.xs},metricValue:{...type.heading,fontSize:22,color:colors.ink},value:{...type.heading,fontSize:18,color:colors.ink},row:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',flexWrap:'wrap',gap:space.sm,paddingVertical:space.xs},actionGrid:{flexDirection:'row',flexWrap:'wrap',gap:space.sm,paddingVertical:space.xs},editorBox:{gap:space.sm,paddingTop:space.sm},divider:{height:1,backgroundColor:colors.line,marginVertical:space.xs},meterWrap:{gap:space.xs,paddingVertical:2},meterMeta:{...type.caption,color:colors.ink,fontWeight:'700'},meterTrack:{height:10,borderRadius:5,backgroundColor:colors.soft,position:'relative',overflow:'hidden'},meterFill:{height:'100%',borderRadius:5},meterWarnLine:{position:'absolute',top:0,bottom:0,width:2,backgroundColor:'#D97706'},meterSecondaryLine:{position:'absolute',top:0,bottom:0,width:2,backgroundColor:colors.inkSubtle},meterLimitLine:{position:'absolute',top:0,bottom:0,right:0,width:2,backgroundColor:colors.danger}});
