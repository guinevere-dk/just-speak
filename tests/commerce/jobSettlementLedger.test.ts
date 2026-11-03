import {AccountAiSettlement} from '../../src/server/accounts/accountAiSettlement';
import {AI_SETTLEMENT_GRACE_MS,SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import Database from 'better-sqlite3';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {CREDIT_PACKS} from '../../src/commerce/billing/creditPacks';
import {principal} from '../helpers/billingFixtures';
import {purchaseReference} from '../../src/server/billing/playPublisher';

type Ledger=SqliteCreditPackLedger|SqliteAllowanceLedger;
const account='settlement-account',other='settlement-other',fingerprint='a'.repeat(64),key=Buffer.alloc(32,61);
const receipt=(i:number)=>'res_'+i.toString(16).padStart(32,'0');
let root:string,now:number,opened:Ledger[];
const p=(id=account)=>{const value=principal(id);if(value.account.kind==='signed_in')value.account.session.expiresAtMs=now+60000;return value;};
const openCredit=()=>{const value=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key,()=>now);opened.push(value);return value;};
const openLegacy=()=>{const value=new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);opened.push(value);return value;};
function reopen<T extends Ledger>(ledger:T,open:()=>T){ledger.close();opened=opened.filter(value=>value!==ledger);return open();}
function periodBalance(periodId:string){const db=new Database(join(root,'allowances.sqlite'),{readonly:true});try{return (db.prepare('SELECT available FROM allowance_periods WHERE account_id=? AND period_id=?').get(account,periodId) as {available:number}).available;}finally{db.close();}}
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'just-speak-settlement-ledger-'));now=Date.UTC(2026,0,31,12);opened=[];});
afterEach(()=>{
  opened.reverse().forEach(value=>value.close());
  if(!resolve(root).startsWith(resolve(tmpdir())+sep)||!root.split(/[\\/]/).at(-1)?.startsWith('just-speak-settlement-ledger-'))throw Error('UNSAFE_TEST_CLEANUP');
  rmSync(root,{recursive:true,force:true});
});

describe.each(['credit','legacy'] as const)('%s immutable reservation settlement',kind=>{
  const open=()=>kind==='credit'?openCredit():openLegacy();
  test.each(['commit','release'] as const)('%s winning across two connections is permanent, restart and relogin do not change it',async winner=>{
    let first=open();const second=open();first.enroll(p());first.enroll(p(other));first.reserve(p(),'race',fingerprint);
    const outcomes=await Promise.all([
      Promise.resolve().then(()=>first.settleJob(account,'race',winner,receipt(1),fingerprint)),
      Promise.resolve().then(()=>second.settleJob(account,'race',winner==='commit'?'release':'commit',receipt(1),fingerprint)),
    ]);
    const expected=winner==='commit'?'committed':'released';expect(outcomes).toEqual([expected,expected]);
    expect(first.status(p()).remaining).toBe(winner==='commit'?2:3);expect(first.status(p(other)).remaining).toBe(3);
    first=reopen(first,open);const relogin=p();if(relogin.account.kind==='signed_in')relogin.account.session.sessionId='new-session';
    expect(first.reserve(relogin,'race',fingerprint)).toMatchObject({kind:'replay',state:expected});
    expect(first.settleJob(account,'race','commit',receipt(1),fingerprint)).toBe(expected);
    expect(first.settleJob(account,'race','release')).toBe(expected);expect(first.status(relogin).remaining).toBe(winner==='commit'?2:3);
    expect(first.jobForSettlement(account,'race')).toMatchObject({accountId:account,jobId:'race',state:expected});
  });
  test('expired sessions are unnecessary for settlement, and a missing reservation never creates a credit or account',()=>{
    const ledger=open();ledger.enroll(p());ledger.reserve(p(),'stored-final',fingerprint);const expired=p();now+=60001;
    expect(()=>ledger.jobInfo(expired,'stored-final')).toThrow('ACCOUNT_REQUIRED');
    expect(ledger.settleJob(account,'stored-final','commit',receipt(1),fingerprint)).toBe('committed');
    expect(ledger.settleJob('unregistered','missing','release')).toBe('missing');expect(ledger.jobForSettlement('unregistered','missing')).toBeNull();
    expect(ledger.settleJob(other,'stored-final','release')).toBe('missing');expect(ledger.status(p()).remaining).toBe(2);
  });
  test('a revoked account revision releases a reserved job without committing a late result',()=>{
    const ledger=open();ledger.enroll(p());ledger.reserve(p(),'before-revoke',fingerprint);ledger.invalidateAccount(account);
    expect(ledger.settleJob(account,'before-revoke','commit',receipt(1),fingerprint)).toBe('released');
    expect(ledger.settleJob(account,'before-revoke','commit',receipt(1),fingerprint)).toBe('released');expect(ledger.status(p()).remaining).toBe(3);
  });
  test('committed receipts are immutable and invalid settlement input cannot mutate a reservation',()=>{
    const ledger=open();ledger.enroll(p());ledger.reserve(p(),'valid',fingerprint);
    expect(()=>ledger.settleJob(account,'valid','commit','invalid',fingerprint)).toThrow('INVALID_RESULT_RECEIPT');
    expect(()=>ledger.settleJob(account,'valid','wrong' as any)).toThrow('INVALID_ALLOWANCE_JOB');
    expect(()=>ledger.settleJob('../account','valid','release')).toThrow('INVALID_ALLOWANCE_JOB');
    expect(ledger.jobForSettlement(account,'valid')?.state).toBe('reserved');
    ledger.settleJob(account,'valid','commit',receipt(1),fingerprint);
    expect(()=>ledger.settleJob(account,'valid','commit',receipt(2),fingerprint)).toThrow('RESULT_IDEMPOTENCY_CONFLICT');
    expect(ledger.jobForSettlement(account,'valid')?.result_id).toBe(receipt(1));
  });
  test('reserved enumeration is bounded and its cursor advances beyond unresolved earlier accounts',()=>{
    const ledger=open();
    for(let i=0;i<102;i++){const owner=p('queue-'+String(i).padStart(3,'0'));ledger.enroll(owner);ledger.reserve(owner,'pending',fingerprint);}
    const page=ledger.reservedJobs();expect(page).toHaveLength(100);const last=page.at(-1)!;
    expect(ledger.reservedJobs(last.accountId+'|'+last.jobId)).toHaveLength(2);
    ledger.settleJob(page[0].accountId,page[0].jobId,'release');expect(ledger.reservedJobs(undefined,1)[0]).toEqual(page[1]);
    expect(()=>ledger.reservedJobs(undefined,101)).toThrow('INVALID_ALLOWANCE_JOB');expect(()=>ledger.reservedJobs('invalid cursor')).toThrow('INVALID_ALLOWANCE_JOB');
  });
});

test.each(CREDIT_PACKS)('credit pack $credits retains free-first and restores only one reservation from its original balance',pack=>{
  let ledger=openCredit();ledger.enroll(p());ledger.grant(p(),'synthetic-settlement-purchase',pack.productId,'{}');
  for(let i=1;i<=3;i++){ledger.reserve(p(),'free-'+i,fingerprint);ledger.settleJob(account,'free-'+i,'commit',receipt(i),fingerprint);}
  ledger.reserve(p(),'paid-success',fingerprint);ledger.reserve(p(),'paid-failure',fingerprint);
  expect(ledger.jobForSettlement(account,'paid-failure')?.purchaseRef).toBe(purchaseReference('synthetic-settlement-purchase'));
  expect(ledger.status(p())).toMatchObject({freeRemaining:0,purchasedRemaining:pack.credits,reserved:2,available:pack.credits-2});
  ledger.settleJob(account,'paid-success','commit',receipt(4),fingerprint);ledger.settleJob(account,'paid-failure','release');
  ledger=reopen(ledger,openCredit);ledger.settleJob(account,'paid-failure','release');
  expect(ledger.status(p())).toMatchObject({freeRemaining:0,purchasedRemaining:pack.credits-1,reserved:0,available:pack.credits-1});
  now=Date.UTC(2026,1,28,12);expect(ledger.status(p())).toMatchObject({freeRemaining:3,purchasedRemaining:pack.credits-1});
});

test('credit refund retains committed debt and releasing a revoked hold cannot revive refunded credits',()=>{
  let ledger=openCredit();ledger.enroll(p());ledger.enroll(p(other));const token='synthetic-refunded-reservation';ledger.grant(p(),token,CREDIT_PACKS[0].productId,'{}');
  for(let i=1;i<=4;i++){ledger.reserve(p(),'spent-'+i,fingerprint);ledger.settleJob(account,'spent-'+i,'commit',receipt(i),fingerprint);}
  ledger.reserve(p(),'held',fingerprint);ledger.revokePurchase(purchaseReference(token));ledger=reopen(ledger,openCredit);
  expect(ledger.settleJob(account,'held','commit',receipt(5),fingerprint)).toBe('released');expect(ledger.settleJob(account,'held','release')).toBe('released');
  expect(ledger.settleJob(account,'spent-4','release')).toBe('committed');
  expect(ledger.status(p())).toMatchObject({purchasedRemaining:0,refundDebt:1,available:0,reserved:0});expect(ledger.status(p(other)).remaining).toBe(3);
});

test.each(['commit','release'] as const)('legacy %s after monthly rollover settles only the original period',decision=>{
  let ledger=openLegacy();ledger.enroll(p());ledger.reserve(p(),'old-month',fingerprint);const oldPeriod=ledger.jobForSettlement(account,'old-month')!.period_id;
  expect(periodBalance(oldPeriod)).toBe(2);now=Date.UTC(2026,1,28,12);expect(ledger.status(p()).remaining).toBe(3);
  ledger=reopen(ledger,openLegacy);expect(ledger.settleJob(account,'old-month',decision,receipt(1),fingerprint)).toBe(decision==='commit'?'committed':'released');
  expect(periodBalance(oldPeriod)).toBe(decision==='commit'?2:3);expect(ledger.status(p()).remaining).toBe(3);
  ledger.settleJob(account,'old-month',decision,receipt(1),fingerprint);expect(ledger.status(p()).remaining).toBe(3);
});

test('legacy paid tombstone releases without adding allowance, while committed history survives',()=>{
  let ledger=openLegacy();ledger.enroll(p());const ref='play_'+'b'.repeat(64),periodKey='c'.repeat(64);
  ledger.reconcilePaid(p(),{purchaseRef:ref,productId:'synthetic-monthly',basePlanId:'monthly',state:'active',expiresAtMs:now+86400000,verifiedAtMs:now,eligible:true,acknowledgementPending:false},periodKey);
  ledger.reserve(p(),'success',fingerprint);ledger.settleJob(account,'success','commit',receipt(1),fingerprint);ledger.reserve(p(),'held',fingerprint);
  const paidPeriod=ledger.jobForSettlement(account,'held')!.period_id;expect(periodBalance(paidPeriod)).toBe(31);
  ledger.revokePurchase(ref);ledger=reopen(ledger,openLegacy);
  expect(ledger.settleJob(account,'held','commit',receipt(2),fingerprint)).toBe('released');expect(periodBalance(paidPeriod)).toBe(31);
  ledger.settleJob(account,'held','release');expect(periodBalance(paidPeriod)).toBe(31);expect(ledger.settleJob(account,'success','release')).toBe('committed');
  expect(ledger.purchaseBlocked(ref,paidPeriod)).toBe(true);expect(ledger.jobForSettlement(account,'success')?.result_id).toBe(receipt(1));
});


test('bounded 205-job sweeps progress past a permanently failing settlement and finish after recovery',()=>{
  const ledger=openCredit(),results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,71),3600000,()=>now);
  try{
    for(let i=0;i<205;i++){
      const owner='bounded-'+String(i).padStart(3,'0');ledger.enroll(p(owner));ledger.reserve(p(owner),'unknown-final',fingerprint);
      results.claim(owner,'unknown-final','synthetic-session','answer_generation','answer_generation',fingerprint);
    }
    const worker=new AccountAiSettlement({results,allowances:ledger});worker.run(20);
    expect(ledger.reservedJobs(undefined,100)).toHaveLength(100);now+=AI_SETTLEMENT_GRACE_MS;
    const actual=ledger.settleJob.bind(ledger),calls=jest.spyOn(ledger,'settleJob').mockImplementation((...args)=>{
      if(args[0]==='bounded-000')throw Error('SYNTHETIC_PERSISTENT_SETTLEMENT_FAILURE');return actual(...args);
    });
    for(let pass=0;pass<24;pass++){
      const before=calls.mock.calls.length;
      try{worker.run(20);}catch(error){expect((error as Error).message).toBe('ACCOUNT_SETTLEMENT_RETRY');}
      // At most one terminal-intent page plus one reserved-job page per pass.
      expect(calls.mock.calls.length-before).toBeLessThanOrEqual(40);
    }
    expect(ledger.reservedJobs()).toEqual([{accountId:'bounded-000',jobId:'unknown-final'}]);
    expect(results.settlementDiagnostics().filter(row=>row.applied&&row.outcome==='released')).toHaveLength(204);
    calls.mockRestore();const restarted=new AccountAiSettlement({results,allowances:ledger});restarted.run(20);restarted.run(20);
    expect(ledger.reservedJobs()).toEqual([]);expect(results.pendingSettlements()).toEqual([]);
    expect(results.settlementDiagnostics().filter(row=>row.applied&&row.outcome==='released')).toHaveLength(205);
    expect(ledger.status(p('bounded-000'))).toMatchObject({remaining:3,reserved:0});
  }finally{results.close();}
});
