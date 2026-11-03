import Database from 'better-sqlite3';
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'fs';import {tmpdir} from 'os';import {join,resolve,sep} from 'path';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
let root:string,now:number,store:SqliteAccountAiResults;
const file=()=>join(root,'account-ai.sqlite');
const open=()=>new SqliteAccountAiResults(file(),root,Buffer.alloc(32,17),1000,()=>now);
const seed=(a='owner-A',j='job-A',o:'transcription'|'answer_generation'='answer_generation')=>{expect(store.claim(a,j,'session','answer_generation',o,'f'.repeat(64))).toBe(true);store.retain(a,j,o,{transcript:'SYNTHETIC_ONLY_'+a});};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-retention-'));now=Date.parse('2026-10-17T02:00:00Z');store=open();});
afterEach(()=>{jest.useRealTimers();store.close();if(!root.startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_TEST_CLEANUP');rmSync(root,{recursive:true,force:true});});
test('exact expiry removes encrypted payload, digest and result ID, while another owner stays recoverable',()=>{
 seed();now+=500;seed('owner-B','job-B');now+=500;expect(store.purgeExpired()).toBe(1);
 const db=new Database(file(),{readonly:true});try{
  expect(db.prepare("SELECT state,fingerprint,payload,sha256,result_id,expires_at FROM ai_stages WHERE account_id='owner-A'").get()).toEqual({state:'failed',fingerprint:'',payload:null,sha256:null,result_id:null,expires_at:null});
  expect((db.prepare('SELECT COUNT(*) n FROM ai_expired_stages').get() as any).n).toBe(1);
 }finally{db.close();}
 expect(()=>store.recover('owner-A','job-A','answer_generation')).toThrow('ACCOUNT_RESULT_EXPIRED');
 expect(store.claim('owner-A','job-A','session','answer_generation','answer_generation','f'.repeat(64))).toBe(false);
 expect(store.stage('owner-A','job-A','answer_generation','f'.repeat(64))).toBe('expired');
 expect(store.recover('owner-B','job-B','answer_generation').output).toEqual({transcript:'SYNTHETIC_ONLY_owner-B'});
 expect(store.purgeExpired()).toBe(0);
});
test('opening the store after downtime removes expired content without resetting dispatch identity',()=>{
 seed();store.close();now+=1001;store=open();expect(store.recoveryStage('owner-A','job-A','answer_generation')).toEqual({flow:true,state:'expired'});
 expect(store.claim('owner-A','job-A','session','answer_generation','answer_generation','f'.repeat(64))).toBe(false);
});
test('valid schema 1 migrates additively without losing an unexpired result',()=>{
 seed();const before=store.recover('owner-A','job-A','answer_generation');store.close();
 const old=new Database(file());old.exec('DROP TABLE ai_expired_stages; DROP TABLE ai_settlements');old.pragma('user_version=1');old.close();store=open();
 expect(store.recover('owner-A','job-A','answer_generation')).toEqual(before);
 const db=new Database(file(),{readonly:true});try{expect(db.pragma('user_version',{simple:true})).toBe(3);expect(db.pragma('foreign_key_check')).toEqual([]);}finally{db.close();}
});
test('expiry update failure rolls back the marker and retains retryable content until cleanup succeeds',()=>{
 seed();now+=1000;const db=new Database(file());
 try{
  db.exec("CREATE TRIGGER synthetic_expiry_failure BEFORE UPDATE OF payload ON ai_stages BEGIN SELECT RAISE(ABORT,'SYNTHETIC_EXPIRY_FAILURE'); END");
  expect(()=>store.purgeExpired()).toThrow('SYNTHETIC_EXPIRY_FAILURE');
  expect((db.prepare('SELECT COUNT(*) n FROM ai_expired_stages').get() as any).n).toBe(0);
  expect((db.prepare('SELECT length(payload) n FROM ai_stages').get() as any).n).toBeGreaterThan(0);
  db.exec('DROP TRIGGER synthetic_expiry_failure');expect(store.purgeExpired()).toBe(1);
 }finally{db.close();}
});
test('unknown dispatched jobs never expire into redispatch permission or lose their marker',()=>{
 store.claim('owner-A','job-A','session','answer_generation','answer_generation','f'.repeat(64));now+=86400000;
 expect(store.purgeExpired()).toBe(0);expect(store.stage('owner-A','job-A','answer_generation','f'.repeat(64))).toBe('dispatched');
 expect(store.claim('owner-A','job-A','session','answer_generation','answer_generation','f'.repeat(64))).toBe(false);
});
test('idle cleanup runs periodically, reports safe failure and stops on close',()=>{
 jest.useFakeTimers();seed();const failed=jest.fn();store.startExpiryCleanup(100,failed);now+=1000;jest.advanceTimersByTime(100);
 const db=new Database(file(),{readonly:true});try{expect((db.prepare('SELECT COUNT(*) n FROM ai_stages WHERE payload IS NOT NULL').get() as any).n).toBe(0);}finally{db.close();}
 expect(failed).not.toHaveBeenCalled();store.close();expect(jest.getTimerCount()).toBe(0);store=open();
});
test('owner deletion clears flow, result and expiry marker, preserving another owner',()=>{
 seed();now+=1001;store.purgeExpired();seed('owner-B','job-B');expect(store.deleteAccount('owner-A')).toBe(1);expect(store.deleteAccount('owner-A')).toBe(0);
 const db=new Database(file(),{readonly:true});try{for(const table of ['ai_flows','ai_stages','ai_expired_stages'])expect((db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE account_id=?`).get('owner-A') as any).n).toBe(0);}finally{db.close();}
 expect(store.recover('owner-B','job-B','answer_generation').output).toEqual({transcript:'SYNTHETIC_ONLY_owner-B'});
});


test('expired ASR cleanup is not rolled back by a rejected continuation transaction',()=>{
 seed('owner-A','job-A','transcription');now+=1000;
 expect(()=>store.resumeTranscribed('owner-A','job-A','session',()=>{})).toThrow('ACCOUNT_RESULT_EXPIRED');
 const db=new Database(file(),{readonly:true});try{expect(db.prepare('SELECT payload,fingerprint FROM ai_stages').get()).toEqual({payload:null,fingerprint:''});}finally{db.close();}
});


test('content expiry consolidates the database and clears old WAL frames',()=>{
 seed();expect(existsSync(file()+'-wal')).toBe(true);expect(readFileSync(file()+'-wal').length).toBeGreaterThan(0);
 now+=1000;store.purgeExpired();expect(existsSync(file()+'-wal')?readFileSync(file()+'-wal').length:0).toBe(0);
});
