import {createServer,Server} from 'http';
import {createAccountRouteHandler} from '../../src/server/accounts/accountRoutes';
import {ADMIN_MONITOR_ACCESS,ADMIN_MONITOR_STATUS} from '../../src/config/adminMonitor';
import {listenLocalHttp} from '../helpers/localHttp';
let server:Server,base:string,authenticate:jest.Mock,read:jest.Mock,isAdmin:jest.Mock,authority:any;
const headers={Authorization:'Bearer synthetic-install','X-Verory-Account-Session':'synthetic-session','X-Verory-Firebase-Token':'synthetic-firebase'};
beforeEach(async()=>{
 authority={principal:{account:{identity:{subject:'synthetic-admin'}}},assertCurrent:jest.fn(),revalidate:jest.fn(async()=>true),dispose:jest.fn()};authenticate=jest.fn(async()=>authority);read=jest.fn(async()=>({version:1,costs:{total:1.23}}));isAdmin=jest.fn(()=>true);
 const handler=createAccountRouteHandler({authenticate} as any,undefined,undefined,undefined,{read,isAdmin} as any);server=createServer((req,res)=>void handler(req,res));base=await listenLocalHttp(server);
});
afterEach(async()=>{server.closeAllConnections();await new Promise<void>(r=>server.close(()=>r()));});
test('normal authenticated account has no menu capability and cannot fetch costs directly',async()=>{
 isAdmin.mockReturnValue(false);let response=await fetch(base+ADMIN_MONITOR_ACCESS,{headers});expect(await response.json()).toEqual({admin:false});response=await fetch(base+ADMIN_MONITOR_STATUS,{headers});expect(response.status).toBe(403);expect(read).not.toHaveBeenCalled();expect(authority.dispose).toHaveBeenCalledTimes(2);
});
test('admin read authenticates account AND installation, revalidates after asynchronous data read and never permits caching',async()=>{
 const response=await fetch(base+ADMIN_MONITOR_STATUS,{headers});expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toBe('no-store');expect(await response.json()).toMatchObject({costs:{total:1.23}});expect(authenticate.mock.calls[0].slice(0,3)).toEqual(['Bearer synthetic-install','synthetic-session','synthetic-firebase']);expect(authority.revalidate).toHaveBeenCalledTimes(1);expect(authority.assertCurrent).toHaveBeenCalledTimes(2);expect(authority.dispose).toHaveBeenCalledTimes(1);
});
test('missing/forged credentials and incorrect methods cannot cause a supplier cost fetch',async()=>{
 let response=await fetch(base+ADMIN_MONITOR_STATUS);expect(response.status).toBe(401);response=await fetch(base+ADMIN_MONITOR_STATUS,{headers,method:'POST'});expect(response.status).toBe(400);expect(authenticate).not.toHaveBeenCalled();expect(read).not.toHaveBeenCalled();
 authenticate.mockRejectedValue(Error('synthetic secret failure'));response=await fetch(base+ADMIN_MONITOR_STATUS,{headers});expect(response.status).toBe(401);expect(await response.text()).not.toContain('secret');expect(read).not.toHaveBeenCalled();
});
test('logout or revocation during supplier read suppresses the complete financial response',async()=>{
 let finish!:(v:any)=>void;read.mockImplementation(()=>new Promise(r=>finish=r));const pending=fetch(base+ADMIN_MONITOR_STATUS,{headers});while(!finish)await new Promise(r=>setImmediate(r));authority.revalidate.mockResolvedValue(false);finish({costs:{total:999.99}});const response=await pending;expect(response.status).toBe(401);expect(await response.text()).not.toContain('999.99');expect(authority.dispose).toHaveBeenCalledTimes(1);
});
