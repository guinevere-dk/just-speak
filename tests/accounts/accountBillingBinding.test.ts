import Database from 'better-sqlite3';
import {randomUUID} from 'crypto';
import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {ACCOUNT_HISTORY_RETENTION_MS,SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';

let root:string,path:string,now:number,accounts:SqliteAccountStore;
beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'just-speak-binding-'));path=join(root,'accounts.sqlite');now=1_800_000_000_000;
  accounts=new SqliteAccountStore(path,root,()=>now);
});
afterEach(()=>{
  try{accounts.close();}finally{
    if(!resolve(root).startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_TEST_CLEANUP');
    rmSync(root,{recursive:true,force:true});
  }
});
function issue(subject='synthetic-a'){
  const suffix=randomUUID(),proof={tokenId:'install-'+suffix,sessionId:'session-'+suffix,expiresAtMs:now+3_600_000};
  const ticket=accounts.beginExchange(proof,'areq_'+randomUUID(),0);
  const issued=accounts.finishExchange(ticket,{issuer:'https://securetoken.google.com/synthetic',subject,provider:'firebase',expiresAtMs:now+3_600_000,authenticatedAtMs:now},now+60_000);
  return {...issued,proof,accountId:issued.principal.account.identity.accountId,binding:issued.principal.obfuscatedAccountId};
}
function inspect<T>(work:(db:Database.Database)=>T){const db=new Database(path);try{return work(db);}finally{db.close();}}

test('server binding resolves exactly its account after logout, expiry and database reopen',()=>{
  const a=issue(),b=issue('synthetic-b');
  expect(accounts.accountForBillingBinding(a.binding)).toBe(a.accountId);
  expect(accounts.accountForBillingBinding(b.binding)).toBe(b.accountId);
  expect(accounts.billingBinding(a.accountId)).toBe(a.binding);
  accounts.logout(a.proof,a.requestId);now+=3_600_001;
  accounts.close();accounts=new SqliteAccountStore(path,root,()=>now);
  expect(accounts.accountForBillingBinding(a.binding)).toBe(a.accountId);
  expect(accounts.accountForBillingBinding(b.binding)).toBe(b.accountId);
});

test('unknown, malformed and raw account IDs fail closed without allocating identities or sessions',()=>{
  const a=issue(),before=inspect(db=>({accounts:db.prepare('SELECT * FROM accounts').all(),sessions:db.prepare('SELECT * FROM account_sessions').all()}));
  for(const value of [undefined,null,{},42,'',a.accountId,'synthetic-a','f'.repeat(64),'A'.repeat(64),a.binding+' ',a.binding+'\n']){
    expect(accounts.accountForBillingBinding(value)).toBeNull();
  }
  expect(inspect(db=>({accounts:db.prepare('SELECT * FROM accounts').all(),sessions:db.prepare('SELECT * FROM account_sessions').all()}))).toEqual(before);
});

test('revoked and deleted bindings remain unresolvable while other accounts and new registrations keep distinct bindings',()=>{
  const a=issue(),b=issue('synthetic-b');
  accounts.revokeAccount(a.accountId);
  expect(accounts.accountForBillingBinding(a.binding)).toBeNull();
  expect(accounts.accountForBillingBinding(b.binding)).toBe(b.accountId);
  accounts.deleteAccountData(a.accountId);
  expect(accounts.accountForBillingBinding(a.binding)).toBeNull();
  now+=ACCOUNT_HISTORY_RETENTION_MS+1;
  const replacement=issue();
  expect(replacement.accountId).not.toBe(a.accountId);
  expect(replacement.binding).not.toBe(a.binding);
  expect(accounts.accountForBillingBinding(a.binding)).toBeNull();
  expect(accounts.accountForBillingBinding(replacement.binding)).toBe(replacement.accountId);
  expect(accounts.accountForBillingBinding(b.binding)).toBe(b.accountId);
});

test('SQLite uniqueness forbids assigning another account the same server binding',()=>{
  const a=issue(),b=issue('synthetic-b');
  expect(()=>inspect(db=>db.prepare('UPDATE accounts SET obfuscated_account_id=? WHERE account_id=?').run(a.binding,b.accountId))).toThrow(/UNIQUE/);
  expect(accounts.accountForBillingBinding(a.binding)).toBe(a.accountId);
  expect(accounts.accountForBillingBinding(b.binding)).toBe(b.accountId);
});

test('legacy v1 account database retains binding and active-state rules through its existing migration',()=>{
  const a=issue(),b=issue('synthetic-b');accounts.revokeAccount(b.accountId);accounts.close();
  inspect(db=>{db.exec('DROP TABLE account_deletion_fences');db.pragma('user_version=1');});
  accounts=new SqliteAccountStore(path,root,()=>now);
  expect(accounts.accountForBillingBinding(a.binding)).toBe(a.accountId);
  expect(accounts.accountForBillingBinding(b.binding)).toBeNull();
  expect(inspect(db=>db.pragma('user_version',{simple:true}))).toBe(2);
});
