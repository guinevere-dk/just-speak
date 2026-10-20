import React,{useEffect,useRef,useState} from 'react';
import {Modal,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {Screen,ScreenHeader,PageScroll,ActionButton,ui} from '../ui/primitives';
import {LearningTransferSection,localLearningFiles} from '../features/settings/LearningTransferSection';
import type {LearningFileSelection} from '../accounts/learningTransferService';
/** Explicit synthetic UI only. Never opens an account, native bridge, database or file. */
export function BackupFlowPreview({openRequest=0,hideEntry=false}:{openRequest?:number;hideEntry?:boolean}={}){
 const [open,setOpen]=useState(false),[picker,setPicker]=useState(false);
 useEffect(()=>{if(openRequest>0)setOpen(true);},[openRequest]);
 const decision=useRef<{resolve:(s:LearningFileSelection)=>void;reject:(e:Error)=>void}|null>(null);
 const controller=useRef({snapshot:()=>({phase:'ready',generation:1,account:{emailVerified:true},session:{snapshot:{ownerKey:'DEV synthetic account'}}}),getIdToken:async()=>{throw Error('DEV_AUTH_FORBIDDEN');}});
 const operations={...localLearningFiles,readLocalBackupStatus:async()=>({state:'saved',savedAt:'2026-10-18T13:00:00Z',verifiedAt:null,excludedRecordings:0}),inspectLocalLearning:async()=>({notes:7,recordings:21,bytes:6151975,withinLimits:true}),exportLocalLearning:async()=>({statusRecorded:true}),restoreLocalLearning:async()=>({counts:{user_question_notes:7},repeated:false}),verifyLocalLearning:async()=>({counts:{user_question_notes:7},statusRecorded:true}),forgetLocalLearningSelection:async()=>{},selectLocalLearningFile:()=>new Promise<LearningFileSelection>((resolve,reject)=>{decision.current={resolve,reject};setPicker(true);})} as unknown as typeof localLearningFiles;
 return <>{!hideEntry?<ActionButton testID="dev-backup-preview" label="백업·복원 UI 미리보기" variant="secondary" onPress={()=>setOpen(true)}/>:null}
 {open?<Modal onRequestClose={()=>setOpen(false)}><SafeAreaView style={{flex:1}}><Screen><ScreenHeader title="백업·복원" onBack={()=>setOpen(false)}/><PageScroll><Text style={ui.muted}>DEV 합성 화면 · 실제 저장·복원·인증 없음</Text><LearningTransferSection controller={controller.current as any} state={controller.current.snapshot() as any} operations={operations}/></PageScroll></Screen></SafeAreaView>
 {picker?<Modal onRequestClose={()=>{decision.current?.reject(Error('TRANSFER_CANCELLED'));setPicker(false);}}><SafeAreaView style={{flex:1}}><Screen><ScreenHeader title="파일 선택 미리보기" onBack={()=>{decision.current?.reject(Error('TRANSFER_CANCELLED'));setPicker(false);}}/><PageScroll><Text style={ui.heading}>다운로드 폴더</Text><Text style={ui.muted}>DEV 합성 목록 · 파일을 읽지 않아요</Text><ActionButton testID="dev-backup-pick-file" label="매일 오픽-DEV.verorybackup" onPress={()=>{decision.current?.resolve({kind:'learning-file-selection'});decision.current=null;setPicker(false);}}/></PageScroll></Screen></SafeAreaView></Modal>:null}
 </Modal>:null}</>;
}
