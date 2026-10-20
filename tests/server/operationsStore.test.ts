import {mkdtempSync,rmSync,readdirSync,readFileSync,writeFileSync} from 'fs';
import {tmpdir} from 'os';import {join} from 'path';
import {OperationsStore} from '../../src/server/admin/operationsStore';
import {operationsConfiguration,AdminMonitor} from '../../src/server/admin/adminMonitor';
import {OpenAiCosts} from '../../src/server/admin/openAiCosts';
import {createHash,randomUUID} from 'crypto';
let root:string,store:OperationsStore,now:number;
const event=(extra:any={})=>JSON.stringify({event:'beta_upstream_attempt',upstreamMode:'live',operation:'answer_generation',gatewayRequestId:'gw_'+randomUUID(),startTimestamp:new Date(now-1000).toISOString(),latencyMs:1000,outcome:'success',retryKind:'initial',...extra});
beforeEach(()=>{root=mkdtempSync(join(tmpdir(),'opic-operations-'));now=Date.UTC(2026,9,19,12);store=new OperationsStore(join(root,'operations.sqlite'),root,()=>now);});
afterEach(()=>{store.close();if(!root.startsWith(join(tmpdir(),'opic-operations-')))throw Error('unsafe cleanup');rmSync(root,{recursive:true,force:true});});
test('retains numerical totals across reopen, deduplicates dispatches, distinguishes unknown results, excludes mock and user content',()=>{
 const one=event({email:'do-not-store@example.invalid',transcript:'PRIVATE_SYNTHETIC_CONTENT',token:'SECRET_SYNTHETIC'});store.observe(one);store.observe(one);store.observe(event({outcome:'failure',retryKind:'automatic'}));store.observe(event({outcome:'unknown'}));store.observe(event({upstreamMode:'mock'}));store.observe('not json');
 expect(store.read().days).toEqual([{dateUtc:'2026-10-19',calls:3,success:1,failure:1,unknown:1,retries:1,latencyMs:3000}]);store.close();store=new OperationsStore(join(root,'operations.sqlite'),root,()=>now);expect(store.read().days[0].calls).toBe(3);
 for(const name of readdirSync(root)){const text=readFileSync(join(root,name)).toString();expect(text).not.toContain('PRIVATE_SYNTHETIC_CONTENT');expect(text).not.toContain('SECRET_SYNTHETIC');expect(text).not.toContain('do-not-store');}
});
test('expires only its own old numerical aggregates and dispatch hashes, leaving unrelated files intact',()=>{
 const untouched=join(root,'synthetic-unrelated.txt');writeFileSync(untouched,'preserve');store.observe(event());now+=33*86400000;store.observe(event());expect(store.read().days).toHaveLength(1);expect(readFileSync(untouched,'utf8')).toBe('preserve');
});
test('explicit opt-in and exact verified issuer/UID hash define authority; email cannot grant role',async()=>{
 expect(operationsConfiguration({})).toBeNull();expect(()=>operationsConfiguration({VERORY_OPERATIONS_ENABLED:'yes'})).toThrow();expect(()=>operationsConfiguration({VERORY_OPERATIONS_ENABLED:'1'})).toThrow();
 const issuer='https://securetoken.google.com/verory',subject='synthetic-admin',hash=createHash('sha256').update(JSON.stringify([issuer,subject])).digest('hex');
 const monitor=new AdminMonitor([hash],store,new OpenAiCosts(null,()=>now),()=>now),p={account:{identity:{provider:'firebase',issuer,subject,email:'forged@example.invalid'}}} as any;
 expect(monitor.isAdmin(p)).toBe(true);expect(monitor.isAdmin({account:{identity:{...p.account.identity,subject:'another'}}} as any)).toBe(false);expect(monitor.isAdmin({account:{identity:{...p.account.identity,issuer:'https://untrusted.invalid'}}} as any)).toBe(false);
 const view=await monitor.read();expect(view.costs.total).toBeNull();expect(JSON.stringify(view)).not.toContain(subject);
 expect(()=>operationsConfiguration({VERORY_OPERATIONS_ENABLED:'1',VERORY_OPERATIONS_ADMIN_IDENTITIES_SHA256_JSON:JSON.stringify([hash]),OPENAI_COSTS_ADMIN_KEY:'sk-admin-synthetic-only'})).toThrow();
});
test('rejects an unrelated database and path before mutation',()=>{
 expect(()=>new OperationsStore(join(root,'accounts.sqlite'),root)).toThrow('OPERATIONS_PATH_INVALID');expect(()=>new OperationsStore(join(root,'..','operations.sqlite'),root)).toThrow('OPERATIONS_PATH_INVALID');expect(readdirSync(root).some(n=>n==='accounts.sqlite')).toBe(false);
});
