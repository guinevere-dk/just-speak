import React,{useEffect,useRef,useState} from 'react';
import {Linking,Modal,Text,TouchableOpacity,View} from 'react-native';
import {SafeAreaProvider,SafeAreaView} from 'react-native-safe-area-context';
import {ActionButton,Icon,PageScroll,Screen,ui} from '../../ui/primitives';
import {AppButton,DocumentHeader} from '../../components/ui';
import {colors as designColors,spacing} from '../../theme/tokens';
import {colors,space} from '../../ui/theme';
import type {AccountExperienceHandle} from '../../accounts/accountExperience';
import {ACCOUNT_DELETION_COPY as copy,accountDeletionMailto} from '../../config/accountDeletion';
import {isIosPlatform} from '../../config/storePlatformCopy';
/** Initiates a request only. No local file deletion, logout, checkout or provider deletion on mount. */
export function AccountDeletionSection({experience,menuRow=false,onOpenBackup,onOpenBilling,onReauthenticateApple}:{experience?:AccountExperienceHandle;menuRow?:boolean;onOpenBackup?:()=>void;onOpenBilling?:()=>void;onReauthenticateApple?:()=>Promise<string>}){
 const [open,setOpen]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[details,setDetails]=useState(false);
 const pending=useRef(false),alive=useRef(true),current=useRef(experience?.controller);current.current=experience?.controller;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 const openDialog=()=>{setMessage('');setDetails(false);setOpen(true);};
 const closeDialog=()=>setOpen(false);
 const leavingForNavigation=useRef(false);
 useEffect(()=>{if(open)leavingForNavigation.current=false;},[open]);
 const goToBilling=()=>{if(!alive.current||pending.current||leavingForNavigation.current||!onOpenBilling)return;leavingForNavigation.current=true;closeDialog();onOpenBilling();};
 const goToBackup=()=>{if(!alive.current||pending.current||leavingForNavigation.current||!onOpenBackup)return;leavingForNavigation.current=true;closeDialog();onOpenBackup();};
 const available=experience?.controller.deletionRequestsAvailable()===true;
 const request=async(email:boolean)=>{
  if(pending.current)return;pending.current=true;setBusy(true);setMessage('');const captured=current.current;
  try{
   if(email){await Linking.openURL(accountDeletionMailto());if(alive.current&&captured===current.current)setMessage('이메일 작성 화면을 열었어요. 메일을 전송해야 요청이 접수됩니다.');}
   else{
    if(!captured||!captured.deletionRequestsAvailable())throw Error();
    let appleAuthorizationCode:string|undefined;
    if(onReauthenticateApple){
     try{appleAuthorizationCode=await onReauthenticateApple();}
     catch(reauthError){
      const code=reauthError&&typeof reauthError==='object'&&'code' in reauthError?String((reauthError as {code:unknown}).code):'';
      if(alive.current&&captured===current.current)setMessage(code==='AUTH_CANCELLED'?'본인 확인을 취소했어요.':'Apple 본인 확인을 마치지 못했어요. 다시 시도해 주세요.');
      return;
     }
     if(!appleAuthorizationCode){
      if(alive.current&&captured===current.current)setMessage('Apple 본인 확인을 마치지 못했어요. 다시 시도해 주세요.');
      return;
     }
    }
    const receipt=await captured.requestDeletion(appleAuthorizationCode);
    if(alive.current&&captured===current.current)setMessage(receipt.status==='completed'?'계정 삭제가 완료되었어요.':'계정 삭제 요청을 접수했어요. 처리 결과는 별도로 확인해 주세요.');
   }
  }catch{if(alive.current&&captured===current.current)setMessage(email?'이메일 앱을 열지 못했어요. 아래 주소로 직접 요청해 주세요.':'요청 접수 여부를 확인하지 못했어요. 다시 확인하거나 이메일로 문의해 주세요.');}
  finally{pending.current=false;if(alive.current)setBusy(false);}
 };
 return <View testID="account-deletion-danger-zone" style={styles.dangerZone}>
  <AppButton testID="account-deletion-open" label="계정 삭제 요청" variant="dangerText" size="md" onPress={openDialog} style={styles.dangerButton}/>
  <Modal testID="account-deletion-dialog" visible={open} animationType="slide" onRequestClose={closeDialog}>
   <SafeAreaProvider><SafeAreaView testID="account-deletion-safe-area" style={ui.fill} edges={['top','bottom','left','right']}>
    <Screen focus>
     <DocumentHeader safeAreaTop={false} title={copy.title} onBack={closeDialog} testID="account-deletion-close" backLabel="계정 설정으로 돌아가기"/>
     <PageScroll testID="account-deletion-scroll" contentContainerStyle={{gap:space.lg}}>
      <Text style={ui.body}>계정과 연결된 서버 자료의 삭제를 요청해요.</Text>
      <View testID="account-deletion-summary" style={[ui.card,{gap:space.md}]}>
       <Text style={ui.body}>필요한 기록은 먼저 백업해 주세요.</Text>
       <Text style={ui.muted}>기기의 노트·녹음·백업 파일은 자동으로 지워지지 않아요.</Text>
       {onOpenBackup?<ActionButton testID="account-deletion-open-backup" label="백업하러 가기" icon="folder" variant="secondary" style={{alignSelf:'stretch'}} disabled={busy} onPress={goToBackup}/>:null}
      </View>
      <View style={{gap:space.sm}}>
       <Text style={ui.muted}>구매한 횟수가 있다면 횟수권·결제에서 잔액과 환불 안내를 확인해 주세요.</Text>
       <ActionButton testID="account-deletion-manage-subscription" label="횟수권·결제 확인" icon="credit-card" variant="secondary" disabled={busy||!onOpenBilling} onPress={goToBilling}/>
       <Text style={ui.muted}>계정 삭제 요청만으로 구매 내역이 자동 환불되지는 않아요.</Text>
      </View>
      <View style={{gap:space.sm}}>
       {available?<ActionButton testID="account-deletion-submit" label="계정 삭제 요청" icon="user-x" busy={busy} disabled={busy} onPress={()=>void request(false)}/>:<ActionButton testID="account-deletion-email" label="이메일로 삭제 요청" icon="mail" busy={busy} disabled={busy} onPress={()=>void request(true)}/>}
       <Text testID="account-deletion-action-hint" style={ui.muted}>{available?'본인 확인 후 처리해요. 요청 접수는 삭제 완료와 달라요.':'계정 이메일을 적어 메일을 보내 주세요. 비밀번호·인증번호·파일은 보내지 마세요.'}</Text>
      </View>
      {message?<Text testID="account-deletion-message" accessibilityLiveRegion="polite" style={ui.body}>{message}</Text>:null}
      <View>
       <TouchableOpacity testID="account-deletion-details-toggle" accessibilityRole="button" accessibilityLabel="자세한 삭제 안내" accessibilityState={{expanded:details}} onPress={()=>setDetails(value=>!value)} style={{minHeight:48,flexDirection:'row',alignItems:'center',gap:space.sm}}>
        <Icon name="info" size={18}/><Text style={[ui.muted,{flex:1}]}>자세한 삭제 안내</Text><Icon name={details?'chevron-up':'chevron-down'} size={18} color={colors.muted}/>
       </TouchableOpacity>
       {details?<View testID="account-deletion-details" style={{gap:space.md,paddingTop:space.sm}}>
        <Text style={ui.muted}>{copy.body}</Text><Text style={ui.muted}>{copy.local}</Text><Text style={ui.muted}>{isIosPlatform()?'현재는 무료 월 3회와 일회성 5·15·30회권을 제공하며 자동결제는 없습니다. 계정 삭제 요청만으로 구매 내역이 환불되거나 남은 구매 횟수의 처리가 확정되지는 않습니다. 남은 횟수와 환불 안내를 먼저 확인해 주세요.':copy.billing}</Text>
        <Text style={ui.muted}>{copy.retained}</Text><Text style={ui.muted}>{copy.email}</Text>
        {available?<ActionButton testID="account-deletion-email" label="이메일로 삭제 요청" icon="mail" variant="secondary" disabled={busy} onPress={()=>void request(true)}/>:null}
        <Text style={ui.muted}>{copy.operator}</Text>
       </View>:null}
      </View>
      <Text testID="account-deletion-contact" selectable style={ui.muted}>{copy.support}</Text>
     </PageScroll>
    </Screen>
   </SafeAreaView></SafeAreaProvider>
  </Modal>
 </View>;
}

const styles={
 dangerZone:{marginTop:spacing.lg,paddingTop:spacing.lg,borderTopWidth:1,borderTopColor:designColors.divider,alignItems:'center' as const},
 dangerButton:{alignSelf:'center' as const},
};


