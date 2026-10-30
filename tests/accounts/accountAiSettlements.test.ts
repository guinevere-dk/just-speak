import Database from 'better-sqlite3';
import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {AI_SETTLEMENT_GRACE_MS,AI_SETTLEMENT_REVIEW_MS,SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';

const key=Buffer.alloc(32,67),fingerprint='e'.repeat(64),a='synthetic-owner',j='synthetic-job';
const final={schema_version:'1.0',status:'ready',answer:'This is a synthetic stored answer.'};
const asr={schema_version:'1.0',status:'ready',transcript_raw:'Synthetic transcription.'};
let root:string,now:number,stores:SqliteAccountAiResults[];
const file=()=>join(root,'account-ai.sqlite');
const open=(encryptionKey=key,ttl=60000)=>{const store=new SqliteAccountAiResults(file(),root,encryptionKey,ttl,()=>now);stores.push(store);return store;};
const closeAll=()=>{for(const store of stores)store.close();stores=[];};
const claim=(store:SqliteAccountAiResults,operation:'transcription'|'answer_generation'='answer_generation',job=j)=>store.claim(a,job,'synthetic-session','answer_generation',operation,fingerprint);
const inspect=<T>(work:(db:Database.Database)=>T)=>{const db=new Database(file());try{return work(db);}finally{db.close();}};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'just-speak-ai-settlement-'));now=1_800_000_000_000;stores=[];});
afterEach(()=>{closeAll();if(!resolve(root).startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_TEST_CLEANUP');rmSync(root,{recursive:true,force:true});});

test('orphan observation survives reopen, waits the full grace, and fences its first late dispatch',()=>{
  let store=open();const seen=store.observeJob(a,j);now+=AI_SETTLEMENT_GRACE_MS-1;expect(store.settleDecision(a,j).decision).toBe('open');
  closeAll();store=open();expect(store.observeJob(a,j)).toEqual(seen);now++;
  expect(store.settleDecision(a,j)).toMatchObject({decision:'release',reason:'ORPHAN_GRACE_ENDED'});
  expect(()=>claim(store)).toThrow('ACCOUNT_RESULT_FAILED');expect(store.recoveryStage(a,j,'answer_generation').state).toBe('failed');
});

test('validated final retain and commit intent survive crash, TTL purge, and idempotent ledger acknowledgement',()=>{
  let store=open();claim(store);const receipt=store.retain(a,j,'answer_generation',final);
  expect(store.settleDecision(a,j)).toMatchObject({decision:'commit',...receipt});closeAll();now+=60000;store=open();
  expect(()=>store.recover(a,j,'answer_generation')).toThrow('ACCOUNT_RESULT_EXPIRED');
  expect(store.settleDecision(a,j,{forceRelease:true,reason:'PROVEN_FAILURE'})).toMatchObject({decision:'commit',...receipt});
  expect(store.pendingSettlements()).toHaveLength(1);store.markSettlementApplied(a,j,'committed');store.markSettlementApplied(a,j,'committed');
  expect(store.pendingSettlements()).toEqual([]);expect(()=>store.markSettlementApplied(a,j,'released')).toThrow('ACCOUNT_RESULT_CONFLICT');
});

test('a failed intent write rolls back final retention rather than disguising database failure as review',()=>{
  const store=open();claim(store);
  inspect(db=>db.exec("CREATE TRIGGER synthetic_commit_failure BEFORE UPDATE OF decision ON ai_settlements WHEN NEW.decision='commit' BEGIN SELECT RAISE(ABORT,'SYNTHETIC_INTENT_FAILURE'); END"));
  expect(()=>store.retain(a,j,'answer_generation',final)).toThrow('SYNTHETIC_INTENT_FAILURE');
  expect(store.stage(a,j,'answer_generation',fingerprint)).toBe('dispatched');expect(store.settlementDiagnostics()[0].state).toBe('open');
  inspect(db=>db.exec('DROP TRIGGER synthetic_commit_failure'));store.retain(a,j,'answer_generation',final);expect(store.settleDecision(a,j).decision).toBe('commit');
});

test('a committed final intent cannot start a new stage or retain an older ASR response',()=>{
  const store=open();claim(store,'transcription');claim(store);store.retain(a,j,'answer_generation',final);
  expect(()=>store.retain(a,j,'transcription',asr)).toThrow('ACCOUNT_RESULT_CONFLICT');
  claim(store,'answer_generation','second-job');store.retain(a,'second-job','answer_generation',final);
  expect(()=>claim(store,'transcription','second-job')).toThrow('ACCOUNT_RESULT_CONFLICT');
});

test('ASR-only live resume is preserved and exact TTL expiry fences/release without waiting for unknown-provider grace',()=>{
  const store=open();claim(store,'transcription');store.retain(a,j,'transcription',asr);now+=59999;
  expect(store.settleDecision(a,j).decision).toBe('open');expect(store.recover(a,j,'transcription').output).toEqual(asr);now++;
  expect(store.settleDecision(a,j)).toMatchObject({decision:'release',reason:'ASR_EXPIRED'});
  expect(()=>claim(store)).toThrow('ACCOUNT_RESULT_FAILED');expect(()=>store.resumeTranscribed(a,j,'next-session',()=>{})).toThrow('ACCOUNT_RESULT_FAILED');
});

test('expired ASR does not prematurely release an already dispatched final stage',()=>{
  const store=open();claim(store,'transcription');store.retain(a,j,'transcription',asr);claim(store);now+=60000;
  expect(store.settleDecision(a,j).decision).toBe('open');now+=AI_SETTLEMENT_GRACE_MS-60000;
  expect(store.settleDecision(a,j)).toMatchObject({decision:'release',reason:'GRACE_ENDED_NO_FINAL'});
  expect(()=>store.retain(a,j,'answer_generation',final)).toThrow('ACCOUNT_RESULT_FAILED');
});

test.each(['transcription','answer_generation'] as const)('proven %s failure survives a crash before ledger release and needs no timeout inference',operation=>{
  let store=open();claim(store,operation);store.fail(a,j,operation);closeAll();store=open();
  expect(store.settleDecision(a,j)).toMatchObject({decision:'release',reason:'PROVEN_STAGE_FAILURE'});
  expect(()=>store.retain(a,j,operation,operation==='transcription'?asr:final)).toThrow('ACCOUNT_RESULT_FAILED');
});

test('ASR retention begun near the grace boundary remains resumable through its own TTL',()=>{
  const store=open();store.observeJob(a,j);now+=AI_SETTLEMENT_GRACE_MS-1;claim(store,'transcription');store.retain(a,j,'transcription',asr);now+=2;
  expect(store.settleDecision(a,j).decision).toBe('open');now+=59998;expect(store.settleDecision(a,j).decision).toBe('release');
});

test('a final dispatch near the ASR TTL gets a full new grace rather than a short remainder of the first observation',()=>{
  const store=open(key,AI_SETTLEMENT_GRACE_MS);claim(store,'transcription');store.retain(a,j,'transcription',asr);
  now+=AI_SETTLEMENT_GRACE_MS-1000;claim(store);const dispatchedAt=now;now+=2000;
  expect(store.settleDecision(a,j).decision).toBe('open');expect(store.settlementDiagnostics()[0].deadlineAtMs).toBe(dispatchedAt+AI_SETTLEMENT_GRACE_MS);
  expect(claim(store)).toBe(false);expect(store.settlementDiagnostics()[0].deadlineAtMs).toBe(dispatchedAt+AI_SETTLEMENT_GRACE_MS);
  now=dispatchedAt+AI_SETTLEMENT_GRACE_MS;expect(store.settleDecision(a,j).decision).toBe('release');
});

test.each(['retain-first','release-first'])('two connections serialize final result against terminal fence: %s',order=>{
  const one=open(),two=open();claim(one);now+=AI_SETTLEMENT_GRACE_MS;
  if(order==='retain-first'){
    const receipt=one.retain(a,j,'answer_generation',final);expect(two.settleDecision(a,j)).toMatchObject({decision:'commit',...receipt});
  }else{
    expect(two.settleDecision(a,j).decision).toBe('release');expect(()=>one.retain(a,j,'answer_generation',final)).toThrow('ACCOUNT_RESULT_FAILED');
  }
  expect(claim(one)).toBe(false);expect(claim(two)).toBe(false);
});

test('invalid retained final enters finite operator review, exposes only hash metadata, and can be explicitly resolved',()=>{
  const store=open();claim(store);store.retain(a,j,'answer_generation',{status:'ready',answer:42});
  expect(store.settleDecision(a,j)).toMatchObject({decision:'review',reason:'FINAL_RESULT_INVALID'});
  const diagnostic=store.settlementDiagnostics()[0];expect(JSON.stringify(diagnostic)).not.toContain(a);expect(JSON.stringify(diagnostic)).not.toContain(j);
  expect(diagnostic).toMatchObject({state:'review',reviewDeadlineAtMs:now+AI_SETTLEMENT_REVIEW_MS,overdue:false});
  expect(store.reviewJob(diagnostic.reference)).toEqual({accountId:a,jobId:j});expect(store.reviewJob('ais_'+'0'.repeat(64))).toBeNull();
  now+=AI_SETTLEMENT_REVIEW_MS-1;expect(store.settlementDiagnostics()[0].overdue).toBe(false);
  expect(store.settleDecision(a,j,{forceRelease:true})).toMatchObject({decision:'review'});
  expect(store.resolveReview(a,j)).toMatchObject({decision:'release',reason:'OPERATOR_NO_VALID_FINAL'});expect(store.reviewJob(diagnostic.reference)).toBeNull();
  expect(()=>store.retain(a,j,'answer_generation',final)).toThrow('ACCOUNT_RESULT_FAILED');
});

test.each(['invalid','corrupt'])('unresolved %s final ends at the fixed seven-day review deadline and rejects late output',mode=>{
  let store=open();claim(store);store.retain(a,j,'answer_generation',mode==='invalid'?{status:'ready',answer:42}:final);
  if(mode==='corrupt'){
    closeAll();inspect(db=>{db.exec('DROP TABLE ai_settlements');db.pragma('user_version=2');db.prepare('UPDATE ai_stages SET payload=?').run(Buffer.alloc(48,9));});store=open();
  }
  expect(store.settleDecision(a,j).decision).toBe('review');const deadline=store.settlementDiagnostics()[0].reviewDeadlineAtMs!;
  now=deadline-1;expect(store.settleDecision(a,j).decision).toBe('review');expect(store.settleDecision(a,j).decision).toBe('review');
  expect(store.settlementDiagnostics()[0].reviewDeadlineAtMs).toBe(deadline);now++;
  expect(store.settleDecision(a,j)).toMatchObject({decision:'release',reason:'REVIEW_EXPIRED_UNDELIVERABLE'});
  expect(()=>store.retain(a,j,'answer_generation',final)).toThrow('ACCOUNT_RESULT_FAILED');expect(claim(store)).toBe(false);
  closeAll();store=open();expect(store.settleDecision(a,j).decision).toBe('release');expect(store.recoveryStage(a,j,'answer_generation').state).toBe('failed');
});

test('review expiry revalidates final evidence and commits a readable valid result instead of releasing it',()=>{
  let store=open();claim(store);const receipt=store.retain(a,j,'answer_generation',final);closeAll();
  inspect(db=>{db.exec('DROP TABLE ai_settlements');db.pragma('user_version=2');});store=open(Buffer.alloc(32,68));expect(store.settleDecision(a,j).decision).toBe('review');
  closeAll();store=open();now+=AI_SETTLEMENT_REVIEW_MS;
  expect(store.settleDecision(a,j)).toMatchObject({decision:'commit',...receipt});
});

test('validated immutable commit intent remains committed beyond review deadline even when content has expired',()=>{
  let store=open();claim(store);const receipt=store.retain(a,j,'answer_generation',final);closeAll();now+=AI_SETTLEMENT_REVIEW_MS+1;store=open();
  expect(store.settleDecision(a,j,{forceRelease:true})).toMatchObject({decision:'commit',...receipt});
  expect(()=>store.recover(a,j,'answer_generation')).toThrow('ACCOUNT_RESULT_EXPIRED');
});

test('legacy wrong-key evidence is review, and authorized resolution with the restored key commits instead of releasing',()=>{
  let store=open();claim(store);const receipt=store.retain(a,j,'answer_generation',final);closeAll();
  inspect(db=>{db.exec('DROP TABLE ai_settlements');db.pragma('user_version=2');});store=open(Buffer.alloc(32,68));
  expect(store.settleDecision(a,j)).toMatchObject({decision:'review',reason:'FINAL_RESULT_UNAVAILABLE'});closeAll();store=open();
  expect(store.resolveReview(a,j)).toMatchObject({decision:'commit',...receipt});
});

test.each([1,2])('schema v%s migrates additively, preserves stage bytes, and captures expired legacy final evidence before purge',version=>{
  let store=open();claim(store);const receipt=store.retain(a,j,'answer_generation',final);const stage=inspect(db=>db.prepare('SELECT * FROM ai_stages').get());closeAll();
  inspect(db=>{db.exec('DROP TABLE ai_settlements');if(version===1)db.exec('DROP TABLE ai_expired_stages');db.pragma('user_version='+version);});
  store=open();expect(inspect(db=>db.prepare('SELECT * FROM ai_stages').get())).toEqual(stage);expect(inspect(db=>db.pragma('user_version',{simple:true}))).toBe(3);
  closeAll();now+=60001;store=open();expect(store.settleDecision(a,j)).toMatchObject({decision:'commit',...receipt});
  expect(inspect(db=>db.prepare('SELECT payload FROM ai_stages').get())).toEqual({payload:null});
});

test('ledger refund release fences an existing commit intent without deleting final content before TTL',()=>{
  const store=open();claim(store);store.retain(a,j,'answer_generation',final);store.markSettlementApplied(a,j,'released');
  expect(store.recoveryStage(a,j,'answer_generation').state).toBe('failed');expect(()=>store.recover(a,j,'answer_generation')).toThrow('ACCOUNT_RESULT_FAILED');
  expect(inspect(db=>(db.prepare('SELECT length(payload) n FROM ai_stages').get() as any).n)).toBeGreaterThan(0);
  expect(()=>store.check(a,j,'new-session','answer_generation',true)).toThrow('ACCOUNT_RESULT_FAILED');
});

test('terminal settlement queue rotates failed applications even when the clock is fixed',()=>{
  const store=open();for(let n=0;n<3;n++){store.observeJob(a,'job-'+n);store.settleDecision(a,'job-'+n,{forceRelease:true});}
  const first=store.pendingSettlements(2);expect(first.map(r=>r.jobId)).toEqual(['job-0','job-1']);expect(store.pendingSettlements(2)[0].jobId).toBe('job-2');
});

test.each(['orphan','review','release'])('trusted already-committed ledger receipt resolves a legacy %s journal without reapplying a charge',mode=>{
  const store=open();const receipt=mode==='review'?(claim(store),store.retain(a,j,'answer_generation',{answer:42})):{resultId:'res_'+'3'.repeat(32),sha256:'4'.repeat(64)};
  if(mode==='review')expect(store.settleDecision(a,j).decision).toBe('review');
  if(mode==='release')expect(store.settleDecision(a,j,{forceRelease:true}).decision).toBe('release');
  expect(store.adoptCommittedReceipt(a,j,receipt.resultId,receipt.sha256)).toMatchObject({decision:'commit',reason:'EXISTING_COMMITTED_RECEIPT',...receipt});
  expect(store.pendingSettlements()).toEqual([]);expect(store.settlementDiagnostics()[0]).toMatchObject({state:'commit',applied:true,outcome:'committed'});
  expect(store.adoptCommittedReceipt(a,j,receipt.resultId,receipt.sha256).decision).toBe('commit');
  expect(store.settleDecision(a,j,{forceRelease:true})).toMatchObject({decision:'commit',...receipt});
});

test('adopting a prior committed receipt rejects malformed IDs and mismatching immutable receipt evidence',()=>{
  const store=open();claim(store);const receipt=store.retain(a,j,'answer_generation',final);
  expect(()=>store.adoptCommittedReceipt(a,j,'not-a-result',receipt.sha256)).toThrow('ACCOUNT_RESULT_INVALID');
  expect(()=>store.adoptCommittedReceipt(a,j,receipt.resultId,'not-a-digest')).toThrow('ACCOUNT_RESULT_INVALID');
  expect(()=>store.adoptCommittedReceipt(a,j,'res_'+'0'.repeat(32),receipt.sha256)).toThrow('ACCOUNT_RESULT_CONFLICT');
  expect(()=>store.adoptCommittedReceipt(a,j,receipt.resultId,'0'.repeat(64))).toThrow('ACCOUNT_RESULT_CONFLICT');
  expect(store.settleDecision(a,j)).toMatchObject({decision:'commit',...receipt});expect(store.pendingSettlements()).toHaveLength(1);
});

test('deletion clears only the requested owner settlement metadata and preserves another owner',()=>{
  const store=open();store.observeJob(a,j);store.observeJob('synthetic-other',j);store.deleteAccount(a);
  expect(store.settlementDiagnostics()).toHaveLength(1);expect(store.settleDecision('synthetic-other',j).decision).toBe('open');
});

test('new public settlement methods reject invalid identifiers and expose no unknown review capability',()=>{
  const store=open();for(const bad of ['',"unsafe'",'x'.repeat(161)]){
    expect(()=>store.observeJob(bad,j)).toThrow('ACCOUNT_RESULT_INVALID');expect(()=>store.settleDecision(a,bad)).toThrow('ACCOUNT_RESULT_INVALID');
    expect(()=>store.resolveReview(bad,j)).toThrow('ACCOUNT_RESULT_INVALID');expect(()=>store.markSettlementApplied(a,bad,'missing')).toThrow('ACCOUNT_RESULT_INVALID');
  }
  expect(store.reviewJob('raw-account')).toBeNull();expect(()=>store.pendingSettlements(0)).toThrow('ACCOUNT_RESULT_INVALID');
});
