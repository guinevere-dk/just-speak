import Database from 'better-sqlite3';
import { randomUUID } from 'crypto';
import { chmodSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { SqliteAccountStore, accountStorePathIsContained, ACCOUNT_STORE_APPLICATION_ID, ACCOUNT_STORE_TABLES, ACCOUNT_STORE_INDEXES, ACCOUNT_REQUEST_LIMIT_PER_INSTALL, ACCOUNT_HISTORY_RETENTION_MS, ACCOUNT_PURGE_BATCH_PER_TABLE } from '../../src/server/accounts/sqliteAccountStore';
import { GatewayError } from '../../src/ai/contracts/gatewayError';
import type { AccountInstallProof } from '../../src/server/accounts/contracts';
import type { VerifiedFirebaseIdentity } from '../../src/server/accounts/firebaseTokenVerifier';

const nonce=()=> 'areq_'+randomUUID();
let root:string,path:string,time:number,store:SqliteAccountStore;
const proof=(tokenId='install-a',sessionId='install-session-a'):AccountInstallProof=>({tokenId,sessionId,expiresAtMs:time+3_600_000});
const identity=(subject='synthetic-uid-a',issuer='https://securetoken.google.com/synthetic-project'):VerifiedFirebaseIdentity=>({issuer,subject,provider:'firebase',expiresAtMs:time+3_600_000,authenticatedAtMs:time-60_000});
const login=(install=proof(),who=identity(),expires=time+120_000)=>{const requestId=nonce();const ticket=store.beginExchange(install,requestId,store.installRevision(install));return{ticket,...store.finishExchange(ticket,who,expires)};};
const code=(work:()=>unknown,expected:string)=>{try{work();throw Error('Expected authorization failure');}catch(error){expect(error).toBeInstanceOf(GatewayError);expect((error as GatewayError).code).toBe(expected);}};
const inspect=<T>(work:(db:Database.Database)=>T):T=>{const db=new Database(path);try{return work(db);}finally{db.close();}};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-server-accounts-'));path=join(root,'accounts.sqlite');time=1_800_000_000_000;store=new SqliteAccountStore(path,root,()=>time);});
afterEach(()=>{try{store.close();}catch{}rmSync(root,{recursive:true,force:true});});

test('real persistent STRICT database reopens with stable issuer/subject identity across installations',()=>{
  const install=proof(),a=login(install);expect(a.sessionToken).toMatch(/^vas_[A-Za-z0-9_-]{43}$/);
  expect(lstatSync(path).isFile()).toBe(true);
  // NTFS ACLs cannot be inferred from Windows' POSIX-looking mode bits.
  if(process.platform!=='win32')expect(lstatSync(path).mode & 0o777).toBe(0o600);
  expect(a.principal.obfuscatedAccountId).toMatch(/^[0-9a-f]{64}$/);
  expect(store.authenticate(install,a.sessionToken).principal).toEqual(a.principal);
  store.close();store=new SqliteAccountStore(path,root,()=>time);
  expect(store.authenticate(install,a.sessionToken).principal).toEqual(a.principal);
  const another=login(proof('install-b','install-session-b'));
  expect(another.principal.account.identity.accountId).toBe(a.principal.account.identity.accountId);
  expect(another.principal.obfuscatedAccountId).toBe(a.principal.obfuscatedAccountId);
  expect(another.principal.account.session.sessionId).not.toBe(a.principal.account.session.sessionId);
  const otherIssuer=login(proof('install-c','install-session-c'),identity('synthetic-uid-a','https://securetoken.google.com/other-project'));
  expect(otherIssuer.principal.account.identity.accountId).not.toBe(a.principal.account.identity.accountId);
  const db=new Database(path);expect(db.pragma('application_id',{simple:true})).toBe(ACCOUNT_STORE_APPLICATION_ID);
  expect(db.pragma('user_version',{simple:true})).toBe(2);expect(db.prepare('PRAGMA table_list').all().filter((r:any)=>r.schema==='main' && r.name in ACCOUNT_STORE_TABLES).every((r:any)=>r.strict===1)).toBe(true);db.close();
});
test('logout before first session HTTP admission leaves a durable tombstone and never revokes later B',()=>{
  const install=proof(),lateNonce=nonce(),capturedRevision=store.installRevision(install);expect(capturedRevision).toBe(0);
  expect(store.logout(install,lateNonce)).toBe(true);expect(store.installRevision(install)).toBe(1);
  store.close();store=new SqliteAccountStore(path,root,()=>time);
  const b=login(install,identity('synthetic-uid-b')),before=store.authenticate(install,b.sessionToken),revision=store.installRevision(install);
  code(()=>store.beginExchange(install,lateNonce,capturedRevision),'AUTH_INVALID');
  code(()=>store.beginExchange(install,lateNonce,revision),'AUTH_INVALID');
  expect(store.logout(install,lateNonce)).toBe(false);expect(store.installRevision(install)).toBe(revision);
  expect(store.authenticate(install,b.sessionToken)).toEqual(before);
});
test('read-only challenge CAS denies a delayed never-admitted A after B without any B mutation',()=>{
  const install=proof(),lateNonce=nonce(),capturedRevision=store.installRevision(install);
  const countBefore=inspect(db=>(db.prepare('SELECT count(*) AS n FROM install_state').get() as {n:number}).n);expect(countBefore).toBe(0);
  const b=login(install,identity('synthetic-uid-b')),before=store.authenticate(install,b.sessionToken),revision=store.installRevision(install);
  code(()=>store.beginExchange(install,lateNonce,capturedRevision),'AUTH_INVALID');
  code(()=>store.beginExchange(install,nonce(),undefined as unknown as number),'AUTH_INVALID');
  expect(inspect(db=>db.prepare('SELECT request_id FROM exchange_requests WHERE request_id=?').get(lateNonce))).toBeUndefined();
  expect(store.authenticate(install,b.sessionToken)).toEqual(before);
  expect(store.logout(install,lateNonce)).toBe(true);
  expect(store.installRevision(install)).toBe(revision);expect(store.authenticate(install,b.sessionToken)).toEqual(before);
  code(()=>store.beginExchange(install,lateNonce,revision),'AUTH_INVALID');
});
test('begin invalidates A before async verification, delayed A finish/fail/logout cannot affect B',()=>{
  const install=proof(),a=login(install);const delayed=store.beginExchange(install,nonce(),store.installRevision(install));
  code(()=>store.authenticate(install,a.sessionToken),'AUTH_REVOKED');
  const b=login(install,identity('synthetic-uid-b'));
  code(()=>store.finishExchange(delayed,identity(),time+120_000),'AUTH_INVALID');
  expect(store.failExchange(delayed)).toBe(false);expect(store.logout(install,a.requestId)).toBe(false);expect(store.logout(install,delayed.requestId)).toBe(false);
  expect(store.authenticate(install,b.sessionToken).principal).toEqual(b.principal);
  expect(b.principal.account.identity.accountId).not.toBe(a.principal.account.identity.accountId);
});
test('logout cancels current pending/completed exchange and replay never resurrects sessions',()=>{
  const install=proof(),pending=store.beginExchange(install,nonce(),store.installRevision(install));expect(store.logout(install,pending.requestId)).toBe(true);
  code(()=>store.finishExchange(pending,identity(),time+120_000),'AUTH_INVALID');expect(store.logout(install,pending.requestId)).toBe(false);
  const current=login(install);expect(store.logout(install,current.requestId)).toBe(true);code(()=>store.authenticate(install,current.sessionToken),'AUTH_REVOKED');
  code(()=>store.beginExchange(install,current.requestId,store.installRevision(install)),'AUTH_INVALID');
  const next=login(install);code(()=>store.beginExchange(proof('other-install','other-session'),current.requestId,0),'AUTH_INVALID');
  expect(store.authenticate(install,next.sessionToken).principal).toEqual(next.principal);
});
test('failed exact current exchange stays failed; unrelated installation remains active',()=>{
  const otherProof=proof('other-install','other-session'),other=login(otherProof);
  const pending=store.beginExchange(proof(),nonce(),store.installRevision(proof()));expect(store.failExchange(pending)).toBe(true);expect(store.failExchange(pending)).toBe(false);
  code(()=>store.finishExchange(pending,identity(),time+120_000),'AUTH_INVALID');
  expect(store.authenticate(otherProof,other.sessionToken).principal).toEqual(other.principal);
});
test('session is bound to exact installation token/session and current proof expiry',()=>{
  const install=proof(),a=login(install);
  code(()=>store.authenticate(proof('another-install','install-session-a'),a.sessionToken),'AUTH_INVALID');
  code(()=>store.authenticate(proof('install-a','another-session'),a.sessionToken),'AUTH_INVALID');
  expect(store.logout(proof('install-a','another-session'),a.requestId)).toBe(false);
  expect(store.authenticate({...install,expiresAtMs:time+500},a.sessionToken).expiresAtMs).toBe(time+500);
  code(()=>store.authenticate({...install,expiresAtMs:time},a.sessionToken),'AUTH_EXPIRED');
  code(()=>store.installRevision(proof('install-a','rotated-install-session')),'AUTH_INVALID');
  code(()=>store.beginExchange(proof('install-a','rotated-install-session'),nonce(),store.installRevision(install)),'AUTH_INVALID');
  expect(store.authenticate(install,a.sessionToken).principal).toEqual(a.principal);
});
test('expiry is bounded by SDK, install and fifteen minutes; expired pending proof cannot finish',()=>{
  for(const bound of [time+900_001,time+1001]){
    const pending=store.beginExchange({...proof(),expiresAtMs:time+1000},nonce(),store.installRevision(proof()));
    code(()=>store.finishExchange(pending,identity(),bound),'AUTH_INVALID');store.failExchange(pending);
  }
  const sdkBound=store.beginExchange(proof(),nonce(),store.installRevision(proof()));code(()=>store.finishExchange(sdkBound,{...identity(),expiresAtMs:time+1000},time+1001),'AUTH_INVALID');
  const pending=store.beginExchange({...proof(),expiresAtMs:time+1000},nonce(),store.installRevision(proof()));time+=1000;
  code(()=>store.finishExchange(pending,identity(),time+500),'AUTH_EXPIRED');
  const current=login(proof(),identity(),time+500);time+=500;code(()=>store.authenticate(proof(),current.sessionToken),'AUTH_EXPIRED');
});
test('internal account revocation disables every device session and prevents reauthentication',()=>{
  const a=login(),otherProof=proof('other-install','other-session'),same=login(otherProof);
  const bProof=proof('b-install','b-session'),b=login(bProof,identity('synthetic-uid-b'));
  store.revokeAccount(a.principal.account.identity.accountId);
  code(()=>store.authenticate(proof(),a.sessionToken),'AUTH_REVOKED');code(()=>store.authenticate(otherProof,same.sessionToken),'AUTH_REVOKED');
  const pending=store.beginExchange(proof(),nonce(),store.installRevision(proof()));code(()=>store.finishExchange(pending,identity(),time+120_000),'AUTH_REVOKED');
  expect(store.authenticate(bProof,b.sessionToken).principal).toEqual(b.principal);
});
test('stores hashed opaque server token only, with no password/email/provider ID-token fields',()=>{
  const current=login();store.close();
  const bytes=readFileSync(path);expect(bytes.includes(Buffer.from(current.sessionToken))).toBe(false);
  const db=new Database(path);const row=db.prepare('SELECT token_hash FROM account_sessions').get() as {token_hash:string};expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);
  const columns=Object.keys(ACCOUNT_STORE_TABLES).flatMap(name=>(db.prepare(`PRAGMA table_info(${name})`).all() as {name:string}[]).map(row=>row.name));
  expect(columns.some(name=>/email|password|id_token|jwt/.test(name))).toBe(false);db.close();store=new SqliteAccountStore(path,root,()=>time);
});
test('foreign schema/application/version rejected before DDL or labels change',()=>{
  store.close();rmSync(path);const foreign=new Database(path);foreign.exec('CREATE TABLE personal_notes(id TEXT); INSERT INTO personal_notes VALUES (\'preserved\'); PRAGMA user_version=8');foreign.close();
  const before=readFileSync(path);code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');expect(readFileSync(path).equals(before)).toBe(true);
  const check=new Database(path);expect(check.pragma('application_id',{simple:true})).toBe(0);expect(check.pragma('user_version',{simple:true})).toBe(8);expect(check.prepare('SELECT id FROM personal_notes').get()).toEqual({id:'preserved'});check.close();
});
test('tampered exact schema, extra objects and broken foreign keys fail closed on restart',()=>{
  store.close();const tamper=new Database(path);tamper.exec('CREATE TABLE unexpected(value TEXT)');tamper.close();code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');
  const fix=new Database(path);fix.exec('DROP TABLE unexpected; PRAGMA foreign_keys=OFF; INSERT INTO accounts VALUES(\'x\',\'synthetic\',\'synthetic\',\''+'a'.repeat(64)+'\',NULL); INSERT INTO account_sessions VALUES(\'x\',\''+'b'.repeat(64)+'\',\'missing-account\',\'missing-install\',\'missing-session\',1,\'missing-request\',100,NULL)');fix.close();
  code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');
});
test('matching table names with changed definition or forged schema labels are not repaired',()=>{
  store.close();const db=new Database(path);db.pragma('application_id=0');db.close();code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');
  const version=new Database(path);expect(version.pragma('application_id',{simple:true})).toBe(0);version.pragma(`application_id=${ACCOUNT_STORE_APPLICATION_ID}`);version.pragma('user_version=3');version.close();
  code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');
  const altered=new Database(path);expect(altered.pragma('user_version',{simple:true})).toBe(3);altered.pragma('user_version=1');altered.exec('ALTER TABLE accounts ADD COLUMN unexpected TEXT');altered.close();
  code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');
  const unchanged=new Database(path);expect((unchanged.prepare('PRAGMA table_info(accounts)').all() as {name:string}[]).some(row=>row.name==='unexpected')).toBe(true);unchanged.close();
});
test('exact indexes support revocation and history lookups; changed index is rejected without repair',()=>{
  inspect(db=>{
    const indexes=db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as {name:string}[];
    expect(indexes.map(row=>row.name)).toEqual(Object.keys(ACCOUNT_STORE_INDEXES).sort());
    const plan=db.prepare('EXPLAIN QUERY PLAN UPDATE account_sessions SET revoked_at_ms=? WHERE install_token_id=? AND revoked_at_ms IS NULL').all(time,'install-a') as {detail:string}[];
    expect(plan.some(row=>row.detail.includes('account_sessions_by_install_revocation'))).toBe(true);
  });
  store.close();const db=new Database(path);db.exec('DROP INDEX account_sessions_by_expiry; CREATE INDEX account_sessions_by_expiry ON account_sessions(account_id)');db.close();
  code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');
});
test('current nonce uniqueness provides an indexed FK lookup and rejects cross-installation reuse',()=>{
  const b=login();
  inspect(db=>{
    const plan=db.prepare('EXPLAIN QUERY PLAN SELECT 1 FROM install_state WHERE current_request_id=?').all(b.requestId) as {detail:string}[];
    expect(plan.some(row=>row.detail.includes('SEARCH install_state') && row.detail.includes('current_request_id=?'))).toBe(true);
    expect(plan.some(row=>row.detail.includes('SCAN install_state'))).toBe(false);
    expect(()=>db.prepare('INSERT INTO install_state VALUES(?,?,?,?,?)').run('different-install','different-session',1,b.requestId,time+120_000)).toThrow(/UNIQUE constraint failed/);
  });
  expect(store.authenticate(proof(),b.sessionToken).principal).toEqual(b.principal);
});
test('256-request installation cap includes unknown logout tombstones and cannot revoke current B',()=>{
  const install=proof(),b=login(install,identity('synthetic-uid-b')),revision=store.installRevision(install);
  for(let n=1;n<ACCOUNT_REQUEST_LIMIT_PER_INSTALL;n++)expect(store.logout(install,nonce())).toBe(true);
  expect(inspect(db=>(db.prepare('SELECT count(*) AS n FROM exchange_requests WHERE install_token_id=?').get(install.tokenId) as {n:number}).n)).toBe(ACCOUNT_REQUEST_LIMIT_PER_INSTALL);
  const before=store.authenticate(install,b.sessionToken);
  code(()=>store.beginExchange(install,nonce(),revision),'RATE_LIMITED');code(()=>store.logout(install,nonce()),'RATE_LIMITED');
  expect(store.installRevision(install)).toBe(revision);expect(store.authenticate(install,b.sessionToken)).toEqual(before);
  expect(store.logout(install,b.requestId)).toBe(true);code(()=>store.authenticate(install,b.sessionToken),'AUTH_REVOKED');
});
test('admission purges eligible history while retaining current nonce/revision and restoring capacity',()=>{
  const install=proof(),first=nonce();expect(store.logout(install,first)).toBe(true);
  for(let n=1;n<ACCOUNT_REQUEST_LIMIT_PER_INSTALL;n++)store.logout(install,nonce());
  time+=ACCOUNT_HISTORY_RETENTION_MS+1;
  const liveProof=proof(),revision=store.installRevision(liveProof);expect(revision).toBe(1);
  const ticket=store.beginExchange(liveProof,nonce(),revision);expect(ticket.generation).toBe(2);
  expect(inspect(db=>db.prepare('SELECT request_id FROM exchange_requests WHERE request_id=?').get(first))).toEqual({request_id:first});
  const issued=store.finishExchange(ticket,identity(),time+120_000);expect(store.authenticate(liveProof,issued.sessionToken).principal).toEqual(issued.principal);
  code(()=>store.beginExchange(liveProof,first,0),'AUTH_INVALID');
});
test('global purge removes expired unreferenced history, retains pending/current/unexpired rows and CAS forever',()=>{
  const oldInstall={...proof('old-install','old-session'),expiresAtMs:time+3*ACCOUNT_HISTORY_RETENTION_MS};
  const old=login(oldInstall),lateRevision=0;
  const currentTicket=store.beginExchange(oldInstall,nonce(),store.installRevision(oldInstall));store.failExchange(currentTicket);
  const pendingInstall={...proof('pending-install','pending-session'),expiresAtMs:time+3*ACCOUNT_HISTORY_RETENTION_MS};
  const pending=store.beginExchange(pendingInstall,nonce(),0);
  time+=ACCOUNT_HISTORY_RETENTION_MS+120_001;
  const activeProof=proof('active-install','active-session'),active=login(activeProof);
  expect(store.purge()).toEqual({sessions:1,requests:1});
  expect(inspect(db=>db.prepare('SELECT request_id FROM exchange_requests WHERE request_id=?').get(old.requestId))).toBeUndefined();
  expect(inspect(db=>db.prepare('SELECT state FROM exchange_requests WHERE request_id=?').get(pending.requestId))).toEqual({state:'pending'});
  expect(inspect(db=>db.prepare('SELECT state FROM exchange_requests WHERE request_id=?').get(currentTicket.requestId))).toEqual({state:'failed'});
  expect(store.installRevision(oldInstall)).toBe(currentTicket.generation);code(()=>store.beginExchange(oldInstall,old.requestId,lateRevision),'AUTH_INVALID');
  expect(store.authenticate(activeProof,active.sessionToken).principal).toEqual(active.principal);
  expect(store.purge()).toEqual({sessions:0,requests:0});
});
test('global cleanup has a fixed 128-per-table batch and never resets installation state',()=>{
  const installs:AccountInstallProof[]=[];
  for(let n=0;n<=ACCOUNT_PURGE_BATCH_PER_TABLE;n++){
    const install=proof('batch-install-'+n,'batch-session-'+n);installs.push(install);login(install);
    const ticket=store.beginExchange(install,nonce(),store.installRevision(install));store.failExchange(ticket);
  }
  time+=ACCOUNT_HISTORY_RETENTION_MS+120_001;
  expect(store.purge()).toEqual({sessions:ACCOUNT_PURGE_BATCH_PER_TABLE,requests:ACCOUNT_PURGE_BATCH_PER_TABLE});
  expect(store.purge()).toEqual({sessions:1,requests:1});
  for(const install of installs)expect(store.installRevision({...install,expiresAtMs:time+1000})).toBe(2);
  expect(inspect(db=>(db.prepare('SELECT count(*) AS n FROM exchange_requests').get() as {n:number}).n)).toBe(installs.length);
},10_000);
test('canonical path and every SQLite sidecar reject symlinks/hardlinks without modifying originals',()=>{
  store.close();const linked=join(root,'linked.sqlite');linkSync(path,linked);expect(lstatSync(path).nlink).toBe(2);code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');rmSync(linked);
  const alias=join(root,'alias.sqlite');symlinkSync(path,alias);code(()=>new SqliteAccountStore(alias,root),'AUTH_INVALID');rmSync(alias);
  for(const suffix of ['-wal','-shm','-journal']){
    const target=join(root,'synthetic-target');writeFileSync(target,'preserved');linkSync(target,path+suffix);
    code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');expect(readFileSync(target,'utf8')).toBe('preserved');rmSync(path+suffix);
    symlinkSync(target,path+suffix);
    code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');expect(readFileSync(target,'utf8')).toBe('preserved');rmSync(path+suffix);rmSync(target);
  }
  code(()=>new SqliteAccountStore(path,root+'/.'),'AUTH_INVALID');
});
test('real root escape is rejected before any outside file or SQLite sidecar is created',()=>{
  const parent=mkdtempSync(join(tmpdir(),'verory-account-containment-'));
  try {
    const allowed=join(parent,'allowed');mkdirSync(allowed,{mode:0o700});
    const outside=join(parent,'outside.sqlite');
    const candidates=[outside,allowed+'/../outside.sqlite',allowed+'\\..\\outside.sqlite',allowed+'/..\\outside.sqlite',allowed+'\\../outside.sqlite'];
    for(const candidate of candidates){
      code(()=>new SqliteAccountStore(candidate,allowed),'AUTH_INVALID');
      for(const suffix of ['','-wal','-shm','-journal'])expect(existsSync(outside+suffix)).toBe(false);
      expect(existsSync(candidate)).toBe(false);
    }
    const original=join(parent,'original');writeFileSync(original,'preserved');
    const alias=join(allowed,'linked-parent');symlinkSync(parent,alias,'junction');
    code(()=>new SqliteAccountStore(join(alias,'outside.sqlite'),allowed),'AUTH_INVALID');
    expect(existsSync(outside)).toBe(false);expect(readFileSync(original,'utf8')).toBe('preserved');
  }finally{rmSync(parent,{recursive:true,force:true});}
});
test.each([
  ['posix','/vault/accounts.sqlite','/vault',true],
  ['posix','/outside.sqlite','/vault',false],
  ['posix','/vault2/accounts.sqlite','/vault',false],
  ['posix','/vault/../outside.sqlite','/vault',false],
  ['posix','/vault/..\\outside.sqlite','/vault',false],
  ['posix','/vault/C:/outside.sqlite','/vault',false],
  ['posix','relative.sqlite','/vault',false],
  ['win32','C:\\vault\\accounts.sqlite','C:\\vault',true],
  ['win32','C:\\vault\\nested\\accounts.sqlite','C:\\vault',true],
  ['win32','C:\\outside.sqlite','C:\\vault',false],
  ['win32','C:\\vault2\\accounts.sqlite','C:\\vault',false],
  ['win32','C:\\vault\\..\\outside.sqlite','C:\\vault',false],
  ['win32','C:\\vault/..\\outside.sqlite','C:\\vault',false],
  ['win32','C:/vault/../outside.sqlite','C:\\vault',false],
  ['win32','D:\\outside.sqlite','C:\\vault',false],
  ['win32','C:accounts.sqlite','C:\\vault',false],
  ['win32','\\\\server\\share\\accounts.sqlite','C:\\vault',false],
  ['win32','\\\\server\\share\\accounts.sqlite','\\\\server\\share',false],
  ['win32','\\\\?\\C:\\vault\\accounts.sqlite','C:\\vault',false],
  ['win32','\\\\.\\C:\\vault\\accounts.sqlite','C:\\vault',false],
  ['win32','C:\\vault\\accounts.sqlite:stream','C:\\vault',false],
  ['win32','C:\\vault\\folder.\\accounts.sqlite','C:\\vault',false],
  ['win32','C:\\vault\\folder \\accounts.sqlite','C:\\vault',false],
  ['win32','C:\\vault\\NUL.sqlite','C:\\vault',false],
  ['win32','C:\\vault\\COM쨔.sqlite','C:\\vault',false],
  ['win32','C:\\vault\\LPT짼.sqlite','C:\\vault',false],
  ['win32','C:\\vault\\CONIN$.sqlite','C:\\vault',false],
  ['win32','C:\\vault\\CONOUT$.sqlite','C:\\vault',false],
  ['win32','C:\\accounts.sqlite','C:\\',false],
] as const)('canonical containment %s %s', (style,file,allowed,expected)=>{
  expect(accountStorePathIsContained(file,allowed,style)).toBe(expected);
});
test('POSIX privacy rejects an existing broadly readable DB without repairing permissions',()=>{
  if(process.platform==='win32'){
    // Real containment and database tests still run on Windows; production
    // runtime separately rejects Windows because mode bits cannot prove ACLs.
    expect(lstatSync(path).isFile()).toBe(true);return;
  }
  store.close();chmodSync(path,0o640);const before=readFileSync(path);
  try{code(()=>new SqliteAccountStore(path,root),'AUTH_INVALID');expect(readFileSync(path)).toEqual(before);expect(lstatSync(path).mode & 0o777).toBe(0o640);}
  finally{chmodSync(path,0o600);}
});
