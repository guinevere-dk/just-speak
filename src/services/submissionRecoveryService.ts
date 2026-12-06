import type {VaultSession} from '../accounts/localVaultCoordinator';
import type {AccountExperienceHandle} from '../accounts/accountExperience';
import {createGatewayAiProviders} from '../ai/adapters/gatewayAiProvider';
import {GatewayError} from '../ai/contracts/gatewayError';

/** Resume only an already persisted job in its captured owner scope. No new
 * recording/job, practice AI, background dispatch, or client credit authority. */
export async function resumeQueuedSubmission(vault:VaultSession,jobId:string,experience:AccountExperienceHandle|undefined,storedOnly:boolean,mockExamSessionId?:string){
 vault.assertActive();const item=(await vault.learning.listSubmissions(true)).find(item=>item.jobId===jobId);vault.assertActive();
 if(!item)throw Error('SUBMISSION_NOT_FOUND');
 if(storedOnly&&!item.readyToSave)throw new GatewayError('ACCOUNT_RESULT_PENDING');
 if(!item.readyToSave&&!experience)throw new GatewayError('SERVICE_NOT_READY');
 if(!item.readyToSave&&experience!.controller.vault!==vault)throw Error('VAULT_ACCESS_DENIED');
 const resume=async()=>{vault.assertActive();
 const unavailable=async():Promise<never>=>{throw new GatewayError('SERVICE_NOT_READY');};
 const providers=item.readyToSave?{transcriptionProvider:{providerName:'stored_result',transcribe:unavailable},answerGenerationProvider:{providerName:'stored_result',generateAnswer:unavailable}}
  :createGatewayAiProviders(undefined,{session:vault,...(mockExamSessionId?{mockExamSessionId}:{})});
 if(item.archived)await vault.learning.reopenSubmission(jobId);
 try{
  const result=await vault.learning.resumeSubmission(jobId,providers);
  vault.assertActive();return result;
 }catch(error){
  if(item.archived){try{await vault.learning.archiveSubmission(jobId);}catch{}}
  throw error;
 }
 };
 return item.readyToSave?resume():experience!.controller.runAnswer(item.stage!=='prepared',resume,!!mockExamSessionId);
}
export async function retryQueuedSubmission(vault:VaultSession,jobId:string,experience:AccountExperienceHandle|undefined){
 vault.assertActive();const item=(await vault.learning.listSubmissions(true)).find(entry=>entry.jobId===jobId);vault.assertActive();
 if(!item)throw Error('SUBMISSION_NOT_FOUND');
 if(item.readyToSave){
  if(item.archived)await vault.learning.reopenSubmission(jobId);
  return resumeQueuedSubmission(vault,jobId,experience,true);
 }
 if(!experience)throw new GatewayError('SERVICE_NOT_READY');
 if(experience.controller.vault!==vault)throw Error('VAULT_ACCESS_DENIED');
 return experience.controller.runAnswer(false,async()=>{
  vault.assertActive();
  const result=await vault.learning.retrySubmission(jobId,createGatewayAiProviders(undefined,{session:vault}));
  vault.assertActive();return result;
 });
}
