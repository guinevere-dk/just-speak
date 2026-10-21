import {AccountSettingsPreview} from './AccountSettingsPreview';
import {BackupFlowPreview} from './BackupFlowPreview';
import {RecordedControlsPreview} from './RecordedControlsPreview';
import {StoredSubmissionList} from '../features/notes/StoredSubmissionList';
import {FeedbackFlowPreview} from './FeedbackFlowPreview';
import React,{useMemo,useState} from 'react';
import {StatusBar,Text,View} from 'react-native';
import type {VaultSession} from '../accounts/localVaultCoordinator';
import {AccountStatusHeader} from '../features/profile/AccountStatusHeader';
import {SavedRecordingFeedback} from '../features/notes/SavedRecordingFeedback';
import {ActionButton,PageScroll,ui} from '../ui/primitives';
import {space} from '../ui/theme';
import {ReportSafetyPreview} from './ReportSafetyPreview';
import {LoginAgeDialog} from '../features/profile/AgeEligibility';
import {ProfileMembershipSection} from '../features/profile/ProfileMembershipSection';
import type {AccountExperienceHandle} from '../accounts/accountExperience';
import {createVaultDatabase} from '../accounts/learningAccess';
import {PracticeGoalProvider} from '../features/goals/PracticeGoalContext';
import {PracticeClassPicker} from '../features/goals/PracticeClassPicker';

/** DEV presentation only. The real guest vault is never reclassified. There is
 * no AccountExperience/auth provider; feedback returns before any DB or network
 * operation. Numbers/identity are labelled synthetic, never real entitlements.
 * The goal picker alone reads/writes the active DEV guest vault for native QA. */
export function LearningAccountPreview({vault}:{vault:VaultSession}){
 const goalDatabase=useMemo(()=>createVaultDatabase(vault),[vault]);
 const [age,setAge]=useState(false);
 const [mode,setMode]=useState<'ready'|'zero'|'loading'|'error'>('ready');
 const preview={state:{phase:mode==='loading'?'connecting':mode==='error'?'error':'ready',busy:mode==='loading',error:mode==='error',message:mode==='error'?'계정 서비스를 확인하지 못했어요. 다시 확인해 주세요.':null,allowance:mode==='ready'||mode==='zero'?{plan:'free',remaining:mode==='zero'?0:3,total:3}:null},controller:{connect:async()=>{setMode('loading');},refresh:async()=>{setMode('loading');},cancelPurchaseReview:()=>{}}} as unknown as AccountExperienceHandle;
 return <PracticeGoalProvider db={goalDatabase} userId={vault.snapshot.profileId}><View testID="dev-learning-account-preview" style={{flex:1}}><StatusBar barStyle="dark-content"/>
  <AccountStatusHeader identity={{displayName:'DEV 사용자',email:'qa@example.invalid'}} remaining={mode==='ready'?3:mode==='zero'?0:null} loading={mode==='loading'} error={mode==='error'} onRetry={()=>setMode('loading')}/>
  <PageScroll contentContainerStyle={{gap:space.md}}>
   <Text style={ui.muted}>합성 표시 상태 · 인증·전송 비활성</Text>
   <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
    <Text style={ui.muted}>qa@example.invalid · 반 선택 점검</Text><PracticeClassPicker/>
   </View>
   <AccountSettingsPreview/>
   <BackupFlowPreview/>
   <RecordedControlsPreview/>
   <FeedbackFlowPreview/>
   <StoredSubmissionList items={[{jobId:'learning_dev_presentation',question:'DEV sample?',topic:'DEV 합성 녹음',createdAt:'dev',stage:'answer_pending',readyToSave:false,archived:true}]} onOpen={()=>{}}/>
   <ReportSafetyPreview/>
   <View style={{flexDirection:'row',flexWrap:'wrap',gap:space.sm}}>
    <ActionButton testID="dev-count-ready" label="3회 표시" variant="secondary" onPress={()=>setMode('ready')}/>
    <ActionButton testID="dev-count-zero" label="0회 표시" variant="secondary" onPress={()=>setMode('zero')}/>
    <ActionButton testID="dev-count-loading" label="조회 중 표시" variant="secondary" onPress={()=>setMode('loading')}/>
    <ActionButton testID="dev-count-error" label="조회 실패 표시" variant="secondary" onPress={()=>setMode('error')}/>
   </View>
   <ActionButton label="연령 창 미리보기" variant="quiet" onPress={()=>setAge(true)}/>
   <ProfileMembershipSection experience={preview} authenticated/>
   <LoginAgeDialog visible={age} onClose={()=>setAge(false)} onContinue={()=>setAge(false)}/>
   <SavedRecordingFeedback vault={vault} recordId="local_learning_dev_ui_preview" active registerLeaveGuard={()=>{}} onSaved={()=>{}} onPending={()=>{}} onOpenProfile={()=>{}} onOpenSubscription={()=>{}}/>
  </PageScroll>
 </View></PracticeGoalProvider>;
}
