import {writeFileSync,readFileSync,readdirSync} from 'fs';
import {join} from 'path';
import {vaultFixture,accountA} from './fixture';
import {createVaultDatabase,registerScopedRecording} from '../../src/accounts/learningAccess';
import {activateGatewaySession,bindAccountGateway} from '../../src/accounts/gatewaySession';
import {getOrCreateReadingSession,completeReadingRound} from '../../src/data/repository';
import {saveAnswerPractice,getAnswerAttempts} from '../../src/data/answerLearning';
import {reportQualityPractice} from '../../src/services/qualitySignalService';
import {SqliteAllowanceLedger} from '../../src/server/billing/allowanceLedger';
import {principal} from '../helpers/billingFixtures';

test.each(['free','paid'] as const)('%s account can repeat local reading/speaking at zero AI allowance without requests or extra debit',async plan=>{
  const f=await vaultFixture(),now=Date.now(),ledger=new SqliteAllowanceLedger(join(f.root,'allowances.sqlite'),f.root,()=>now);
  const p=principal();if(p.account.kind!=='signed_in')throw Error('fixture principal');p.account.session.expiresAtMs=now+3600000;
  ledger.enroll(p);
  if(plan==='paid')ledger.reconcilePaid(p,{purchaseRef:'play_'+'b'.repeat(64),productId:'fixture-subscription',basePlanId:'fixture-monthly',state:'active',
    expiresAtMs:now+86400000,verifiedAtMs:now,eligible:true,acknowledgementPending:false},'fixture-successful-order');
  for(let i=0;i<(plan==='paid'?33:3);i++){ledger.reserve(p,'fixture-answer-'+i,'a'.repeat(64));ledger.complete(p,'fixture-answer-'+i,'res_'+i.toString(16).padStart(32,'0'),'a'.repeat(64));}
  const before=ledger.status(p);expect(before.remaining).toBe(0);
  const account=await f.claim(accountA),db=createVaultDatabase(account);
  const headers=jest.fn(async()=>{throw Error('practice must not authenticate to AI');});
  const allowance=jest.fn(async()=>{throw Error('practice must not query AI allowance');});
  const unbind=bindAccountGateway(account,{sessionKey:()=> 'fixture-session',gatewayOrigin:()=> 'https://fixture.invalid',gatewayHeaders:headers,allowance});activateGatewaySession(account);
  const network=jest.spyOn(global,'fetch').mockImplementation(async()=>{throw Error('practice must remain local');});
  try {
    const reading=await getOrCreateReadingSession(db,f.f.note.id,f.f.answer.id);
    for(let i=1;i<=10;i++){
      const input={sessionId:reading.id,roundNumber:i,completionId:'fixture-read-'+i,questionVariantId:f.f.variant.id,
        promptSnapshot:f.f.variant.prompt_en,variantVersion:f.f.variant.variant_version,answerVersionId:f.f.answer.id};
      const first=await completeReadingRound(db,input);expect((await completeReadingRound(db,input)).id).toBe(first.id);
    }
    for(let i=0;i<2;i++){
      const asset={...f.recording('fixture-local-speaking-'+i),category:'practice_speaking' as const};
      const reservation=await account.learning.beginRecordingDraft(asset.file_uri);writeFileSync(new URL(asset.file_uri),'synthetic local practice',{flag:'wx'});
      const draft=await account.learning.finishRecordingDraft(reservation,asset);registerScopedRecording(account,asset,draft);
      const first=await saveAnswerPractice(db,'baseline',f.f.answer.id,asset,false);
      expect((await saveAnswerPractice(db,'baseline',f.f.answer.id,asset,false)).id).toBe(first.id);
      await reportQualityPractice(db,account.snapshot.profileId,'baseline');
    }
    expect((await getAnswerAttempts(db,'baseline')).filter(a=>a.type==='speaking')).toHaveLength(2);
    expect((await account.learning.getPracticeSummaryByNote(f.f.note.id)).reading_count).toBe(10);
    expect(ledger.status(p)).toEqual(before);expect(network).not.toHaveBeenCalled();expect(headers).not.toHaveBeenCalled();expect(allowance).not.toHaveBeenCalled();
    expect((await f.db.getFirstAsync<{n:number}>('SELECT COUNT(*) n FROM practice_attempt_analyses'))!.n).toBe(0);
  }finally{network.mockRestore();unbind();activateGatewaySession(null);ledger.close();f.close();}
});

test('shipped practice/history screens never invoke or import the unused recall AI workflow or account allowance',()=>{
  const walk=(root:string):string[]=>readdirSync(root,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(root,e.name)):[join(root,e.name)]);
  for(const path of walk('src/features').filter(p=>/\.(tsx?|jsx?)$/.test(p)&&!p.endsWith('InitialStoryScreen.tsx')&&!p.endsWith('useAiCoachingAllowance.ts'))){
    const source=readFileSync(path,'utf8');
    expect(source).not.toMatch(/recallAnalysisService|executeRecallAnalysisPipeline|practiceAnalysisProvider|\.analyzePractice\s*\(|createGatewayAiProviders|speakingAllowanceService/);
  }
});
