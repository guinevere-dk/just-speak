import {mkdtempSync,rmSync} from 'fs';import {tmpdir} from 'os';import {join} from 'path';import Database from 'better-sqlite3';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
let root:string,stores:SqliteAccountAiResults[];const key=Buffer.alloc(32,18),hash='a'.repeat(64);
const open=(k=key)=>{const s=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,k,60000);stores.push(s);return s;};
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-result-'));stores=[];});afterEach(()=>{stores.forEach(s=>s.close());rmSync(root,{recursive:true,force:true});});
test('two connections claim a stage once; wrong account, changed fingerprint, or unfinished new session cannot recover it',()=>{
  const a=open(),b=open();expect(a.claim('a','j','session','answer_generation','answer_generation',hash)).toBe(true);
  expect(b.claim('a','j','session','answer_generation','answer_generation',hash)).toBe(false);
  a.retain('a','j','answer_generation',{synthetic:'owned result'});
  expect(()=>b.recover('b','j','answer_generation')).toThrow('ACCOUNT_RESULT_PENDING');
  expect(()=>b.check('a','j','new-session','answer_generation',false)).toThrow('ACCOUNT_RESULT_CONFLICT');
  expect(()=>b.stage('a','j','answer_generation','b'.repeat(64))).toThrow('ACCOUNT_RESULT_CONFLICT');
  b.check('a','j','new-session','answer_generation',true);expect(b.recover('a','j','answer_generation').output).toEqual({synthetic:'owned result'});
});
test('wrong encryption key cannot recover a stored result and closing a store does not mutate the caller key',()=>{
  const a=open();a.claim('a','j','session','answer_generation','answer_generation',hash);a.retain('a','j','answer_generation',{synthetic:'owned result'});
  expect(()=>open(Buffer.alloc(32,19)).recover('a','j','answer_generation')).toThrow('ACCOUNT_RESULT_UNAVAILABLE');a.close();stores.shift();expect(key.equals(Buffer.alloc(32,18))).toBe(true);
});
test('configuration, foreign DB, and out-of-root paths fail closed before any learning database migration',()=>{
  expect(()=>new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(16),60000)).toThrow('ACCOUNT_RESULT_CONFIGURATION_REQUIRED');
  expect(()=>new SqliteAccountAiResults(join(root,'..','account-ai.sqlite'),root,key,60000)).toThrow('INVALID_ACCOUNT_RESULT_PATH');
  const db=new Database(join(root,'account-ai.sqlite'));db.exec('CREATE TABLE learning(note TEXT)');db.close();expect(()=>open()).toThrow('NOT_ACCOUNT_RESULT_DATABASE');
  const check=new Database(join(root,'account-ai.sqlite'));expect(check.pragma('user_version',{simple:true})).toBe(0);check.close();
});
