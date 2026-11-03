import {BetaUpstreamTelemetry} from '../../src/server/betaUpstreamTelemetry';
import {mkdtempSync,rmSync,readFileSync,existsSync} from 'fs';
import {tmpdir} from 'os';import {join} from 'path';
import Database from 'better-sqlite3';
import {accountAiBudgetConfigFromEnv,AccountAiBudgetConfig,SqliteAccountAiBudget,validateAccountAiBudgetConfig} from '../../src/server/accounts/accountAiBudget';
import {readAiBudgetPage,readAiSettlementPage,proposeAiReviewAlerts} from '../../src/server/accounts/accountAiOperations';
import {SqliteAccountAiResults} from '../../src/server/accounts/accountAiResults';
import {ServerOpenAiTerraAnswerGenerationProvider,ServerOpenAiGptTranscribeProvider,ServerOpenAiLunaAnswerGenerationProvider} from '../../src/server/serverOpenAiAdapters';
import {betaGenerationInput} from '../helpers/closedBeta';
import {GatewayError} from '../../src/ai/contracts/gatewayError';
const DAY=86400000;
let root:string,now:number,budget:SqliteAccountAiBudget,config:AccountAiBudgetConfig;
const envelope={model:'gpt-5.6-terra',inputBytes:100,maxOutputTokens:1200};
const fingerprint='a'.repeat(64);
import {syntheticBudgetConfig} from '../helpers/aiBudgetFixtures';
const reserve=(job='job',account='account')=>budget.reserve(account,job,'answer_generation',fingerprint,envelope);
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'release003-ai-budget-'));now=Date.UTC(2026,10,4,12);config=syntheticBudgetConfig(now);budget=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,config,()=>now);});
afterEach(()=>{budget.close();if(!root.startsWith(join(tmpdir(),'release003-ai-budget-')))throw Error('INVALID_CLEANUP');rmSync(root,{recursive:true,force:true});});
test('configuration absent, partial, wrong model, nonfinite, negative, unsafe and unapproved values fail closed',()=>{
  for(const raw of [undefined,'{}','null','[]','invalid'])expect(()=>accountAiBudgetConfigFromEnv({VERORY_ACCOUNT_AI_BUDGET_JSON:raw})).toThrow('AI_BUDGET_CONFIGURATION_REQUIRED');
  for(const patch of [{currency:'usd'},{ownerAlias:'email@example.invalid'},{perRequestCapMicros:0},{dailyCapMicros:Number.MAX_SAFE_INTEGER+1},{validUntilMs:Infinity}])
    expect(()=>validateAccountAiBudgetConfig({...config,...patch})).toThrow('AI_BUDGET_CONFIGURATION_REQUIRED');
  for(const patch of [{model:'other'},{upperBoundMicros:21},{estimateMicros:21},{maxOutputTokens:1201},{maxInputBytes:NaN},{estimateMicros:-1}])
    expect(()=>validateAccountAiBudgetConfig({...config,operations:{...config.operations,answer_generation:{...config.operations.answer_generation,...patch}}})).toThrow();
  expect(accountAiBudgetConfigFromEnv({VERORY_ACCOUNT_AI_BUDGET_JSON:JSON.stringify(config)})).toEqual(config);
});
test('mutating the supplied approval cannot raise limits after construction',()=>{
  config.dailyCapMicros=999;config.operations.answer_generation.upperBoundMicros=1;
  reserve('one');reserve('two');expect(()=>reserve('three')).toThrow('AI_BUDGET_DAILY_EXCEEDED');
});
test('reserved cost uses the conservative ceiling, keeping estimate and usage separate',()=>{
  reserve();const row=readAiBudgetPage(root,{limit:10}).rows[0];
  expect(row).toMatchObject({estimateMicros:7,reservedMicros:20,usageState:'unknown'});
  expect(JSON.stringify(row)).not.toContain('account');
});
test('same ID replay and changed fingerprint cannot create another dispatch or cost debit',()=>{
  expect(reserve()).toBe(true);expect(reserve()).toBe(false);
  expect(()=>budget.reserve('account','job','answer_generation','b'.repeat(64),envelope)).toThrow('AI_BUDGET_IDEMPOTENCY_CONFLICT');
  reserve('second');expect(()=>reserve('third')).toThrow('AI_BUDGET_DAILY_EXCEEDED');expect(readAiBudgetPage(root,{limit:100}).rows).toHaveLength(2);
});
test('second connection and restart share the exact global daily reservation cap',()=>{
  const other=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,config,()=>now);
  try{reserve('one');expect(other.reserve('another-account','two','answer_generation',fingerprint,envelope)).toBe(true);expect(()=>reserve('third')).toThrow('AI_BUDGET_DAILY_EXCEEDED');}
  finally{other.close();}
  budget.close();budget=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,config,()=>now);
  expect(reserve('one')).toBe(false);expect(()=>reserve('third')).toThrow('AI_BUDGET_DAILY_EXCEEDED');
});
test('operation and account scope cannot alias another attempt; all accounts share global cap',()=>{
  reserve('same','one');reserve('same','two');expect(()=>reserve('same','three')).toThrow('AI_BUDGET_DAILY_EXCEEDED');
});
test('model overrides, excess byte and output bounds are blocked before any reservation',()=>{
  for(const patch of [{model:'gpt-5.6-luna'},{inputBytes:1024*1024+1},{maxOutputTokens:1201},{inputBytes:Infinity},{maxOutputTokens:NaN}])
    expect(()=>budget.reserve('account','job','answer_generation',fingerprint,{...envelope,...patch})).toThrow('AI_BUDGET_ENVELOPE_DENIED');
  expect(readAiBudgetPage(root,{limit:1}).rows).toHaveLength(0);
});
test('UTC midnight starts new bounded day; time rollback remains fenced across restart',()=>{
  reserve('one');reserve('two');now=Date.UTC(2026,10,5);reserve('three');
  budget.close();budget=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,config,()=>now);
  now--;expect(()=>reserve('rollback')).toThrow('AI_BUDGET_CLOCK_OR_APPROVAL_INVALID');
});
test('expired approval, invalid clock and currency changes cannot reset a budget',()=>{
  reserve();now=config.validUntilMs;expect(()=>reserve('expired')).toThrow('AI_BUDGET_CLOCK_OR_APPROVAL_INVALID');
  now=NaN;expect(()=>reserve('nan')).toThrow('AI_BUDGET_CLOCK_OR_APPROVAL_INVALID');
  expect(()=>new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,{...config,currency:'USD'},()=>now)).toThrow('AI_BUDGET_CURRENCY_CONFLICT');
});
test('safe-integer subtraction rejects overflow without changing durable total',()=>{
  budget.close();config.perRequestCapMicros=Number.MAX_SAFE_INTEGER;config.dailyCapMicros=Number.MAX_SAFE_INTEGER;
  config.operations.answer_generation.upperBoundMicros=Number.MAX_SAFE_INTEGER;
  budget=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,config,()=>now);
  reserve('max');expect(()=>reserve('overflow')).toThrow('AI_BUDGET_DAILY_EXCEEDED');
  expect(readAiBudgetPage(root,{limit:2}).rows[0].reservedMicros).toBe(Number.MAX_SAFE_INTEGER);
});
test('approval revision and lower limits do not erase prior same-currency liability',()=>{
  reserve();budget.close();config.approvalId='approval_revision';config.dailyCapMicros=20;
  budget=new SqliteAccountAiBudget(join(root,'ai-budget.sqlite'),root,config,()=>now);
  expect(()=>reserve('another')).toThrow('AI_BUDGET_DAILY_EXCEEDED');
});
const usageEvent=(usage:any)=>({event:'beta_upstream_attempt',operation:'answer_generation',modelId:'gpt-5.6-terra',upstreamMode:'live',usageIntegrity:'not_invalid',usage});
test('actual usage is idempotent, numeric only, and never replaces estimates or releases reserved capacity',()=>{
  reserve();const event=usageEvent({inputTokens:13,outputTokens:8,rawText:'sensitive-not-stored',accountId:'sensitive'});
  budget.observe('account','job','answer_generation',event);budget.observe('account','job','answer_generation',event);
  expect(readAiBudgetPage(root,{limit:1}).rows[0]).toMatchObject({usageState:'observed',estimateMicros:7,reservedMicros:20});
  const db=new Database(join(root,'ai-budget.sqlite'),{readonly:true});
  try{const row=db.prepare('SELECT * FROM ai_budget_attempts').get() as any;expect(JSON.parse(row.usage_json)).toMatchObject({inputTokens:13,outputTokens:8});expect(JSON.stringify(row)).not.toContain('sensitive');}finally{db.close();}
  reserve('two');expect(()=>reserve('three')).toThrow('AI_BUDGET_DAILY_EXCEEDED');
});
test('conflicting, overflowing, wrong model and output-bound usage requires review without second debit',()=>{
  reserve();budget.observe('account','job','answer_generation',usageEvent({inputTokens:1,outputTokens:1}));
  budget.observe('account','job','answer_generation',usageEvent({inputTokens:1,outputTokens:2}));
  expect(readAiBudgetPage(root,{limit:1}).rows[0].usageState).toBe('review');
  expect(()=>reserve('two')).toThrow('AI_BUDGET_REVIEW_REQUIRED');
});
test('unsafe actual usage triggers durable review fence',()=>{
  reserve('two');budget.observe('account','two','answer_generation',usageEvent({inputTokens:Number.MAX_SAFE_INTEGER+1,outputTokens:1201}));
  expect(readAiBudgetPage(root,{limit:2}).rows[0].usageState).toBe('review');
});
test('client audio duration is never provider usage evidence',()=>{
  budget.reserve('account','asr','transcription',fingerprint,{model:'gpt-transcribe',inputBytes:100,maxOutputTokens:0});
  budget.observe('account','asr','transcription',{...usageEvent({audioDurationSec:100}),operation:'transcription',modelId:'gpt-transcribe',clientAudioDurationSec:100});
  expect(readAiBudgetPage(root,{limit:1}).rows[0].usageState).toBe('unknown');
});
test('read-only pages are finite, mask identity, preserve DB bytes and do not run result purge or settlement',()=>{
  reserve('raw-private-job','raw-private-account');
  const results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,31),1000,()=>now);
  results.observeJob('raw-private-account','raw-private-job');results.close();
  const before=readFileSync(join(root,'account-ai.sqlite'));
  const a=readAiBudgetPage(root,{limit:1}),b=readAiSettlementPage(root,{limit:1});
  expect(a.nextCursor).toBe(1);expect(readAiBudgetPage(root,{limit:1,after:a.nextCursor!}).rows).toHaveLength(0);
  expect(JSON.stringify([a,b])).not.toContain('raw-private');
  expect(readFileSync(join(root,'account-ai.sqlite'))).toEqual(before);
  for(const limit of [0,101,Infinity,1.5])expect(()=>readAiBudgetPage(root,{limit})).toThrow('AI_OPERATIONS_PAGE_INVALID');
  expect(()=>readAiSettlementPage(root,{limit:1,after:-1})).toThrow('AI_OPERATIONS_PAGE_INVALID');
});
test('review alerts have explicit owner routing and no delivery; bounded pages do not change balances or usage',()=>{
  reserve();const results=new SqliteAccountAiResults(join(root,'account-ai.sqlite'),root,Buffer.alloc(32,31),1000,()=>now);results.observeJob('account','job');results.close();
  now+=DAY;const pending=proposeAiReviewAlerts(root,'owner_synthetic_reviewer',now,{limit:1});
  expect(pending.alerts).toHaveLength(2);expect(pending.alerts.every(a=>a.delivery==='not_sent')).toBe(true);
  expect(()=>proposeAiReviewAlerts(root,'someone@example.invalid',now,{limit:1})).toThrow('AI_OPERATIONS_APPROVAL_REQUIRED');
  expect(readAiBudgetPage(root,{limit:1}).rows[0].reservedMicros).toBe(20);
});
test('read-only missing store never creates one',()=>{
  const folder=mkdtempSync(join(tmpdir(),'release003-ai-budget-'));
  try{expect(()=>readAiBudgetPage(folder,{limit:1})).toThrow();expect(existsSync(join(folder,'ai-budget.sqlite'))).toBe(false);}
  finally{rmSync(folder,{recursive:true,force:true});}
});
test('actual provider adapters expose full outbound envelopes and admission denial precedes any network',async()=>{
  const seen:any[]=[];const deny=(value:any)=>{seen.push(value);throw new GatewayError('DAILY_QUOTA_EXCEEDED');};
  const options={apiKey:'synthetic-not-real',baseUrl:'http://127.0.0.1:1',isLiveCallAuthorized:true,betaBeforeDispatch:deny};
  await expect(new ServerOpenAiTerraAnswerGenerationProvider(options).generateAnswer(betaGenerationInput() as any)).rejects.toMatchObject({code:'DAILY_QUOTA_EXCEEDED'});
  await expect(new ServerOpenAiGptTranscribeProvider(options).transcribe({requestId:'gw_00000000-0000-0000-0000-000000000000',audioBuffer:Buffer.alloc(500),audioAsset:{mime_type:'audio/m4a'}} as any)).rejects.toMatchObject({code:'DAILY_QUOTA_EXCEEDED'});
  expect(seen[0]).toMatchObject({model:'gpt-5.6-terra',maxOutputTokens:1200});expect(seen[0].inputBytes).toBeGreaterThan(Buffer.byteLength(JSON.stringify(betaGenerationInput())));
  expect(seen[1]).toEqual({model:'gpt-transcribe',inputBytes:500,maxOutputTokens:0});
});
test('actual adapter model override is rejected by budget before network',async()=>{
  await expect(new ServerOpenAiLunaAnswerGenerationProvider({apiKey:'synthetic-not-real',baseUrl:'http://127.0.0.1:1',isLiveCallAuthorized:true,
    betaBeforeDispatch:e=>{budget.reserve('account','job','answer_generation',fingerprint,e!);}}).generateAnswer(betaGenerationInput() as any)).rejects.toMatchObject({code:'UPSTREAM_ERROR'});
  expect(readAiBudgetPage(root,{limit:1}).rows).toHaveLength(0);
});

test('actual telemetry projection preserves malformed provider usage as durable budget review',()=>{
  reserve();const t=new BetaUpstreamTelemetry('answer_generation','gw_00000000-0000-0000-0000-000000000000',undefined,
    line=>budget.observe('account','job','answer_generation',JSON.parse(line)),'gpt-5.6-terra');
  t.sent();t.receivedProviderMetadata({usage:{input_tokens:-1,output_tokens:2}});t.finish();
  expect(readAiBudgetPage(root,{limit:1}).rows[0].usageState).toBe('review');
  expect(()=>reserve('after-malformed')).toThrow('AI_BUDGET_REVIEW_REQUIRED');
});
