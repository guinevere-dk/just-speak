import type { IncomingMessage, ServerResponse } from 'http';
import type { AccountSessionService, AccountRequestAuthority } from '../accounts/accountSessionService';
import type { SubscriptionPolicy } from '../../commerce/billing/contracts';
import type { PlayPublisher } from './playPublisher';
import type { SqliteSubscriptionStore } from './subscriptionStore';
import type { SqliteAllowanceLedger } from './allowanceLedger';
import { SubscriptionService } from './subscriptionService';
import { createBillingRouteHandler } from './billingRoutes';
import type {SqliteAccountServiceParticipation} from '../accounts/accountServiceParticipation';
import {GatewayError} from '../../ai/contracts/gatewayError';
export const ACCOUNT_COMMERCE_PATHS=['/api/v1/billing/status','/api/v1/billing/verify','/api/v1/billing/allowance'] as const;
export const isAccountCommerceRoute=(path:string)=>(ACCOUNT_COMMERCE_PATHS as readonly string[]).includes(path);
type Dependencies={accounts:AccountSessionService;policy:SubscriptionPolicy;publisher:PlayPublisher;subscriptions:SqliteSubscriptionStore;allowances:SqliteAllowanceLedger;participation:SqliteAccountServiceParticipation;now?:()=>number};
export async function refreshAccountAllowance(deps:Dependencies,authority:AccountRequestAuthority){
  authority.assertCurrent();deps.participation.assertActive(authority.principal);deps.allowances.enroll(authority.principal);deps.allowances.withholdPaid(authority.principal);
  const subscriptions=new SubscriptionService(deps.policy,deps.publisher,deps.subscriptions,p=>authority.revalidate(p),(p,s)=>{
    authority.assertCurrent(p);
    if(!s.allowancePeriodKey){if(s.eligible)throw Error('ALLOWANCE_RENEWAL_EVIDENCE_REQUIRED');return undefined;}
    deps.allowances.reconcilePaid(p,s,s.allowancePeriodKey);return undefined;
  },deps.now);
  await subscriptions.status(authority.principal);authority.assertCurrent();
}
/** Optional local integration mount. Gateway MUST hold the existing valid Play
 * install/rate/concurrency admission for the whole handler. No runtime/env activation. */
export function createAccountBillingRoutes(deps:Dependencies) {
  return async(req:IncomingMessage,res:ServerResponse)=>{
    let authority:AccountRequestAuthority|undefined;
    const controller=new AbortController(),cancel=()=>controller.abort();
    req.once('aborted',cancel);const onClose=()=>{if(!res.writableEnded)cancel();};res.once('close',onClose);
    const timeout=new Promise<never>((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('BILLING_UNAVAILABLE')),{once:true}));
    // The bounded promise is observed even on validation errors before any await.
    void timeout.catch(()=>{});
    const timer=setTimeout(cancel,30000);
    try {
      const session=req.headers['x-verory-account-session'],token=req.headers['x-verory-firebase-token'];
      if(typeof session!=='string'||typeof token!=='string'||token.length>8192)throw Error('ACCOUNT_REQUIRED');
      authority=await Promise.race([deps.accounts.authenticate(req.headers.authorization,session,token,controller.signal),timeout]);
      const captured=authority;
      captured.assertCurrent();deps.participation.assertActive(captured.principal);deps.allowances.enroll(captured.principal);
      deps.allowances.withholdPaid(captured.principal);
      const subscriptions=new SubscriptionService(deps.policy,deps.publisher,deps.subscriptions,p=>captured.revalidate(p),(p,s)=>{
        captured.assertCurrent(p);
        // Missing renewal evidence cannot be substituted with expiry, an RTDN ID or client purchase state.
        if(!s.allowancePeriodKey){if(s.eligible)throw Error('ALLOWANCE_RENEWAL_EVIDENCE_REQUIRED');return undefined;}
        deps.allowances.reconcilePaid(p,s,s.allowancePeriodKey);return undefined;
      },deps.now);
      if(req.url==='/api/v1/billing/allowance'){
        if(req.method!=='GET'){res.writeHead(405,{'Cache-Control':'no-store'});res.end();return;}
        await Promise.race([subscriptions.status(captured.principal),timeout]);captured.assertCurrent();
        const view=deps.allowances.status(captured.principal);
        res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(view));return;
      }
      await Promise.race([createBillingRouteHandler({authorizeInstallAndQuota:async()=>({release:()=>{}}),authenticateAccount:async()=>captured.principal,subscriptions})(req,res),timeout]);
    }catch(error){
      if(error instanceof GatewayError){if(!res.destroyed&&!res.writableEnded){res.writeHead(error.status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(error.toJSON()));}return;}
      if(!res.destroyed&&!res.writableEnded){res.writeHead(503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error_code:'BILLING_UNAVAILABLE'}));}
    }finally{clearTimeout(timer);cancel();authority?.dispose();req.off('aborted',cancel);res.off('close',onClose);}
  };
}
