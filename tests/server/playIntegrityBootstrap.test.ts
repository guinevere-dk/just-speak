import { mkdtempSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { Server } from 'http';
import { BetaStore } from '../../src/server/betaStore';
import { createGatewayServer } from '../../src/server/gatewayServer';
import { mockSafetyConfig } from '../../src/server/betaConfig';
import { PLAY_APP_SIGNING_SHA256, PLAY_PACKAGE_NAME, PlayIntegrityDecodeError, PlayIntegrityVerdict } from '../../src/server/playIntegrity';
import { listenLocalHttp } from '../helpers/localHttp';
import { betaGenerationInput } from '../helpers/closedBeta';

const installId='jmi_'+'i'.repeat(43),integrityToken='synthetic.'+'t'.repeat(120);
let directory:string,store:BetaStore,server:Server,url:string,now:Date,verdict:(nonce:string)=>PlayIntegrityVerdict,decodeError:Error|undefined,logs:string[];
const validVerdict=(nonce:string):PlayIntegrityVerdict=>({
  requestDetails:{requestPackageName:PLAY_PACKAGE_NAME,nonce,timestampMillis:String(now.getTime())},
  appIntegrity:{appRecognitionVerdict:'PLAY_RECOGNIZED',packageName:PLAY_PACKAGE_NAME,
    certificateSha256Digest:[Buffer.from(PLAY_APP_SIGNING_SHA256,'hex').toString('base64url')],versionCode:'15'},
  accountDetails:{appLicensingVerdict:'LICENSED'},deviceIntegrity:{deviceRecognitionVerdict:['MEETS_DEVICE_INTEGRITY']},
});
beforeEach(async()=>{
  directory=mkdtempSync(join(tmpdir(),'play-bootstrap-'));now=new Date();store=new BetaStore(join(directory,'ops.sqlite'),()=>now);verdict=validVerdict;decodeError=undefined;logs=[];
  server=createGatewayServer({upstreamMode:'mock',store,safety:{...mockSafetyConfig(store.path),perTokenDailyLlm:1,requestsPerMinute:100},
    playIntegrityVerifier:{decode:async token=>{expect(token).toBe(integrityToken);if(decodeError)throw decodeError;return verdict(currentNonce);}},onLog:entry=>logs.push(entry)});
  url=await listenLocalHttp(server);
});
afterEach(async()=>{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));store.close();rmSync(directory,{recursive:true,force:true});});
let currentNonce='';
async function bootstrap(id=installId){
  const challengeResponse=await fetch(url+'/api/v1/play-bootstrap/challenge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({install_id:id})});
  const challenge=await challengeResponse.json();currentNonce=challenge.nonce;
  const response=await fetch(url+'/api/v1/play-bootstrap/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    challenge_id:challenge.challenge_id,install_id:id,nonce:challenge.nonce,integrity_token:integrityToken})});
  return{response,body:await response.json()};
}

test('valid Play-recognized licensed v15 bootstrap automatically issues an install credential',async()=>{
  const result=await bootstrap();expect(result.response.status).toBe(200);
  expect(result.body).toMatchObject({credential:expect.stringMatching(/^jmb_/),session_id:expect.stringMatching(/^install_/)});
  expect(store.authenticate('Bearer '+result.body.credential)).toBeDefined();
  const diagnostics=logs.map(line=>JSON.parse(line)).filter(entry=>entry.event==='play_integrity_bootstrap');
  expect(diagnostics.map(entry=>entry.stage)).toEqual(['challenge_issued','token_received','challenge_validated','google_decode_succeeded','verdict_validated','credential_issued']);
  expect(diagnostics.find(entry=>entry.stage==='verdict_validated')).toMatchObject({packageName:PLAY_PACKAGE_NAME,versionCode:'15',
    appRecognitionVerdict:'PLAY_RECOGNIZED',appLicensingVerdict:'LICENSED',deviceRecognitionVerdict:['MEETS_DEVICE_INTEGRITY'],
    nonceMatch:true,noncePresence:'PRESENT',nonceRelation:'EXACT',requestHashPresent:false,timestampFresh:true,internalFailureCode:null});
  expect(logs.join('\n')).not.toContain(integrityToken);expect(logs.join('\n')).not.toContain(result.body.credential);
});

test('Google decode failures log only sanitized HTTP and internal codes',async()=>{
  decodeError=new PlayIntegrityDecodeError('PLAY_TOKEN_DECODE_FAILED',403,'PERMISSION_DENIED');
  const result=await bootstrap();expect(result.response.status).toBe(403);
  const entry=logs.map(line=>JSON.parse(line)).find(value=>value.stage==='google_decode_failed');
  expect(entry).toMatchObject({googleHttpStatus:403,googleErrorCode:'PERMISSION_DENIED',internalFailureCode:'PLAY_TOKEN_DECODE_FAILED'});
  expect(logs.join('\n')).not.toContain(integrityToken);
});

test('nonce diagnostics distinguish a missing classic nonce from a standard request hash without logging either value',async()=>{
  verdict=n=>{const value=validVerdict(n);value.requestDetails={requestPackageName:PLAY_PACKAGE_NAME,
    requestHash:'synthetic-request-hash',timestampMillis:String(now.getTime())};return value;};
  const result=await bootstrap();expect(result.response.status).toBe(403);
  const entry=logs.map(line=>JSON.parse(line)).find(value=>value.stage==='verdict_validated');
  expect(entry).toMatchObject({nonceMatch:false,noncePresence:'MISSING',nonceRelation:'MISSING',requestHashPresent:true,
    internalFailureCode:'NONCE_MISMATCH'});
  expect(logs.join('\n')).not.toContain('synthetic-request-hash');
});

test('canonical-equivalent Base64URL nonce is accepted without weakening nonce binding',async()=>{
  verdict=n=>validVerdict(n+'=');
  const result=await bootstrap();expect(result.response.status).toBe(200);
  const entry=logs.map(line=>JSON.parse(line)).find(value=>value.stage==='verdict_validated');
  expect(entry).toMatchObject({nonceMatch:true,noncePresence:'PRESENT',nonceRelation:'EQUIVALENT_BASE64URL',
    requestHashPresent:false,internalFailureCode:null});
});

test('different nonce bytes remain denied',async()=>{
  verdict=n=>validVerdict((n[0]==='A'?'B':'A')+n.slice(1));
  const result=await bootstrap();expect(result.response.status).toBe(403);
  const entry=logs.map(line=>JSON.parse(line)).find(value=>value.stage==='verdict_validated');
  expect(entry).toMatchObject({nonceMatch:false,nonceRelation:'DIFFERENT',internalFailureCode:'NONCE_MISMATCH'});
});

test.each([
  ['unlicensed','UNLICENSED',(n:string)=>({...validVerdict(n),accountDetails:{appLicensingVerdict:'UNLICENSED'}})],
  ['wrong package','PACKAGE_MISMATCH',(n:string)=>({...validVerdict(n),appIntegrity:{...validVerdict(n).appIntegrity,packageName:'com.attacker.app'}})],
  ['wrong signer','SIGNING_IDENTITY_MISMATCH',(n:string)=>({...validVerdict(n),appIntegrity:{...validVerdict(n).appIntegrity,certificateSha256Digest:['wrong']}})],
  ['obsolete v14','VERSION_TOO_OLD',(n:string)=>({...validVerdict(n),appIntegrity:{...validVerdict(n).appIntegrity,versionCode:'14'}})],
  ['untrusted device','DEVICE_INTEGRITY_FAILED',(n:string)=>({...validVerdict(n),deviceIntegrity:{deviceRecognitionVerdict:[]}})],
])('invalid Play attestation is denied: %s',async(_label,expectedCode,make)=>{
  verdict=make;const result=await bootstrap();expect(result.response.status).toBe(403);expect(result.body.error_code).toBe('PLAY_VERIFICATION_FAILED');
  expect(logs.map(line=>JSON.parse(line)).find(entry=>entry.stage==='verdict_validated')?.internalFailureCode).toBe(expectedCode);
});

test('install/challenge mismatch is rejected before decode with sanitized binding evidence',async()=>{
  const challengeResponse=await fetch(url+'/api/v1/play-bootstrap/challenge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({install_id:installId})});
  const challenge=await challengeResponse.json(),otherInstall='jmi_'+'z'.repeat(43);currentNonce=challenge.nonce;
  const response=await fetch(url+'/api/v1/play-bootstrap/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
    challenge_id:challenge.challenge_id,install_id:otherInstall,nonce:challenge.nonce,integrity_token:integrityToken})});
  expect(response.status).toBe(403);
  expect(logs.map(line=>JSON.parse(line)).find(entry=>entry.stage==='challenge_validated')).toMatchObject({
    nonceMatch:true,bindingMatch:false,internalFailureCode:'INSTALL_BINDING_MISMATCH'});
  expect(logs.some(line=>line.includes('google_decode_'))).toBe(false);
});

test('revoked install remains denied on attested rebootstrap instead of minting a replacement',async()=>{
  const first=await bootstrap(),token=store.authenticate('Bearer '+first.body.credential);store.revoke(token.id);
  const second=await bootstrap();expect(second.response.status).toBe(403);expect(second.body.error_code).toBe('AUTH_REVOKED');
});

test('install credential still requires server consent and enforces quota; fabricated/manual strings cannot bypass authorization',async()=>{
  const result=await bootstrap(),auth={Authorization:'Bearer '+result.body.credential,'Content-Type':'application/json'};
  const before=await fetch(url+'/api/v1/generate-answer',{method:'POST',headers:auth,body:JSON.stringify(betaGenerationInput())});
  expect((await before.json()).error_code).toBe('BETA_CONSENT_REQUIRED');
  expect((await fetch(url+'/api/v1/beta/consent',{method:'POST',headers:auth,body:JSON.stringify({accepted:true,terms_version:'1'})})).status).toBe(200);
  expect((await fetch(url+'/api/v1/generate-answer',{method:'POST',headers:auth,body:JSON.stringify(betaGenerationInput())})).status).toBe(200);
  const quota=await fetch(url+'/api/v1/generate-answer',{method:'POST',headers:auth,body:JSON.stringify(betaGenerationInput())});
  expect((await quota.json()).error_code).toBe('DAILY_QUOTA_EXCEEDED');
  const fake=await fetch(url+'/api/v1/access',{headers:{Authorization:'Bearer jmb_'+'x'.repeat(43)}});
  expect(fake.status).toBe(401);
});
