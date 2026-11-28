import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import vm from 'vm';
import http from 'http';
const {buildLegacyMaintenancePackage,verifyLegacyMaintenancePackage,ROLES}=require('../../scripts/recovery/legacyMaintenancePackage.cjs');
const revision='c63bee9c939fc23dddfec6bc6c09def443073023';
const source=fs.readFileSync('scripts/recovery/legacyMaintenanceBootstrap.ts','utf8');
const overrides={legacyMaintenanceBootstrap:{source,sha256:crypto.createHash('sha256').update(source).digest('hex')}};
const packages=Object.fromEntries(['account','gateway'].map(role=>[role,buildLegacyMaintenancePackage({repoRoot:process.cwd(),role,recoveryRevision:revision,helperOverrides:overrides})]));
const bases='app/src/server/';
function graph(role:string, replacements:Record<string,unknown>={}) {
  const cache=new Map<string,{exports:any}>(),loaded:string[]=[];
  const context=vm.createContext({Buffer,URL,AbortController,setTimeout,clearTimeout,
    setInterval:()=>({unref(){}}),clearInterval(){},console:{log(){},error(){}},process:{get env(){throw Error('SYNTHETIC_EAGER_ENV_READ');}}});
  const load=(file:string):any=>{
    if(Object.prototype.hasOwnProperty.call(replacements,file))return replacements[file];
    if(cache.has(file))return cache.get(file)!.exports;
    const text=packages[role].payload[file];if(typeof text!=='string')throw Error('SYNTHETIC_MISSING_PAYLOAD');
    loaded.push(file);const module={exports:{}};cache.set(file,module);
    const require=(name:string)=>{
      if(name.startsWith('.'))return load(path.posix.normalize(path.posix.join(path.posix.dirname(file),name))+'.js');
      if(Object.prototype.hasOwnProperty.call(replacements,name))return replacements[name];
      if(!['http','async_hooks','crypto','path'].includes(name))throw Error('SYNTHETIC_EXTERNAL_REQUIRE_'+name);
      return jest.requireActual(name);
    };
    vm.runInContext('(function(require,module,exports){'+text+'\n})',context)(require,module,module.exports);return module.exports;
  };
  return {load,loaded,replacements};
}
function deferred(){let resolve!:()=>void;const promise=new Promise<void>(yes=>{resolve=yes;});return{promise,resolve};}
const tick=async()=>{for(let i=0;i<10;i++)await Promise.resolve();};
const apps:any[]=[];afterEach(async()=>{for(const app of apps.splice(0))await app.close().catch(()=>{});});
async function start(role:string,g:ReturnType<typeof graph>,env:Record<string,string>={}){
  const bootstrap=g.load(bases+'legacyMaintenanceBootstrap.js'),loader=g.load(bases+'recoveryLoader.js');
  const binding={serviceId:ROLES[role].service,instanceId:'synthetic-instance',sourceSha:ROLES[role].source};
  const owner={},bootId='synthetic-boot',readEnvironment=jest.fn(()=>env);
  const hold={bootId,assertCurrent(){},snapshot:()=>({binding,bootId,state:'HOLD',productionApproval:false}),async persistHold(){}};
  const loadRuntime=loader.createLegacyRuntimeLoader({binding,readEnvironment});
  const app=bootstrap.createLegacyMaintenanceBootstrap({binding,owner,hold,readIdentity:async()=>binding,loadRuntime});apps.push(app);
  const address=await app.listen({host:'127.0.0.1',port:0});
  return{app,approval:{...binding,owner,bootId},readEnvironment,port:address.port};
}
function get(port:number,route='/work'){return new Promise<{status:number;body:string}>((resolve,reject)=>{
  const req=http.get({hostname:'127.0.0.1',port,path:route},res=>{let body='';res.setEncoding('utf8');res.on('data',x=>{body+=x;});res.on('end',()=>resolve({status:res.statusCode!,body}));});req.on('error',reject);
});}

test.each(['account','gateway'])('%s exact source package hashes and closure are bound without entrypoint scripts',role=>{
  const pkg=packages[role];expect(verifyLegacyMaintenancePackage(pkg,pkg.artifactId).productionApproval).toBe(false);
  expect(pkg.manifest.productSourceSha).toBe(ROLES[role].source);
  expect(pkg.manifest.externalImports).not.toContain('child_process');
  expect(pkg.manifest.runtimeLockEntries).toBeGreaterThan(0);
  expect(pkg.payload[bases+'runGateway.js']).toBeUndefined();expect(pkg.payload[bases+'runAccountVerification.js']).toBeUndefined();
  expect(JSON.parse(pkg.payload['package.json']).scripts).toBeUndefined();
  expect(Object.keys(pkg.payload).filter(p=>p.endsWith('/legacyMaintenanceGate.js'))).toHaveLength(1);
  expect(pkg.manifest.nativeDependenciesVerified).toBe(false);
});

test('Account exact four startup and four stop hooks use explicit lifecycle events',()=>{
  const code=packages.account.payload[bases+'accounts/accountVerificationServer.js'];
  expect(code.match(/once\('legacy:activated'/g)).toHaveLength(4);expect(code.match(/once\('legacy:stopped'/g)).toHaveLength(4);
  expect(code).not.toContain("once('listening'");
});

test.each(['payload','extra','manifest'])('%s tampering is rejected by independently supplied artifactId',kind=>{
  const original=packages.account,pkg=JSON.parse(JSON.stringify(original));
  if(kind==='payload')pkg.payload[bases+'legacyMaintenanceGate.js']+='\n';
  if(kind==='extra')pkg.payload['.env']='SYNTHETIC_ONLY';
  if(kind==='manifest')pkg.manifest.role='gateway';
  expect(()=>verifyLegacyMaintenancePackage(pkg,original.artifactId)).toThrow('LEGACY_PACKAGE_');
});

test('helper overlay requires exact scope and matching hash',()=>{
  expect(()=>buildLegacyMaintenancePackage({repoRoot:process.cwd(),role:'account',recoveryRevision:revision,helperOverrides:{other:{}}})).toThrow('HELPER_SET');
  expect(()=>buildLegacyMaintenancePackage({repoRoot:process.cwd(),role:'account',recoveryRevision:revision,helperOverrides:{legacyMaintenanceBootstrap:{source:'bad',sha256:'0'.repeat(64)}}})).toThrow('HELPER_OVERRIDE_HASH');
});

test('helper override getter is rejected without evaluating its contents',()=>{
  let read=false;const helperOverrides={get legacyMaintenanceBootstrap(){read=true;return overrides.legacyMaintenanceBootstrap;}};
  expect(()=>buildLegacyMaintenancePackage({repoRoot:process.cwd(),role:'account',recoveryRevision:revision,helperOverrides})).toThrow('HELPER_SET');expect(read).toBe(false);
});

test.each(['account','gateway'])('%s importing loader and serving HOLD never imports legacy factory or reads environment',async role=>{
  const g=graph(role),s=await start(role,g);
  expect(s.readEnvironment).not.toHaveBeenCalled();expect(g.loaded.every(p=>/legacyMaintenance(Gate|Bootstrap)|recoveryLoader/.test(p))).toBe(true);
  expect((await get(s.port)).status).toBe(503);expect(JSON.parse((await get(s.port,'/health')).body).status).toBe('HOLD');
});

test('Account actual transformed lifecycle callbacks start once under the same active gate and stop before stores',async()=>{
  const calls:string[]=[],g=graph('account');let server!:http.Server;
  const noOpClass=class{constructor(..._args:unknown[]){} async retryAcknowledgements(){calls.push('ack');}};
  g.replacements[bases+'accounts/accountSessionService.js']={AccountSessionService:noOpClass};
  g.replacements[bases+'billing/billingLifecycle.js']={BillingLifecycleProcessor:noOpClass,createBillingNotificationHandler:()=>()=>{}};
  g.replacements[bases+'accounts/accountGatewayComposition.js']={createAccountGatewayComposition:()=>({}),CANDIDATE_ACCOUNT_POLICY_ID:'synthetic'};
  g.replacements[bases+'gatewayServer.js']={createGatewayServer:()=>{server=http.createServer((_req,res)=>res.end('synthetic'));return server;}};
  const deps={phase:'ai-approved',acknowledgementRetries:true,store:{},safety:{},playIntegrityVerifier:{},isReady:()=>true,
    authority:{identities:['a'.repeat(64)],installs:['b'.repeat(64)],verifier:{},accounts:{purge:()=>calls.push('accounts')},deletions:{purgeCompleted:()=>calls.push('deletions')},
      reports:{startExpiryCleanup:()=>{calls.push('reports');return()=>calls.push('stopReports');}},publisher:{},subscriptions:{},allowances:{},participation:{},notification:{}},
    ai:{upstream:{upstreamMode:'mock'},results:{startExpiryCleanup:()=>{calls.push('results');return()=>calls.push('stopResults');}}}};
  g.replacements[bases+'accounts/accountVerificationRuntime.js']={openAccountVerificationRuntime:()=>{
    const factory=g.load(bases+'accounts/accountVerificationServer.js');
    return{server:factory.createAccountVerificationServer(deps),close:()=>calls.push('storeClose')};
  }};
  // Other imported modules are public definitions; native adapters remain stubs.
  g.replacements['better-sqlite3']=class{};g.replacements['google-auth-library']={GoogleAuth:class{},OAuth2Client:class{}};
  g.replacements['fs']={};
  const s=await start('account',g);expect(calls).toEqual([]);await s.app.activate(s.approval);await tick();
  expect(calls.filter(x=>['reports','ack','results','accounts','deletions'].includes(x)).sort()).toEqual(['accounts','ack','deletions','reports','results'].sort());
  expect(server.listening).toBe(false);expect(server.address()).toBeNull();
  const receipt=await s.app.drain(s.approval,{timeoutMs:1000});await s.app.activate(s.approval,receipt);
  expect(calls.filter(x=>x==='reports')).toHaveLength(1);await s.app.close();
  expect(calls.slice(-3)).toEqual(['stopReports','stopResults','storeClose']);
});

test('Gateway exact candidate factory creates no backend listener and keeps purge/start/stop lifecycle',async()=>{
  const calls:string[]=[],g=graph('gateway');let server!:http.Server;
  g.replacements['fs']={mkdirSync:()=>calls.push('mkdir')};
  g.replacements[bases+'betaConfig.js']={safetyConfigFromEnv:()=>({storePath:'synthetic'})};
  g.replacements[bases+'betaStore.js']={BetaStore:class{participation={purge:()=>calls.push('participation')};quality={purge:()=>calls.push('quality')};close(){calls.push('close');}}};
  g.replacements[bases+'playIntegrity.js']={playIntegrityVerifierFromEnv:()=>undefined};
  g.replacements[bases+'gatewayServer.js']={createGatewayServer:()=>{server=http.createServer((_req,res)=>res.end('synthetic'));return server;}};
  const s=await start('gateway',g,{PORT:'12345',OPENAI_UPSTREAM_MODE:'mock'});
  expect(calls).toEqual([]);await s.app.activate(s.approval);await tick();expect(calls).toEqual(['mkdir','participation','quality']);
  expect(server.listening).toBe(false);const receipt=await s.app.drain(s.approval,{timeoutMs:1000});await s.app.activate(s.approval,receipt);
  expect(calls).toEqual(['mkdir','participation','quality']);await s.app.close();expect(calls.at(-1)).toBe('close');
});

test('loader refuses a different gate module before reading env or importing legacy modules',async()=>{
  const first=graph('account'),second=graph('account'),loader=first.load(bases+'recoveryLoader.js');
  const other=second.load(bases+'legacyMaintenanceGate.js'),binding={serviceId:ROLES.account.service,instanceId:'synthetic-instance',sourceSha:ROLES.account.source},owner={};
  const gate=new other.LegacyMaintenanceGate({binding,owner,assertMayActivate:async()=>true,persistHold:async()=>{}}),readEnvironment=jest.fn(()=>({}));
  const load=loader.createLegacyRuntimeLoader({binding,readEnvironment});
  await expect(load({binding,bootId:'synthetic',gate})).rejects.toThrow('GATE_BINDING');expect(readEnvironment).not.toHaveBeenCalled();
});

test.each(['timeout','failure'])('front stays HOLD and lifecycle %s with pending descendants preserves stores',async mode=>{
  const g=graph('gateway'),bootstrap=g.load(bases+'legacyMaintenanceBootstrap.js'),body=deferred(),calls:string[]=[];
  const binding={serviceId:'synthetic',instanceId:'synthetic',sourceSha:'a'.repeat(40)},owner={},bootId='synthetic';
  const app=bootstrap.createLegacyMaintenanceBootstrap({binding,owner,lifecycleTimeoutMs:20,hold:{bootId,assertCurrent(){},snapshot:()=>({binding,bootId,state:'HOLD',productionApproval:false}),async persistHold(){}},
    readIdentity:async()=>binding,loadRuntime:async({gate}:any)=>bootstrap.adaptUnlistenedLegacyServer(http.createServer((_req,res)=>res.end('bad')),()=>{calls.push('close');},()=>{
      const work=gate.trackAwait(()=>body.promise);if(mode==='failure'){void work.catch(()=>{});throw Error('SYNTHETIC_START_FAILURE');}return work;
    })});apps.push(app);
  const addr=await app.listen({host:'127.0.0.1',port:0}),activation=app.activate({...binding,owner,bootId});
  const rejection=expect(activation).rejects.toThrow('RUNTIME_WORK_PENDING');
  await tick();expect((await get(addr.port)).status).toBe(503);await rejection;expect(calls).toEqual([]);
  body.resolve();await tick();await app.close();expect(calls).toEqual(['close']);
});

test('front preserves legacy Expect handling: HOLD/denied send no100 and allowed sends exactly one',async()=>{
  const g=graph('gateway'),bootstrap=g.load(bases+'legacyMaintenanceBootstrap.js');
  const binding={serviceId:'synthetic',instanceId:'synthetic',sourceSha:'a'.repeat(40)},owner={},bootId='synthetic';
  const app=bootstrap.createLegacyMaintenanceBootstrap({binding,owner,hold:{bootId,assertCurrent(){},snapshot:()=>({binding,bootId,state:'HOLD',productionApproval:false}),async persistHold(){}},readIdentity:async()=>binding,
    loadRuntime:async({gate}:any)=>{
      const handler=(req:http.IncomingMessage,res:http.ServerResponse)=>gate.dispatch(req,res,async()=>{
        if(req.headers.authorization!=='synthetic-allowed'){res.writeHead(403,{Connection:'close'});res.end();return;}
        res.writeContinue();await new Promise<void>(resolve=>{req.on('data',()=>{});req.on('end',resolve);});res.end('ok');
      });
      const backend=http.createServer(handler);backend.on('checkContinue',handler);return bootstrap.adaptUnlistenedLegacyServer(backend,()=>{});
    }});apps.push(app);
  const addr=await app.listen({host:'127.0.0.1',port:0});
  const expectRequest=(authorized:boolean)=>new Promise<{status:number;continues:number}>((resolve,reject)=>{
    let continues=0;const req=http.request({hostname:'127.0.0.1',port:addr.port,path:'/work',method:'POST',headers:{Expect:'100-continue','Content-Length':'4',Authorization:authorized?'synthetic-allowed':'synthetic-denied'}},res=>{
      res.resume();res.on('end',()=>{resolve({status:res.statusCode!,continues});req.destroy();});
    });
    req.on('continue',()=>{if(++continues===1)req.end('test');});req.on('error',reject);req.flushHeaders();
  });
  expect(await expectRequest(true)).toEqual({status:503,continues:0});
  await app.activate({...binding,owner,bootId});
  expect(await expectRequest(false)).toEqual({status:403,continues:0});
  expect(await expectRequest(true)).toEqual({status:200,continues:1});
});

test('cold front retains the legacy8192-byte header ceiling',async()=>{
  const s=await start('gateway',graph('gateway'));
  const status=await new Promise<number>((resolve,reject)=>{const req=http.get({hostname:'127.0.0.1',port:s.port,path:'/health',headers:{'x-synthetic':'a'.repeat(9000)}},res=>{res.resume();res.on('end',()=>resolve(res.statusCode!));});req.on('error',reject);});
  expect(status).toBe(431);expect(s.readEnvironment).not.toHaveBeenCalled();
});
