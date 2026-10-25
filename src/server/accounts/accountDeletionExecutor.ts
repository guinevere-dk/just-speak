import type {SqliteAiReports} from './aiReports';
import type {AccountDeletionReceipt} from '../../config/accountDeletion';
import type {SqliteAccountStore} from './sqliteAccountStore';
import type {SqliteAccountAiResults} from './accountAiResults';
import type {SqliteAccountServiceParticipation} from './accountServiceParticipation';
import type {SqliteAllowanceLedger} from '../billing/allowanceLedger';
import type {SqliteCreditPackLedger} from '../billing/creditPackLedger';
import type {SqliteSubscriptionStore} from '../billing/subscriptionStore';
import {SqliteAccountDeletionRequests} from './accountDeletionRequests';
export interface AccountDeletionIdentityEraser {erase(identity:{issuer:string;subject:string}):Promise<void>;}
/** Explicit capability only. No SDK initialization, credentials, IAM or ambient env access. */
export function firebaseAccountIdentityEraser(auth:{app:{options:{projectId?:string}};deleteUser(uid:string):Promise<void>},executionAuthorized:boolean):AccountDeletionIdentityEraser{
 if(executionAuthorized!==true||auth.app.options.projectId!=='verory')throw Error('ACCOUNT_DELETION_AUTHORIZATION_REQUIRED');
 return {async erase(identity){
  if(identity.issuer!=='https://securetoken.google.com/verory'||!identity.subject||identity.subject.length>128||/[\x00-\x1f]/.test(identity.subject))throw Error('ACCOUNT_DELETION_IDENTITY_INVALID');
  try{await auth.deleteUser(identity.subject);}catch(e){if((e as {code?:unknown})?.code!=='auth/user-not-found')throw Error('ACCOUNT_DELETION_PROVIDER_PENDING');}
 }};
}
/** Operator-invoked resumable fulfillment. Never auto-mounted as an HTTP worker.
 * Preflight must cover third parties, backups/exports and legal retention. Paid
 * records require the still-pending retention policy; no cancellation/refund is invented. */
export class AccountDeletionExecutor {
 constructor(private readonly deps:{requests:SqliteAccountDeletionRequests;accounts:SqliteAccountStore;results?:SqliteAccountAiResults;reports?:SqliteAiReports;
  participation:SqliteAccountServiceParticipation;allowances:SqliteAllowanceLedger|SqliteCreditPackLedger;creditPacks?:SqliteCreditPackLedger;subscriptions?:SqliteSubscriptionStore;
  identity:AccountDeletionIdentityEraser;executionAuthorized:boolean;assertExternalDeletionAndRetentionReady(accountId:string):void}){
  if(deps.executionAuthorized!==true)throw Error('ACCOUNT_DELETION_AUTHORIZATION_REQUIRED');
 }
 async process(requestId:string):Promise<AccountDeletionReceipt>{
  const d=this.deps,ticket=d.requests.claim(requestId);if('receipt' in ticket)return ticket.receipt;
  const {accountId,lease}=ticket,check=()=>d.requests.assertLease(requestId,lease);
  try{
   check();d.assertExternalDeletionAndRetentionReady(accountId);check();
   if(d.allowances.hasPaidRecords(accountId)||d.creditPacks?.hasPaidRecords(accountId)||d.subscriptions?.hasAccountRecords(accountId))throw Error('ACCOUNT_DELETION_RETENTION_REVIEW_REQUIRED');
   const identity=d.accounts.deletionIdentity(accountId);
   if(!ticket.identityDeleted&&!identity)throw Error('ACCOUNT_DELETION_IDENTITY_PENDING');
   d.accounts.revokeAccount(accountId);check();
   if(!ticket.identityDeleted){await d.identity.erase(identity!);check();d.requests.identityDeleted(requestId,lease);}
   // Same owner, idempotent stages. A failure leaves a retryable receipt and can
   // never publish completion. A revoked authority cannot recreate AI content.
   check();d.reports?.deleteAccount(accountId);d.results?.deleteAccount(accountId);d.participation.deleteAccount(accountId);
   d.allowances.deleteFreeAccount(accountId);d.creditPacks?.deleteFreeAccount(accountId);d.subscriptions?.deleteEmptyAccount(accountId);
   check();d.accounts.deleteAccountData(accountId);return d.requests.complete(requestId,lease);
  }catch(error){d.requests.retry(requestId,lease);throw error;}
 }
}
