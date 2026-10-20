import type {VaultSession} from '../accounts/localVaultCoordinator';
import type {AccountExperienceHandle} from '../accounts/accountExperience';
import {createGatewayAiProviders} from '../ai/adapters/gatewayAiProvider';
import {GatewayError} from '../ai/contracts/gatewayError';

/** Resume only an already persisted job in its captured owner scope. No new
 * recording/job, practice AI, background dispatch, or client credit authority. */
export async function resumeQueuedSubmission(vault:VaultSession,jobId:string,experience:AccountExperienceHandle|undefined,storedOnly:boolean){
 vault.assertActive();const item=(await vault.learning.listSubmissions()).find(item=>item.jobId===jobId);vault.assertActive();
 if(!item)throw Error('SUBMISSION_NOT_FOUND');
 if(storedOnly&&!item.readyToSave)throw new GatewayError('ACCOUNT_RESULT_PENDING');
 if(!item.readyToSave&&!experience)throw new GatewayError('SERVICE_NOT_READY');
 if(!item.readyToSave&&experience!.controller.vault!==vault)throw Error('VAULT_ACCESS_DENIED');
 const resume=async()=>{vault.assertActive();
 const unavailable=async():Promise<never>=>{throw new GatewayError('SERVICE_NOT_READY');};
 const providers=item.readyToSave?{transcriptionProvider:{providerName:'stored_result',transcribe:unavailable},answerGenerationProvider:{providerName:'stored_result',generateAnswer:unavailable}}
  :createGatewayAiProviders(undefined,{session:vault});
 const result=await vault.learning.resumeSubmission(jobId,providers);
 vault.assertActive();return result;
 };
 return item.readyToSave?resume():experience!.controller.runAnswer(item.stage!=='prepared',resume);
}
