import React,{useEffect,useRef,useState} from 'react';
import {Keyboard,KeyboardAvoidingView,Modal,Platform,ScrollView,Text,TextInput,TouchableOpacity,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {ActionButton,Icon,ModalSafeAreaProvider,ui} from '../../ui/primitives';
import {colors as designColors,shadows} from '../../theme/tokens';
import {colors,radius,space,type} from '../../ui/theme';
import type {AccountViewState} from '../../accounts/vaultAccountController';
import type {LearningFileSelection,LearningTransferController} from '../../accounts/learningTransferService';
import {exportLocalLearning,forgetLocalLearningSelection,inspectLocalLearning,readLocalBackupStatus,restoreLocalLearning,selectLocalLearningFile,transferErrorCopy,verifyLocalLearning} from '../../accounts/learningTransferService';
export const localLearningFiles={exportLocalLearning,forgetLocalLearningSelection,inspectLocalLearning,readLocalBackupStatus,restoreLocalLearning,selectLocalLearningFile,transferErrorCopy,verifyLocalLearning};
type Action='export'|'restore'|'verify';
type Flow={action:Action;generation:number;selection?:LearningFileSelection};
const inputStyle={borderWidth:1,borderColor:colors.line,borderRadius:radius.md,padding:space.md,minHeight:50,minWidth:0,color:colors.ink,fontSize:16};
export function LearningTransferSection({controller,state,mode,requireConsent=false,onBusyChange,operations=localLearningFiles}:{controller:LearningTransferController;state:AccountViewState;mode?:'backup'|'restore';requireConsent?:boolean;operations?:typeof localLearningFiles;onBusyChange?:(busy:boolean)=>void}){
 const [password,setPassword]=useState(''),[confirmation,setConfirmation]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [flow,setFlow]=useState<Flow|null>(null),[details,setDetails]=useState(false);
 const flowRef=useRef<Flow|null>(null),locked=useRef(false),alive=useRef(true),consentRef=useRef(false);
 const [consent,setConsent]=useState(false),[backup,setBackup]=useState<Awaited<ReturnType<typeof readLocalBackupStatus>>|null>(null);
 const [summary,setSummary]=useState<Awaited<ReturnType<typeof inspectLocalLearning>>|null>(null);
 const request=useRef(0);
 const available=state.phase==='ready'&&state.account?.emailVerified===true&&!!state.session&&state.session.snapshot.ownerKey!=='guest';
 const current=(generation:number)=>alive.current&&controller.snapshot().generation===generation;
 const permitted=()=>available&&current(state.generation)&&(!requireConsent||consentRef.current);
 const refreshBackup=(generation:number)=>{
  if(!current(generation)||mode==='restore'||requireConsent&&!consentRef.current)return;
  const ticket=++request.current;
  void operations.readLocalBackupStatus(controller).then(value=>{if(current(generation)&&ticket===request.current)setBackup(value);}).catch(()=>{if(current(generation)&&ticket===request.current)setBackup(null);});
 };
 const clearFlow=()=>{
  const previous=flowRef.current;flowRef.current=null;
  if(previous?.selection)void operations.forgetLocalLearningSelection(previous.selection);
  if(alive.current){setFlow(null);setPassword('');setConfirmation('');}
  if(previous)onBusyChange?.(false);
 };
 const cancel=()=>{if(!locked.current){Keyboard.dismiss();clearFlow();}};
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;request.current++;if(!locked.current)clearFlow();};},[]);
 useEffect(()=>{
  if(!locked.current)clearFlow();setMessage('');setPassword('');setConfirmation('');setSummary(null);setBackup(null);setConsent(false);consentRef.current=false;request.current++;
 },[state.generation]);
 useEffect(()=>{if(available&&(!requireConsent||consent))refreshBackup(state.generation);return()=>{request.current++;};},[available,controller,state.generation,mode,consent,requireConsent]);
 const begin=async(action:Action)=>{
  if(!permitted()||locked.current||flowRef.current||mode==='restore'&&action!=='restore'||mode==='backup'&&action==='restore')return;
  const next:Flow={action,generation:state.generation};flowRef.current=next;setMessage('');setPassword('');setConfirmation('');onBusyChange?.(true);
  if(action==='export'){setFlow(next);return;}
  locked.current=true;setBusy(true);
  try{
   const selection=await operations.selectLocalLearningFile(controller);
   if(!current(next.generation)||flowRef.current!==next||!permitted()){await operations.forgetLocalLearningSelection(selection);clearFlow();return;}
   next.selection=selection;setFlow({...next});
  }catch(error){if(current(next.generation))setMessage(operations.transferErrorCopy(error,action));clearFlow();}
  finally{locked.current=false;if(alive.current)setBusy(false);}
 };
 const run=async()=>{
  const work=flowRef.current;
  if(!work||locked.current||!permitted()||!current(work.generation)||password.length<12||password.length>128||work.action==='export'&&password!==confirmation)return;
  locked.current=true;setBusy(true);const secret=password;let statusConfirmed=true;setPassword('');setConfirmation('');Keyboard.dismiss();request.current++;setBackup(null);
  const report=(value:string)=>{if(current(work.generation))setMessage(value);};
  try{
   if(work.action==='export'){
    const result=await operations.exportLocalLearning(controller,secret);statusConfirmed=result.statusRecorded;
    report(result.statusRecorded?(Platform.OS==='android'&&Number(Platform.Version)>=29?'다운로드 폴더에 저장했어요. 원래 기록은 그대로예요.':'선택한 위치에 저장했어요. 원래 기록은 그대로예요.'):'파일은 저장했어요. 백업 상태는 파일 확인으로 다시 확인해 주세요.');
   }else if(work.action==='restore'){
    const result=await operations.restoreLocalLearning(controller,secret,work.selection);
    report(result.repeated?'이미 복원한 파일이에요. 중복으로 추가하지 않았어요.':`답변노트 ${result.counts.user_question_notes}개와 학습 기록을 복원했어요.`);
   }else{
    const result=await operations.verifyLocalLearning(controller,secret,work.selection);statusConfirmed=result.statusRecorded;
    report(`현재 답변노트 ${result.counts.user_question_notes}개·학습 기록·녹음 원본과 일치해요.${result.statusRecorded?'':' 검증 상태 기록은 확인하지 못했어요.'}`);
   }
  }catch(error){report(operations.transferErrorCopy(error,work.action));}
  finally{locked.current=false;clearFlow();if(alive.current)setBusy(false);if(statusConfirmed)refreshBackup(work.generation);}
 };
 const inspect=async()=>{
  if(!permitted()||locked.current||flowRef.current)return;locked.current=true;setBusy(true);onBusyChange?.(true);const generation=state.generation,ticket=++request.current;setBackup(null);
  try{const value=await operations.inspectLocalLearning(controller),status=await operations.readLocalBackupStatus(controller);if(current(generation)){setSummary(value);if(ticket===request.current)setBackup(status);}}
  catch(error){if(current(generation))setMessage(operations.transferErrorCopy(error,'export'));}
  finally{locked.current=false;onBusyChange?.(false);if(alive.current)setBusy(false);}
 };
 const disabled=!available||busy||!!flow||requireConsent&&!consent;
 const title=flow?.action==='export'?'백업 비밀번호 설정':'백업 비밀번호 입력';
 return <View testID="learning-transfer-section" style={{gap:space.lg}}>
  <View style={{gap:space.xs}}><Text style={ui.heading}>내 기록 보관</Text><View style={{flexDirection:'row',gap:space.sm,alignItems:'center'}}><Icon name="folder" size={16} color={colors.muted}/><Text style={ui.muted}>다운로드 폴더</Text></View></View>
  {!available?<Text style={ui.muted}>로그인한 계정을 확인해 주세요.</Text>:null}
  {requireConsent?<View style={{gap:space.sm}}><Text style={ui.muted}>이 계정의 기록만 이 기기에 저장해요. 복원은 같은 계정의 빈 기록 공간에만 가능해요.</Text><ActionButton testID="transfer-consent" label={consent?'작업 범위 확인 완료':'작업 범위 확인'} variant="quiet" style={{alignSelf:'flex-start'}} disabled={busy||!!flow} onPress={()=>{if(!locked.current){if(flowRef.current)clearFlow();request.current++;setBackup(null);consentRef.current=!consentRef.current;setConsent(consentRef.current);}}}/></View>:null}
  <View style={styles.actions}>
   {mode!=='restore'?<TouchableOpacity testID="transfer-export" accessibilityRole="button" accessibilityLabel="백업하기" accessibilityState={{disabled}} disabled={disabled} onPress={()=>void begin('export')} style={[styles.tile,disabled&&{opacity:.5}]}><Icon name="upload" size={26} color={colors.ink}/><Text style={styles.tileTitle}>백업하기</Text></TouchableOpacity>:null}
   {mode!=='backup'?<TouchableOpacity testID="transfer-import" accessibilityRole="button" accessibilityLabel="복원하기" accessibilityState={{disabled}} disabled={disabled} onPress={()=>void begin('restore')} style={[styles.tile,disabled&&{opacity:.5}]}><Icon name="download" size={26} color={colors.ink}/><Text style={styles.tileTitle}>복원하기</Text></TouchableOpacity>:null}
  </View>
  {mode!=='restore'?<View testID="backup-status" style={{gap:space.xs}}>
   <Text style={ui.muted}>{backup?.savedAt?'최근 백업 '+new Date(backup.savedAt).toLocaleString('ko-KR'):backup?'저장된 백업 없음':'백업 상태 확인 전'}</Text>
   <Text testID="backup-freshness" style={ui.muted}>{backup?.state==='verified'?'현재 기록 · 파일 확인 완료':backup?.state==='changed'?'기록이 바뀌었어요. 새로 백업해 주세요.':backup?.state==='saved'?'저장 완료 · 파일 확인 전':backup?.state==='never'?'아직 확인한 백업이 없어요.':'백업 상태를 확인해 주세요.'}</Text>
   {(backup?.excludedRecordings??0)>0?<Text testID="backup-uncommitted" style={ui.muted}>대기·보관 녹음 {backup?.excludedRecordings}개는 백업에서 제외돼요.</Text>:null}
  </View>:null}
  <View style={{flexDirection:'row',flexWrap:'wrap',gap:space.sm}}>
   {mode!=='restore'?<ActionButton testID="transfer-verify" label="파일 확인" variant="quiet" icon="check-circle" disabled={disabled} style={styles.smallAction} onPress={()=>void begin('verify')}/>:null}
   {mode!=='restore'?<ActionButton testID="transfer-inspect" label="백업 내용" variant="quiet" disabled={disabled} style={styles.smallAction} onPress={()=>void inspect()}/>:null}
   <ActionButton testID="transfer-details" label="안내" variant="quiet" icon="info" style={styles.smallAction} onPress={()=>setDetails(!details)}/>
  </View>
  {summary?<Text testID="transfer-summary" style={ui.muted}>답변노트 {summary.notes} · 녹음 {summary.recordings} · {(summary.bytes/1024/1024).toFixed(1)}MB{summary.withinLimits?'':' · 한도 초과'}{'\n'}작업 공간 80MB 이상 필요</Text>:null}
  {details?<Text style={ui.muted}>답변노트·단어장·참조 녹음을 암호화해 저장해요. 파일과 암호를 함께 보관해 주세요. 암호를 잊으면 복원할 수 없어요. 복원은 같은 계정의 빈 기록 공간에서만 가능해요. 기존 기록과 이전 백업은 덮어쓰지 않아요. 녹음당 8MB·전체 12MB, 작업 공간 80MB 이상이 필요해요. 저장과 파일 확인은 별개예요. Android 9 이하에서는 저장 위치를 직접 선택해 주세요.</Text>:null}
  {message?<Text testID="transfer-message" accessibilityLiveRegion="polite" style={ui.body}>{message}</Text>:null}
  {flow?<Modal transparent animationType="fade" onRequestClose={cancel}>
   <ModalSafeAreaProvider><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==='ios'?'padding':'height'}><SafeAreaView style={styles.overlay}>
    <View style={[styles.dialog,{width:'100%',maxWidth:440,maxHeight:'95%'}]}><ScrollView style={{flexGrow:0}} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{padding:space.xl,gap:space.lg}}>
     <View style={{flexDirection:'row',alignItems:'center',gap:space.sm}}><Text style={[ui.heading,{flex:1}]}>{title}</Text><TouchableOpacity testID="transfer-password-cancel" accessibilityRole="button" accessibilityLabel="비밀번호 입력 취소" disabled={busy} onPress={cancel} style={ui.iconButton}><Icon name="x" size={22} color={colors.ink}/></TouchableOpacity></View>
     <TextInput testID="transfer-password" accessibilityLabel="백업 파일 비밀번호" secureTextEntry autoFocus autoCapitalize="none" autoCorrect={false} autoComplete="off" importantForAutofill="noExcludeDescendants" maxLength={128} editable={!busy} value={password} onChangeText={setPassword} placeholder="비밀번호" style={inputStyle}/>
     {flow.action==='export'?<TextInput testID="transfer-password-confirm" accessibilityLabel="백업 비밀번호 확인" secureTextEntry autoCapitalize="none" autoCorrect={false} autoComplete="off" importantForAutofill="noExcludeDescendants" maxLength={128} editable={!busy} value={confirmation} onChangeText={setConfirmation} placeholder="비밀번호 확인" style={inputStyle}/>:null}
     <Text style={ui.muted}>{flow.action==='export'?'12~128자 · 잊으면 복원할 수 없어요.':flow.action==='restore'?'같은 계정의 비어 있는 기록에 복원해요.':'현재 원본과 비교해요. 기록은 바뀌지 않아요.'}</Text>
     <ActionButton testID="transfer-password-submit" label={flow.action==='export'?'저장':flow.action==='restore'?'복원':'확인'} busy={busy} disabled={password.length<12||flow.action==='export'&&password!==confirmation} onPress={()=>void run()}/>
    </ScrollView></View>
   </SafeAreaView></KeyboardAvoidingView></ModalSafeAreaProvider>
  </Modal>:null}
 </View>;
}
const styles={
 actions:{flexDirection:'row' as const,flexWrap:'wrap' as const,gap:space.md},
 tile:{flexGrow:1,flexBasis:'44%' as const,minWidth:128,minHeight:128,borderRadius:radius.lg,borderWidth:0,backgroundColor:designColors.bgSurface,padding:space.xl,gap:space.lg,alignItems:'flex-start' as const,justifyContent:'center' as const,...shadows.card},
 tileTitle:{...type.subheading,color:colors.ink,flexShrink:1},smallAction:{alignSelf:'flex-start' as const,paddingHorizontal:space.sm},
 overlay:{flex:1,backgroundColor:'#00000055',padding:space.lg,alignItems:'center' as const,justifyContent:'center' as const},
 dialog:{backgroundColor:colors.surface,borderRadius:radius.xl,overflow:'hidden' as const},
};


