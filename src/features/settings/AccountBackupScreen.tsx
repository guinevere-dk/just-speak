import React,{useEffect,useRef,useState} from 'react';
import {BackHandler} from 'react-native';
import type {VaultAccountController,AccountViewState} from '../../accounts/vaultAccountController';
import {DocumentHeader} from '../../components/ui';
import {PageScroll,Screen} from '../../ui/primitives';
import {LearningTransferSection} from './LearningTransferSection';
/** Reuse the already selected account. Opening this screen never reauthenticates or restores. */
export function AccountBackupScreen({controller,state,onBack}:{controller:VaultAccountController;state:AccountViewState;onBack:()=>void}){
 const busy=useRef(false),[working,setWorking]=useState(false);
 const back=()=>{if(!busy.current)onBack();};
 useEffect(()=>{const off=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});return()=>off.remove();},[onBack]);
 return <Screen focus><DocumentHeader safeAreaTop={false} title="백업·복원" backLabel="설정으로 돌아가기" onBack={back} disabled={working}/><PageScroll><LearningTransferSection controller={controller} state={state} onBusyChange={value=>{busy.current=value;setWorking(value);}}/></PageScroll></Screen>;
}
