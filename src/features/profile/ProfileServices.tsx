import React,{useEffect,useState,useSyncExternalStore} from 'react';
import {AppState} from 'react-native';
import {AccountExperience,AccountExperienceConfiguration,AccountExperienceHandle} from '../../accounts/accountExperience';
import type {VaultAccountController,AccountViewState} from '../../accounts/vaultAccountController';
import {androidBillingStore} from '../../commerce/billing/subscriptionClient';
import {androidCreditPackStore,iosCreditPackStore} from '../../commerce/billing/creditPackClient';
import {isIosPlatform} from '../../config/storePlatformCopy';
import {AccountEnrollmentBoundary,EnrollmentLoading} from './AccountEnrollmentBoundary';

/** Connect one verified account session on login/restoration. No automatic consent, AI or checkout. */
export function ProfileServices({controller,state,configuration,children}:{controller:VaultAccountController;state:AccountViewState;configuration?:AccountExperienceConfiguration;children:(value?:AccountExperienceHandle)=>React.ReactNode}){
  const [experience,setExperience]=useState<AccountExperience|undefined>(undefined);
  useEffect(()=>{
    if(!configuration||state.phase!=='ready'||!state.session||!state.account||!state.account.emailVerified){setExperience(undefined);return;}
    const active=new AccountExperience(state.session,state.account,()=>controller.getIdToken(),{...configuration,deferBillingUntilRequested:true,createCreditStore:configuration.createCreditStore??(isIosPlatform()?iosCreditPackStore:androidCreditPackStore),createStore:configuration.createStore??androidBillingStore});
    setExperience(active);
    let current=true;
    // Defer so a superseded session or StrictMode cleanup cannot start work.
    void Promise.resolve().then(()=>{if(current)return active.connect();}).catch(()=>{});
    let previous=AppState.currentState;
    const foreground=AppState.addEventListener('change',value=>{const returned=value==='active'&&previous!=='active';previous=value;if(current&&returned)void active.resume().catch(()=>{});});
    // runAnswer performs the final authoritative balance read. Listening to
    // installation-only beta events here would duplicate that read.
    return()=>{current=false;foreground.remove();active.dispose();};
  },[controller,state.phase,state.session,state.generation,state.account?.issuer,state.account?.subject,state.account?.emailVerified,configuration]);
  return experience&&experience.vault===state.session?<Connected experience={experience} controller={controller} accountState={state} children={children}/>:configuration&&state.account?.emailVerified?<EnrollmentLoading/>:<>{children()}</>;
}
function Connected({experience,controller,accountState,children}:{experience:AccountExperience;controller:VaultAccountController;accountState:AccountViewState;children:(value?:AccountExperienceHandle)=>React.ReactNode}){
  const state=useSyncExternalStore(experience.subscribe,experience.snapshot);
  return <AccountEnrollmentBoundary key={accountState.generation} controller={controller} accountState={accountState} experience={{controller:experience,state}}>{children({controller:experience,state})}</AccountEnrollmentBoundary>;
}
