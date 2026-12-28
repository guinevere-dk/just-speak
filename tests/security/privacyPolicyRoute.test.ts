import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';import {join} from 'path';
import {BetaStore} from '../../src/server/betaStore';
import {mockSafetyConfig} from '../../src/server/betaConfig';
import {createAccountVerificationServer} from '../../src/server/accounts/accountVerificationServer';
import {listenLocalHttp} from '../helpers/localHttp';
import {privacyPolicySections} from '../../src/config/privacyPolicy';
test('public policy is readable while account service is unready, with static hardened HTML and no authentication bypass',async()=>{
 const root=mkdtempSync(join(tmpdir(),'opic-policy-')),store=new BetaStore(join(root,'gateway.sqlite')),decode=jest.fn();
 const server=createAccountVerificationServer({phase:'bootstrap',store,safety:mockSafetyConfig(store.path),playIntegrityVerifier:{decode},isReady:()=>false,onLog:()=>{}});
 try{
  const base=await listenLocalHttp(server),res=await fetch(base+'/privacy-policy');expect(res.status).toBe(200);expect(res.headers.get('content-type')).toContain('text/html');expect(res.headers.get('set-cookie')).toBeNull();expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");expect(res.headers.get('x-content-type-options')).toBe('nosniff');
  const body=await res.text();expect(body).toContain('매일 오픽 개인정보처리방침');expect(body).toContain('싱가포르');expect(body).toContain('1시간');expect(body).toContain('90일');expect(body).toContain('만 16세 이상');expect(body).toContain('무료 월 3회');expect(body).toContain('일회성 5·15·30회권');expect(body).toContain('자동결제는 없습니다');expect(body).toContain('과거 Google Play 구독');expect(body).toContain('App Store');expect(body).toContain('OpenAI');expect(body).toContain('구매·소모·환불 상태');expect(body).toContain('백업은 자동으로 지워지지 않습니다');expect(body).not.toContain('미성년자의 새 구독');expect(body).not.toContain('<script');for(const section of privacyPolicySections())expect(body).toContain(section.title);
  const sup=await fetch(base+'/support');expect(sup.status).toBe(200);expect(sup.headers.get('content-type')).toContain('text/html');expect(sup.headers.get('content-security-policy')).toContain("default-src 'none'");expect(sup.headers.get('x-content-type-options')).toBe('nosniff');
  const supBody=await sup.text();expect(supBody).toContain('매일 오픽');expect(supBody).toContain('support.dksoft@gmail.com');expect(supBody).toContain('구매 복원');expect(supBody).toContain('/privacy-policy');expect(supBody).toContain('/account-deletion');expect(supBody).not.toContain('<script');
  for(const [url,method,status] of [['/privacy-policy','POST',405],['/support','POST',405],['/api/v1/account/session','POST',404],['/api/v1/transcribe','POST',404],['/readiness','GET',503]] as const){const r=await fetch(base+url,{method});expect(r.status).toBe(status);await r.text();}
  expect(decode).not.toHaveBeenCalled();
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));store.close();rmSync(root,{recursive:true,force:true});}
});
