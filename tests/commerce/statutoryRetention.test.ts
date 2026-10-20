import Database from 'better-sqlite3';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,linkSync} from 'fs';
import {tmpdir} from 'os';import {join,resolve,sep} from 'path';import {randomUUID,createHash} from 'crypto';
import {SqliteStatutoryRetention,StatutoryRecord} from '../../src/server/billing/statutoryRetention';
import {statutoryRetentionDeadline} from '../../src/config/statutoryRetention';
let root:string,now:number,store:SqliteStatutoryRetention;
const key=()=>Buffer.alloc(32,41),owner='va_11111111-1111-1111-1111-111111111111',other='va_22222222-2222-2222-2222-222222222222';
const record=(category:StatutoryRecord['category']='payment_supply'):StatutoryRecord=>({id:createHash('sha256').update(randomUUID()).digest('hex'),accountId:category==='advertisement'?null:owner,category,occurredAtMs:now,retentionStartAtMs:now,document:'SYNTHETIC MINIMAL TRANSACTION EVIDENCE'});
const path=()=>join(root,'legal-records.sqlite');
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-statutory-'));now=Date.parse('2026-10-17T00:00:00Z');store=new SqliteStatutoryRetention(path(),root,key(),()=>now);});
afterEach(()=>{store.close();if(!resolve(root).startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_TEST_CLEANUP');rmSync(root,{recursive:true,force:true});});
test.each([['contract','2031-10-17T00:00:00.000Z'],['payment_supply','2031-10-17T00:00:00.000Z'],['withdrawal','2031-10-17T00:00:00.000Z'],['complaint','2029-10-17T00:00:00.000Z'],['advertisement','2027-04-17T00:00:00.000Z']])('%s has its own fixed statutory horizon', (category,end)=>{
 const r=record(category as StatutoryRecord['category']);expect(store.archive(r).expiresAtMs).toBe(Date.parse(end));expect(store.readForAccount(r.accountId,r.id)).toEqual(r);
});
test('calendar deadlines clamp leap days and month-end instead of extending or shortening by an approximate day count',()=>{
 expect(new Date(statutoryRetentionDeadline('contract',Date.parse('2024-02-29T12:34:56Z'))).toISOString()).toBe('2029-02-28T12:34:56.000Z');
 expect(new Date(statutoryRetentionDeadline('advertisement',Date.parse('2026-08-31T00:00:00Z'))).toISOString()).toBe('2027-02-28T00:00:00.000Z');
});
test('necessary evidence is encrypted, scoped and stable across repeat import/restart without reading learning files',()=>{
 const r=record(),first=store.archive(r);writeFileSync(join(root,'learning.sqlite'),Buffer.from('SYNTHETIC_LEARNING_FILE'));writeFileSync(join(root,'original.m4a'),Buffer.from('SYNTHETIC_ORIGINAL_AUDIO'));
 now+=86400000;expect(store.archive({...r})).toEqual(first);expect(()=>store.archive({...r,document:'CHANGED'})).toThrow('RETENTION_RECORD_CONFLICT');expect(store.readForAccount(other,r.id)).toBeNull();
 store.close();store=new SqliteStatutoryRetention(path(),root,key(),()=>now);expect(store.readForAccount(owner,r.id)).toEqual(r);
 for(const suffix of ['','-wal']){let bytes:Buffer;try{bytes=readFileSync(path()+suffix);}catch{continue;}expect(bytes.includes(Buffer.from(r.document))).toBe(false);expect(bytes.includes(Buffer.from(owner))).toBe(false);}
 expect(readFileSync(join(root,'learning.sqlite')).toString()).toBe('SYNTHETIC_LEARNING_FILE');expect(readFileSync(join(root,'original.m4a')).toString()).toBe('SYNTHETIC_ORIGINAL_AUDIO');
});
test('expiry removes the payload on exact deadline/reopen while unexpired other category and owner evidence remains',()=>{
 const short=record('advertisement'),long=record('contract');store.archive(short);const deadline=store.archive(long).expiresAtMs;now=statutoryRetentionDeadline('advertisement',short.occurredAtMs)-1;
 expect(store.readForAccount(null,short.id)).toEqual(short);now++;store.close();store=new SqliteStatutoryRetention(path(),root,key(),()=>now);expect(store.readForAccount(null,short.id)).toBeNull();expect(store.readForAccount(owner,long.id)).toEqual(long);
 now=deadline;expect(store.purgeExpired()).toBe(1);const raw=new Database(path());try{expect(raw.prepare('SELECT count(*) n FROM statutory_records').get()).toEqual({n:0});}finally{raw.close();}
 expect(()=>store.archive(short)).toThrow('RETENTION_RECORD_EXPIRED');
});
test('malformed, future, overlarge or extra credential fields never become evidence',()=>{
 const r=record();
 for(const value of [{...r,purchaseToken:'FORBIDDEN'},{...r,occurredAtMs:now+1},{...r,occurredAtMs:-1},{...r,retentionStartAtMs:now-1},{...r,retentionStartAtMs:null},{...r,category:'unknown'},{...r,document:'x'.repeat(65537)},{...r,accountId:'email@example.invalid'},{...r,category:'advertisement'}]){
  expect(()=>store.archive(value as any)).toThrow();
 }
 expect(store.readForAccount(owner,r.id)).toBeNull();
});
test('wrong key and metadata tampering fail without returning evidence',()=>{
 const r=record();store.archive(r);const raw=new Database(path());raw.prepare('UPDATE statutory_records SET expires_at=expires_at+1').run();raw.close();
 expect(()=>store.readForAccount(owner,r.id)).toThrow('RETENTION_EVIDENCE_UNAVAILABLE');
 store.close();expect(()=>new SqliteStatutoryRetention(path(),root,Buffer.alloc(32,42),()=>now)).toThrow('RETENTION_KEY_MISMATCH');
});
test('foreign databases and hardlinked files are rejected without rewriting the source',()=>{
 store.close();const foreign=join(root,'foreign');require('fs').mkdirSync(foreign);const file=join(foreign,'legal-records.sqlite'),raw=new Database(file);raw.exec('CREATE TABLE personal_notes (value TEXT)');raw.close();
 expect(()=>new SqliteStatutoryRetention(file,foreign,key(),()=>now)).toThrow('NOT_RETENTION_DATABASE');const check=new Database(file);expect(check.prepare("SELECT name FROM sqlite_master WHERE name='personal_notes'").get()).toBeDefined();check.close();
 const linked=join(root,'linked');require('fs').mkdirSync(linked);linkSync(path(),join(linked,'legal-records.sqlite'));expect(()=>new SqliteStatutoryRetention(join(linked,'legal-records.sqlite'),linked,key(),()=>now)).toThrow('INVALID_RETENTION_PATH');
});
test('busy WAL cleanup remains pending and succeeds only after the reader releases it',()=>{
 const r=record('advertisement');store.archive(r);const reader=new Database(path());reader.exec('BEGIN');reader.prepare('SELECT * FROM statutory_records').all();
 now=statutoryRetentionDeadline(r.category,r.occurredAtMs);
 try{expect(()=>store.purgeExpired()).toThrow('RETENTION_STORAGE_PENDING');}finally{reader.exec('ROLLBACK');reader.close();}
 expect(store.purgeExpired()).toBe(0);expect(store.readForAccount(null,r.id)).toBeNull();
});

test('reviewed completion start preserves older contract evidence for the full period after completion, never from a guessed event date',()=>{
 const r={...record('contract'),occurredAtMs:Date.parse('2010-01-01T00:00:00Z'),retentionStartAtMs:now};
 expect(store.archive(r).expiresAtMs).toBe(Date.parse('2031-10-17T00:00:00Z'));expect(store.readForAccount(owner,r.id)).toEqual(r);
});
