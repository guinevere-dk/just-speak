import type {VaultAccountController} from './vaultAccountController';
import {validateTransferShape,TransferAudio} from './learningTransfer';
type Bridge={exportFile(data:string,audio:string,owner:string,password:string):Promise<boolean>;prepareImport(owner:string,password:string):Promise<{data:string;digest:string}>;materializeImport(owner:string,digest:string):Promise<{audio:TransferAudio[]}>;forgetImport(digest:string):Promise<void>};
const native=():Bridge=>{const rn=require('react-native');const bridge=rn.Platform.OS==='android'&&rn.NativeModules?.LearningTransfer;if(!bridge)throw Error('TRANSFER_UNAVAILABLE');return bridge;};
async function owner(controller:VaultAccountController,password:string){
  const state=controller.snapshot(),session=state.session;
  if(password.length<12||password.length>128||state.phase!=='ready'||!session||!state.account?.emailVerified||session.snapshot.ownerKey==='guest')throw Error('TRANSFER_OWNER_REQUIRED');
  const assert=()=>{session.assertActive();if(controller.snapshot().session!==session||controller.snapshot().generation!==state.generation)throw Error('VAULT_SESSION_STALE');};
  assert();await controller.getIdToken(true);assert();
  return {session,assert};
}
export async function exportLocalLearning(controller:VaultAccountController,password:string){
  const bound=await owner(controller,password);const snapshot=await bound.session.learning.captureTransfer();bound.assert();
  await native().exportFile(JSON.stringify(snapshot.data),JSON.stringify(snapshot.audio),bound.session.snapshot.ownerKey,password);bound.assert();
}
export async function restoreLocalLearning(controller:VaultAccountController,password:string){
  const bound=await owner(controller,password);const prepared=await native().prepareImport(bound.session.snapshot.ownerKey,password);
  try{
    bound.assert();
    await controller.getIdToken(true);bound.assert();
    const data=JSON.parse(prepared.data);validateTransferShape(data);
    const preview=await bound.session.learning.previewTransfer(data,prepared.digest);bound.assert();
    if(preview.repeated)return preview;
    const files=await native().materializeImport(bound.session.snapshot.ownerKey,prepared.digest);bound.assert();
    const result=await bound.session.learning.restoreTransfer(data,prepared.digest,files.audio,()=>Date.now().toString(36)+'_'+Math.random().toString(36).slice(2)+'_'+Math.random().toString(36).slice(2));
    bound.assert();return result;
  }finally{await native().forgetImport(prepared.digest).catch(()=>{});}
}
