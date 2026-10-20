import {mkdtempSync,rmSync,readFileSync} from 'fs';import {join,resolve,sep} from 'path';import {tmpdir} from 'os';import {randomUUID,randomBytes} from 'crypto';import Database from 'better-sqlite3';import type {Server} from 'http';
import {SqliteAiReports} from '../../src/server/accounts/aiReports';import {captureAiReport,AI_REPORT_PATH} from '../../src/config/aiSafety';import {AiReportDraft} from '../../src/services/aiReportDraft';
import {BetaStore} from '../../src/server/betaStore';import {mockSafetyConfig} from '../../src/server/betaConfig';import {createGatewayServer} from '../../src/server/gatewayServer';import {SqliteAccountStore} from '../../src/server/accounts/sqliteAccountStore';import {AccountSessionService} from '../../src/server/accounts/accountSessionService';import {PLAY_PACKAGE_NAME,PLAY_APP_SIGNING_SHA256} from '../../src/server/playIntegrity';import {listenLocalHttp} from '../helpers/localHttp';
let root:string,now:number,store:SqliteAiReports;const owner='va_11111111-1111-4111-8111-111111111111',other='va_22222222-2222-4222-8222-222222222222';const request=(n=1)=>({requestId:'airq_'+n.toString(16).padStart(32,'0'),reason:'harmful' as const,kind:'answer' as const,excerpt:'SYNTHETIC_PRIVATE_AI_CONTENT'});
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'verory-ai-report-'));now=Date.parse('2026-10-17T04:00:00Z');store=new SqliteAiReports(join(root,'ai-reports.sqlite'),root,Buffer.alloc(32,73),86400000,()=>now);});
afterEach(()=>{store.close();if(!root.startsWith(resolve(tmpdir())+sep))throw Error('UNSAFE_TEST_CLEANUP');rmSync(root,{recursive:true,force:true});});
test('inbox encrypts payload and account linkage, reopens with the same key and rejects a wrong key',()=>{
 const receipt=store.receive(owner,request());expect(store.readForReview(receipt.receiptId)?.report.excerpt).toBe(request().excerpt);
 const db=new Database(join(root,'ai-reports.sqlite'),{readonly:true});try{expect(JSON.stringify(db.prepare('SELECT * FROM ai_reports').all())).not.toMatch(/SYNTHETIC_PRIVATE_AI_CONTENT|harmful|airq_|va_1111/);}finally{db.close();}
 store.close();expect(readFileSync(join(root,'ai-reports.sqlite')).includes(Buffer.from(request().excerpt))).toBe(false);
 expect(()=>new SqliteAiReports(join(root,'ai-reports.sqlite'),root,Buffer.alloc(32,74),86400000,()=>now)).toThrow('AI_REPORT_KEY_MISMATCH');store=new SqliteAiReports(join(root,'ai-reports.sqlite'),root,Buffer.alloc(32,73),86400000,()=>now);expect(store.readForReview(receipt.receiptId)?.report.reason).toBe('harmful');
});
test('same-owner exact retry is idempotent, changed body conflicts and another owner cannot collide',()=>{
 const a=store.receive(owner,request());now+=1000;expect(store.receive(owner,request())).toEqual(a);expect(()=>store.receive(owner,{...request(),excerpt:'CHANGED'})).toThrow('AI_REPORT_CONFLICT');expect(store.receive(other,request()).receiptId).not.toBe(a.receiptId);
});
test('expired content and account erasure remove only the required records',()=>{
 const a=store.receive(owner,request()),b=store.receive(other,request());expect(store.deleteAccount(owner)).toBe(1);expect(store.readForReview(a.receiptId)).toBeNull();expect(store.readForReview(b.receiptId)).not.toBeNull();now+=86400000;store.purgeExpired();expect(store.readForReview(b.receiptId)).toBeNull();
});
test('tampered ciphertext fails closed, rate limit is bounded and unknown payload fields are rejected',()=>{
 const a=store.receive(owner,request());const db=new Database(join(root,'ai-reports.sqlite'));db.prepare('UPDATE ai_reports SET payload=? WHERE id=?').run(Buffer.alloc(40),a.receiptId);db.close();expect(()=>store.readForReview(a.receiptId)).toThrow('AI_REPORT_EVIDENCE_UNAVAILABLE');
 for(let i=2;i<=10;i++)store.receive(owner,request(i));expect(()=>store.receive(owner,request(11))).toThrow('AI_REPORT_LIMIT');
 for(const x of [{...request(),email:'PRIVATE'},{...request(),audio:'PRIVATE'},{...request(),reason:'unknown'},{...request(),excerpt:'x'.repeat(2001)}])expect(()=>captureAiReport(x)).toThrow('AI_REPORT_INVALID');
});
test('uncertain delivery retries exactly the same immutable report and concurrent taps share one request',async()=>{
 const draft=new AiReportDraft(()=>request().requestId),send=jest.fn().mockRejectedValueOnce(Error('PRIVATE_ERROR')).mockImplementation(async body=>store.receive(owner,body));const reporter={submitAiReport:send};
 await expect(draft.send(reporter,{reason:'harmful',kind:'answer',excerpt:''})).rejects.toThrow();const a=draft.send(reporter,{reason:'other',kind:'feedback',excerpt:'MUST_NOT_CHANGE'}),b=draft.send(reporter,{reason:'privacy',kind:'answer',excerpt:'NO'});expect(a).toBe(b);const r=await a;expect(send).toHaveBeenCalledTimes(2);expect(send.mock.calls[1][0]).toEqual(send.mock.calls[0][0]);expect(store.readForReview(r.receiptId)?.report.excerpt).toBe('');await draft.send(reporter,{reason:'other',kind:'feedback',excerpt:''});expect(send).toHaveBeenCalledTimes(2);
});
test('a malformed or uncorrelated receipt is never accepted as successful delivery',async()=>{
 const draft=new AiReportDraft(()=>request().requestId);await expect(draft.send({submitAiReport:async()=>({...store.receive(owner,request()),requestId:'airq_'+ 'f'.repeat(32)})},{reason:'harmful',kind:'answer',excerpt:''})).rejects.toThrow('AI_REPORT_UNCONFIRMED');
});
test('HTTP report requires install and current account authentication, ignores AI/research consent and no store fails closed',async()=>{
 const beta=new BetaStore(join(root,'gateway.sqlite'),()=>new Date(now)),accounts=new SqliteAccountStore(join(root,'accounts.sqlite'),root,()=>now);let server:Server|undefined;
 const service=new AccountSessionService(accounts,{verify:async token=>({issuer:'https://securetoken.google.com/verory',subject:token,provider:'firebase',expiresAtMs:now+3600000,authenticatedAtMs:now-1000})},header=>beta.accountInstallProof(header),()=>now);
 try{const installId='jmi_'+randomBytes(32).toString('base64url'),ch=beta.createPlayChallenge(installId);const credential=beta.completePlayBootstrap({challengeId:ch.challenge_id,installId,nonce:ch.nonce,packageName:PLAY_PACKAGE_NAME,certificateSha256:PLAY_APP_SIGNING_SHA256,versionCode:24}).credential;const authorization='Bearer '+credential,requestId='areq_'+randomUUID();const issued=await service.exchange(authorization,requestId,'synthetic-A',service.challenge(authorization,requestId).revision);
 const safety=mockSafetyConfig(beta.path);safety.requestsPerMinute=100;server=createGatewayServer({upstreamMode:'mock',store:beta,safety,accountSessions:service,accountReports:store,onLog:()=>{}});const base=await listenLocalHttp(server),headers={Authorization:authorization,'X-Verory-Account-Session':issued.sessionToken,'X-Verory-Firebase-Token':'synthetic-A','Content-Type':'application/json'};
 expect((await fetch(base+AI_REPORT_PATH,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(request())})).status).toBe(401);
 const response=await fetch(base+AI_REPORT_PATH,{method:'POST',headers,body:JSON.stringify(request())});expect(response.status).toBe(202);expect((await response.json()).status).toBe('received');
 expect((await fetch(base+AI_REPORT_PATH,{method:'POST',headers,body:JSON.stringify({...request(),account_id:other})})).status).toBe(400);
 expect((await fetch(base+AI_REPORT_PATH,{method:'POST',headers:{...headers,'X-Verory-Firebase-Token':'synthetic-B'},body:JSON.stringify(request(2))})).status).toBe(401);
 await new Promise<void>(done=>{server!.closeAllConnections();server!.close(()=>done());});server=undefined;
 server=createGatewayServer({upstreamMode:'mock',store:beta,safety,accountSessions:service,onLog:()=>{}});const without=await listenLocalHttp(server);expect((await fetch(without+AI_REPORT_PATH,{method:'POST',headers,body:JSON.stringify(request())})).status).toBe(503);
 }finally{if(server){server.closeAllConnections();await new Promise<void>(done=>server!.close(()=>done()));}accounts.close();beta.close();}
});
