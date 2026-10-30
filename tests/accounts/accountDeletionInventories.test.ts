import Database from 'better-sqlite3';
import {randomUUID} from 'crypto';
import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {ACCOUNT_SERVICE_VERSION} from '../../src/config/accountService';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {SqliteAccountServiceParticipation} from '../../src/server/accounts/accountServiceParticipation';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAiReports} from '../../src/server/accounts/aiReports';

let root:string,now:number,accounts:SqliteAccountStore,participation:SqliteAccountServiceParticipation,results:SqliteAccountAiResults,reports:SqliteAiReports;
const key=Buffer.alloc(32,61),final={schema_version:'1.0',status:'ready',answer:'SYNTHETIC_PRIVATE_ANSWER'};
const inspect=<T>(file:string,work:(db:Database.Database)=>T):T=>{const db=new Database(join(root,file));try{return work(db);}finally{db.close();}};
const login=(subject:string)=>{
  const install={tokenId:'install-'+randomUUID(),sessionId:'installation-'+randomUUID(),expiresAtMs:now+3600000};
  const ticket=accounts.beginExchange(install,'areq_'+randomUUID(),accounts.installRevision(install));
  return accounts.finishExchange(ticket,{issuer:'https://securetoken.google.com/synthetic-project',subject,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now-1000},now+120000).principal;
};
beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'verory-deletion-inventories-'));now=1800000000000;
  accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);
  participation=new SqliteAccountServiceParticipation(join(root,'account-service.sqlite'),root,()=>now);
  results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,key,1000,()=>now);
  reports=new SqliteAiReports(join(root,'ai-reports.sqlite'),root,Buffer.alloc(32,62),1000,()=>now);
});
afterEach(()=>{
  reports.close();results.close();participation.close();accounts.close();
  if(!root.startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_TEST_CLEANUP');rmSync(root,{recursive:true,force:true});
});

test('account proof detects session and revocation changes, hides identities, and excludes shared installation history',()=>{
  const a=login('SYNTHETIC_UID_A'),b=login('SYNTHETIC_UID_B'),aid=a.account.identity.accountId,bid=b.account.identity.accountId;
  const first=accounts.deletionInventory(aid),other=accounts.deletionInventory(bid),source=accounts.deletionSourceDigest(aid);
  expect(first).toMatchObject({scope:'accounts',count:2,blockers:[]});expect(first.digest).toMatch(/^[a-f0-9]{64}$/);
  expect(accounts.deletionInventory(aid)).toEqual(first);expect(JSON.stringify(first)).not.toMatch(/SYNTHETIC_UID|securetoken|va_|vas_/);
  login('SYNTHETIC_UID_A');expect(accounts.deletionInventory(aid).count).toBe(3);expect(accounts.deletionInventory(aid).digest).not.toBe(first.digest);expect(accounts.deletionSourceDigest(aid)).not.toBe(source);
  const prior=accounts.deletionInventory(aid),priorSource=accounts.deletionSourceDigest(aid);accounts.revokeAccount(aid);expect(accounts.deletionInventory(aid).digest).not.toBe(prior.digest);expect(accounts.deletionSourceDigest(aid)).toBe(priorSource);
  inspect('accounts.sqlite',db=>db.prepare('UPDATE accounts SET obfuscated_account_id=? WHERE account_id=?').run('f'.repeat(64),aid));expect(accounts.deletionSourceDigest(aid)).not.toBe(priorSource);
  accounts.deleteAccountData(aid);expect(accounts.deletionInventory(aid).count).toBe(0);expect(accounts.deletionInventory(bid)).toEqual(other);
  inspect('accounts.sqlite',db=>{expect((db.prepare('SELECT COUNT(*) n FROM install_state').get() as any).n).toBe(3);expect((db.prepare('SELECT COUNT(*) n FROM exchange_requests').get() as any).n).toBe(3);});
});

test('participation proof covers both acceptance and age rows without returning the declarations',()=>{
  const a=login('SYNTHETIC_UID_A'),b=login('SYNTHETIC_UID_B'),aid=a.account.identity.accountId,bid=b.account.identity.accountId;
  for(const p of [a,b])participation.accept(p,ACCOUNT_SERVICE_VERSION,true,{band:'19_plus',guardianPermission:false});
  const before=participation.deletionInventory(aid),other=participation.deletionInventory(bid);
  expect(before).toMatchObject({scope:'account-service',count:2,blockers:[]});expect(JSON.stringify(before)).not.toMatch(/19_plus|guardian|va_/);
  now++;participation.updateAge(a,ACCOUNT_SERVICE_VERSION,now-1,true,{band:'16_18',guardianPermission:true});
  expect(participation.deletionInventory(aid).digest).not.toBe(before.digest);participation.deleteAccount(aid);
  expect(participation.deletionInventory(aid).count).toBe(0);expect(participation.deletionInventory(bid)).toEqual(other);
});

test('report proof includes expired encrypted rows until removal and preserves another account',()=>{
  const aid=login('SYNTHETIC_UID_A').account.identity.accountId,bid=login('SYNTHETIC_UID_B').account.identity.accountId;
  for(const id of [aid,bid])reports.receive(id,{requestId:'airq_'+'a'.repeat(32),kind:'answer',reason:'harmful',excerpt:'SYNTHETIC_PRIVATE_REPORT'});
  const before=reports.deletionInventory(aid),other=reports.deletionInventory(bid);expect(before).toMatchObject({scope:'ai-reports',count:1,blockers:[]});
  expect(JSON.stringify(before)).not.toMatch(/SYNTHETIC_PRIVATE|va_|payload|owner/);now+=1001;
  expect(reports.deletionInventory(aid)).toEqual(before);reports.deleteAccount(aid);
  expect(reports.deletionInventory(aid).count).toBe(0);expect(reports.deletionInventory(bid)).toEqual(other);
});

test('AI proof blocks open and unapplied work but permits validated applied success and scopes deletion',()=>{
  const aid=login('SYNTHETIC_UID_A').account.identity.accountId,bid=login('SYNTHETIC_UID_B').account.identity.accountId;
  results.claim(aid,'job-a','session-a','answer_generation','answer_generation','f'.repeat(64));
  results.observeJob(bid,'job-b');const other=results.deletionInventory(bid),open=results.deletionInventory(aid);
  expect(open.blockers).toEqual(expect.arrayContaining(['AI_SETTLEMENT_OPEN','AI_SETTLEMENT_UNAPPLIED','AI_FLOW_UNSETTLED']));
  results.retain(aid,'job-a','answer_generation',final);
  expect(results.deletionInventory(aid).blockers).toContain('AI_SETTLEMENT_UNAPPLIED');
  results.markSettlementApplied(aid,'job-a','committed');const complete=results.deletionInventory(aid);
  expect(complete).toMatchObject({scope:'account-ai',count:3,blockers:[]});expect(complete.digest).not.toBe(open.digest);
  expect(JSON.stringify(complete)).not.toMatch(/SYNTHETIC_PRIVATE|va_|job-a|session-a|payload/);
  results.deleteAccount(aid);expect(results.deletionInventory(aid).count).toBe(0);expect(results.deletionInventory(bid)).toEqual(other);
});

test.each(['review','missing','orphan'] as const)('AI %s evidence fails closed without reconciling or deleting it',mode=>{
  const aid=login('SYNTHETIC_UID_A').account.identity.accountId;
  results.claim(aid,'job-a','session-a','answer_generation','answer_generation','f'.repeat(64));
  if(mode==='review'){
    results.retain(aid,'job-a','answer_generation',{schema_version:'1.0',status:'ready',answer:42});results.settleDecision(aid,'job-a');
  }else if(mode==='missing'){
    results.settleDecision(aid,'job-a',{forceRelease:true});results.markSettlementApplied(aid,'job-a','missing');
  }else inspect('account-ai.sqlite',db=>db.prepare('DELETE FROM ai_settlements WHERE account_id=?').run(aid));
  const proof=results.deletionInventory(aid);expect(proof.blockers).toContain(mode==='review'?'AI_SETTLEMENT_REVIEW':mode==='missing'?'AI_SETTLEMENT_INCOMPLETE':'AI_FLOW_UNSETTLED');
  expect(results.deletionInventory(aid)).toEqual(proof);expect(proof.count).toBeGreaterThan(0);
});

test('terminal applied release blocks late results even with a historical dispatched stage',()=>{
  const aid=login('SYNTHETIC_UID_A').account.identity.accountId;
  results.claim(aid,'job-a','session-a','answer_generation','answer_generation','f'.repeat(64));
  results.settleDecision(aid,'job-a',{forceRelease:true});results.markSettlementApplied(aid,'job-a','released');
  expect(results.deletionInventory(aid).blockers).toEqual([]);expect(()=>results.retain(aid,'job-a','answer_generation',final)).toThrow('ACCOUNT_RESULT_FAILED');
});

test('AI key mismatch and encrypted-byte corruption prevent deletion evidence approval',()=>{
  const aid=login('SYNTHETIC_UID_A').account.identity.accountId;
  results.claim(aid,'job-a','session-a','answer_generation','answer_generation','f'.repeat(64));results.retain(aid,'job-a','answer_generation',final);results.markSettlementApplied(aid,'job-a','committed');
  const before=results.deletionInventory(aid),wrong=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,63),1000,()=>now);
  try{expect(wrong.deletionInventory(aid).blockers).toContain('AI_RESULT_EVIDENCE_UNAVAILABLE');}finally{wrong.close();}
  inspect('account-ai.sqlite',db=>db.prepare("UPDATE ai_stages SET payload=? WHERE account_id=?").run(Buffer.alloc(64,1),aid));
  const after=results.deletionInventory(aid);expect(after.digest).not.toBe(before.digest);expect(after.blockers).toContain('AI_RESULT_EVIDENCE_UNAVAILABLE');
});

test('AI inventory does not run TTL cleanup and includes expiration markers after explicit cleanup',()=>{
  const aid=login('SYNTHETIC_UID_A').account.identity.accountId;
  results.claim(aid,'job-a','session-a','answer_generation','answer_generation','f'.repeat(64));results.retain(aid,'job-a','answer_generation',final);results.markSettlementApplied(aid,'job-a','committed');
  const before=results.deletionInventory(aid);now+=1001;expect(results.deletionInventory(aid)).toEqual(before);
  results.purgeExpired();const after=results.deletionInventory(aid);expect(after.count).toBe(4);expect(after.blockers).toEqual([]);expect(after.digest).not.toBe(before.digest);
  results.deleteAccount(aid);expect(results.deletionInventory(aid).count).toBe(0);
});

test('all inventory entrypoints reject invalid identifiers without exposing source data',()=>{
  for(const store of [accounts,participation,results,reports])for(const id of ['',null,undefined,42,"' OR 1=1 --"])expect(()=>store.deletionInventory(id as string)).toThrow();
});

test('internal settlement receipts are ordered, scoped, read-only and contain no AI payload',()=>{
  const aid=login('SYNTHETIC_UID_A').account.identity.accountId,bid=login('SYNTHETIC_UID_B').account.identity.accountId;
  results.observeJob(aid,'z-pending');results.observeJob(bid,'other-owner');
  results.claim(aid,'a-committed','private-session','answer_generation','answer_generation','f'.repeat(64));
  const receipt=results.retain(aid,'a-committed','answer_generation',final);results.markSettlementApplied(aid,'a-committed','committed');
  const before=results.deletionInventory(aid),rows=results.deletionSettlements(aid);
  expect(rows).toEqual([
    {jobId:'a-committed',decision:'commit',outcome:'committed',resultId:receipt.resultId,sha256:receipt.sha256},
    {jobId:'z-pending',decision:'open',outcome:null,resultId:null,sha256:null},
  ]);
  expect(JSON.stringify(rows)).not.toMatch(/SYNTHETIC_PRIVATE|private-session|other-owner|payload|va_/);expect(results.deletionInventory(aid)).toEqual(before);
  results.deleteAccount(aid);expect(results.deletionSettlements(aid)).toEqual([]);expect(results.deletionSettlements(bid)).toHaveLength(1);
  expect(()=>results.deletionSettlements('')).toThrow('ACCOUNT_REQUIRED');
});
