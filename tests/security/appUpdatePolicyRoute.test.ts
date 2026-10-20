import {mkdtempSync,rmSync} from 'fs';
import {tmpdir} from 'os';import {join} from 'path';
import {BetaStore} from '../../src/server/betaStore';
import {mockSafetyConfig} from '../../src/server/betaConfig';
import {createAccountVerificationServer} from '../../src/server/accounts/accountVerificationServer';
import {listenLocalHttp} from '../helpers/localHttp';
test('public release policy reveals only metadata, retains readiness and method/auth fences',async()=>{
 const root=mkdtempSync(join(tmpdir(),'opic-updates-')),store=new BetaStore(join(root,'gateway.sqlite')),decode=jest.fn();
 const server=createAccountVerificationServer({phase:'bootstrap',store,safety:mockSafetyConfig(store.path),playIntegrityVerifier:{decode},isReady:()=>true,onLog:()=>{},appUpdatePolicy:{version:1,importantVersionCode:68,notifyAll:false}});
 try{const base=await listenLocalHttp(server),response=await fetch(base+'/api/v1/app/update-policy');expect(response.status).toBe(200);expect(await response.json()).toEqual({version:1,importantVersionCode:68,notifyAll:false});expect(response.headers.get('cache-control')).toBe('no-store');
  for(const [url,method,status] of [['/api/v1/app/update-policy','POST',405],['/api/v1/app/update-policy?account=any','GET',404],['/api/v1/account/session','POST',404],['/api/v1/transcribe','POST',404]] as const){const r=await fetch(base+url,{method});expect(r.status).toBe(status);await r.text();}expect(decode).not.toHaveBeenCalled();
 }finally{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));store.close();rmSync(root,{recursive:true,force:true});}
});
