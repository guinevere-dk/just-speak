import {createHash,randomBytes,randomUUID} from 'crypto';
import {execFileSync} from 'child_process';
import {mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'fs';
import {tmpdir} from 'os';
import {join,resolve,sep} from 'path';
import {runAccountAiReconciliation} from '../../scripts/reconcileAccountAi';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import type {ServerAccountPrincipal} from '../../src/server/accounts/contracts';

const hash='a'.repeat(64),job='synthetic-cli-job',ttl=60000;
let root:string,now:number,resultKey:Buffer,creditKey:Buffer,env:Record<string,string>,owner:ServerAccountPrincipal,reference:string;
function issue(accounts:SqliteAccountStore){
  const proof={tokenId:'install-'+randomUUID(),sessionId:'session-'+randomUUID(),expiresAtMs:now+3600000};
  const ticket=accounts.beginExchange(proof,'areq_'+randomUUID(),0);
  return accounts.finishExchange(ticket,{issuer:'https://securetoken.google.com/synthetic-cli',subject:'synthetic-cli-owner',provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now},now+60000).principal;
}
function setup(mode:'credit-packs'|'subscription'='credit-packs'){
  env.VERORY_BILLING_MODEL=mode;
  const accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);owner=issue(accounts);accounts.close();
  const ledger=mode==='credit-packs'?new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,creditKey,()=>now):new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  ledger.enroll(owner);ledger.reserve(owner,job,hash);ledger.close();
  const results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,resultKey,ttl,()=>now);
  const accountId=owner.account.identity.accountId;
  try{
    results.claim(accountId,job,owner.account.session.sessionId,'answer_generation','answer_generation',hash);
    // A malformed final output is deliberately quarantined, never charged.
    results.retain(accountId,job,'answer_generation',{synthetic:'unvalidated final result'});
    results.settleDecision(accountId,job);
    reference=results.settlementDiagnostics()[0].reference;expect(results.settlementDiagnostics()[0].state).toBe('review');
  }finally{results.close();}
}
// SQLite read-only WAL connections may create empty WAL/shared-memory coordination
// files. Compare all authoritative bytes, including nonempty WAL and local source.
const snapshot=()=>Object.fromEntries(readdirSync(root).sort().filter(name=>!name.endsWith('-shm')).flatMap(name=>{const bytes=readFileSync(join(root,name));return name.endsWith('-wal')&&bytes.length===0?[]:[[name,createHash('sha256').update(bytes).digest('hex')]];}));
beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'just-speak-settlement-cli-'));now=Date.UTC(2026,9,30);resultKey=randomBytes(32);creditKey=randomBytes(32);
  const resultKeyPath=join(root,'synthetic-results.key'),creditKeyPath=join(root,'synthetic-credit.key');
  writeFileSync(resultKeyPath,resultKey.toString('hex'),{mode:0o600});writeFileSync(creditKeyPath,creditKey.toString('hex'),{mode:0o600});
  writeFileSync(join(root,'synthetic-original-recording.txt'),'original synthetic recording remains unchanged',{mode:0o600});
  env={VERORY_AI_RESULT_KEY_FILE:resultKeyPath,VERORY_SUBSCRIPTION_KEY_FILE:creditKeyPath,VERORY_AI_RESULT_TTL_MS:String(ttl),VERORY_BILLING_MODEL:'credit-packs'};
});
afterEach(()=>{
  resultKey.fill(0);creditKey.fill(0);
  if(!resolve(root).startsWith(resolve(tmpdir())+sep)||!root.split(/[\\/]/).at(-1)?.startsWith('just-speak-settlement-cli-'))throw Error('UNSAFE_TEST_CLEANUP');
  rmSync(root,{recursive:true,force:true});
});

test('list reads v3 diagnostics without keys, migrations, content purge or identity disclosure',()=>{
  setup();const before=snapshot();now+=8*86400000;
  const listing=runAccountAiReconciliation(['--root',root,'--list'],{},()=>now);
  expect(listing).toMatchObject({mode:'list',settlements:[{reference,state:'review',reason:'FINAL_RESULT_INVALID',applied:false,outcome:null,overdue:true}]});
  expect(snapshot()).toEqual(before);
  const text=JSON.stringify(listing);expect(text).not.toContain(owner.account.identity.accountId);expect(text).not.toContain(job);expect(text).not.toContain('unvalidated final result');expect(text).not.toContain(resultKey.toString('hex'));
});

test.each(['credit-packs','subscription'] as const)('explicit %s resolve applies one release and replay cannot repeat a credit or revive the job',mode=>{
  setup(mode);const original=readFileSync(join(root,'synthetic-original-recording.txt'));
  expect(runAccountAiReconciliation(['--root',root,'--resolve',reference,'--execute'],env,()=>now)).toEqual({mode:'resolve',reference,outcome:'released',replayed:false});
  const after=snapshot();expect(runAccountAiReconciliation(['--root',root,'--resolve',reference,'--execute'],env,()=>now)).toEqual({mode:'resolve',reference,outcome:'released',replayed:true});expect(snapshot()).toEqual(after);
  const ledger=mode==='credit-packs'?new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,creditKey,()=>now):new SqliteAllowanceLedger(join(root,'allowances.sqlite'),root,()=>now);
  try{expect(ledger.jobInfo(owner,job)?.state).toBe('released');expect(ledger.status(owner).remaining).toBe(3);}finally{ledger.close();}
  const results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,resultKey,ttl,()=>now);
  try{expect(results.claim(owner.account.identity.accountId,job,owner.account.session.sessionId,'answer_generation','answer_generation',hash)).toBe(false);expect(results.settlementDiagnostics()[0]).toMatchObject({state:'release',outcome:'released'});}finally{results.close();}
  expect(readFileSync(join(root,'synthetic-original-recording.txt'))).toEqual(original);
});

test('resolve needs an explicit execute flag and rejects extra, duplicate, malformed and ambiguous arguments before writes',()=>{
  setup();const before=snapshot();
  expect(()=>runAccountAiReconciliation(['--root',root,'--resolve',reference],env,()=>now)).toThrow('RECONCILIATION_EXECUTION_REQUIRED');
  for(const args of [[],['--root',root,'--list','--execute'],['--root',root,'--list','--resolve',reference,'--execute'],['--root',root,'--root',root,'--list'],['--root',root,'--resolve','raw-account-id','--execute'],['--root',root,'--list','--unexpected']]){
    expect(()=>runAccountAiReconciliation(args,env,()=>now)).toThrow('RECONCILIATION_USAGE_INVALID');
  }
  expect(snapshot()).toEqual(before);
});

test('missing databases, wrong root and invalid keys do not create stores or expose secret paths',()=>{
  const before=snapshot();expect(()=>runAccountAiReconciliation(['--root',root,'--list'],{},()=>now)).toThrow('RECONCILIATION_STORE_REQUIRED');
  expect(()=>runAccountAiReconciliation(['--root',join(root,'missing'),'--list'],{},()=>now)).toThrow('RECONCILIATION_ROOT_INVALID');expect(snapshot()).toEqual(before);
  setup();const configured=snapshot();
  expect(()=>runAccountAiReconciliation(['--root',root,'--resolve',reference,'--execute'],{...env,VERORY_AI_RESULT_KEY_FILE:join(root,'missing-secret.key')},()=>now)).toThrow('RECONCILIATION_KEY_INVALID');
  expect(snapshot()).toEqual(configured);
});

test('a credit-pack installation cannot be operated as a legacy subscription ledger',()=>{
  setup();const before=snapshot();expect(()=>runAccountAiReconciliation(['--root',root,'--resolve',reference,'--execute'],{...env,VERORY_BILLING_MODEL:'subscription'},()=>now)).toThrow('RECONCILIATION_CONFIGURATION_INVALID');expect(snapshot()).toEqual(before);
});

test('the documented executable entry point prints only anonymous JSON in list mode',()=>{
  setup();const before=snapshot();const script=resolve(__dirname,'../../scripts/reconcileAccountAi.ts');
  const output=execFileSync(process.execPath,['-r','ts-node/register',script,'--root',root,'--list'],{encoding:'utf8',windowsHide:true,timeout:20000});
  expect(JSON.parse(output)).toMatchObject({mode:'list',settlements:[{reference,state:'review'}]});
  expect(output).not.toContain(owner.account.identity.accountId);expect(output).not.toContain(job);expect(snapshot()).toEqual(before);
});
