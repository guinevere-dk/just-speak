import {mkdtempSync, rmSync, copyFileSync, writeFileSync, linkSync, readFileSync} from 'fs';
import {tmpdir} from 'os';
import {join, resolve} from 'path';
import {createServer, Server} from 'http';
import Database from 'better-sqlite3';
import {SqliteAccountAdmission, ADMISSION_PENDING, AdmissionChange} from '../../src/server/accounts/accountAdmission';
import {listenLocalHttp} from '../helpers/localHttp';

jest.setTimeout(30000);
let root:string, store:SqliteAccountAdmission;
const servers:Server[]=[];
function change(limit:number, id:string, resume=false):AdmissionChange {
  const p=store.read();
  return {limit,changeId:id,approvalId:'fixture-budget-reserve-capacity-recovery',expectedRevision:p.revision,generation:p.generation,resume};
}
const patch=(request:AdmissionChange)=>store.patch(request,'fixture-operator');
beforeEach(()=>{
  root=mkdtempSync(join(tmpdir(),'verory-admission-'));
  store=new SqliteAccountAdmission(join(root,'admission.sqlite'),root,c=>c.approvalId==='fixture-budget-reserve-capacity-recovery');
});
afterEach(async()=>{
  for(const server of servers.splice(0)){server.closeAllConnections();await new Promise<void>(done=>server.close(()=>done()));}
  store.close();
  const path=resolve(root);
  if(!path.startsWith(resolve(tmpdir())+require('path').sep)||!path.split(/[\\/]/).at(-1)?.startsWith('verory-admission-'))throw Error('INVALID_TEST_PATH');
  rmSync(path,{recursive:true,force:true});
});
test.each([2,10,100])('two HTTP facades with one durable writer admit at most one of %i requests',async count=>{
  for(let i=0;i<499;i++)store.state('existing-'+i,'verified');
  patch(change(500,'resume',true));
  const bases:string[]=[];
  for(let i=0;i<2;i++){
    const server=createServer((req,res)=>{
      const state=store.state(req.url!.slice(1),'new');
      res.setHeader('content-type','application/json');res.end(JSON.stringify(state));
    });
    servers.push(server);bases.push(await listenLocalHttp(server));
  }
  const replies=await Promise.all(Array.from({length:count},async(_,i)=>(await fetch(bases[i%2]+'/new-'+i)).json()));
  expect(replies.filter(x=>x.state==='SERVICE_APPROVED')).toHaveLength(1);
  expect(store.read().approved).toBe(500);
  expect(store.state('new-0','new').state).toBe(replies[0].state);
  for(const reply of replies)expect(Object.keys(reply).sort()).toEqual(reply.state==='PENDING'?['message','state']:['state']);
});
test('unknown legacy entitlement remains pending while verified rights may exceed capacity',()=>{
  patch(change(0,'zero',true));
  expect(store.state('unclassified','unknown')).toEqual(ADMISSION_PENDING);
  expect(store.state('paid-5','verified')).toEqual({state:'SERVICE_APPROVED'});
  expect(store.state('paid-15','verified')).toEqual({state:'SERVICE_APPROVED'});
  expect(store.state('paid-30','verified')).toEqual({state:'SERVICE_APPROVED'});
  expect(store.state('migrated','verified')).toEqual({state:'SERVICE_APPROVED'});
  store.state('paid-5','verified');
  expect(store.read().approved).toBe(4);
  expect(store.state('new','new')).toEqual(ADMISSION_PENDING);
  expect(()=>patch(change(3,'too-small'))).toThrow();
});
test('boot HOLD preserves members and fences stale writer plus stale approval generation',()=>{
  patch(change(500,'start',true));store.state('active','new');
  const previous=store, stale=change(501,'old-change');
  store=new SqliteAccountAdmission(join(root,'admission.sqlite'),root,()=>true);
  expect(()=>previous.state('other','new')).toThrow();previous.close();
  expect(store.read().held).toBe(1);
  expect(store.state('active','new')).toEqual({state:'SERVICE_APPROVED'});
  expect(store.state('new','new')).toEqual(ADMISSION_PENDING);
  expect(()=>store.assertAllowed('active','new',true)).toThrow();
  expect(()=>patch(stale)).toThrow();
  patch(change(500,'reviewed-recovery',true));
  expect(store.state('new','new')).toEqual({state:'SERVICE_APPROVED'});
});
test('old synthetic snapshot cannot auto-resume approvals or reuse old admin change',()=>{
  const stale=change(500,'old',true);store.close();
  copyFileSync(join(root,'admission.sqlite'),join(root,'snapshot.sqlite'));
  store=new SqliteAccountAdmission(join(root,'admission.sqlite'),root,()=>true);
  patch(change(500,'live-after-snapshot',true));store.state('later','new');store.close();
  store=new SqliteAccountAdmission(join(root,'snapshot.sqlite'),root,()=>false);
  expect(store.read().held).toBe(1);
  expect(store.state('new','new')).toEqual(ADMISSION_PENDING);
  expect(()=>patch(stale)).toThrow();
  expect(()=>patch(change(500,'no-independent-evidence',true))).toThrow();
});
test('audit failure rolls policy back in the same transaction',()=>{
  const observer=new Database(join(root,'admission.sqlite'));
  observer.exec("CREATE TRIGGER reject_audit BEFORE INSERT ON admission_audit BEGIN SELECT RAISE(ABORT,'fixture'); END");
  const before=store.read();expect(()=>patch(change(501,'failure',true))).toThrow();
  expect(store.read()).toEqual(before);
  expect(observer.prepare('SELECT COUNT(*) n FROM admission_audit').get()).toEqual({n:0});observer.close();
});
test('idempotent durable audit, mismatched payload and missing evidence',()=>{
  const request=change(501,'increase',true),result=patch(request);
  expect(patch(request)).toEqual(result);
  expect(()=>patch({...request,limit:502})).toThrow();
  expect(()=>patch({...change(502,'missing'),approvalId:'unreviewed'})).toThrow();
  const observer=new Database(join(root,'admission.sqlite'),{readonly:true});
  expect(observer.prepare('SELECT COUNT(*) n FROM admission_audit').get()).toEqual({n:1});observer.close();
});

test('linked rollback journal is rejected before touching the synthetic protected input',()=>{
  const protectedInput=join(root,'synthetic-evidence.txt');writeFileSync(protectedInput,'preserve fixture');
  linkSync(protectedInput,join(root,'other.sqlite-journal'));
  expect(()=>new SqliteAccountAdmission(join(root,'other.sqlite'),root,()=>true)).toThrow('ADMISSION_PATH_INVALID');
  expect(readFileSync(protectedInput,'utf8')).toBe('preserve fixture');
});

test('missing policy fails closed without changing approved rights',()=>{
  store.state('paid-holder','verified');
  const observer=new Database(join(root,'admission.sqlite'));
  observer.prepare('DELETE FROM admission_policy').run();
  expect(()=>store.state('new-user','new')).toThrow();
  expect(observer.prepare('SELECT COUNT(*) n FROM admission_members').get()).toEqual({n:1});observer.close();
});
