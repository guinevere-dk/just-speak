import {checkpointPrivateStore} from './privateStoreCleanup';
import Database from 'better-sqlite3';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { closeSync, constants, lstatSync, openSync, realpathSync } from 'fs';
import { dirname, posix, win32 } from 'path';
import { GatewayError } from '../../ai/contracts/gatewayError';
import type { AccountInstallProof, AccountSessionView, ExchangeTicket, IssuedServerAccountSession, ServerAccountPrincipal } from './contracts';
import type { VerifiedFirebaseIdentity } from './firebaseTokenVerifier';

export const ACCOUNT_STORE_APPLICATION_ID=0x56415331;
export const ACCOUNT_STORE_SCHEMA_VERSION=2;
export const ACCOUNT_REQUEST_LIMIT_PER_INSTALL=256;
export const ACCOUNT_HISTORY_RETENTION_MS=24*60*60_000;
export const ACCOUNT_PURGE_BATCH_PER_TABLE=128;
export const ACCOUNT_DELETION_FENCE_MS=ACCOUNT_HISTORY_RETENTION_MS;
export const ACCOUNT_STORE_TABLES={
  account_deletion_fences:`CREATE TABLE account_deletion_fences (identity_hash TEXT PRIMARY KEY NOT NULL CHECK(length(identity_hash)=64),expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms>0)) STRICT`,
  accounts:`CREATE TABLE accounts (
    account_id TEXT PRIMARY KEY NOT NULL,
    issuer TEXT NOT NULL CHECK(length(issuer) BETWEEN 1 AND 256),
    subject TEXT NOT NULL CHECK(length(subject) BETWEEN 1 AND 128),
    obfuscated_account_id TEXT NOT NULL UNIQUE CHECK(length(obfuscated_account_id)=64 AND obfuscated_account_id NOT GLOB '*[^0-9a-f]*'),
    disabled_at_ms INTEGER CHECK(disabled_at_ms IS NULL OR disabled_at_ms>=0),
    UNIQUE(issuer,subject)
  ) STRICT`,
  install_state:`CREATE TABLE install_state (
    install_token_id TEXT PRIMARY KEY NOT NULL,
    install_session_id TEXT NOT NULL,
    generation INTEGER NOT NULL CHECK(generation>=1),
    current_request_id TEXT NOT NULL UNIQUE REFERENCES exchange_requests(request_id) DEFERRABLE INITIALLY DEFERRED,
    expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms>0)
  ) STRICT`,
  exchange_requests:`CREATE TABLE exchange_requests (
    request_id TEXT PRIMARY KEY NOT NULL,
    install_token_id TEXT NOT NULL REFERENCES install_state(install_token_id) ON DELETE RESTRICT,
    install_session_id TEXT NOT NULL,
    generation INTEGER NOT NULL CHECK(generation>=1),
    install_expires_at_ms INTEGER NOT NULL CHECK(install_expires_at_ms>0),
    state TEXT NOT NULL CHECK(state IN ('pending','completed','failed','cancelled')),
    created_at_ms INTEGER NOT NULL CHECK(created_at_ms>=0),
    UNIQUE(request_id,install_token_id,install_session_id,generation)
  ) STRICT`,
  account_sessions:`CREATE TABLE account_sessions (
    session_id TEXT PRIMARY KEY NOT NULL,
    token_hash TEXT NOT NULL UNIQUE CHECK(length(token_hash)=64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
    account_id TEXT NOT NULL REFERENCES accounts(account_id) ON DELETE RESTRICT,
    install_token_id TEXT NOT NULL REFERENCES install_state(install_token_id) ON DELETE RESTRICT,
    install_session_id TEXT NOT NULL,
    generation INTEGER NOT NULL CHECK(generation>=1),
    request_id TEXT NOT NULL UNIQUE,
    expires_at_ms INTEGER NOT NULL CHECK(expires_at_ms>0),
    revoked_at_ms INTEGER CHECK(revoked_at_ms IS NULL OR revoked_at_ms>=0),
    FOREIGN KEY(request_id,install_token_id,install_session_id,generation)
      REFERENCES exchange_requests(request_id,install_token_id,install_session_id,generation) ON DELETE RESTRICT
  ) STRICT`,
} as const;
export const ACCOUNT_STORE_INDEXES={
  account_sessions_by_install_revocation:'CREATE INDEX account_sessions_by_install_revocation ON account_sessions(install_token_id,revoked_at_ms)',
  account_sessions_by_account_revocation:'CREATE INDEX account_sessions_by_account_revocation ON account_sessions(account_id,revoked_at_ms)',
  account_sessions_by_expiry:'CREATE INDEX account_sessions_by_expiry ON account_sessions(expires_at_ms)',
  exchange_requests_by_install_created:'CREATE INDEX exchange_requests_by_install_created ON exchange_requests(install_token_id,created_at_ms)',
} as const;
type AccountRow={account_id:string;issuer:string;subject:string;obfuscated_account_id:string;disabled_at_ms:number|null};
type InstallRow={install_token_id:string;install_session_id:string;generation:number;current_request_id:string;expires_at_ms:number};
type RequestRow={request_id:string;install_token_id:string;install_session_id:string;generation:number;install_expires_at_ms:number;state:string};
type SessionRow=AccountRow & {session_id:string;token_hash:string;install_token_id:string;install_session_id:string;generation:number;request_id:string;expires_at_ms:number;revoked_at_ms:number|null};
function invalid():never {throw new GatewayError('AUTH_INVALID');}
const integer=(v:unknown):v is number=>typeof v==='number' && Number.isSafeInteger(v) && v>=0;
const identifier=(v:unknown,min=1):v is string=>typeof v==='string' && new RegExp(`^[A-Za-z0-9_-]{${min},128}$`).test(v);
const requestNonce=(v:unknown):v is string=>typeof v==='string' && /^areq_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v);
const hash=(token:string)=>createHash('sha256').update(token).digest('hex');
const normalize=(sql:string)=>sql.replace(/\s+/g,' ').trim();
const stringIdentity=(v:unknown,max:number):v is string=>typeof v==='string' && v.length>0 && v.length<=max && v.trim()===v && !/[\x00-\x1f\x7f-\x9f]/.test(v);
function safeLeaf(path:string) {
  try {
    const stat=lstatSync(path);
    if(!stat.isFile() || stat.isSymbolicLink() || stat.nlink!==1)invalid();
    // Windows mode bits do not describe NTFS ACLs. Production runtime rejects
    // Windows rather than treating a successful chmod/open mode as privacy.
    if(process.platform!=='win32' && ((stat.mode & 0o777)!==0o600 ||
      (typeof process.getuid==='function' && stat.uid!==process.getuid())))invalid();
  }
  catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
}
/** Lexical boundary used before ANY file creation. Explicit styles allow the
 * same production predicate to be tested with Windows paths on a POSIX host.
 * Only canonical local paths are accepted; UNC/device namespaces are excluded.
 */
export function accountStorePathIsContained(path:string,root:string,style:'posix'|'win32'=process.platform==='win32'?'win32':'posix'):boolean {
  const api=style==='win32'?win32:posix;
  const canonical=(value:string)=>{
    if(typeof value!=='string' || !api.isAbsolute(value) || api.resolve(value)!==value || /[\x00-\x1f\x7f]/.test(value))return false;
    if(style==='win32' ? !/^[A-Za-z]:\\/.test(value) : value.includes('\\'))return false;
    const parts=value.slice(style==='win32'?3:1).split(/[\\/]/);
    return parts.every(part=>!!part && part!=='.' && part!=='..' && !part.includes(':') &&
      (style!=='win32' || (!/[. ]$/.test(part) && !/^(?:CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9쨔짼쨀]|LPT[1-9쨔짼쨀])(?:\.|$)/i.test(part))));
  };
  if(!canonical(root) || !canonical(path) || root===api.parse(root).root)return false;
  const inside=api.relative(root,path);
  return !!inside && !api.isAbsolute(inside) && !inside.split(/[\\/]/).some(part=>part==='..');
}
function safePath(path:string,root:string) {
  if(!accountStorePathIsContained(path,root))invalid();
  if(realpathSync(root)!==root || !lstatSync(root).isDirectory() || realpathSync(dirname(path))!==dirname(path))invalid();
  for(const suffix of ['','-wal','-shm','-journal'])safeLeaf(path+suffix);
}
function createPrivateFileIfAbsent(path:string) {
  try {lstatSync(path);}
  catch(error){
    if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;
    const fd=openSync(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);closeSync(fd);
  }
}

/** Dedicated server identity store. Callers verify the Firebase SDK and live
 * installation proof before/after asynchronous work. No learning/beta DB,
 * password/email/JWT storage, provider calls, product grants or reset/migration.
 */
export class SqliteAccountStore {
  private readonly db:Database.Database;
  constructor(readonly path:string,persistentRoot:string,private readonly now:()=>number=Date.now) {
    let opened:Database.Database|undefined;
    try {
      safePath(path,persistentRoot);createPrivateFileIfAbsent(path);opened=new Database(path);this.db=opened;
      const app=opened.pragma('application_id',{simple:true}),version=opened.pragma('user_version',{simple:true});
      const objects=opened.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY name").all() as {name:string;type:string;sql:string}[];
      const fresh=app===0 && version===0 && objects.length===0;
      const definitions:Record<string,string>={...ACCOUNT_STORE_TABLES,...ACCOUNT_STORE_INDEXES};
      const legacyDefinitions=Object.fromEntries(Object.entries(definitions).filter(([name])=>name!=='account_deletion_fences'));
      const expected=version===1?legacyDefinitions:definitions;
      if(!fresh && (app!==ACCOUNT_STORE_APPLICATION_ID || ![1,2].includes(version as number) || objects.length!==Object.keys(expected).length || objects.some(row=>
        !['table','index'].includes(row.type)||!Object.hasOwn(expected,row.name)||normalize(row.sql)!==normalize(expected[row.name]))))invalid();
      if((opened.pragma('quick_check') as {quick_check:string}[]).some(row=>row.quick_check!=='ok'))invalid();
      opened.pragma('foreign_keys=ON');opened.pragma('synchronous=FULL');opened.pragma('busy_timeout=5000');
      if(fresh)opened.transaction(()=>{
        for(const sql of Object.values(ACCOUNT_STORE_TABLES))opened!.exec(sql);
        for(const sql of Object.values(ACCOUNT_STORE_INDEXES))opened!.exec(sql);
        opened!.pragma(`application_id=${ACCOUNT_STORE_APPLICATION_ID}`);opened!.pragma('user_version=2');
      }).immediate();
      if(!fresh&&version===1)opened.transaction(()=>{opened!.exec(ACCOUNT_STORE_TABLES.account_deletion_fences);opened!.pragma('user_version=2');}).immediate();
      opened.pragma('secure_delete=ON');
      if((opened.pragma('foreign_key_check') as unknown[]).length)invalid();
      opened.pragma('journal_mode=WAL');
      safePath(path,persistentRoot);
    } catch(error){if(opened?.open)opened.close();if(error instanceof GatewayError)throw error;throw new GatewayError('AUTH_INVALID');}
  }
  private timestamp(){const value=this.now();if(!integer(value))invalid();return value;}
  private proof(value:AccountInstallProof,time:number) {
    if(!value || !identifier(value.tokenId) || !identifier(value.sessionId) || !integer(value.expiresAtMs))invalid();
    if(value.expiresAtMs<=time)throw new GatewayError('AUTH_EXPIRED');
    return {tokenId:value.tokenId,sessionId:value.sessionId,expiresAtMs:value.expiresAtMs};
  }
  private ticket(value:ExchangeTicket) {
    if(!value || !identifier(value.installTokenId) || !identifier(value.installSessionId) || !requestNonce(value.requestId) || !integer(value.generation) || value.generation<1)invalid();
    return {...value};
  }
  private current(ticket:ExchangeTicket,state='pending'):RequestRow|null {
    return this.db.prepare(`SELECT r.* FROM exchange_requests r JOIN install_state i ON i.install_token_id=r.install_token_id
      WHERE r.request_id=? AND r.install_token_id=? AND r.install_session_id=? AND r.generation=? AND r.state=?
      AND i.install_session_id=r.install_session_id AND i.generation=r.generation AND i.current_request_id=r.request_id`).get(
        ticket.requestId,ticket.installTokenId,ticket.installSessionId,ticket.generation,state) as RequestRow|undefined ?? null;
  }
  private revokeInstall(tokenId:string,time:number) {this.db.prepare('UPDATE account_sessions SET revoked_at_ms=? WHERE install_token_id=? AND revoked_at_ms IS NULL').run(time,tokenId);}
  /** Read-only challenge. A live installation proof gives ordering, never an account grant. */
  installRevision(raw:AccountInstallProof):number {
    const proof=this.proof(raw,this.timestamp());
    const current=this.db.prepare('SELECT * FROM install_state WHERE install_token_id=?').get(proof.tokenId) as InstallRow|undefined;
    if(!current)return 0;
    if(current.install_session_id!==proof.sessionId)invalid();
    return current.generation;
  }
  private purgeRows(time:number,installTokenId?:string) {
    this.db.prepare(`DELETE FROM account_deletion_fences WHERE identity_hash IN (SELECT identity_hash FROM account_deletion_fences WHERE expires_at_ms<=? ORDER BY expires_at_ms LIMIT ${ACCOUNT_PURGE_BATCH_PER_TABLE})`).run(time);
    const cutoff=time-ACCOUNT_HISTORY_RETENTION_MS;
    const scope=installTokenId===undefined?'':' AND install_token_id=?';
    const sessionParameters=installTokenId===undefined?[cutoff]:[cutoff,installTokenId];
    const sessions=this.db.prepare(`DELETE FROM account_sessions WHERE session_id IN (
      SELECT session_id FROM account_sessions WHERE expires_at_ms<=?${scope}
      ORDER BY expires_at_ms,session_id LIMIT ${ACCOUNT_PURGE_BATCH_PER_TABLE})`).run(...sessionParameters).changes;
    const requestScope=installTokenId===undefined?'':' AND r.install_token_id=?';
    const requests=this.db.prepare(`DELETE FROM exchange_requests WHERE request_id IN (
      SELECT r.request_id FROM exchange_requests r JOIN install_state i ON i.install_token_id=r.install_token_id
      WHERE r.created_at_ms<=?${requestScope} AND r.state IN ('completed','failed','cancelled')
      AND r.request_id<>i.current_request_id AND NOT EXISTS(SELECT 1 FROM account_sessions s WHERE s.request_id=r.request_id)
      ORDER BY r.created_at_ms,r.request_id LIMIT ${ACCOUNT_PURGE_BATCH_PER_TABLE})`).run(...sessionParameters).changes;
    return {sessions,requests};
  }
  /** Hourly-runtime seam; at most 128 sessions + 128 requests per invocation.
   * Current nonce/generation and pending/unexpired data are never reset or removed.
   */
  purge(){const removed=this.db.transaction(()=>this.purgeRows(this.timestamp())).immediate();checkpointPrivateStore(this.db);return removed;}
  private admit(installTokenId:string,time:number) {
    this.purgeRows(time,installTokenId);
    const count=(this.db.prepare('SELECT count(*) AS count FROM exchange_requests WHERE install_token_id=?').get(installTokenId) as {count:number}).count;
    if(count>=ACCOUNT_REQUEST_LIMIT_PER_INSTALL)throw new GatewayError('RATE_LIMITED');
  }
  beginExchange(raw:AccountInstallProof,requestId:string,expectedRevision:number):ExchangeTicket {
    const proof=this.proof(raw,this.timestamp());if(!requestNonce(requestId) || !integer(expectedRevision))invalid();
    return this.db.transaction(()=>{
      const time=this.timestamp();this.proof(proof,time);
      if(this.db.prepare('SELECT 1 FROM exchange_requests WHERE request_id=?').get(requestId))invalid();
      const previous=this.db.prepare('SELECT * FROM install_state WHERE install_token_id=?').get(proof.tokenId) as InstallRow|undefined;
      if((previous?.generation??0)!==expectedRevision || (previous && previous.install_session_id!==proof.sessionId))invalid();
      this.admit(proof.tokenId,time);
      const generation=(previous?.generation??0)+1;if(!Number.isSafeInteger(generation))invalid();
      this.revokeInstall(proof.tokenId,time);
      this.db.prepare("UPDATE exchange_requests SET state='cancelled' WHERE install_token_id=? AND state='pending'").run(proof.tokenId);
      this.db.prepare(`INSERT INTO install_state VALUES(?,?,?,?,?) ON CONFLICT(install_token_id) DO UPDATE SET
        install_session_id=excluded.install_session_id,generation=excluded.generation,current_request_id=excluded.current_request_id,expires_at_ms=excluded.expires_at_ms`).run(proof.tokenId,proof.sessionId,generation,requestId,proof.expiresAtMs);
      this.db.prepare("INSERT INTO exchange_requests VALUES(?,?,?,?,?,'pending',?)").run(requestId,proof.tokenId,proof.sessionId,generation,proof.expiresAtMs,time);
      return Object.freeze({installTokenId:proof.tokenId,installSessionId:proof.sessionId,requestId,generation});
    }).immediate();
  }
  finishExchange(rawTicket:ExchangeTicket,raw:VerifiedFirebaseIdentity,expiresAtMs:number):IssuedServerAccountSession {
    const ticket=this.ticket(rawTicket);
    const identity={issuer:raw?.issuer,subject:raw?.subject,provider:raw?.provider,expiresAtMs:raw?.expiresAtMs,authenticatedAtMs:raw?.authenticatedAtMs};
    return this.db.transaction(()=>{
      const time=this.timestamp(),request=this.current(ticket);if(!request)invalid();
      if(identity.provider!=='firebase' || !stringIdentity(identity.issuer,256) || !stringIdentity(identity.subject,128) || !integer(identity.expiresAtMs) || !integer(identity.authenticatedAtMs) || identity.authenticatedAtMs>time)invalid();
      if(identity.expiresAtMs<=time || request.install_expires_at_ms<=time)throw new GatewayError('AUTH_EXPIRED');
      if(!integer(expiresAtMs) || expiresAtMs<=time || expiresAtMs>Math.min(identity.expiresAtMs,request.install_expires_at_ms,time+15*60_000))invalid();
      if(this.db.prepare('SELECT 1 FROM account_deletion_fences WHERE identity_hash=? AND expires_at_ms>?').get(hash(JSON.stringify([identity.issuer,identity.subject])),time))throw new GatewayError('AUTH_REVOKED');
      let account=this.db.prepare('SELECT * FROM accounts WHERE issuer=? AND subject=?').get(identity.issuer,identity.subject) as AccountRow|undefined;
      if(account?.disabled_at_ms!==undefined && account.disabled_at_ms!==null)throw new GatewayError('AUTH_REVOKED');
      if(!account){
        account={account_id:'va_'+randomUUID(),issuer:identity.issuer,subject:identity.subject,obfuscated_account_id:randomBytes(32).toString('hex'),disabled_at_ms:null};
        this.db.prepare('INSERT INTO accounts VALUES(?,?,?,?,NULL)').run(account.account_id,account.issuer,account.subject,account.obfuscated_account_id);
      }
      const sessionId='vasn_'+randomUUID(),sessionToken='vas_'+randomBytes(32).toString('base64url');
      this.db.prepare('INSERT INTO account_sessions VALUES(?,?,?,?,?,?,?,?,NULL)').run(sessionId,hash(sessionToken),account.account_id,ticket.installTokenId,ticket.installSessionId,ticket.generation,ticket.requestId,expiresAtMs);
      this.db.prepare("UPDATE exchange_requests SET state='completed' WHERE request_id=?").run(ticket.requestId);
      return {principal:this.principal(account,sessionId,expiresAtMs),sessionToken,requestId:ticket.requestId};
    }).immediate();
  }
  failExchange(raw:ExchangeTicket):boolean {
    const ticket=this.ticket(raw);
    return this.db.transaction(()=>{
      const time=this.timestamp();if(!this.current(ticket))return false;
      this.db.prepare("UPDATE exchange_requests SET state='failed' WHERE request_id=?").run(ticket.requestId);
      this.revokeInstall(ticket.installTokenId,time);return true;
    }).immediate();
  }
  logout(raw:AccountInstallProof,requestId:string):boolean {
    const proof=this.proof(raw,this.timestamp());if(!requestNonce(requestId))invalid();
    return this.db.transaction(()=>{
      const time=this.timestamp();this.proof(proof,time);
      const current=this.db.prepare('SELECT * FROM install_state WHERE install_token_id=?').get(proof.tokenId) as InstallRow|undefined;
      const request=this.db.prepare('SELECT state FROM exchange_requests WHERE request_id=?').get(requestId) as {state:string}|undefined;
      if(!request){
        // Logout can arrive before its session HTTP packet. Keep a durable tombstone.
        // A different current account/nonce is never changed by this cancellation.
        this.admit(proof.tokenId,time);
        const generation=current?.generation??1;
        if(!current)this.db.prepare('INSERT INTO install_state VALUES(?,?,?,?,?)').run(proof.tokenId,proof.sessionId,generation,requestId,proof.expiresAtMs);
        this.db.prepare("INSERT INTO exchange_requests VALUES(?,?,?,?,?,'cancelled',?)").run(requestId,proof.tokenId,proof.sessionId,generation,proof.expiresAtMs,time);
        return true;
      }
      if(!current || current.install_session_id!==proof.sessionId || current.current_request_id!==requestId || !['pending','completed'].includes(request.state))return false;
      if(!Number.isSafeInteger(current.generation+1))invalid();
      this.revokeInstall(proof.tokenId,time);
      this.db.prepare("UPDATE exchange_requests SET state='cancelled' WHERE request_id=?").run(requestId);
      this.db.prepare('UPDATE install_state SET generation=generation+1 WHERE install_token_id=?').run(proof.tokenId);return true;
    }).immediate();
  }
  authenticate(raw:AccountInstallProof,sessionToken:string):AccountSessionView {
    return this.db.transaction(()=>{
    const time=this.timestamp(),proof=this.proof(raw,time);
    if(typeof sessionToken!=='string' || !/^vas_[A-Za-z0-9_-]{43}$/.test(sessionToken))invalid();
    const session=this.db.prepare(`SELECT s.*,a.issuer,a.subject,a.obfuscated_account_id,a.disabled_at_ms FROM account_sessions s
      JOIN accounts a ON a.account_id=s.account_id WHERE s.token_hash=?`).get(hash(sessionToken)) as SessionRow|undefined;
    if(!session)invalid();
    if(session.revoked_at_ms!==null || session.disabled_at_ms!==null)throw new GatewayError('AUTH_REVOKED');
    if(session.expires_at_ms<=time)throw new GatewayError('AUTH_EXPIRED');
    const current=this.db.prepare('SELECT * FROM install_state WHERE install_token_id=?').get(proof.tokenId) as InstallRow|undefined;
    if(!current || session.install_token_id!==proof.tokenId || session.install_session_id!==proof.sessionId || current.install_session_id!==proof.sessionId || current.generation!==session.generation || current.current_request_id!==session.request_id)invalid();
    if(!this.current({installTokenId:proof.tokenId,installSessionId:proof.sessionId,requestId:session.request_id,generation:session.generation},'completed'))invalid();
    const expiresAtMs=Math.min(session.expires_at_ms,proof.expiresAtMs,current.expires_at_ms);if(expiresAtMs<=time)throw new GatewayError('AUTH_EXPIRED');
    return {principal:this.principal(session,session.session_id,expiresAtMs),requestId:session.request_id,installTokenId:proof.tokenId,installSessionId:proof.sessionId,generation:session.generation,expiresAtMs};
    }).deferred();
  }
  private principal(account:AccountRow,sessionId:string,expiresAtMs:number):ServerAccountPrincipal {
    const identity=Object.freeze({accountId:account.account_id,provider:'firebase' as const,issuer:account.issuer,subject:account.subject});
    const session=Object.freeze({sessionId,accountId:account.account_id,expiresAtMs,revoked:false as const});
    return Object.freeze({account:Object.freeze({kind:'signed_in' as const,identity,session}),obfuscatedAccountId:account.obfuscated_account_id});
  }
  /** Worker uses only the existing server-owned pseudonymous Play binding; no interactive session is invented. */
  billingBinding(accountId:string){
    if(!identifier(accountId))invalid();
    const row=this.db.prepare('SELECT obfuscated_account_id,disabled_at_ms FROM accounts WHERE account_id=?').get(accountId) as {obfuscated_account_id:string;disabled_at_ms:number|null}|undefined;
    if(!row||row.disabled_at_ms!==null)invalid();return row.obfuscated_account_id;
  }
  /** Resolve a Publisher binding against existing server-owned identities only.
   * Session expiry/logout does not disable an account. Missing, revoked or
   * ambiguous ownership must never create an account or authorize a grant.
   */
  accountForBillingBinding(binding:unknown):string|null {
    if(typeof binding!=='string' || binding.length!==64 || !/^[0-9a-f]{64}$/.test(binding))return null;
    const rows=this.db.prepare('SELECT account_id,disabled_at_ms FROM accounts WHERE obfuscated_account_id=? LIMIT 2').all(binding) as {account_id:string;disabled_at_ms:number|null}[];
    if(rows.length!==1 || rows[0].disabled_at_ms!==null || !identifier(rows[0].account_id))return null;
    return rows[0].account_id;
  }
  isAccountActive(accountId:string):boolean {
    if(!identifier(accountId))invalid();
    return !!this.db.prepare('SELECT 1 FROM accounts WHERE account_id=? AND disabled_at_ms IS NULL').get(accountId);
  }
  revokeAccount(accountId:string) {
    if(!identifier(accountId))invalid();
    this.db.transaction(()=>{const time=this.timestamp();this.db.prepare('UPDATE accounts SET disabled_at_ms=COALESCE(disabled_at_ms,?) WHERE account_id=?').run(time,accountId);this.db.prepare('UPDATE account_sessions SET revoked_at_ms=COALESCE(revoked_at_ms,?) WHERE account_id=?').run(time,accountId);}).immediate();
  }
  deletionIdentity(accountId:string){
    if(!identifier(accountId))invalid();
    const row=this.db.prepare('SELECT issuer,subject FROM accounts WHERE account_id=?').get(accountId) as {issuer:string;subject:string}|undefined;
    return row?Object.freeze({...row}):null;
  }
  /** Account-owned rows only. Shared install/exchange history and bounded login
   * fences require their own scope; this digest is not a global erasure claim. */
  deletionInventory(accountId:string){
    if(!identifier(accountId))invalid();
    return this.db.transaction(()=>{
      const scope='accounts',tables={
        accounts:this.db.prepare('SELECT * FROM accounts WHERE account_id=? ORDER BY account_id').all(accountId),
        account_sessions:this.db.prepare('SELECT * FROM account_sessions WHERE account_id=? ORDER BY session_id').all(accountId),
      };
      return {scope,count:Object.values(tables).reduce((n,rows)=>n+rows.length,0),digest:hash(JSON.stringify({scope,tables})),blockers:[] as string[]};
    }).deferred();
  }
  /** Pins identity, billing binding and every session field except the two
   * intentional revocation timestamps changed by revokeAccount(). */
  deletionSourceDigest(accountId:string){
    if(!identifier(accountId))invalid();
    return this.db.transaction(()=>{
      const accounts=(this.db.prepare('SELECT * FROM accounts WHERE account_id=? ORDER BY account_id').all(accountId) as Record<string,unknown>[])
        .map(({disabled_at_ms,...row})=>row);
      const account_sessions=(this.db.prepare('SELECT * FROM account_sessions WHERE account_id=? ORDER BY session_id').all(accountId) as Record<string,unknown>[])
        .map(({revoked_at_ms,...row})=>row);
      return hash(JSON.stringify({scope:'accounts-source',tables:{accounts,account_sessions}}));
    }).deferred();
  }
  deleteAccountData(accountId:string){
    if(!identifier(accountId))invalid();
    this.db.transaction(()=>{
      const row=this.db.prepare('SELECT issuer,subject,disabled_at_ms FROM accounts WHERE account_id=?').get(accountId) as {issuer:string;subject:string;disabled_at_ms:number|null}|undefined;
      if(!row)return;if(row.disabled_at_ms===null)throw Error('ACCOUNT_DELETION_NOT_REVOKED');
      // Scoped, bounded fence: no other account's login exchange is cancelled.
      this.db.prepare('INSERT INTO account_deletion_fences VALUES(?,?) ON CONFLICT(identity_hash) DO UPDATE SET expires_at_ms=MAX(expires_at_ms,excluded.expires_at_ms)').run(hash(JSON.stringify([row.issuer,row.subject])),this.timestamp()+ACCOUNT_DELETION_FENCE_MS);
      this.db.prepare('DELETE FROM account_sessions WHERE account_id=?').run(accountId);
      this.db.prepare('DELETE FROM accounts WHERE account_id=?').run(accountId);
    }).immediate();
    checkpointPrivateStore(this.db);
  }
  close(){this.db.close();}
}
