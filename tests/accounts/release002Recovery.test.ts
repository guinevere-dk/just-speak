import Database from 'better-sqlite3';
import {join,resolve,sep} from 'path';
import {tmpdir} from 'os';
import {readFileSync,writeFileSync,renameSync,rmSync,readdirSync} from 'fs';
import {createHash} from 'crypto';
import {Release002RecoveryLab} from '../helpers/release002RecoveryLab';
import {SnapshotMoney,validateSnapshotMoney,moneyRows,debtOwner,packToken,legacyToken} from '../helpers/release002SnapshotMoney';
import type {ServerAccountPrincipal} from '../../src/server/accounts/contracts';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {SqliteAccountDeletionRequests} from '../../src/server/accounts/accountDeletionRequests';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {SqliteAiReports} from '../../src/server/accounts/aiReports';
import {SubscriptionSales} from '../../src/server/billing/subscriptionSales';
import {SqliteStatutoryRetention} from '../../src/server/billing/statutoryRetention';
import {OperationsStore} from '../../src/server/admin/operationsStore';
import {BetaStore} from '../../src/server/betaStore';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteSubscriptionStore} from '../../src/server/billing/subscriptionStore';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
let lab:Release002RecoveryLab,money:SnapshotMoney,deletions:SqliteAccountDeletionRequests,opened:{close():void}[];
const key=(v:number)=>Buffer.alloc(32,v),legalId='b'.repeat(64),syntheticOwner='va_00000000-0000-4000-8000-000000000001';
const deletionPrincipal=():ServerAccountPrincipal=>({account:{kind:'signed_in',identity:{accountId:syntheticOwner,provider:'firebase',issuer:'https://synthetic.invalid',subject:'synthetic-deletion-owner'},
 session:{sessionId:'synthetic-deletion-session',accountId:syntheticOwner,revoked:false,expiresAtMs:money.now+3600000}},obfuscatedAccountId:'a'.repeat(64)});
beforeEach(()=>{
 lab=new Release002RecoveryLab();money=new SnapshotMoney(lab.source);opened=[money];money.seed();money.refund();
 const n=()=>money.now,root=lab.source;
 deletions=new SqliteAccountDeletionRequests(join(root,'account-deletions.sqlite'),root,n);opened.push(deletions);
 opened.push(new BetaStore(join(root,'gateway.sqlite'),()=>new Date(n())),new SqliteAccountStore(join(root,'accounts.sqlite'),root,n),
  new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,n),
  new SubscriptionSales(join(root,'subscription-sales.sqlite'),root,key(111),n),new OperationsStore(join(root,'operations.sqlite'),root,n));
 const reports=new SqliteAiReports(join(root,'ai-reports.sqlite'),root,key(113),86400000,n);opened.push(reports);
 reports.receive(syntheticOwner,{requestId:'airq_'+'a'.repeat(32),kind:'answer',reason:'harmful',excerpt:'SYNTHETIC_REPORT_ONLY'});
 // Legal retention is a separate operator-owned optional scope, not enabled in runtime.
 const legal=new SqliteStatutoryRetention(join(root,'legal-records.sqlite'),root,key(114),n);opened.push(legal);
 legal.archive({id:legalId,accountId:syntheticOwner,category:'contract',occurredAtMs:n()-1,retentionStartAtMs:n(),document:'SYNTHETIC_LEGAL_ONLY'});
 lab.seal();
});
afterEach(()=>{for(const db of opened.reverse())db.close();if(!resolve(lab.root).startsWith(resolve(tmpdir())+sep)||!lab.root.includes('release002-restore-'))throw Error('UNSAFE_CLEANUP');rmSync(lab.root,{recursive:true,force:true});});
test('whole 12-scope WAL generation restores exact purchase, refundDebt, legacy subscription, AI settlement and encrypted evidence',async()=>{
 const before=moneyRows(lab.source),balance=money.credits.status(money.principal(debtOwner));expect(balance.refundDebt).toBeGreaterThan(0);
 const snapshot=await lab.snapshot(validateSnapshotMoney),restored=await lab.restore(snapshot,validateSnapshotMoney);expect(restored.productionApproval).toBe(false);
 expect(moneyRows(restored.directory)).toEqual(before);
 const copy=new SnapshotMoney(restored.directory);opened.push(copy);expect(copy.credits.status(copy.principal(debtOwner))).toEqual(balance);
 expect(copy.credits.pendingConsumptions().map(p=>p.token)).toContain(packToken(30));
 expect(copy.credits.pendingRecoveries().map(p=>p.token)).toEqual(expect.arrayContaining([packToken(30),'synthetic-inbox-retry','synthetic-inbox-pending','synthetic-inbox-blocked']));
 expect(copy.subscriptions.tokensForAccount('legacy-active')).toEqual([legacyToken('legacy-active')]);
 expect(copy.results.recover('snapshot-pack-5','pack-use-3','answer_generation').output).toEqual({schema_version:'1.0',status:'ready',answer:'Synthetic snapshot answer.'});
 const reports=new SqliteAiReports(join(restored.directory,'ai-reports.sqlite'),restored.directory,key(113),86400000,()=>money.now);opened.push(reports);
 const report=reports.listForReview(1)[0];expect(report).toBeDefined();
 expect(reports.readForReview(report.id)?.report.excerpt).toBe('SYNTHETIC_REPORT_ONLY');
 const legal=new SqliteStatutoryRetention(join(restored.directory,'legal-records.sqlite'),restored.directory,key(114),()=>money.now);opened.push(legal);
 expect(legal.readForAccount(syntheticOwner,legalId)?.document).toBe('SYNTHETIC_LEGAL_ONLY');
 const manifest=readFileSync(join(snapshot.directory,'manifest.json'),'utf8');expect(JSON.parse(manifest).files).toHaveLength(12);
 expect(manifest).not.toMatch(/synthetic-token|SYNTHETIC_LEGAL_ONLY|SYNTHETIC_REPORT_ONLY|encrypted_token|answer:/);
});
test.each(['purchaseWatermark','deletionWatermark','keyGeneration','codeSha'] as const)('external %s change rejects an intact old snapshot',async field=>{
 const snapshot=await lab.snapshot(validateSnapshotMoney);lab.boundary[field]='changed-synthetic-boundary';await expect(lab.restore(snapshot,validateSnapshotMoney)).rejects.toThrow('EXTERNAL_BOUNDARY_CHANGED');
});
test('real completed receipt purges at 24h while a simulated external deletion watermark still fences restore',async()=>{
 expect(deletions.status(deletionPrincipal())).toBeNull();
 const snapshot=await lab.snapshot(validateSnapshotMoney);
 const receipt=deletions.request(deletionPrincipal()),claim=deletions.claim(receipt.requestId);
 if(!('lease' in claim))throw Error('SYNTHETIC_DELETION_CLAIM_FAILED');
 deletions.identityDeleted(receipt.requestId,claim.lease);
 expect(deletions.complete(receipt.requestId,claim.lease).status).toBe('completed');
 // Simulated external evidence is held outside the receipt store. This is not
 // a deployed persistent watermark adapter and does not prove identity deletion.
 lab.boundary.deletionWatermark=createHash('sha256').update(receipt.requestId).digest('hex');
 const watermark=lab.boundary.deletionWatermark;
 money.now+=24*60*60_000+1;
 expect(deletions.purgeCompleted()).toBe(1);expect(deletions.status(deletionPrincipal())).toBeNull();
 expect(lab.boundary.deletionWatermark).toBe(watermark);
 await expect(lab.restore(snapshot,validateSnapshotMoney)).rejects.toThrow('EXTERNAL_BOUNDARY_CHANGED');
});

test.each(['schema','applicationId','version'] as const)('sealed %s drift rejects a new snapshot and an otherwise intact prior restore',async field=>{
 const snapshot=await lab.snapshot(validateSnapshotMoney),db=new Database(join(lab.source,'accounts.sqlite'));
 try{if(field==='schema')db.exec('CREATE INDEX synthetic_schema_drift ON accounts(account_id)');
  else db.pragma(field==='applicationId'?'application_id=1':'user_version=99');
 }finally{db.close();}
 await expect(lab.snapshot(validateSnapshotMoney)).rejects.toThrow('SCHEMA_GENERATION_MISMATCH');
 await expect(lab.restore(snapshot,validateSnapshotMoney)).rejects.toThrow('SCHEMA_GENERATION_MISMATCH');
});
test('unreadable disaster source remains NO_GO without an independently verified restore adapter',async()=>{
 const snapshot=await lab.snapshot(validateSnapshotMoney);for(const db of opened.reverse())db.close();opened=[];
 renameSync(lab.source,join(lab.root,'source-preserved-unavailable'));
 await expect(lab.restore(snapshot,validateSnapshotMoney)).rejects.toThrow('SOURCE_UNAVAILABLE_NO_GO');
});
test('interruption cannot publish a complete generation and does not modify prior evidence',async()=>{
 const good=await lab.snapshot(validateSnapshotMoney),old=readFileSync(join(good.directory,'manifest.json'));
 await expect(lab.snapshot(validateSnapshotMoney,i=>{if(i===2)throw Error('SYNTHETIC_INTERRUPT');})).rejects.toThrow('SYNTHETIC_INTERRUPT');
 const partial=readdirSync(lab.root).filter(n=>n.startsWith('snapshot-')&&join(lab.root,n)!==good.directory)[0];
 await expect(lab.restore({directory:join(lab.root,partial),trustedDigest:good.trustedDigest},validateSnapshotMoney)).rejects.toThrow('INCOMPLETE_SNAPSHOT');
 expect(readFileSync(join(good.directory,'manifest.json'))).toEqual(old);
});
test('foreign or corrupted file, later source writes and active writers are rejected',async()=>{
 const snapshot=await lab.snapshot(validateSnapshotMoney),file=join(snapshot.directory,'accounts.sqlite'),bytes=readFileSync(file);
 writeFileSync(file,Buffer.concat([bytes,Buffer.from('synthetic corruption')]));await expect(lab.restore(snapshot,validateSnapshotMoney)).rejects.toThrow('CORRUPT_SNAPSHOT');
 const good=await lab.snapshot(validateSnapshotMoney);money.credits.discoverPurchase('synthetic-after-snapshot');
 await expect(lab.restore(good,validateSnapshotMoney)).rejects.toThrow('POST_SNAPSHOT_WRITES_NO_GO');
 const writer=new Database(join(lab.source,'credit-packs.sqlite'));writer.exec('BEGIN IMMEDIATE');
 try{await expect(lab.snapshot(validateSnapshotMoney)).rejects.toThrow(/locked/);}finally{writer.exec('ROLLBACK');writer.close();}
});
test.each(['billing','results','reports','legal'] as const)('wrong %s key fails actual decryption or authenticated key check',async scope=>{
 const snapshot=await lab.snapshot(validateSnapshotMoney),{directory:root}=await lab.restore(snapshot,validateSnapshotMoney);
 if(scope==='billing'){
  const credits=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,key(99),()=>money.now);opened.push(credits);expect(()=>credits.pendingConsumptions()).toThrow('BILLING_STORAGE_UNAVAILABLE');
  const subscriptions=new SqliteSubscriptionStore(join(root,'subscriptions.sqlite'),root,key(99));opened.push(subscriptions);expect(()=>subscriptions.tokensForAccount('legacy-active')).toThrow('BILLING_TOKEN_UNAVAILABLE');
 }else if(scope==='results'){
  const results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,key(99),86400000,()=>money.now);opened.push(results);expect(()=>results.recover('snapshot-pack-5','pack-use-3','answer_generation')).toThrow('ACCOUNT_RESULT_UNAVAILABLE');
 }else if(scope==='reports'){
  expect(()=>new SqliteAiReports(join(root,'ai-reports.sqlite'),root,key(99),86400000,()=>money.now)).toThrow('AI_REPORT_KEY_MISMATCH');
 }else expect(()=>new SqliteStatutoryRetention(join(root,'legal-records.sqlite'),root,key(99),()=>money.now)).toThrow('RETENTION_KEY_MISMATCH');
});
