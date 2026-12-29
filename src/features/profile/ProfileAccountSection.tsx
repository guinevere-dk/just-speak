import {EmailLoginDialog} from './EmailLoginDialog';
import {PracticeClassPicker} from '../goals/PracticeClassPicker';
import React,{useEffect,useRef,useState} from 'react';
import {Alert,Image,Text,TouchableOpacity,View} from 'react-native';
import {LogOut} from 'lucide-react-native';
import {ActionButton,Icon,ui} from '../../ui/primitives';
import {AppButton,SurfaceCard} from '../../components/ui';
import type {AccountViewState,VaultAccountController} from '../../accounts/vaultAccountController';
import {getAccountDevelopmentFlags} from '../../config/accountDevelopment';
import {isIosPlatform} from '../../config/storePlatformCopy';
import {colors as designColors,iconSpec,spacing} from '../../theme/tokens';
import {colors,radius,space,type} from '../../ui/theme';
import {LoginProviderDialog} from './LoginProviderDialog';
import {authErrorCopy} from '../settings/AccountSection';

/** Login UI only. Legacy unowned-record compatibility stays inside the registry. */
export function ProfileAccountSection({controller,state,mode='summary',loginRequest=0}:{controller?:VaultAccountController;state?:AccountViewState;mode?:'summary'|'settings'|'recovery'|'welcome';loginRequest?:number}){
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [loginOpen,setLoginOpen]=useState(false),[emailOpen,setEmailOpen]=useState(false);
  const loginVisible=useRef(false);
  const closeLogin=()=>{loginVisible.current=false;setLoginOpen(false);};
  const lock=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const account=state?.account,configured=!!controller&&state?.configured===true;
  const flags=getAccountDevelopmentFlags();
  const google=configured&&flags.googleEnabled;
  const apple=configured&&isIosPlatform()&&Boolean((flags as {appleEnabled?:boolean}).appleEnabled);
  const current=()=>alive.current&&!!controller&&controller.snapshot().generation===state?.generation;
  const handledLoginRequest=useRef(0);
  useEffect(()=>{
    if((mode!=='summary'&&mode!=='welcome')||loginRequest<=handledLoginRequest.current)return;
    handledLoginRequest.current=loginRequest;
    if(!account&&state?.phase==='ready'&&current()&&!lock.current){loginVisible.current=true;setLoginOpen(true);}
  },[loginRequest,mode,state?.generation]);
  const run=async(action:()=>Promise<void>)=>{
    if(lock.current||!current())return;lock.current=true;setBusy(true);setMessage('');
    try{await action();}catch(error){if(current())setMessage(authErrorCopy(error));}
    finally{lock.current=false;if(alive.current)setBusy(false);}
  };
  const logout=()=>{if(lock.current||!controller||!current())return;Alert.alert('로그아웃할까요?','이 계정의 자료는 기기에 보존됩니다. 같은 계정으로 로그인하면 다시 볼 수 있어요.',[
    {text:'취소',style:'cancel'},{text:'로그아웃',onPress:()=>void run(()=>controller.logout())}
  ]);};
  const logoutButton=<ActionButton testID="profile-logout" label="로그아웃" variant="quiet" disabled={!controller} busy={busy} onPress={logout}/>;
  const signIn=()=>void run(()=>controller!.signInGoogle());
  const signInApple=()=>void run(()=>controller!.signInApple!());
  const welcomeProvider=(provider:'google'|'apple'|'email')=>{
    if(!current()||lock.current||!configured||(provider==='google'&&!google)||(provider==='apple'&&!apple))return;
    if(provider==='email')setEmailOpen(true);
    else if(provider==='apple')signInApple();
    else signIn();
  };
  const appleProviderOption={id:'apple',label:'Apple로 로그인',disabled:!apple||busy,
    icon:()=> <Text style={styles.appleGlyph} accessible={false}>{'\uF8FF'}</Text>,
    onPress:()=>{if(apple&&loginVisible.current&&current()&&!lock.current){closeLogin();signInApple();}}};
  const googleProviderOption={id:'google',label:'Google로 로그인',disabled:!google||busy,
    icon:()=> <Image source={require('../../../assets/auth/google-g.png')} style={{width:28,height:28}} resizeMode="contain" accessible={false}/>,
    onPress:()=>{if(google&&loginVisible.current&&current()&&!lock.current){closeLogin();signIn();}}};
  const emailProviderOption={id:'email',label:'이메일로 로그인',disabled:!configured||busy,
    icon:()=> <Icon name="mail" size={28} color={colors.ink}/>,
    onPress:()=>{if(configured&&loginVisible.current&&current()&&!lock.current){closeLogin();setEmailOpen(true);}}};
  if(mode==='settings')return account?<View testID="settings-logout-section" style={styles.logoutSection}>
    <AppButton testID="profile-logout" label="로그아웃" variant="ghost" size="md" leftIcon={<LogOut size={18} strokeWidth={iconSpec.strokeWidth} color={designColors.textSecondary} accessible={false}/>} disabled={!controller} busy={busy} onPress={logout} style={styles.logoutButton}/>
    {message?<Text accessibilityRole="alert" style={ui.body}>{message}</Text>:null}
  </View>:null;
  const content=<>
    {mode==='welcome'&&!account?<View testID="welcome-login-options" style={{gap:space.lg}}>
      {apple?<TouchableOpacity testID="welcome-apple-login" accessibilityRole="button" accessibilityLabel="Apple로 로그인" accessibilityState={{disabled:!apple||busy,busy}} disabled={!apple||busy} onPress={()=>welcomeProvider('apple')} style={[styles.appleButton,(!apple||busy)&&{opacity:0.45}]}>
        <Text style={styles.appleButtonGlyph} accessible={false}>{'\uF8FF'}</Text>
        <Text style={styles.appleButtonText}>Apple로 로그인</Text>
      </TouchableOpacity>:null}
      <ActionButton testID="welcome-email-login" label="메일로 로그인" icon="mail" disabled={!configured} busy={busy} onPress={()=>welcomeProvider('email')}/>
      <View style={{alignItems:'center',gap:space.md,paddingTop:space.sm}}>
        <Text testID="welcome-simple-login-label" style={ui.muted}>간편 로그인</Text>
        <TouchableOpacity testID="welcome-google-login" accessibilityRole="button" accessibilityLabel="Google로 로그인" accessibilityState={{disabled:!google||busy,busy}} disabled={!google||busy} onPress={()=>welcomeProvider('google')} style={[styles.googleButton,(!google||busy)&&{opacity:0.45}]}>
          <Image source={require('../../../assets/auth/google-g.png')} style={{width:28,height:28}} resizeMode="contain" accessible={false}/>
        </TouchableOpacity>
      </View>
    </View>:<View style={styles.identity}>
      <View style={{flex:1,minWidth:0,gap:space.xs}}>
        {account?<><View style={{flexDirection:'row',alignItems:'center',gap:space.sm}}><Text testID="profile-account-display" style={[styles.name,{flex:1,minWidth:0}]}>{account.email||'로그인된 계정'}</Text><PracticeClassPicker/></View>
          <Text testID="profile-account-method" style={styles.email}>{account.providers?.includes('apple.com')?'Apple로 연결됨':account.providers?.includes('google.com')?'Google로 연결됨':account.providers?.includes('password')?'이메일로 연결됨':'로그인됨'}</Text>
        </>:<AppButton testID="profile-login-open" label="로그인" variant="secondary" style={{alignSelf:'flex-end',minWidth:104,paddingHorizontal:space.xl,maxWidth:'100%'}} busy={busy} onPress={()=>{if(!lock.current){loginVisible.current=true;setLoginOpen(true);}}}/>}
      </View>
    </View>}
    <LoginProviderDialog visible={loginOpen&&!account} onClose={closeLogin} providers={apple?[appleProviderOption,googleProviderOption,emailProviderOption]:[googleProviderOption,emailProviderOption]}/>
    {emailOpen&&!account?<EmailLoginDialog visible controller={controller} state={state} onClose={()=>setEmailOpen(false)}/>:null}
    {account&&account.emailVerified!==true?<>
      <Text accessibilityRole="header" style={ui.heading}>이메일을 인증해 주세요</Text>
      <Text testID="profile-verification-status" style={ui.muted}>{state?.verificationMailStatus==='sent'?'인증 메일을 보냈어요. 메일의 링크를 연 뒤 아래 버튼을 눌러 주세요.':state?.verificationMailStatus==='failed'?'가입은 완료됐지만 인증 메일을 보내지 못했어요. 다시 받아 주세요.':'인증 메일을 받아 이메일 주소를 확인해 주세요.'}</Text>
      <ActionButton testID="profile-refresh-auth" label="인증 완료했어요" disabled={!controller} busy={busy} onPress={()=>void run(()=>controller!.reloadVerification())}/>
      <ActionButton testID="profile-send-auth-email" label={state?.verificationMailStatus==='sent'?'인증 메일 다시 받기':'인증 메일 받기'} variant="quiet" disabled={!controller} busy={busy} onPress={()=>void run(()=>controller!.sendEmailVerification())}/>
    </>:null}
    {state?.phase==='error'?<><Text accessibilityRole="alert" style={ui.body}>계정을 확인하지 못했어요.</Text><ActionButton testID="profile-auth-retry" label="다시 확인" variant="secondary" disabled={!controller} busy={busy} onPress={()=>void run(()=>controller!.restore())}/></>:null}
    {mode==='recovery'?<><Text style={ui.muted}>기록은 기기에 보존돼요. 다른 계정을 사용하려면 로그아웃한 뒤 다시 로그인해 주세요.</Text>{logoutButton}</>:null}
    {message||state?.authError?<Text accessibilityRole="alert" style={ui.body}>{message||authErrorCopy({code:state?.authError})}</Text>:null}
  </>;
  return mode==='welcome'?<View style={{gap:space.lg}} testID="profile-account">{content}</View>:<SurfaceCard style={styles.card} testID="profile-account">{content}</SurfaceCard>;
}
const styles={
  ageCheck:{minHeight:44,flexDirection:'row' as const,alignItems:'center' as const,gap:space.sm},
  googleButton:{width:64,height:64,borderRadius:radius.full,borderWidth:1,borderColor:colors.line,backgroundColor:colors.surface,alignItems:'center' as const,justifyContent:'center' as const},
  appleButton:{minHeight:50,borderRadius:radius.md,paddingHorizontal:space.lg,paddingVertical:space.md,backgroundColor:'#000000',flexDirection:'row' as const,alignItems:'center' as const,justifyContent:'center' as const,gap:space.sm},
  appleButtonGlyph:{color:'#FFFFFF',fontSize:18,lineHeight:20},
  appleButtonText:{color:'#FFFFFF',fontSize:15,lineHeight:22,fontWeight:'600' as const},
  appleGlyph:{color:'#000000',fontSize:26,lineHeight:28},
  card:{padding:spacing.xl,gap:spacing.lg},
  logoutSection:{alignItems:'center' as const,gap:spacing.xs,paddingTop:spacing.xs},
  logoutButton:{alignSelf:'center' as const},
  identity:{flexDirection:'row' as const,alignItems:'center' as const,gap:space.lg},
  name:{...type.body,fontWeight:'600' as const,color:colors.ink,flexShrink:1},
  email:{...type.small,color:colors.muted,flexShrink:1},
};
