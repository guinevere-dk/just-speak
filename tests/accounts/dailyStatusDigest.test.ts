import {mkdtempSync,readFileSync,rmSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {openManagedBudgetRuntime} from '../../src/server/accounts/managedBudgetRuntime';
import {GmailBudgetAlerts,parseBudgetAlertRecipients} from '../../src/server/admin/budgetConnections';
import {SqliteCreditPackLedger} from '../../src/server/billing/creditPackLedger';
import {nextKstMonthStart} from '../../src/commerce/billing/kstFreeAllowancePolicy';

const makeConfig=(clock:number)=>({
 policy:{freeMonthlyBudgetKrw:200000,totalMonthlyBudgetKrw:300000,safetyBufferBps:2500,dailyLimitMicros:10000000,maxConcurrent:3},
 tariff:{validFromMs:clock-1000,validUntilMs:clock+10*86400000,fxKrwPerUsdMicros:1600000000,inputMicrosPerMillion:2000000,outputMicrosPerMillion:12000000,asrMicrosPerMinute:4500},
 cutoverAtMs:nextKstMonthStart(clock),
 trialMonthlyBudgetKrw:0,
 ffmpeg:{executablePath:join(tmpdir(),'synthetic-not-executed.exe'),executableSha256:'a'.repeat(64)},
});

function createRuntimeHarness(initialClockMs:number,opts?:{gmailFails?:()=>boolean}){
 let clock=initialClockMs,projectCents=14400;
 const root=mkdtempSync(join(tmpdir(),'daily-status-digest-'));
 const ledger=new SqliteCreditPackLedger(join(root,'credit-packs.sqlite'),root,Buffer.alloc(32,31),()=>clock);
 const diagnostics:Array<Record<string,string|number|boolean|null>>=[];
 const gmailRequests:Array<{to:string;subject:string;body:string}>=[];

 const jsonResponse=(url:string,data:unknown)=>{
  const res=new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
  Object.defineProperty(res,'url',{value:url});
  return res;
 };

 const fetchImpl=(async(input:RequestInfo|URL,init?:RequestInit)=>{
  const url=String(input);
  if(url.startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages/send')){
   if(opts?.gmailFails?.())throw new Error('GMAIL_UNAVAILABLE');
   const parsed=JSON.parse(String(init?.body??'{}')) as {raw?:string};
   const mime=Buffer.from(parsed.raw??'','base64url').toString('utf8');
   const [headerBlock,bodyB64]=mime.split('\r\n\r\n');
   const toLine=headerBlock.split('\r\n').find(l=>l.startsWith('To: '))??'';
   const subjectLine=headerBlock.split('\r\n').find(l=>l.startsWith('Subject: '))??'';
   const subjectB64=subjectLine.replace('Subject: =?UTF-8?B?','').replace('?=','');
   gmailRequests.push({
    to:toLine.slice(4),
    subject:Buffer.from(subjectB64,'base64').toString('utf8'),
    body:Buffer.from(bodyB64??'','base64').toString('utf8'),
   });
   return jsonResponse(url,{id:'msg-daily-1'});
  }
  if(url.includes('/spend_limit')){
   const isProject=url.includes('/projects/');
   if(init?.method==='POST'){
    const body=JSON.parse(String(init.body??'{}')) as {threshold_amount?:number};
    if(isProject&&typeof body.threshold_amount==='number')projectCents=body.threshold_amount;
    return jsonResponse(url,{object:(isProject?'project':'organization')+'.spend_limit',...(isProject?{project_id:'proj_synthetic'}:{}),currency:'USD',interval:'month',threshold_amount:isProject?projectCents:50000,enforcement:{status:'inactive'}});
   }
   return jsonResponse(url,{object:(isProject?'project':'organization')+'.spend_limit',...(isProject?{project_id:'proj_synthetic'}:{}),currency:'USD',interval:'month',threshold_amount:isProject?projectCents:50000,enforcement:{status:'inactive'}});
  }
  return jsonResponse(url,{});
 }) as typeof fetch;

 const open=()=>openManagedBudgetRuntime({
  root,
  config:makeConfig(clock),
  ledger,
  projectId:'proj_synthetic',
  adminKey:'sk-admin-synthetic-key',
  inferenceKey:'sk-synthetic-inference-key',
  ownerIdentitySha256:'f'.repeat(64),
  fetchImpl,
  infrastructure:{read:()=>({monthlyEstimateMicros:19000000,observedAtMs:clock,expiresAtMs:clock+600000}),refresh:async()=>{}},
  providerCosts:async()=>({status:'available',currency:'usd',periodStartMs:Date.UTC(2026,11,1),periodEndMs:clock,syncedAtMs:clock,total:0.033009,days:[]}),
  gmailToken:async()=>'ya29.synthetic-access-token',
  now:()=>clock,
  autoPilot:true,
  dailyDigestHourKst:6,
  onDiagnostic:entry=>diagnostics.push(entry),
  capacity:()=>({freeDailyUsed:12,freeDailyLimit:200,globalDailyUsed:12,globalDailyLimit:1000,globalConcurrencyLimit:8,accountRequestsPerMinute:12}),
 });

 let runtime=open();
 const dailyEmails=()=>gmailRequests.filter(r=>r.subject.includes('일일 운영 현황'));
 return {
  root,
  diagnostics,
  gmailRequests,
  dailyEmails,
  get clock(){return clock;},
  advance:(ms:number)=>{clock+=ms;},
  start:()=>runtime.start(),
  reopen:()=>{runtime.close();runtime=open();runtime.start();},
  cleanup:()=>{runtime.close();ledger.close();rmSync(root,{recursive:true,force:true});},
 };
}

describe('daily 06:00 KST status digest',()=>{
 afterEach(()=>{jest.useRealTimers();});

 test('does not send before 06:00 KST, sends once at 06:00 KST, persists across restart, and sends next day',async()=>{
  jest.useFakeTimers();
  const h=createRuntimeHarness(Date.parse('2026-12-27T05:59:00+09:00'));
  try{
   h.start();
   await jest.advanceTimersByTimeAsync(3000);
   expect(h.dailyEmails()).toHaveLength(0);

   // Advance to 06:00 KST on 2026-12-27
   h.advance(60000);
   await jest.advanceTimersByTimeAsync(60000);
   expect(h.dailyEmails()).toHaveLength(1);
   expect(h.dailyEmails()[0].to).toBe('support.dksoft@gmail.com, dongkwon81@gmail.com');
   expect(h.dailyEmails()[0].subject).toBe('[매일 오픽][정기 리포트] 일일 운영 현황 (2026-12-27) - 정상');
   expect(h.dailyEmails()[0].body).toContain('구분: 단순 정기 리포트 (별도 조치 불필요)');
   expect(h.dailyEmails()[0].body).toContain('AI 운영 상태: 정상 운영 (running)');
   expect(h.dailyEmails()[0].body).toContain('OpenAI 월 청구액: $0.033009');
   expect(h.dailyEmails()[0].body).toContain('서버 월 예상: $19.00 (fresh)');
   expect(h.dailyEmails()[0].body).toContain('오늘 무료 일일 풀: 12 / 200회');

   const saved=JSON.parse(readFileSync(join(h.root,'daily-status-mail.json'),'utf8')) as {lastSentKstDate:string};
   expect(saved.lastSentKstDate).toBe('2026-12-27');

   // Next tick on same day does not duplicate
   h.advance(60000);
   await jest.advanceTimersByTimeAsync(60000);
   expect(h.dailyEmails()).toHaveLength(1);

   // Reopen runtime on same day does not duplicate
   h.reopen();
   await jest.advanceTimersByTimeAsync(3000);
   expect(h.dailyEmails()).toHaveLength(1);

   // Next KST day at 06:00 KST sends again
   h.advance(24*60*60*1000);
   await jest.advanceTimersByTimeAsync(60000);
   expect(h.dailyEmails()).toHaveLength(2);
   expect(h.dailyEmails()[1].subject).toBe('[매일 오픽][정기 리포트] 일일 운영 현황 (2026-12-28) - 정상');
  }finally{
   h.cleanup();
  }
 });

 test('backs off 15 minutes after Gmail failure and retries afterward',async()=>{
  jest.useFakeTimers();
  let shouldFail=true;
  const h=createRuntimeHarness(Date.parse('2026-12-27T06:00:00+09:00'),{gmailFails:()=>shouldFail});
  try{
   h.start();
   await jest.advanceTimersByTimeAsync(3000);
   expect(h.dailyEmails()).toHaveLength(0);
   expect(h.diagnostics.some(d=>d.event==='daily_status_mail_failed'&&d.kstDate==='2026-12-27')).toBe(true);

   // Recover Gmail, but within 15m backoff window it should not retry yet
   shouldFail=false;
   h.advance(5*60*1000);
   await jest.advanceTimersByTimeAsync(60000);
   expect(h.dailyEmails()).toHaveLength(0);

   // Past 15m backoff window, it retries and succeeds
   h.advance(11*60*1000);
   await jest.advanceTimersByTimeAsync(60000);
   expect(h.dailyEmails()).toHaveLength(1);
   expect(h.diagnostics.some(d=>d.event==='daily_status_mail_sent'&&d.kstDate==='2026-12-27')).toBe(true);
  }finally{
   h.cleanup();
  }
 });

 test('alert emails distinguish action_required vs info and include cause, impact, action, and KST time',async()=>{
  const sent:Array<{subject:string;body:string}>=[];
  const fetcher=(async(input:RequestInfo|URL,init?:RequestInit)=>{
   const url=String(input);
   const parsed=JSON.parse(String(init?.body??'{}')) as {raw?:string};
   const mime=Buffer.from(parsed.raw??'','base64url').toString('utf8');
   const [headerBlock,bodyB64]=mime.split('\r\n\r\n');
   const subjectLine=headerBlock.split('\r\n').find(l=>l.startsWith('Subject: '))??'';
   const subjectB64=subjectLine.replace('Subject: =?UTF-8?B?','').replace('?=','');
   sent.push({
    subject:Buffer.from(subjectB64,'base64').toString('utf8'),
    body:Buffer.from(bodyB64??'','base64').toString('utf8'),
   });
   const res=new Response(JSON.stringify({id:'msg-1'}),{status:200,headers:{'Content-Type':'application/json'}});
   Object.defineProperty(res,'url',{value:url});
   return res;
  }) as typeof fetch;

  const alerts=new GmailBudgetAlerts({token:async()=>'ya29.valid-token',fetch:fetcher});
  await alerts.send({id:'a'.repeat(64),code:'reconciliation_required',at_ms:Date.parse('2026-12-17T00:00:20.260Z')});
  await alerts.send({id:'b'.repeat(64),code:'policy_changed',at_ms:Date.parse('2026-12-17T01:00:00.000Z')});

  expect(sent[0].subject).toBe('[매일 오픽][조치 필요] 사용량·예산 대조 필요');
  expect(sent[0].body).toContain('구분: 조치 필요 (운영 대기 가능)');
  expect(sent[0].body).toContain('원인: 요금 단가표 기간 만료');
  expect(sent[0].body).toContain('영향: 보호를 위해 AI 운영이');
  expect(sent[0].body).toContain('필요 조치: 앱의 운영 현황에서');
  expect(sent[0].body).toContain('발생 시각: 2026-12-17 09:00 KST');

  expect(sent[1].subject).toBe('[매일 오픽][안내] 예산 정책 변경됨');
  expect(sent[1].body).toContain('구분: 단순 안내 (변경 기록)');
 });

 test('parseBudgetAlertRecipients supports VERORY_BUDGET_ALERT_TO override and falls back safely', () => {
  expect(parseBudgetAlertRecipients(undefined)).toEqual(['support.dksoft@gmail.com', 'dongkwon81@gmail.com']);
  expect(parseBudgetAlertRecipients('invalid-email')).toEqual(['support.dksoft@gmail.com', 'dongkwon81@gmail.com']);
  expect(parseBudgetAlertRecipients('ops@example.com, dongkwon81@gmail.com, ops@example.com')).toEqual(['ops@example.com', 'dongkwon81@gmail.com']);
 });
});
