import {backupStatus} from '../services/backupState';
import type {VaultAccountController} from './vaultAccountController';
export type LearningTransferController=Pick<VaultAccountController,'snapshot'|'getIdToken'>;
import {canonicalTransferJson,sameLearningTransfer,validateTransferShape,TransferAudio} from './learningTransfer';
type Bridge={selectImport?:(owner:string)=>Promise<{selection:string}>;prepareSelectedImport?:(owner:string,selection:string,password:string)=>Promise<{data:string;digest:string}>;cancelSelectedImport?:(selection:string)=>Promise<void>;fingerprintSources?:(data:string,audio:string,owner:string)=>Promise<string>;exportFile(data:string,audio:string,owner:string,password:string):Promise<boolean>;prepareImport(owner:string,password:string):Promise<{data:string;digest:string}>;verifyImportSources(audio:string,owner:string,digest:string):Promise<boolean>;materializeImport(owner:string,digest:string):Promise<{audio:TransferAudio[]}>;forgetImport(digest:string):Promise<void>};
const native=():Bridge=>{const rn=require('react-native');const bridge=rn.Platform.OS==='android'&&rn.NativeModules?.LearningTransfer;if(!bridge)throw Error('TRANSFER_UNAVAILABLE');return bridge;};
async function owner(controller:LearningTransferController){
  const state=controller.snapshot(),session=state.session;
  if(state.phase!=='ready'||!session||!state.account?.emailVerified||session.snapshot.ownerKey==='guest')throw Error('TRANSFER_OWNER_REQUIRED');
  const assert=()=>{session.assertActive();if(controller.snapshot().session!==session||controller.snapshot().generation!==state.generation)throw Error('VAULT_SESSION_STALE');};
  assert();await controller.getIdToken(true);assert();
  return {session,assert};
}
async function fileOwner(controller:LearningTransferController,password:string){
  if(typeof password!=='string'||password.length<12||password.length>128)throw Error('TRANSFER_OWNER_REQUIRED');
  return owner(controller);
}
export type LearningFileSelection=Readonly<{kind:'learning-file-selection'}>;
const selections=new WeakMap<LearningFileSelection,{controller:LearningTransferController;session:object;generation:number;id:string}>();
/** Choose a local file before asking for a password. URI stays native/in-memory. */
export async function selectLocalLearningFile(controller:LearningTransferController):Promise<LearningFileSelection>{
 const bound=await owner(controller),bridge=native();
 if(!bridge.selectImport||!bridge.prepareSelectedImport||!bridge.cancelSelectedImport)throw Error('TRANSFER_UNAVAILABLE');
 const value=await bridge.selectImport(bound.session.snapshot.ownerKey);
 try{
  bound.assert();if(!value||typeof value.selection!=='string'||! /^[a-f0-9-]{36}$/.test(value.selection))throw Error('TRANSFER_INVALID');
  const ticket=Object.freeze({kind:'learning-file-selection' as const});
  selections.set(ticket,{controller,session:bound.session,generation:controller.snapshot().generation,id:value.selection});return ticket;
 }catch(error){if(typeof value?.selection==='string')await bridge.cancelSelectedImport(value.selection).catch(()=>{});throw error;}
}
export async function forgetLocalLearningSelection(selection:LearningFileSelection){
 const value=selections.get(selection);selections.delete(selection);
 if(value)await native().cancelSelectedImport?.(value.id).catch(()=>{});
}
async function openSelected(controller:LearningTransferController,bound:Awaited<ReturnType<typeof owner>>,password:string,selection?:LearningFileSelection){
 if(!selection)return native().prepareImport(bound.session.snapshot.ownerKey,password);
 const value=selections.get(selection);
 if(!value||value.controller!==controller||value.session!==bound.session||value.generation!==controller.snapshot().generation)throw Error('VAULT_SESSION_STALE');
 bound.assert();const prepared=await native().prepareSelectedImport!(bound.session.snapshot.ownerKey,value.id,password);
 try{bound.assert();return prepared;}catch(error){await native().forgetImport(prepared.digest).catch(()=>{});await forgetLocalLearningSelection(selection);throw error;}
}
export async function exportLocalLearning(controller:LearningTransferController,password:string){
  const bound=await fileOwner(controller,password);const snapshot=await bound.session.learning.captureTransfer();bound.assert();
  if(!transferSummary(snapshot).withinLimits)throw Error('TRANSFER_LIMIT_EXCEEDED');
  const fingerprint=await sourceFingerprint(snapshot,bound.session.snapshot.ownerKey).catch(()=>null);bound.assert();
  const saved=await native().exportFile(JSON.stringify(snapshot.data),JSON.stringify(snapshot.audio),bound.session.snapshot.ownerKey,password);bound.assert();
  if(saved!==true)throw Error('TRANSFER_SAVE_UNCONFIRMED');
  let statusRecorded=false;
  if(fingerprint)try{await bound.session.learning.recordBackupSaved(fingerprint);statusRecorded=true;}catch{/* File save already succeeded; metadata failure is reported separately. */}
  bound.assert();return {statusRecorded};
}
export async function restoreLocalLearning(controller:LearningTransferController,password:string,selection?:LearningFileSelection){
  const bound=await fileOwner(controller,password);const prepared=await openSelected(controller,bound,password,selection);
  try{
    bound.assert();
    await controller.getIdToken(true);bound.assert();
    const data=JSON.parse(prepared.data);validateTransferShape(data);
    const preview=await bound.session.learning.previewTransfer(data,prepared.digest);bound.assert();
    if(preview.repeated)return preview;
    const files=await native().materializeImport(bound.session.snapshot.ownerKey,prepared.digest);bound.assert();
    const result=await bound.session.learning.restoreTransfer(data,prepared.digest,files.audio,()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)+'_'+Math.random().toString(36).slice(2));
    bound.assert();return result;
  }finally{await native().forgetImport(prepared.digest).catch(()=>{});if(selection)await forgetLocalLearningSelection(selection);}
}
/** Single-device pre-deletion check. Read-only comparison with this active
 * owner's current logical records and original audio bytes, never a restore.
 * Does not establish successful restoration in a future Play installation. */
export async function verifyLocalLearning(controller:LearningTransferController,password:string,selection?:LearningFileSelection){
  const bound=await fileOwner(controller,password);
  let revision:number|undefined;try{revision=(await bound.session.learning.readBackupState())?.revision??0;}catch{/* Verification still works when status storage is unavailable. */}
  const prepared=await openSelected(controller,bound,password,selection);
  try{
    bound.assert();await controller.getIdToken(true);bound.assert();
    const data=JSON.parse(prepared.data);validateTransferShape(data);
    const current=await bound.session.learning.captureTransfer();bound.assert();
    if(!sameLearningTransfer(data,current.data))throw Error('TRANSFER_SOURCE_CHANGED');
    // Capture the receipt hash before the final byte comparison, so later source edits cannot become the verified fingerprint.
    const fingerprint=await sourceFingerprint(current,bound.session.snapshot.ownerKey).catch(()=>null);bound.assert();
    if(await native().verifyImportSources(JSON.stringify(current.audio),bound.session.snapshot.ownerKey,prepared.digest)!==true)throw Error('TRANSFER_SOURCE_CHANGED');
    const final=await bound.session.learning.captureTransfer();bound.assert();
    if(!sameLearningTransfer(data,final.data))throw Error('TRANSFER_SOURCE_CHANGED');
    let statusRecorded=false;
    if(fingerprint&&revision!==undefined)try{await bound.session.learning.recordBackupVerified(fingerprint,prepared.digest,revision);statusRecorded=true;}catch{/* An intervening save stays unverified; no false latest-file success. */}
    bound.assert();return {counts:Object.fromEntries(Object.entries(data.rows).map(([table,rows])=>[table,rows.length])),statusRecorded};
  }finally{await native().forgetImport(prepared.digest).catch(()=>{});if(selection)await forgetLocalLearningSelection(selection);}
}

export const TRANSFER_REQUIRED_FREE_BYTES=80*1024*1024;
function transferSummary(snapshot:{data:{rows:{user_question_notes:unknown[]}};audio:TransferAudio[]}){
 const bytes=snapshot.audio.reduce((sum,a)=>sum+a.size,0);
 return {notes:snapshot.data.rows.user_question_notes.length,recordings:snapshot.audio.length,bytes,requiredFreeBytes:TRANSFER_REQUIRED_FREE_BYTES,
  withinLimits:snapshot.audio.length<=1024&&snapshot.audio.every(a=>Number.isSafeInteger(a.size)&&a.size>0&&a.size<=8*1024*1024)&&bytes<=12*1024*1024};
}
/** Explicit read-only, fresh-owner check; no password capture, file creation or upload. */
export async function inspectLocalLearning(controller:LearningTransferController){
 const bound=await owner(controller);const snapshot=await bound.session.learning.captureTransfer();bound.assert();return transferSummary(snapshot);
}
export function transferErrorCopy(error:unknown,action:'export'|'restore'|'verify'){
 const rawCode=(error as {code?:unknown})?.code??(error instanceof Error?error.message:'');
 const code=typeof rawCode==='string'?rawCode:'';
 if(code==='TRANSFER_SAVE_UNCONFIRMED')return '파일 저장 완료를 확인하지 못했어요. 저장 위치를 확인한 뒤 파일을 다시 열어 검증해 주세요.';
 if(code==='TRANSFER_CANCELLED')return '파일 선택을 취소했어요.';
 if(code==='TRANSFER_STORAGE_LOW')return '기기 저장 공간이 부족해요. 앱 내부 작업에 80MB 이상 여유 공간이 필요해요. 원래 기록은 그대로예요.';
 if(code==='TRANSFER_LIMIT_EXCEEDED')return '백업 한도를 넘었어요. 녹음당 8MB·전체 12MB까지 가능해요. 일부만 저장하지 않았어요.';
 if(code==='TRANSFER_IO'||code==='TRANSFER_FILE_ACCESS')return '파일을 읽거나 쓰지 못했어요. 선택한 로컬 저장 위치의 접근 권한과 여유 공간을 확인해 주세요.';
 if(code==='TRANSFER_UNSUPPORTED_FORMAT')return '지원하지 않는 백업 형식이에요. 호환되는 앱에서 만든 파일인지 확인해 주세요.';
 if(code==='TRANSFER_TARGET_NOT_EMPTY'||code==='TRANSFER_TARGET_PREFERENCES_EXIST')return '복원할 계정에 이미 기록이나 학습 설정이 있어요. 덮어쓰지 않았어요.';
 if(code==='TRANSFER_SOURCE_CHANGED')return '파일과 현재 기록이 달라요. 자료가 추가되거나 바뀌었다면 새 백업을 저장한 뒤 다시 확인해 주세요.';
 if(code==='TRANSFER_BUSY')return '앞선 파일 작업이 끝난 뒤 다시 시도해 주세요.';
 if(code==='TRANSFER_UNAVAILABLE')return '이 앱에서는 기록 파일 기능을 사용할 수 없어요.';
 if(code==='TRANSFER_OWNER_REQUIRED'||code==='VAULT_SESSION_STALE'||code==='VAULT_ACCESS_DENIED'||code.startsWith('auth/'))return '계정 인증을 다시 확인해 주세요. 원래 기록은 지우지 않았어요.';
 return action==='export'?'기록 파일을 저장하지 못했어요. 기기 저장 공간과 선택한 저장 위치를 확인한 뒤 다시 시도해 주세요. 원래 기록은 그대로예요.':'파일을 열지 못했어요. 같은 계정의 파일인지, 파일 비밀번호와 파일 상태를 확인해 주세요. 원래 기록은 지우지 않았어요.';
}

async function sourceFingerprint(snapshot:{data:unknown;audio:TransferAudio[]},ownerKey:string):Promise<string|null>{
 const bridge=native();if(typeof bridge.fingerprintSources!=='function')return null;
 const value=await bridge.fingerprintSources(canonicalTransferJson(snapshot.data),JSON.stringify(snapshot.audio),ownerKey);
 if(typeof value!=='string'||!/^[a-f0-9]{64}$/.test(value))throw Error('BACKUP_FINGERPRINT_INVALID');return value;
}
/** Read-only local freshness check. No file picker, export, restore or server upload. */
export async function readLocalBackupStatus(controller:LearningTransferController){
 const bound=await owner(controller),receipt=await bound.session.learning.readBackupState();bound.assert();
 const excludedRecordings=(await bound.session.learning.listSubmissions(true)).length;bound.assert();
 if(!receipt)return {...backupStatus(null,null),excludedRecordings};
 const snapshot=await bound.session.learning.captureTransfer();bound.assert();
 if(!transferSummary(snapshot).withinLimits)return {...backupStatus(receipt,'over-limit'),state:'changed' as const,excludedRecordings};
 const fingerprint=await sourceFingerprint(snapshot,bound.session.snapshot.ownerKey);bound.assert();
 const final=await bound.session.learning.captureTransfer();bound.assert();
 return {...backupStatus(receipt,sameLearningTransfer(snapshot.data,final.data)?fingerprint:null),excludedRecordings};
}
