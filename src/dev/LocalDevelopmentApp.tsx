import React,{useEffect,useRef,useState} from 'react';
import {NativeModules,Text,TouchableOpacity,View} from 'react-native';
import {BrandLoader} from '../components/ui/BrandLoader';
import {SafeAreaProvider,initialWindowMetrics} from 'react-native-safe-area-context';
import {SafeWindow} from '../ui/primitives';
import {getDatabase} from '../data/database';
import {openNativeVaultRegistry} from '../accounts/nativeVaultStorage';
import {LocalVaultCoordinator,VaultSession} from '../accounts/localVaultCoordinator';
import {AppContent} from '../../AppMain';

export const DEVELOPMENT_LABEL='매일 오픽 DEV · 로컬 개발';
/** No account provider, server or personal-backup access. Synthetic UI loads only
 * from its explicit development button, without creating account or vault data.
 * Only the separately signed com.justspeak.app.dev native app can enter. */
export function LocalDevelopmentApp(){
  const allowed=__DEV__===true&&NativeModules?.AppBuildInfo?.isDebugBuild===true&&
    NativeModules?.AppBuildInfo?.localFastDevelopmentEnabled===true;
  const [session,setSession]=useState<VaultSession|null>(null);
  const [failed,setFailed]=useState(false);
  const [revision,setRevision]=useState(0),[examples,setExamples]=useState(false),[exampleMessage,setExampleMessage]=useState('');
  const [loginPreview,setLoginPreview]=useState(false);
  const [accountPreview,setAccountPreview]=useState(false);
  const [syntheticPreview,setSyntheticPreview]=useState(false);
  const loadingExamples=useRef(false);
  const [readFaultArmed,setReadFaultArmed]=useState(false);
  const restoreRead=useRef<(()=>void)|null>(null);
  const armReadFailure=()=>{
    if(!allowed||!session||readFaultArmed)return;session.assertActive();
    const repository=session.learning,original=repository.getAnswerItems.bind(repository);
    repository.getAnswerItems=()=>{repository.getAnswerItems=original;restoreRead.current=null;setReadFaultArmed(false);return Promise.reject(Error('LOCAL_DEV_EXPECTED_READ_FAILURE'));};
    restoreRead.current=()=>{repository.getAnswerItems=original;};setReadFaultArmed(true);
  };
  const addExamples=async()=>{
    if(!session||examples||loadingExamples.current)return;
    loadingExamples.current=true;setExampleMessage('테스트 자료 준비 중');
    try{const result=await (require('./loadLocalDevelopmentExamples') as typeof import('./loadLocalDevelopmentExamples')).loadLocalDevelopmentExamples(session);
      setExamples(true);setExampleMessage('예시 노트 '+result.notes+'개 · 답변 '+result.answers+'개 · 합성 오디오');setRevision(value=>value+1);
    }catch{setExampleMessage('테스트 자료를 추가하지 못했어요. 기존 자료는 유지됩니다.');}
    finally{loadingExamples.current=false;}
  };
  useEffect(()=>{
    if(!allowed)return;
    let alive=true,current:VaultSession|null=null,close:(()=>Promise<void>)|undefined;
    void(async()=>{
      try{
        const db=await getDatabase();
        const storage=await openNativeVaultRegistry(db,()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2));
        close=storage.close;
        current=await new LocalVaultCoordinator(storage.registry,storage.audio).guest();
        if(alive){setSession(current);const rows=await current.learning.getAnswerItems();if(alive&&rows.filter(row=>row.id.startsWith('dev-ui-')).length===3){setExamples(true);setExampleMessage('개발용 예시 자료 · 합성 오디오');}}
        else{current.invalidate();await close();}
      }catch{current?.invalidate();await close?.().catch(()=>{});if(alive)setFailed(true);}
    })();
    return()=>{alive=false;restoreRead.current?.();current?.invalidate();if(current)void close?.().catch(()=>{});};
  },[allowed]);
  const SyntheticPreview=allowed&&session&&syntheticPreview?require('./SyntheticAccountPreview').SyntheticAccountPreview:null;
  const AccountPreview=allowed&&accountPreview?require('./LearningAccountPreview').LearningAccountPreview:null;
  const LoginPreview=allowed&&loginPreview?require('../features/profile/LoginStartScreen').LoginStartScreen:null;
  const LoginAccount=allowed&&loginPreview?require('../features/profile/ProfileAccountSection').ProfileAccountSection:null;
  return <SafeAreaProvider initialMetrics={initialWindowMetrics}><SafeWindow>
    <View style={{paddingHorizontal:12,paddingVertical:6,backgroundColor:'#e3efff'}}>
      <Text testID="local-development-label" style={{color:'#123b66',fontSize:12}}>{DEVELOPMENT_LABEL}</Text>
      {allowed&&session&&!syntheticPreview?<>{examples?<Text style={{color:'#123b66',fontSize:12}}>{exampleMessage}</Text>:<TouchableOpacity accessibilityRole="button" accessibilityLabel="테스트 자료 추가" testID="dev-load-examples" onPress={()=>void addExamples()} style={{paddingVertical:8}}><Text style={{color:'#123b66',fontSize:12}}>{exampleMessage||'테스트 자료 추가'}</Text></TouchableOpacity>}</>:null}
      {allowed&&session&&!syntheticPreview?<TouchableOpacity accessibilityRole="button" accessibilityLabel={loginPreview?'일반 DEV로 돌아가기':'로그인 화면 미리보기'} testID="dev-preview-login" onPress={()=>{setAccountPreview(false);setLoginPreview(value=>!value);}} style={{paddingVertical:6}}><Text style={{color:'#123b66',fontSize:12}}>{loginPreview?'일반 DEV로 돌아가기':'로그인 화면 미리보기'}</Text></TouchableOpacity>:null}
      {allowed&&session&&!syntheticPreview?<TouchableOpacity accessibilityRole="button" accessibilityLabel={accountPreview?'학습 화면으로 돌아가기':'계정·피드백 UI 미리보기'} testID="dev-preview-account" onPress={()=>{setLoginPreview(false);setAccountPreview(value=>!value);}} style={{paddingVertical:6}}><Text style={{color:'#123b66',fontSize:12}}>{accountPreview?'학습 화면으로 돌아가기':'계정·피드백 UI 미리보기'}</Text></TouchableOpacity>:null}
      {allowed&&session&&!syntheticPreview&&examples?<TouchableOpacity accessibilityRole="button" accessibilityLabel="다음 자료 조회 오류 1회 점검" testID="dev-arm-read-failure" disabled={readFaultArmed} onPress={armReadFailure} style={{paddingVertical:6}}><Text style={{color:'#123b66',fontSize:12}}>{readFaultArmed?'다음 조회 오류 점검 준비됨':'조회 실패·재시도 점검(1회)'}</Text></TouchableOpacity>:null}
      {allowed&&session&&!syntheticPreview?<TouchableOpacity accessibilityRole="button" testID="dev-preview-synthetic" onPress={()=>{setLoginPreview(false);setAccountPreview(false);setSyntheticPreview(true);}} style={{paddingVertical:8}}><Text>QA SYNTHETIC 미리보기</Text></TouchableOpacity>:null}
    </View>
    {!allowed?<Text>개발 전용 앱에서만 열 수 있어요.</Text>:failed?<Text>개발 자료를 열지 못했어요. 자료는 유지됩니다.</Text>:
      session?syntheticPreview&&SyntheticPreview?<SyntheticPreview onClose={()=>setSyntheticPreview(false)}/>:accountPreview&&AccountPreview?<AccountPreview vault={session}/>:loginPreview&&LoginPreview&&LoginAccount?<LoginPreview accountSection={<LoginAccount mode="welcome"/>}/>:<AppContent key={revision} vault={session} localOnly/>:<BrandLoader centered size="large"/>}
  </SafeWindow></SafeAreaProvider>;
}
