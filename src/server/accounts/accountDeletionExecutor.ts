import type {SqliteAiReports} from './aiReports';
import type {AccountDeletionReceipt} from '../../config/accountDeletion';
import type {SqliteAccountStore} from './sqliteAccountStore';
import type {SqliteAccountAiResults} from './accountAiResults';
import type {SqliteAccountServiceParticipation} from './accountServiceParticipation';
import type {SqliteAllowanceLedger} from '../billing/allowanceLedger';
import type {SqliteCreditPackLedger} from '../billing/creditPackLedger';
import type {SqliteSubscriptionStore} from '../billing/subscriptionStore';
import {SqliteAccountDeletionRequests} from './accountDeletionRequests';
import {createHash} from 'crypto';
import {AccountDeletionEvidence,AccountDeletionExternalCapability,deletionSourceDigest} from './accountDeletionEvidence';
export interface AccountDeletionIdentityEraser {erase(identity:{issuer:string;subject:string}):Promise<void>;}
/** Explicit capability only. No SDK initialization, credentials, IAM or ambient env access. */
export function firebaseAccountIdentityEraser(auth:{app:{options:{projectId?:string}};deleteUser(uid:string):Promise<void>},executionAuthorized:boolean):AccountDeletionIdentityEraser{
 if(executionAuthorized!==true||auth.app.options.projectId!=='verory')throw Error('ACCOUNT_DELETION_AUTHORIZATION_REQUIRED');
 return {async erase(identity){
  if(identity.issuer!=='https://securetoken.google.com/verory'||!identity.subject||identity.subject.length>128||/[\x00-\x1f]/.test(identity.subject))throw Error('ACCOUNT_DELETION_IDENTITY_INVALID');
  try{await auth.deleteUser(identity.subject);}catch(e){if((e as {code?:unknown})?.code!=='auth/user-not-found')throw Error('ACCOUNT_DELETION_PROVIDER_PENDING');}
 }};
}
/** Maintenance-only capability. All service/RTDN/settlement writers must be
 * stopped and drained under an exclusive operator lease until verification ends.
 * No production adapter, HTTP route, credentials or automatic worker is wired. */
export class AccountDeletionExecutor {
 constructor(private readonly deps:{requests:SqliteAccountDeletionRequests;accounts:SqliteAccountStore;results:SqliteAccountAiResults;reports:SqliteAiReports;
  participation:SqliteAccountServiceParticipation;allowances:SqliteAllowanceLedger;creditPacks:SqliteCreditPackLedger;subscriptions:SqliteSubscriptionStore;
  identity:AccountDeletionIdentityEraser;executionAuthorized:boolean;evidence:AccountDeletionEvidence;external:AccountDeletionExternalCapability;
  exclusiveWriterLease:{assertHeld():void}}){
  if(deps.executionAuthorized!==true)throw Error('ACCOUNT_DELETION_AUTHORIZATION_REQUIRED');
  if(!deps.exclusiveWriterLease||!deps.evidence||!deps.external||!deps.results||!deps.reports||!deps.creditPacks||!deps.subscriptions)throw Error('ACCOUNT_DELETION_CAPABILITIES_REQUIRED');
 }
 async process(requestId:string):Promise<AccountDeletionReceipt>{
  const d=this.deps,ticket=d.requests.claim(requestId);if('receipt' in ticket)return ticket.receipt;
  const {accountId,lease}=ticket,check=()=>{d.requests.assertLease(requestId,lease);d.exclusiveWriterLease.assertHeld();};
  const ledgers=[d.allowances,d.creditPacks,d.subscriptions];
  const personal=[d.reports,d.results,d.participation];
  const identityHash=(identity:{issuer:string;subject:string})=>createHash('sha256').update(JSON.stringify(identity)).digest('hex');
  const verifySettlements=()=>{
   for(const receipt of d.results.deletionSettlements(accountId)){
    const jobs=[d.allowances.jobForSettlement(accountId,receipt.jobId),d.creditPacks.jobForSettlement(accountId,receipt.jobId)].filter(j=>j!==null);
    if(!jobs.length||jobs.some(j=>j.state!==receipt.outcome||j.state==='committed'&&(j.result_id!==receipt.resultId||j.result_sha256!==receipt.sha256)))throw Error('ACCOUNT_DELETION_SETTLEMENT_CONFLICT');
   }
  };
  try{
   check();let journal=d.requests.executionJournal(requestId);
   const inventory=ledgers.map(l=>l.deletionInventory(accountId));
   const sourceDigest=journal?.manifest.sourceDigest??deletionSourceDigest(inventory);
   const approval=await d.external.preflight({requestId,accountId,sourceDigest});check();
   if(!journal){
    const personalInventory=[...personal,d.accounts].map(s=>s.deletionInventory(accountId));
    personalInventory.find(s=>s.scope==='accounts')!.digest=d.accounts.deletionSourceDigest(accountId);
    if(inventory.some(i=>i.blockers.length)||personalInventory.some(i=>i.blockers.length))throw Error('ACCOUNT_DELETION_UNRESOLVED_RECORDS');
    verifySettlements();
    const identity=d.accounts.deletionIdentity(accountId);if(!identity)throw Error('ACCOUNT_DELETION_IDENTITY_PENDING');
    const manifest=d.evidence.prepare(requestId,accountId,inventory,approval);check();
    const replayGuards=inventory.flatMap(i=>[...new Set(i.transactions.map(t=>t.purchaseRef))].map(purchaseRef=>({scope:i.scope,purchaseRef})));
    journal={manifest,identitySha256:identityHash(identity),personalInventory,replayGuards,externalReceipts:{preflight:approval.externalProofs},steps:{}};
    d.requests.prepareExecution(requestId,lease,journal);
   }else {d.evidence.verifyApproval(requestId,accountId,journal.manifest,approval);d.requests.externalReceipt(requestId,lease,'preflight',approval.externalProofs);}
   d.evidence.verifyArchived(accountId,journal.manifest);check();
   const step=(name:string,action:()=>void)=>{
    check();if(journal!.steps[name]==='done')return;
    d.requests.executionStep(requestId,lease,name,'started');journal!.steps[name]='started';
    action();check();d.requests.executionStep(requestId,lease,name,'done');journal!.steps[name]='done';
   };
   // Recheck *all* original scopes before any further irreversible boundary.
   // Only a durably started erasure may resume from its already-empty source.
   const verifySources=()=>{
    if(!journal!.steps['account-ai'])verifySettlements();
    for(const ledger of ledgers){const i=ledger.deletionInventory(accountId),old=journal!.manifest.inventory.find(s=>s.scope===i.scope);
     if(!old||i.blockers.length||!(i.digest===old.digest||journal!.steps[i.scope]&&i.rowCount===0))throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
    }
    for(const store of personal){const i=store.deletionInventory(accountId),old=journal!.personalInventory.find(s=>s.scope===i.scope);
     if(!old||i.blockers.length||!(i.digest===old.digest||journal!.steps[i.scope]&&i.count===0))throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
    }
    const identity=d.accounts.deletionIdentity(accountId);
    if(identity&&identityHash(identity)!==journal!.identitySha256)throw Error('ACCOUNT_DELETION_IDENTITY_CHANGED');
    const accountsSnapshot=d.accounts.deletionInventory(accountId),originalAccounts=journal!.personalInventory.find(s=>s.scope==='accounts');
    if(!originalAccounts||!(d.accounts.deletionSourceDigest(accountId)===originalAccounts.digest||journal!.steps.accounts&&accountsSnapshot.count===0))throw Error('ACCOUNT_DELETION_SOURCE_CHANGED');
    if(!identity&&!journal!.steps.accounts)throw Error('ACCOUNT_DELETION_IDENTITY_PENDING');
   };
   verifySources();step('fenced',()=>d.accounts.revokeAccount(accountId));
   // Reassert an idempotent fence on every resume, including restored disabled
   // timestamps; its intentional fields are excluded from the source digest.
   d.accounts.revokeAccount(accountId);check();
   if(!ticket.identityDeleted){
    const identity=d.accounts.deletionIdentity(accountId);if(!identity||identityHash(identity)!==journal.identitySha256)throw Error('ACCOUNT_DELETION_IDENTITY_CHANGED');
    check();await d.identity.erase(identity);check();verifySources();d.requests.identityDeleted(requestId,lease);
   }
   verifySources();if(d.accounts.isAccountActive(accountId))throw Error('ACCOUNT_DELETION_FENCE_LOST');d.evidence.verifyArchived(accountId,journal.manifest);
   for(const store of personal){const scope=store.deletionInventory(accountId).scope;step(scope,()=>store.deleteAccount(accountId));}
   for(const ledger of ledgers){const i=ledger.deletionInventory(accountId),old=journal.manifest.inventory.find(s=>s.scope===i.scope)!;step(i.scope,()=>ledger.eraseRetainedAccount(accountId,old.digest));}
   step('accounts',()=>d.accounts.deleteAccountData(accountId));
   const verifyLocal=()=>{
    check();if([...personal,d.accounts].some(s=>s.deletionInventory(accountId).count!==0)||ledgers.some(l=>{const i=l.deletionInventory(accountId);return i.rowCount!==0||i.blockers.length>0;}))throw Error('ACCOUNT_DELETION_LOCAL_PENDING');
    d.evidence.verifyArchived(accountId,journal!.manifest);
    for(const guard of journal!.replayGuards){const ledger=guard.scope==='allowances'?d.allowances:guard.scope==='credit-packs'?d.creditPacks:guard.scope==='subscriptions'?d.subscriptions:null;
     if(!ledger||!ledger.purchaseBlocked(guard.purchaseRef))throw Error('ACCOUNT_DELETION_REPLAY_GUARD_PENDING');
    }
   };
   verifyLocal();const external=await d.external.verify({requestId,accountId,sourceDigest,manifest:journal.manifest});check();
   d.evidence.verifyExternal(requestId,accountId,sourceDigest,external);verifyLocal();d.requests.externalReceipt(requestId,lease,'verified',external.externalProofs);
   d.requests.executionStep(requestId,lease,'verified','done');return d.requests.complete(requestId,lease);
  }catch(error){d.requests.retry(requestId,lease);throw error;}
 }
}
