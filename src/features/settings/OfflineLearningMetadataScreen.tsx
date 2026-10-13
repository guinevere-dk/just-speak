import React,{useEffect,useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {ActionButton,PageScroll,Screen,ui} from '../../ui/primitives';
import {audioTransferSizeStatus,readLearningMetadata,REFERENCE_ISSUES} from '../../accounts/learningMetadata';
import type {LearningMetadata} from '../../accounts/learningMetadata';
import {learningMetadataDiagnostic} from '../../accounts/learningMetadataDiagnostics';
import type {MetadataDiagnostic} from '../../accounts/learningMetadataDiagnostics';

export function LearningMetadataNumbers({value}:{value:LearningMetadata}){
  const status=audioTransferSizeStatus(value);
  return <View testID="metadata-numbers" style={ui.section}>
    <Text style={ui.body}>로컬 프로필: {value.noteProfiles}개 · 질문 묶음: {value.noteFamilies}개</Text>
    <Text style={ui.body}>답변노트 행: {value.counts.user_question_notes}개 · 제출 답변: {value.counts.question_learning_records}개</Text>
    <Text style={ui.body}>단어장 SQL 집계: {value.wordbook===null?'확인 불가':`${value.wordbook}개`}</Text>
    <Text style={ui.muted}>프로필별 중복 표현을 합친 수예요. SQL의 영문 소문자·공백 처리와 화면 필터에 따라 보이는 단어 수와 다를 수 있어요.</Text>
    <Text style={ui.body}>참조 녹음: {value.referencedAssets}개 · 확인된 파일: {value.referencedAudio.files}개</Text>
    <Text style={ui.body}>참조 녹음 합계: {value.referencedAudio.totalBytes} bytes · 최대: {value.referencedAudio.maxFileBytes} bytes</Text>
    <Text style={ui.body}>참조 파일 누락: {value.referencedAudio.missing}개 · 안전하게 확인 불가: {value.referencedAudio.unsafe}개</Text>
    {value.referenceIssues?REFERENCE_ISSUES.filter(code=>value.referenceIssues![code]>0).map(code=><Text key={code} testID={`reference-issue-${code}`} style={ui.muted}>참조 판정 · {['ASSET_MISSING','URI_MISSING','URI_INVALID','PATH_TRAVERSAL','OUTSIDE_ALLOWED_ROOT'].includes(code)?'REFERENCES':'REFERENCED_AUDIO'} · {code}: {value.referenceIssues![code]}개</Text>):value.referencedAudio.unsafe>0?<Text style={ui.muted}>이전 집계 형식에는 세부 판정 코드가 없어요. 확인 불가 건수의 원인은 미확인입니다.</Text>:null}
    <Text style={ui.body}>녹음 폴더 전체: {value.storedAudio.files}개 · 합계: {value.storedAudio.totalBytes} bytes · 최대: {value.storedAudio.maxFileBytes} bytes</Text>
    <Text style={ui.body}>폴더 파일 누락: {value.storedAudio.missing}개 · 안전하게 확인 불가: {value.storedAudio.unsafe}개</Text>
    <Text style={ui.muted}>{status==='unknown'?'전송 크기 한도 충족 여부를 확인할 수 없어요.':status==='exceeds'?'참조 녹음이 현재 전송 크기 한도를 넘어요.':'확인한 참조 녹음 크기는 현재 한도 안이에요.'} 파일당 8 MiB, 합계 12 MiB, 1,024개 기준이며 전체 백업 가능 여부나 복원 성공을 보장하지 않아요.</Text>
  </View>;
}
export function OfflineLearningMetadataScreen({allowed,onContinue}:{allowed:boolean;onContinue:()=>void}){
  const [busy,setBusy]=useState(false),[value,setValue]=useState<LearningMetadata|null>(null),[failed,setFailed]=useState<MetadataDiagnostic|null>(null);
  const locked=useRef(false),alive=useRef(true),stopped=useRef(false);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  const inspect=async()=>{
    if(!allowed||locked.current||stopped.current)return;locked.current=true;setBusy(true);setFailed(null);setValue(null);
    try{const next=await readLearningMetadata();if(alive.current)setValue(next);}
    catch(error){stopped.current=true;if(alive.current)setFailed(learningMetadataDiagnostic(error));}
    finally{locked.current=false;if(alive.current)setBusy(false);}
  };
  return <Screen><PageScroll testID="offline-metadata-screen"><View style={ui.section}>
    <Text style={ui.heading}>로컬 자료 숫자 확인</Text>
    <Text style={ui.muted}>Debug 검증용 화면 · 로그인 복원 전</Text>
    <Text style={ui.body}>버튼을 누르면 이 앱의 모든 로컬 프로필에 있는 자료 건수와 녹음 파일 크기만 확인해요. 노트·음성 내용이나 계정 정보는 표시하지 않아요. 로그인·백업·업로드는 시작하지 않아요.</Text>
    <ActionButton testID="metadata-inspect" label="건수와 파일 크기 확인" disabled={!allowed||busy||!!failed} busy={busy} onPress={()=>void inspect()}/>
    {!allowed?<Text style={ui.muted}>이 빌드에서는 숫자 확인 기능을 사용할 수 없어요.</Text>:null}
    {failed?<Text testID="metadata-unavailable" accessibilityLiveRegion="polite" style={ui.muted}>기존 자료의 숫자를 확인하지 못했어요. 접근 제한이나 지원하지 않는 DB는 0으로 표시하지 않아요.</Text>:null}
    {failed?<Text testID="metadata-diagnostic" style={ui.muted}>진단 종류: {failed.type} · 단계: {failed.stage} · 코드: {failed.code}</Text>:null}
    {failed?.code==='ACCESS_DENIED'?<Text testID="metadata-access-stop" style={ui.muted}>접근이 거절되어 확인을 중단했어요. 재시도하거나 다른 경로로 접근하지 마세요.</Text>:null}
    {value?<LearningMetadataNumbers value={value}/>:null}
    <Text style={ui.muted}>일반 앱으로 이동하면 기존 로그인 확인과 온라인 요청이 시작될 수 있어요. 숫자 확인만 하려면 여기서 앱을 종료하세요.</Text>
    <ActionButton testID="metadata-continue" label="일반 앱으로 이동" variant="secondary" disabled={busy||!allowed||!!failed} onPress={()=>{if(!locked.current&&!stopped.current&&allowed&&!failed)onContinue();}}/>
  </View></PageScroll></Screen>;
}
