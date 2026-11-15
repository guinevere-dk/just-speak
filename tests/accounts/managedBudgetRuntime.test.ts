import {mkdtempSync,rmSync,readdirSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {managedBudgetConfiguration,openManagedBudgetRuntime,gmailSendToken} from '../../src/server/accounts/managedBudgetRuntime';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';
import {captureAdminBudgetSnapshot} from '../../src/config/adminMonitor';
const now=Date.UTC(2026,10,15);
const config=()=>({policy:{freeMonthlyBudgetKrw:200000,safetyBufferBps:2500,dailyLimitMicros:10000000,maxConcurrent:3},tariff:{validFromMs:now-1000,validUntilMs:now+86400000,fxKrwPerUsdMicros:1600000000,inputMicrosPerMillion:2000000,outputMicrosPerMillion:12000000,asrMicrosPerMinute:4500},cutoverAtMs:nextKstMonthStart(now),trialMonthlyBudgetKrw:0,ffmpeg:{executablePath:join(tmpdir(),'synthetic-not-executed.exe'),executableSha256:'a'.repeat(64)}});
test('default remains off; malformed opt-in is rejected without filesystem or networking',()=>{
 expect(managedBudgetConfiguration({})).toBeNull();expect(managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'0'})).toBeNull();
 for(const v of ['yes','false','2'])expect(()=>managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:v})).toThrow();
 const c=config();expect(managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify(c)})).toEqual(c);
 for(const v of [{...c,privateKey:'not-allowed'},{...c,policy:{...c.policy,freeMonthlyBudgetKrw:-1}},{...c,cutoverAtMs:now},{...c,tariff:{...c.tariff,validUntilMs:0}}])expect(()=>managedBudgetConfiguration({VERORY_MANAGED_AI_BUDGET_ENABLED:'1',VERORY_MANAGED_AI_BUDGET_JSON:JSON.stringify(v)})).toThrow(/^MANAGED_BUDGET_CONFIG_INVALID$/);
});
test('new runtime is HOLD and makes zero provider/decoder calls until started',()=>{
 const root=mkdtempSync(join(tmpdir(),'managed-runtime-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now),fetcher=jest.fn(),refresh=jest.fn(async()=>{});
 try{
  const runtime=openManagedBudgetRuntime({root,config:config(),ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,infrastructure:{read:()=>null,refresh},gmailToken:async()=>{throw Error('not-called');},now:()=>now});
  try{expect(runtime.controller.snapshot().control.state).toBe('held');expect(fetcher).not.toHaveBeenCalled();expect(refresh).not.toHaveBeenCalled();expect(readdirSync(root).some(n=>n.endsWith('.m4a'))).toBe(false);expect(()=>runtime.gate.context!('absent','job','transcription')).toThrow('COST_RESERVATION_REQUIRED');}finally{runtime.close();}
 }finally{ledger.close();rmSync(root,{recursive:true,force:true});}
});
test('mail transport accepts only send-only OAuth configuration, construction sends nothing',()=>{
 const good={clientId:'synthetic-client-id',clientSecret:'synthetic-client-secret',refreshToken:'synthetic-refresh-token',scope:'https://www.googleapis.com/auth/gmail.send'};
 expect(typeof gmailSendToken(JSON.stringify(good))).toBe('function');
 for(const bad of [{...good,scope:'https://mail.google.com/'},{...good,extra:'secret'},{...good,refreshToken:'bad\nheader'}])expect(()=>gmailSendToken(JSON.stringify(bad))).toThrow(/^ALERT_AUTH_CONFIG_INVALID$/);
});

test('provider observation shares the runtime clock and survives strict snapshot timestamp validation',async()=>{
 const root=mkdtempSync(join(tmpdir(),'managed-runtime-clock-')),ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,29),()=>now);
 const fetcher=jest.fn(async(input:unknown)=>{const url=String(input);
  const project=url.includes('/projects/'),body={object:(project?'project':'organization')+'.spend_limit',currency:'USD',interval:'month',threshold_amount:project?1:1000000,enforcement:{status:'enforcing'}};
  const response=new Response(JSON.stringify(body));Object.defineProperty(response,'url',{value:url});return response;
 });
 try{
  const runtime=openManagedBudgetRuntime({root,config:config(),ledger,projectId:'proj_synthetic',adminKey:'sk-admin-synthetic-key',inferenceKey:'sk-synthetic-inference-key',ownerIdentitySha256:'f'.repeat(64),fetchImpl:fetcher,infrastructure:{read:()=>({monthlyEstimateMicros:1,observedAtMs:now,expiresAtMs:now+60000}),refresh:async()=>{}},gmailToken:async()=>{throw Error('synthetic-mail-unavailable');},now:()=>now});
  try{
   await runtime.controller.sync();
   const snapshot=captureAdminBudgetSnapshot(runtime.controller.snapshot(),now);
   expect(snapshot.provider).toEqual({observedAtMs:now,thresholdMicros:10000,enforcement:'enforcing'});
   expect(snapshot.control.state).toBe('held');expect(fetcher).toHaveBeenCalledTimes(3);
  }finally{runtime.close();}
 }finally{ledger.close();rmSync(root,{recursive:true,force:true});}
});
