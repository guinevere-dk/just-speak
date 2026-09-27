import { createConsentedToken } from '../helpers/closedBeta';
import { execFileSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join, resolve } from 'path';
import { randomUUID } from 'crypto';
import Database from 'better-sqlite3';
import { BetaStore } from '../../src/server/betaStore';
import { mockSafetyConfig } from '../../src/server/betaConfig';

test('local provisioning writes credential once to ignored file; list/revoke disclose safe IDs only',() => {
  const dir=mkdtempSync(join(tmpdir(),'just-speak-cli-test-')),dbPath=join(dir,'ops.sqlite');
  const output=resolve('.local-beta/secrets',randomUUID()+'.token');
  const cli=(...args:string[]) => execFileSync(process.execPath,['-r','ts-node/register','scripts/betaToken.ts',...args,'--store',dbPath],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  try {
    const result=JSON.parse(cli('create','--label','cli-test','--asr-limit','1','--llm-limit','2','--output-file',output));
    expect(result.credential).toBe('written_once_to_file');
    const token=readFileSync(output,'utf8').trim();
    expect(/^jmb_[A-Za-z0-9_-]{43}$/.test(token)).toBe(true);
    const listing=cli('list');expect(listing.includes(token)).toBe(false);expect(JSON.parse(listing)[0]).toMatchObject({id:result.id,asr_limit:1,llm_limit:2});
    const revoke=cli('revoke','--id',result.id);expect(revoke.includes(token)).toBe(false);
    const store=new BetaStore(dbPath);
    try {expect(() => store.authenticate('Bearer '+token)).toThrow();} finally {store.close();}
    expect(readFileSync(dbPath).includes(Buffer.from(token))).toBe(false);
    expect(execFileSync('git',['check-ignore','--',output],{encoding:'utf8'}).trim().length).toBeGreaterThan(0);
  } finally {if(existsSync(output))rmSync(output);rmSync(dir,{recursive:true,force:true});}
},20000);

test('UTC quota windows persist, per-token ASR/LLM buckets differ, and competing store handles cannot oversubscribe',() => {
  const dir=mkdtempSync(join(tmpdir(),'just-speak-store-test-')),path=join(dir,'ops.sqlite');
  let date=new Date('2026-09-23T23:59:59Z');
  const one=new BetaStore(path,() => date),two=new BetaStore(path,() => date),config={...mockSafetyConfig(path),perTokenDailyAsr:1};
  try {
    const token=createConsentedToken(one,'race');
    one.reserve(token.record.id,'transcription','one',config);
    expect(() => two.reserve(token.record.id,'transcription','two',config)).toThrow();
    two.reserve(token.record.id,'answer_generation','three',config);
    expect(one.usage(token.record.id)).toEqual({asr:1,llm:1});expect(two.globalUsage()).toBe(2);
    date=new Date('2026-09-24T00:00:00Z');
    expect(one.globalUsage()).toBe(0);one.reserve(token.record.id,'transcription','four',config);expect(two.usage(token.record.id).asr).toBe(1);
  } finally {one.close();two.close();rmSync(dir,{recursive:true,force:true});}
});

test('server store refuses an unrelated/Android-like database without altering its records',() => {
  const dir=mkdtempSync(join(tmpdir(),'just-speak-store-isolation-')),path=join(dir,'learning.sqlite');
  const db=new Database(path);db.exec('CREATE TABLE local_profiles(id TEXT); INSERT INTO local_profiles VALUES (\'preserve\');');db.close();
  try {
    expect(() => new BetaStore(path)).toThrow('Not a beta operational database');
    const check=new Database(path);try {expect(check.prepare('SELECT id FROM local_profiles').get()).toEqual({id:'preserve'});}finally{check.close();}
  }finally{rmSync(dir,{recursive:true,force:true});}
});
