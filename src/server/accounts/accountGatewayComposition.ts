import {createAccountAdmissionRoutes} from './accountAdmissionRoutes';
import type {AnyAccountCostGate as AccountCostGate} from './accountCostAuthority';
import {ManagedAiBudget} from './managedAiBudget';
import type {SqliteAiReports} from './aiReports';
import {createAccountBillingRoutes,refreshAccountAllowance,AccountAllowanceDependencies} from '../billing/accountBillingRoutes';
import {createAccountAiRoutes} from './accountAiRoutes';
import type {SqliteAccountAiResults} from './accountAiResults';
import type {GatewayServerOptions} from '../gatewayServer';
import {GatewayError} from '../../ai/contracts/gatewayError';

import type {SqliteAccountDeletionRequests} from './accountDeletionRequests';
export const CANDIDATE_ACCOUNT_POLICY_ID='candidate-free3-paid33-anniversary-utc-v1' as const;
export const CREDIT_PACK_ACCOUNT_POLICY_ID='free3-purchased-persistent-v1' as const;
/** Explicit resource composition. Does not read credentials, create stores,
 * purge data, configure providers, start a listener or modify a deployment.
 * The policy ID records the operator's candidate selection, not product approval.
 * Publisher/token stores can stay absent for free-only validation. AI dispatch
 * remains absent unless an explicit encrypted result store is supplied.
 */
export function createAccountGatewayComposition(deps:AccountAllowanceDependencies&{
  cost?:AccountCostGate;
  candidatePolicyId:typeof CANDIDATE_ACCOUNT_POLICY_ID|typeof CREDIT_PACK_ACCOUNT_POLICY_ID;
  results?:SqliteAccountAiResults;deletions?:SqliteAccountDeletionRequests;reports?:SqliteAiReports;
}):Pick<GatewayServerOptions,'accountCostCandidate'|'accountManagedCost'|'accountAdmission'|'accountSessions'|'accountParticipation'|'accountBilling'|'accountAi'|'accountDeletions'|'accountReports'> {
  if(deps.candidatePolicyId!==(deps.creditPacks?CREDIT_PACK_ACCOUNT_POLICY_ID:CANDIDATE_ACCOUNT_POLICY_ID))throw Error('ACCOUNT_POLICY_DECISION_REQUIRED');
  if (deps.admission && (process.env.NODE_ENV !== 'test' || !deps.creditPacks)) throw Error('ADMISSION_NONPRODUCTION_ONLY');
  const managed=deps.cost?.authority instanceof ManagedAiBudget;
  if(deps.cost&&(!deps.creditPacks||!deps.results||!managed&&(process.env.NODE_ENV!=='test'||!deps.admission)))throw Error('COST_CANDIDATE_ONLY');
  if(managed&&(!deps.cost?.context||!deps.cost.asrParser))throw Error('MANAGED_COST_CONFIGURATION_REQUIRED');
  if(deps.admission&&deps.creditPacks){
    const supplied=deps.admission,ledger=deps.creditPacks.ledger;
    deps={...deps,admission:{...supplied,right:account=>ledger.hasRemainingPaid(account)?'verified':supplied.right(account)}};
  }
  const accountBilling=createAccountBillingRoutes(deps);
  const ai=deps.results&&createAccountAiRoutes({accounts:deps.accounts,allowances:deps.creditPacks?.ledger??deps.allowances,entitlements:deps.creditPacks?.entitlements,participation:deps.participation,
    cost:deps.cost,admission:deps.admission,results:deps.results,refreshAllowance:(authority,existingJob)=>refreshAccountAllowance(deps,authority,existingJob)});
  return {...(managed?{accountManagedCost:true as const}:deps.cost?{accountCostCandidate:true as const}:{}),...(deps.admission?{accountAdmission:createAccountAdmissionRoutes(deps.accounts,deps.admission,deps.now)}:{}),accountSessions:deps.accounts,accountParticipation:deps.participation,accountBilling,...(deps.deletions?{accountDeletions:deps.deletions}:{}),...(deps.reports?{accountReports:deps.reports}:{}),
    ...(ai?{accountAi:async(req,res,ctx)=>{
      // This product's allowance covers new-answer feedback only. The unused
      // generic recall-analysis foundation is deliberately not activated.
      if(ctx.operation==='practice_analysis'||req.headers['x-verory-ai-workflow']==='practice_analysis'){
        const error=new GatewayError('SERVICE_NOT_READY');res.writeHead(error.status,{'Content-Type':'application/json','Cache-Control':'no-store','Connection':'close'});res.end(JSON.stringify(error.toJSON()));return;
      }
      await ai(req,res,ctx);
    }}:{} )};
}
