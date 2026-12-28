import React,{useEffect,useMemo,useState} from 'react';
import {BackHandler,Text,View} from 'react-native';
import {BrandLoader} from '../../components/ui/BrandLoader';
import {useFonts} from 'expo-font';
import Feather from '@expo/vector-icons/Feather';
import type {VaultSession} from '../../accounts/localVaultCoordinator';
import {authorizeVaultAudio,createVaultDatabase} from '../../accounts/learningAccess';
import {loadTransferReviewNote} from '../../accounts/transferLearningReview';
import {NotesListScreen} from '../notes/NotesListScreen';
import {PracticeHistory} from '../notes/PracticeHistory';
import {AudioPlayback} from '../../ui/AudioPlayback';
import {AudioService} from '../../services/audioService';
import {ActionButton,PageScroll,Screen,ui} from '../../ui/primitives';

type Selection={noteId:string;recordId:string|null};
export function TransferLearningReview({session,onBack}:{session:VaultSession;onBack:()=>void}){
  const db=useMemo(()=>createVaultDatabase(session),[session]);
  const [fontsLoaded,fontError]=useFonts(Feather.font);
  const [selected,setSelected]=useState<Selection|null>(null);
  const [revoked,setRevoked]=useState(false);
  const back=()=>{AudioService.stopPlayback();if(selected)setSelected(null);else onBack();};
  useEffect(()=>{
    const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{back();return true;});
    return()=>subscription.remove();
  },[selected,onBack]);
  useEffect(()=>{
    let off=()=>{};
    try{off=session.onInvalidate(()=>{AudioService.stopPlayback();setRevoked(true);});}
    catch{AudioService.stopPlayback();setRevoked(true);}
    return()=>{off();AudioService.stopPlayback();};
  },[session]);
  if(revoked)return <Screen><Text style={ui.body}>계정 인증 상태가 바뀌었어요. 백업 화면에서 다시 확인해 주세요.</Text><ActionButton label="백업 화면으로 돌아가기" onPress={onBack}/></Screen>;
  return <Screen testID="transfer-learning-review">
    <ActionButton testID="transfer-review-back" label={selected?'답변노트 목록으로 돌아가기':'백업 화면으로 돌아가기'} variant="quiet" onPress={back}/>
    {!fontsLoaded&&!fontError?<BrandLoader centered size="small"/>:selected?
      <TransferReviewDetail key={selected.noteId+':'+selected.recordId} session={session} selection={selected} db={db}/>:
      <NotesListScreen db={db} userId={session.snapshot.profileId} active refresh={0}
        onSelectNote={(noteId,recordId)=>{AudioService.stopPlayback();setSelected({noteId,recordId});}} onGoHome={onBack}/>}
  </Screen>;
}
export function TransferReviewDetail({session,selection,db}:{session:VaultSession;selection:Selection;db:ReturnType<typeof createVaultDatabase>}){
  const [data,setData]=useState<Awaited<ReturnType<typeof loadTransferReviewNote>>|null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let alive=true;
    void loadTransferReviewNote(session,selection.noteId,selection.recordId).then(result=>{session.assertActive();if(alive)setData(result);}).catch(()=>{if(alive)setFailed(true);});
    return()=>{alive=false;};
  },[session,selection.noteId,selection.recordId]);
  if(failed)return <Text style={ui.body}>답변을 불러오지 못했어요. 목록에서 다시 열어 주세요.</Text>;
  if(!data)return <BrandLoader centered size="small"/>;
  return <PageScroll testID="transfer-review-detail"><View style={ui.section}>
    <Text style={ui.heading}>{data.answer?.title_ko??'이전 질문노트'}</Text>
    {data.answer?<>
      <Text style={ui.body}>{data.answer.prompt_en}</Text>
      <Text style={ui.muted}>읽기 {data.answer.reading_count}회 · 말하기 {data.answer.speaking_count}회</Text>
      <Text style={ui.heading}>저장된 대본</Text>
      <Text style={ui.body}>{data.script?.content??'저장된 대본이 없어요.'}</Text>
      <Text style={ui.heading}>내 녹음</Text>
      {data.audio?<AudioPlayback asset={data.audio} authorize={asset=>authorizeVaultAudio(db,asset)}/>:
        <Text style={ui.muted}>이 답변에 연결된 녹음이 없어요.</Text>}
    </>:null}
    <PracticeHistory db={db} noteId={selection.noteId} recordId={data.answer?.id} active legacy={!data.answer}/>
  </View></PageScroll>;
}
