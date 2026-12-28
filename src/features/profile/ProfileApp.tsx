import {VERORY_REGISTERED_BUSINESS} from '../../config/support';
import {AdminMonitorSection} from '../settings/AdminMonitorSection';
import {AccountBackupScreen} from '../settings/AccountBackupScreen';

import React,{useState} from 'react';

import {Platform,Text} from 'react-native';

import {getNativeBuildInfo,isSupportedAccountPlatform} from '../../config/platformBuildInfo';
import {isIosPlatform} from '../../config/storePlatformCopy';

import {transferWorkspaceAllowed} from '../../accounts/transferWorkspaceNative';

import {AppContent} from '../../../AppMain';

import {ProfileServices} from './ProfileServices';

import {ProfileAccountSection} from './ProfileAccountSection';

import {LoginStartScreen} from './LoginStartScreen';

import type {AccountExperienceConfiguration} from '../../accounts/accountExperience';

import {getDevelopmentAccountCanaryEndpoint} from '../../accounts/accountCanaryDevelopment';

import {ACCOUNT_VERIFICATION_ORIGIN,getAccountVerificationClientEnabled,getAccountAiVerificationEnabled,getAccountBillingEnabled} from '../../config/accountVerificationClient';

import {AccountDeletionSection} from '../settings/AccountDeletionSection';

import {AccountAppBoundary} from '../../accounts/AccountAppBoundary';
import {AppUpdateBoundary} from '../settings/AppUpdateBoundary';

import {AccountAgeSettings} from './AccountAgeSettings';



/** Signed-in sessions connect automatically. Consent, AI requests and checkout

 * retain their own explicit actions and existing server admission policy. */

export function ProfileApp({services}:{services?:AccountExperienceConfiguration}={}){

  const ios=isIosPlatform();

  const [configuration]=useState(()=>{const endpoint=getDevelopmentAccountCanaryEndpoint();return services??(endpoint?{endpoint,billingModel:'credit-packs' as const,billingEnabled:getAccountBillingEnabled()&&endpoint.baseUrl===ACCOUNT_VERIFICATION_ORIGIN,saleReadiness:getAccountBillingEnabled()?{seller:{...VERORY_REGISTERED_BUSINESS},contractDeliveryReady:true as const,statutoryRetentionReady:true as const}:undefined,aiEnabled:getAccountAiVerificationEnabled()&&endpoint.baseUrl===ACCOUNT_VERIFICATION_ORIGIN,aiReportsEnabled:getAccountVerificationClientEnabled()&&endpoint.baseUrl===ACCOUNT_VERIFICATION_ORIGIN,...(ios?{deletionRequestsEnabled:true,allowCanaryDeletionRequests:true}:{})}:undefined);});

  const [transfer,setTransfer]=useState(false);

  const [tab,setTab]=useState<'speaking'|'notes'|'cram'|'vocabulary'|'profile'>('speaking');

  if(!isSupportedAccountPlatform()||!transferWorkspaceAllowed(getNativeBuildInfo(),ios))return <Text>이 빌드에서는 계정 자료를 열 수 없어요.</Text>;

  return <AppUpdateBoundary>{appUpdates=><AccountAppBoundary localProfile render={(session,accountSection,generation,settingsSection,access)=>access?(!access.state.account||session.snapshot.ownerKey==='guest'?<LoginStartScreen key={generation} accountSection={<ProfileAccountSection controller={access.controller} state={access.state} mode="welcome"/>}/>:<ProfileServices controller={access.controller} state={access.state} configuration={configuration}>{experience=>!ios&&transfer?<AccountBackupScreen controller={access.controller} state={access.state} onBack={()=>setTransfer(false)}/>:<AppContent key={generation} appUpdates={appUpdates} vault={session} localOnly accountSection={accountSection} initialTab={experience?.state.phase==='error'?'notes':tab} onTabChange={setTab}

    accountExperience={experience} accountIdentity={access.state.account?{displayName:access.state.account.displayName,email:access.state.account.email}:null} onRequestLogin={access.requestLogin} settingsSection={openBilling=><>{settingsSection}<AccountDeletionSection key={generation} experience={experience} menuRow onOpenBilling={()=>{const now=access.controller.snapshot();if(now.phase!=='ready'||now.generation!==generation||now.session!==session)return;openBilling();}} onOpenBackup={ios?undefined:()=>{const now=access.controller.snapshot();if(now.phase!=='ready'||now.generation!==generation||now.session!==session)return;setTab('profile');setTransfer(true);}} onReauthenticateApple={ios&&access.state.account?.providers?.includes('apple.com')?()=>access.controller.reauthenticateApple():undefined}/><AdminMonitorSection experience={experience} accountAccess={access}/><AccountAgeSettings experience={experience} controller={access.controller} state={access.state}/></>} onOpenTransfer={ios?undefined:()=>{setTab('profile');setTransfer(true);}}/>}</ProfileServices>):null}/>}</AppUpdateBoundary>;

}

