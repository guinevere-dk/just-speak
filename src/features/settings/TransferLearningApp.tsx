import React,{useEffect,useState} from 'react';
import {BackHandler,Text} from 'react-native';
import type {VaultSession} from '../../accounts/localVaultCoordinator';
import {AppContent} from '../../../AppMain';
import {AudioService} from '../../services/audioService';
import {QuestionSpeechService} from '../../services/questionSpeechService';
import {ActionButton,Screen,ui} from '../../ui/primitives';

/** Only the already selected capability is handed to the ordinary four tabs.
 * The default AppMain/AccountAppBoundary entry is deliberately never mounted. */
export function TransferLearningApp({session,onBack}:{session:VaultSession;onBack:()=>void}){
  const [revoked,setRevoked]=useState(false);
  useEffect(()=>{
    const stop=()=>{AudioService.stopPlayback();void QuestionSpeechService.stopQuestionSpeech();};
    let off=()=>{};
    try{off=session.onInvalidate(()=>{stop();setRevoked(true);});}
    catch{stop();setRevoked(true);}
    return()=>{off();stop();};
  },[session]);
  useEffect(()=>{
    const back=BackHandler.addEventListener('hardwareBackPress',()=>{if(!revoked)return false;onBack();return true;});
    return()=>back.remove();
  },[revoked,onBack]);
  let active=!revoked;try{session.assertActive();}catch{active=false;}
  if(!active)return <Screen><Text style={ui.body}>계정 인증 상태가 바뀌었어요. 자료 준비 화면에서 다시 확인해 주세요.</Text><ActionButton label="자료 준비 화면으로 돌아가기" onPress={onBack}/></Screen>;
  return <AppContent vault={session} localOnly onExit={onBack}/>;
}
