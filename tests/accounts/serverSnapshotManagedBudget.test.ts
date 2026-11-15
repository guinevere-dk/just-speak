import Database from 'better-sqlite3';
import {copyFileSync,readFileSync,rmSync} from 'fs';
import {join,resolve,sep} from 'path';
import {tmpdir} from 'os';
import {createHash} from 'crypto';
import {SnapshotLab} from '../helpers/snapshotLab';
import {openSnapshotManagedBudget,startSnapshotBudget,reserveSnapshotBudget,syncSnapshotBudget} from '../helpers/snapshotManagedBudget';
import {ManagedAiBudget} from '../../src/server/accounts/managedAiBudget';
import {SnapshotMoney,validateSnapshotMoney,debtOwner} from '../helpers/snapshotMoney';
let lab:SnapshotLab,now:number,budget:ManagedAiBudget,opened:ManagedAiBudget[];
const path=(root:string)=>join(root,'managed-ai-budget.sqlite');
const hash=(p:string)=>createHash('sha256').update(readFileSync(p)).digest('hex');
const dbRead=(root:string,sql:string)=>{const db=new Database(path(root),{readonly:true,fileMustExist:true});try{return db.prepare(sql).all();}finally{db.close();}};
beforeEach(()=>{lab=new SnapshotLab();now=Date.UTC(2026,10,15);budget=openSnapshotManagedBudget(lab.source,()=>now);opened=[budget];});
afterEach(()=>{opened.reverse().forEach(b=>b.close());if(!resolve(lab.root).startsWith(resolve(tmpdir())+sep)||!lab.root.split(sep).at(-1)?.startsWith('verory-snapshot-lab-'))throw Error('UNSAFE_SYNTHETIC_CLEANUP');rmSync(lab.root,{recursive:true,force:true});});
const reopen=(root:string)=>{const b=openSnapshotManagedBudget(root,()=>now);opened.push(b);return b;};
const capture=async()=>{lab.seal();return lab.snapshot(()=>{});};
function seedSettled(){
 budget.setTrial({changeId:'synthetic-trial-start',expectedRevision:budget.snapshot().policy.revision,action:'start',budgetKrw:10,durationMinutes:60},'synthetic-budget-owner',()=>{});
 startSnapshotBudget(budget);
 budget.finish(reserveSnapshotBudget(budget,'real-settled',100),'success');
 budget.finish(reserveSnapshotBudget(budget,'free-settled',200),'success');
 budget.finish(reserveSnapshotBudget(budget,'test-settled',300),'success');
}
test('managed real/free/test money and counts survive exact SQLite backup; restored runtime starts HOLD and trial stopped',async()=>{
 seedSettled();const before=budget.snapshot(),rows=dbRead(lab.source,'SELECT * FROM attempts ORDER BY ref');expect(before.automation!.trial.state).toBe('active');
 const snap=await capture(),snapshotHash=hash(path(snap.directory)),out=await lab.restore(snap,()=>{});
 expect(dbRead(out.directory,'SELECT * FROM attempts ORDER BY ref')).toEqual(rows);
 const restored=reopen(out.directory),after=restored.snapshot();expect(after).toMatchObject({costs:{estimatedMicros:600},usage:{paid:{used:2},free:{used:1}},control:{state:'held'},automation:{trial:{state:'stopped'}}});
 expect(after.costs.estimatedMicros).toBe(before.costs.estimatedMicros);expect(dbRead(out.directory,'SELECT policy FROM control')).toEqual(dbRead(lab.source,'SELECT policy FROM control'));
 expect(()=>reserveSnapshotBudget(restored,'real-after-restore')).toThrow();expect(hash(path(snap.directory))).toBe(snapshotHash);
 expect(readFileSync(join(snap.directory,'manifest.json'),'utf8')).not.toMatch(/synthetic-budget-owner|test-settled|free-settled/);
});
test.each(['pending','unknown'] as const)('%s charge remains reserved and blocks resume after restored restart',async state=>{
 startSnapshotBudget(budget);const ref=reserveSnapshotBudget(budget,'real-unsettled',125);if(state==='unknown')budget.finish(ref,'unknown');
 const snap=await capture(),out=await lab.restore(snap,()=>{}),restored=reopen(out.directory);
 expect(restored.snapshot()).toMatchObject({costs:{estimatedMicros:125},control:{state:'held'}});expect(dbRead(out.directory,'SELECT state FROM attempts')).toEqual([{state}]);
 syncSnapshotBudget(restored);expect(()=>restored.setRunning('synthetic-invalid-resume',restored.snapshot().policy.revision,true,()=>{})).toThrow();
});
test('in-flight provider cap write restores as uncertain instead of reviving an applied receipt',async()=>{
 startSnapshotBudget(budget);budget.beginProviderSync(budget.plan());const snap=await capture(),out=await lab.restore(snap,()=>{}),restored=reopen(out.directory);
 expect(restored.snapshot()).toMatchObject({automation:{syncState:'uncertain'},control:{state:'held'}});expect(()=>syncSnapshotBudget(restored)).toThrow();
});
test.each(['missing','mixed'] as const)('%s managed budget cannot silently become a fresh empty budget',async mode=>{
 startSnapshotBudget(budget);const first=await capture();budget.finish(reserveSnapshotBudget(budget,'real-after',100),'success');const latest=await lab.snapshot(()=>{});
 if(mode==='missing')rmSync(path(latest.directory));else copyFileSync(path(first.directory),path(latest.directory));
 await expect(lab.restore(latest,()=>{})).rejects.toThrow();expect(budget.snapshot().costs.estimatedMicros).toBe(100);
});
test('post-backup spending rejects rollback even when no newer backup exists',async()=>{
 startSnapshotBudget(budget);const snap=await capture();budget.finish(reserveSnapshotBudget(budget,'real-new',100),'success');await expect(lab.restore(snap,()=>{})).rejects.toThrow('POST_SNAPSHOT_WRITES_REQUIRE_REVIEW');
});
test('managed schema drift blocks complete publication and preserves nonempty spend',async()=>{
 seedSettled();lab.seal();const db=new Database(path(lab.source));try{db.pragma('user_version=999');}finally{db.close();}
 await expect(lab.snapshot(()=>{})).rejects.toThrow('SCHEMA_CHANGED');expect(dbRead(lab.source,'SELECT SUM(amount) amount FROM attempts')).toEqual([{amount:600}]);
});
test('positive refund debt, legacy ledgers and managed cost floors restore together without cost rollback',async()=>{
 const money=new SnapshotMoney(lab.source);let recovered:SnapshotMoney|undefined;
 try{money.seed();money.refund();expect(money.credits.status(money.principal(debtOwner)).refundDebt).toBe(2);seedSettled();
  lab.seal();const snap=await lab.snapshot(validateSnapshotMoney),out=await lab.restore(snap,validateSnapshotMoney);recovered=new SnapshotMoney(out.directory);
  expect(recovered.credits.status(recovered.principal(debtOwner)).refundDebt).toBe(2);const restored=reopen(out.directory);expect(restored.snapshot()).toMatchObject({costs:{estimatedMicros:600},control:{state:'held'}});
 }finally{recovered?.close();money.close();}
});
test('anonymized settled cost, signup rate and deletion receipt survive restore without account/job resurrection',async()=>{
 seedSettled();budget.setTrial({changeId:'synthetic-trial-stop',expectedRevision:budget.snapshot().policy.revision,action:'stop'},'synthetic-budget-owner',()=>{});
 budget.setRunning('synthetic-erasure-hold',budget.snapshot().policy.revision,false,()=>{});
 const inventory=budget.deletionInventory('synthetic-budget-owner');expect(inventory.blockers).toEqual([]);
 const receipt=budget.eraseAccount('synthetic-budget-owner',inventory.digest,'synthetic-erasure-op');
 expect(dbRead(lab.source,'SELECT * FROM attempts')).toEqual([]);expect(dbRead(lab.source,'SELECT * FROM trial_sessions')).toEqual([]);
 const totals=dbRead(lab.source,'SELECT * FROM settled_totals ORDER BY funding'),signup=dbRead(lab.source,'SELECT * FROM signup_windows');expect(totals).toHaveLength(3);expect(signup).toHaveLength(1);
 const snap=await capture(),out=await lab.restore(snap,()=>{}),restored=reopen(out.directory);
 expect(restored.verifyErasure('synthetic-erasure-op',inventory.digest)).toEqual(receipt);
 expect(dbRead(out.directory,'SELECT * FROM settled_totals ORDER BY funding')).toEqual(totals);expect(dbRead(out.directory,'SELECT * FROM signup_windows')).toEqual(signup);
 expect(dbRead(out.directory,'SELECT * FROM attempts')).toEqual([]);expect(restored.snapshot()).toMatchObject({costs:{estimatedMicros:600},usage:{paid:{used:2},free:{used:1}},control:{state:'held'}});
 expect(JSON.stringify([...totals,...signup,...dbRead(out.directory,'SELECT * FROM erasure_receipts')])).not.toMatch(/synthetic-budget-owner|real-settled|test-settled|free-settled/);
});
