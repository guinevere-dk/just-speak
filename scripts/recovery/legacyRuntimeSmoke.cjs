'use strict';
// Offline synthetic runtime harness, not a deployment launcher or an OS sandbox.
// Account's original Linux and /var/data checks are deliberately not patched.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const Module=require('node:module'),http=require('node:http'),net=require('node:net'),dns=require('node:dns');
const {spawnSync}=require('node:child_process');
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const json=value=>JSON.stringify(value,null,2)+'\n';
const fail=code=>{throw Error('LEGACY_SMOKE_'+code);};
const check=(value,code)=>{if(!value)fail(code);};
const BASE='app/src/server/';
const PINS={account:{source:'6065f6f70f7ed2fc2fa522e65d90dfdcb5315044',service:'srv-db9j7ndg1s2s738ts8mg'},gateway:{source:'2c7e5c970cdf95a587178ed988dee1d6b2ada609',service:'srv-dapr62s9v7es739l8ejg'}};
let lastStage='preflight';
const beneath=(root,file)=>{const relative=path.relative(root,path.resolve(file));return relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative));};
function verifyPackage(pkg,expected,role){
 check(pkg?.artifactId===expected&&/^[a-f0-9]{64}$/.test(expected)&&sha(json(pkg.manifest))===expected,'PACKAGE_MANIFEST');
 check(pkg.manifest.role===role&&pkg.manifest.productSourceSha===PINS[role].source&&pkg.manifest.originalEntrypointsExcluded===true,'PACKAGE_BINDING');
 check(JSON.stringify(Object.keys(pkg.payload).sort())===JSON.stringify([...Object.keys(pkg.manifest.files),'artifact.json'].sort()),'PACKAGE_FILES');
 check(pkg.payload['artifact.json']===json(pkg.manifest),'PACKAGE_MANIFEST_CONTENT');
 for(const [file,hash]of Object.entries(pkg.manifest.files))check(typeof pkg.payload[file]==='string'&&sha(pkg.payload[file])===hash,'PACKAGE_CONTENT');
 check(!pkg.manifest.helperSources.some(s=>s.workingSourceOverride),'UNCOMMITTED_HELPER');
 return pkg;
}
function assertPlainDirectory(root){
 check(path.isAbsolute(root)&&path.resolve(root)===root&&path.dirname(root)!==root,'ROOT');
 for(let at=root;;at=path.dirname(at)){const stat=fs.lstatSync(at);check(stat.isDirectory()&&!stat.isSymbolicLink(),'ROOT_LINK');if(path.dirname(at)===at)break;}
 check(fs.realpathSync(root)===root,'ROOT_REALPATH');
}
function auditDependencies(pkg,dependencyRoot){
 const root=fs.realpathSync(dependencyRoot),lock=JSON.parse(pkg.payload['package-lock.json']),entries=[];
 check(path.basename(root)==='node_modules','DEPENDENCY_ROOT');
 const packages=new Map();
 for(const [key,expected]of Object.entries(lock.packages)){
  if(!key)continue;check(key.startsWith('node_modules/')&&!key.includes('..'),'DEPENDENCY_KEY');
  const dir=path.join(root,key.slice('node_modules/'.length));check(beneath(root,dir),'DEPENDENCY_ESCAPE');
  const actualDir=fs.realpathSync(dir);check(actualDir===dir,'DEPENDENCY_LINK');
  const text=fs.readFileSync(path.join(dir,'package.json'),'utf8'),actual=JSON.parse(text);
  check(actual.version===expected.version,'DEPENDENCY_VERSION');packages.set(key,{dir,name:actual.name});
  entries.push({path:key,name:actual.name,version:actual.version,packageJsonSha256:sha(text),lockIntegrity:expected.integrity,
   independentArchiveIntegrity:'NOT_RECHECKED_BY_RUNTIME_HARNESS'});
 }
 for(const edge of pkg.manifest.dependencyEdges){
  const from=packages.get(edge.from),to=packages.get(edge.to);check(from&&to,'DEPENDENCY_EDGE');let found;
  for(const search of Module._nodeModulePaths(from.dir)){
   const candidate=path.join(search,edge.name);
   if(beneath(root,candidate)&&fs.existsSync(path.join(candidate,'package.json'))){found=fs.realpathSync(candidate);break;}
  }
  check(found===to.dir,'DEPENDENCY_RESOLUTION');
 }
 return{root,entries,packages,require:Module.createRequire(path.join(root,'__synthetic_runtime__.cjs'))};
}
function scopedFs(root,readOnlyRoots=[]){
 const descriptors=new Set(),metadata=p=>{const resolved=path.resolve(p);check(beneath(root,resolved)||beneath(resolved,root),'FS_METADATA');return resolved;};
 const file=p=>{check(typeof p==='string'&&beneath(root,p),'FS_BOUNDARY');const resolved=path.resolve(p);
  for(let at=resolved;beneath(root,at);at=path.dirname(at)){if(fs.existsSync(at)){const st=fs.lstatSync(at);check(!st.isSymbolicLink()&&(st.isDirectory()||st.nlink===1),'FS_LINK');}if(at===root)break;}return resolved;};
 const readable=p=>{if(readOnlyRoots.some(allowed=>beneath(allowed,p))){const st=fs.lstatSync(p);check(!st.isSymbolicLink()&&st.isFile()&&st.nlink===1,'FS_LINK');return p;}return file(p);};
 const result={constants:fs.constants};
 for(const name of ['existsSync','readFileSync','accessSync'])result[name]=(p,...args)=>fs[name](readable(p),...args);
 for(const name of ['writeFileSync','mkdirSync','opendirSync'])result[name]=(p,...args)=>fs[name](file(p),...args);
 for(const name of ['lstatSync','realpathSync'])result[name]=(p,...args)=>fs[name](readOnlyRoots.some(allowed=>beneath(allowed,p))?readable(p):metadata(p),...args);
 result.openSync=(p,...args)=>{const fd=fs.openSync(file(p),...args);descriptors.add(fd);return fd;};
 for(const name of ['fstatSync','fsyncSync','readSync','writeSync'])result[name]=(fd,...args)=>{check(descriptors.has(fd),'FS_DESCRIPTOR');return fs[name](fd,...args);};
 result.closeSync=fd=>{check(descriptors.has(fd),'FS_DESCRIPTOR');fs.closeSync(fd);descriptors.delete(fd);};
 result.unlinkSync=p=>{const resolved=file(p);check(path.basename(resolved)==='writer.lock','DELETE_DENIED');return fs.unlinkSync(resolved);};
 return Object.freeze(result);
}
function networkBoundary(){
 const allowedPorts=new Set(),events=[];let denied=0;
 const deniedCall=kind=>{denied++;events.push(kind);fail('NETWORK_DENIED');};
 const originals={connect:net.Socket.prototype.connect,lookup:dns.lookup,resolve:dns.resolve,fetch:global.fetch};
 net.Socket.prototype.connect=function(...args){let options=args[0];if(Array.isArray(options))options=options[0];
  if(typeof options==='number')options={port:options,host:typeof args[1]==='string'?args[1]:'localhost'};
  if(!options||options.host!=='127.0.0.1'||!allowedPorts.has(Number(options.port)))return deniedCall('socket');
  return originals.connect.apply(this,args);
 };
 // Node also calls lookup for a numeric listen address. It is parsed locally;
 // every hostname and every non-loopback address remains forbidden.
 dns.lookup=function(host,...args){if(host!=='127.0.0.1')return deniedCall('dns');return originals.lookup.call(this,host,...args);};
 dns.resolve=()=>deniedCall('dns');global.fetch=async()=>deniedCall('fetch');
 return{allowedPorts,deny:()=>deniedCall('fetch'),snapshot:()=>({attemptsDenied:denied,events:[...events],externalRequestsSent:0,
  enforcement:'APPLICATION_SOCKET_DNS_FETCH_GUARDS_NOT_OS_FIREWALL'}),restore(){net.Socket.prototype.connect=originals.connect;dns.lookup=originals.lookup;dns.resolve=originals.resolve;global.fetch=originals.fetch;}};
}
function dependencyBoundary(audit){
 const original=Module._load,resolve=Module._resolveFilename;
 const allowed=[...audit.packages.values()].map(value=>value.dir).sort((a,b)=>b.length-a.length);
 Module._load=function(request,parent,isMain){
  if(parent?.filename&&beneath(audit.root,parent.filename)&&!Module.isBuiltin(request)){
   const selected=resolve.call(Module,request,parent,isMain);check(typeof selected==='string'&&beneath(audit.root,selected),'MODULE_FALLBACK');
   assertLockedDependencyFile(audit.root,allowed,selected);
  }
  return original.apply(this,arguments);
 };
 return()=>{Module._load=original;};
}
function assertLockedDependencyFile(root,allowed,selected){
 check(typeof selected==='string'&&path.isAbsolute(selected)&&beneath(root,selected),'MODULE_FALLBACK');
 // A package can contain type-only package.json files (for example lru-cache's
 // dist/commonjs/package.json). Those are module-format scopes, not separately
 // installed dependencies. Attribute files to the deepest audited install root.
 const owner=allowed.filter(dir=>beneath(dir,selected)).sort((a,b)=>b.length-a.length)[0];
 check(owner&&!path.relative(owner,selected).split(path.sep).some(part=>(process.platform==='win32'?part.toLowerCase():part)==='node_modules')
  &&fs.realpathSync(selected)===selected,'MODULE_NOT_LOCKED');
 return owner;
}
function providerSeam(role,network){
 const counts={syntheticAccessTokens:0,syntheticVoidedPages:0};
 return{counts,google(actual){
  if(role!=='account')return actual;
  return{...actual,GoogleAuth:class SyntheticGoogleAuth extends actual.GoogleAuth{
   async getAccessToken(){counts.syntheticAccessTokens++;return'synthetic-offline-access';}
  }};
 },async fetch(url,options){
  let target;try{target=new URL(url);}catch{return network.deny();}
  if(role!=='account'||target.origin!=='https://androidpublisher.googleapis.com'
   ||target.pathname!=='/androidpublisher/v3/applications/com.justspeak.app/purchases/voidedpurchases'
   ||options?.method!=='GET'||options?.headers?.Authorization!=='Bearer synthetic-offline-access'
   ||options?.redirect!=='error')return network.deny();
  counts.syntheticVoidedPages++;return new Response('{"voidedPurchases":[]}',{status:200,headers:{'Content-Type':'application/json'}});
 }};
}
function runtimeGraph(pkg,deps,root,network,environment){
 const cache=new Map(),loaded=[],databases=[],servers=[],timers=new Set();let runtimeImports=0;
 const providers=providerSeam(pkg.manifest.role,network);
 let Native;
 function Database(file,...args){check(typeof file==='string'&&path.isAbsolute(file)&&beneath(root,file),'SQLITE_BOUNDARY');
  check(args.length<=1&&(!args[0]||!args[0].nativeBinding),'SQLITE_OPTIONS');
  if(!Native)Native=deps.require('better-sqlite3');
  const db=new Native(file,...args),entry={relativePath:path.relative(root,file).replace(/\\/g,'/'),closed:false};databases.push(entry);
  const close=db.close.bind(db);db.close=()=>{const result=close();entry.closed=true;return result;};return db;
 }
 const safeHttp={Server:http.Server,createServer(...args){const s=http.createServer(...args);servers.push(s);return s;}};
 const processView=Object.freeze({platform:process.platform,versions:Object.freeze({...process.versions}),env:Object.freeze({...environment}),
  getuid:process.getuid?.bind(process),umask:process.umask.bind(process),hrtime:process.hrtime.bind(process)});
 const context=vm.createContext({Buffer,URL,URLSearchParams,AbortController,AbortSignal,TextEncoder,TextDecoder,process:processView,
  setTimeout,clearTimeout,setInterval(fn,ms,...args){const timer=setInterval(fn,ms,...args);timers.add(timer);return timer;},clearInterval(t){timers.delete(t);clearInterval(t);},
  fetch:providers.fetch,console:{log(){},error(){},warn(){}}});
 const builtins={fs:scopedFs(root,process.platform==='linux'?['/etc/secrets']:[]),http:safeHttp,crypto:require('node:crypto'),path,async_hooks:require('node:async_hooks')};
 const load=file=>{
  if(cache.has(file))return cache.get(file).exports;check(typeof pkg.payload[file]==='string','MODULE_BOUNDARY');
  loaded.push(file);const module={exports:{}};cache.set(file,module);
  const localRequire=request=>{
   if(request.startsWith('.')){
    const base=path.posix.normalize(path.posix.join(path.posix.dirname(file),request));
    const matches=[base,base+'.js',base+'/index.js'].filter(candidate=>Object.hasOwn(pkg.payload,candidate));
    check(matches.length===1,'MODULE_RESOLUTION');return load(matches[0]);
   }
   if(Object.hasOwn(builtins,request))return builtins[request];
   if(request==='better-sqlite3')return Database;
   check(['firebase-admin/app','firebase-admin/auth','google-auth-library'].includes(request),'EXTERNAL_MODULE');
   runtimeImports++;const external=deps.require(request);return request==='google-auth-library'?providers.google(external):external;
  };
  vm.runInContext('(function(require,module,exports){'+pkg.payload[file]+'\n})',context,{filename:file})(localRequire,module,module.exports);return module.exports;
 };
 return{load,loaded,databases,servers,timers,providers,get sdkImports(){return runtimeImports;}};
}
const environmentFor=(role,root,billing=false)=>{
 const env={BETA_ENV:'test',OPENAI_UPSTREAM_MODE:'mock',OPENAI_LIVE_AUTHORIZED:'0',PORT:'10000',BETA_AUTH_ENABLED:'1',
  BETA_STORE_PATH:role==='account'?'/var/data/verory-account-verification/gateway.sqlite':path.join(root,'gateway-data','gateway.sqlite'),
  BETA_PERSISTENT_ROOT:role==='account'?'/var/data':root,BETA_DAILY_ASR_LIMIT:'1',BETA_DAILY_LLM_LIMIT:'1',BETA_GLOBAL_DAILY_LIMIT:'4',
  BETA_REQUESTS_PER_MINUTE:'12',BETA_PER_TOKEN_CONCURRENCY:'1',BETA_GLOBAL_CONCURRENCY:'3',BETA_MAX_AUDIO_BYTES:'4194304',BETA_MAX_JSON_BYTES:'65536',
  BETA_BODY_TIMEOUT_MS:'1000',BETA_HEADER_TIMEOUT_MS:'1000',BETA_ASR_TIMEOUT_MS:'1000',BETA_LLM_TIMEOUT_MS:'1000'};
 if(role==='account')Object.assign(env,{VERORY_ACCOUNT_VERIFICATION_AUTHORIZED:'1',VERORY_VERIFICATION_PHASE:'bootstrap',
  RENDER_SERVICE_ID:PINS.account.service,VERORY_VERIFICATION_TARGET_SERVICE_ID:PINS.account.service,BETA_BIND_HOST:'0.0.0.0',
  VERORY_VERIFICATION_ORIGIN:'https://synthetic.invalid',GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:'synthetic@synthetic.iam.gserviceaccount.com',private_key:'-----BEGIN PRIVATE KEY----- SYNTHETIC INVALID NONSECRET'})});
 if(role==='account'&&billing)Object.assign(env,{VERORY_VERIFICATION_PHASE:'billing-only',VERORY_BILLING_MODEL:'credit-packs',VERORY_CREDIT_PACK_SALES_ENABLED:'0',
  FIREBASE_PROJECT_ID:'verory',VERORY_ACCOUNT_AUTH_ENABLED:'1',VERORY_GOOGLE_ACCOUNT_AUTH_ENABLED:'1',GOOGLE_APPLICATION_CREDENTIALS:'/etc/secrets/synthetic-auth.json',
  VERORY_PLAY_PUBLISHER_CREDENTIALS_FILE:'/etc/secrets/synthetic-publisher.json',VERORY_SUBSCRIPTION_KEY_FILE:'/etc/secrets/synthetic-subscription.key',
  VERORY_PLAY_ALLOW_TEST_PURCHASES:'1',VERORY_PLAY_PUBLISHER_EMAIL:'synthetic-publisher@verory.iam.gserviceaccount.com',
  VERORY_RTDN_AUDIENCE:'https://synthetic.invalid/api/v1/billing/rtdn',VERORY_RTDN_PUSH_EMAIL:'synthetic-rtdn@verory.iam.gserviceaccount.com',
  VERORY_RTDN_SUBSCRIPTION:'projects/verory/subscriptions/verory-play-rtdn-push',VERORY_VERIFICATION_IDENTITIES_SHA256_JSON:JSON.stringify(['a'.repeat(64)]),
  VERORY_VERIFICATION_INSTALLS_SHA256_JSON:JSON.stringify(['b'.repeat(64)]),VERORY_AI_REPORTS_ENABLED:'1',VERORY_AI_REPORT_KEY_FILE:'/etc/secrets/synthetic-report.key',VERORY_AI_REPORT_TTL_MS:'60000'});
 return Object.freeze(env);
};
function prepareSyntheticSecrets(){
 const root='/etc/secrets';assertPlainDirectory(root);check((fs.statSync(root).mode&0o777)===0o700&&fs.readdirSync(root).length===0,'SYNTHETIC_SECRET_ROOT');
 const {privateKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048,publicKeyEncoding:{type:'spki',format:'pem'},privateKeyEncoding:{type:'pkcs8',format:'pem'}});
 for(const [name,email]of [['auth','verory-auth-verifier@verory.iam.gserviceaccount.com'],['publisher','synthetic-publisher@verory.iam.gserviceaccount.com']]){
  fs.writeFileSync(path.join(root,'synthetic-'+name+'.json'),JSON.stringify({type:'service_account',project_id:'verory',client_email:email,private_key:privateKey,token_uri:'https://synthetic.invalid/token'}),{flag:'wx',mode:0o600});
 }
 for(const name of ['subscription','report'])fs.writeFileSync(path.join(root,'synthetic-'+name+'.key'),crypto.randomBytes(32).toString('hex'),{flag:'wx',mode:0o600});
}
function validatePublicEnvironment(pkg){
 const env=environmentFor('account','/var/data',true),g=runtimeGraph(pkg,{require(){fail('PURE_CONFIG_IMPORT');}},'/var/data',{deny(){fail('PURE_CONFIG_NETWORK');}},env);
 const config=g.load(BASE+'accounts/accountVerificationConfig.js').readAccountVerificationConfig(env);
 return{phase:config.phase,reports:config.reports,root:config.root,databasesOpened:g.databases.length,actualSdkImports:g.sdkImports};
}
function request(port,route,body,headers={}){return new Promise((resolve,reject)=>{
 const text=body===undefined?undefined:JSON.stringify(body);const req=http.request({hostname:'127.0.0.1',port,path:route,method:text?'POST':'GET',
  headers:{...headers,...(text?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(text)}:{})}},res=>{
  let output='';res.on('data',x=>{output+=x;check(output.length<65536,'HTTP_OUTPUT');});res.on('end',()=>{try{resolve({status:res.statusCode,body:JSON.parse(output)});}catch{reject(Error('LEGACY_SMOKE_HTTP_JSON'));}});
 });req.setTimeout(3000,()=>req.destroy(Error('LEGACY_SMOKE_HTTP_TIMEOUT')));req.on('error',reject);req.end(text);
});}
async function exerciseRole(pkg,deps,root,network){
 const role=pkg.manifest.role,env=environmentFor(role,root,process.platform==='linux'),journal=path.join(root,role+'-hold');fs.mkdirSync(journal,{mode:0o700});
 const binding={serviceId:PINS[role].service,instanceId:'synthetic-'+role,sourceSha:PINS[role].source};
 const boots=[],details={role,artifactId:pkg.artifactId,sourceSha:binding.sourceSha,phase:role==='account'?env.VERORY_VERIFICATION_PHASE:'mock',checks:[]};
 const mark=name=>details.checks.push(name);let receipt;
 for(let boot=0;boot<2;boot++){
  lastStage=role+'_boot_'+boot;
  const graph=runtimeGraph(pkg,deps,root,network,env),owner={};
  const hold=await graph.load(BASE+'legacyHoldStore.js').openLegacyHoldStore({directory:journal,binding,mode:process.platform==='linux'?'linux-private':'synthetic'});
  let gate,loadCount=0,envReads=0,activationError;
  const loader=graph.load(BASE+'recoveryLoader.js').createLegacyRuntimeLoader({binding,readEnvironment:()=>{envReads++;return env;}});
  const app=graph.load(BASE+'legacyMaintenanceBootstrap.js').createLegacyMaintenanceBootstrap({binding,owner,hold,readIdentity:async()=>binding,
   loadRuntime:async input=>{gate=input.gate;loadCount++;try{return await loader(input);}catch(error){activationError=error.message;throw error;}}});
  const approval={...binding,owner,bootId:hold.bootId};boots.push(hold.bootId);
  try{
   const address=await app.listen({host:'127.0.0.1',port:0});network.allowedPorts.add(address.port);
   const health=await request(address.port,'/health');check(health.status===200&&health.body.status==='HOLD'&&!health.body.applicationReady,'COLD_HOLD');
   check(envReads===0&&graph.databases.length===0&&graph.sdkImports===0,'LAZY_RUNTIME');mark(boot?'restart_hold_without_import':'cold_hold_without_import');
   if(boot){check(hold.bootId!==boots[0]&&!app.isReceiptCurrent(receipt),'RESTART_RECEIPT');mark('old_receipt_rejected');break;}
   try{await app.activate({...approval,owner:{}});fail('BAD_OWNER_ACCEPTED');}catch(error){check(error.message==='LEGACY_BOOTSTRAP_APPROVAL_INVALID','BAD_OWNER_ERROR');}
   check(loadCount===0,'BAD_OWNER_IMPORTED');mark('wrong_owner_denied');
   if(role==='account'&&process.platform==='win32'){
    try{await app.activate(approval);fail('WINDOWS_ACCEPTED');}catch{check(activationError==='VERIFICATION_PLATFORM_UNSUPPORTED','WINDOWS_GUARD_'+(/^[A-Z_]{1,100}$/.test(activationError||'')?activationError:'REDACTED'));}
    check(graph.databases.length===0,'WINDOWS_CREATED_DB');mark('original_windows_platform_guard');details.status='EXPECTED_PLATFORM_BLOCKED';break;
   }
   check(role!=='account'||(process.platform==='linux'&&root==='/var/data'),'ACCOUNT_MOUNT');
   lastStage=role+'_activate';
   try{await app.activate(approval);}catch(error){if(/^(VERIFICATION|STAGING|BILLING|LEGACY)_[A-Z_]{1,140}$/.test(activationError||''))fail('ACTIVATION_'+activationError);throw error;}
   check(loadCount===1&&envReads===1&&app.snapshot().state==='ACTIVE','ACTIVE');
   if(role==='account'){
    lastStage='account_synthetic_sdk_initialize';
    const sdk=deps.require('firebase-admin/app'),auth=deps.require('firebase-admin/auth');
    const credentials=JSON.parse(fs.readFileSync('/etc/secrets/synthetic-auth.json','utf8'));
    const firebase=sdk.initializeApp({projectId:'verory',credential:sdk.cert(credentials)},'synthetic-offline-runtime');
    try{check(typeof auth.getAuth(firebase).verifyIdToken==='function','SDK_INITIALIZATION');}finally{await sdk.deleteApp(firebase);}
    mark('actual_firebase_synthetic_certificate_init_no_provider_call');
   }
   lastStage=role+'_http_and_db';check(graph.servers.filter(s=>s.listening).length===1,'BACKEND_LISTENER');mark('one_front_listener_actual_factory');
   check((await request(address.port,'/health')).body.status==='healthy','ACTIVE_HEALTH');
   check((await request(address.port,'/readiness')).status===200,'READINESS');mark('actual_health_readiness');
   const denied=await request(address.port,role==='gateway'?'/api/v1/access':'/api/v1/account/status');
   check(role==='gateway'?denied.status===401:[401,403,405].includes(denied.status),'AUTH_DENIAL');mark('unauthenticated_or_unavailable_route_denied');
   const dbPath=env.BETA_STORE_PATH;
   if(role==='gateway'){
    let token;await gate.run(()=>{const Store=graph.load(BASE+'betaStore.js').BetaStore,store=new Store(dbPath);try{token=store.create('Synthetic smoke').token;}finally{store.close();}});
    check((await request(address.port,'/api/v1/access',undefined,{Authorization:'Bearer '+token})).status===200,'AUTH_SUCCESS');mark('actual_sqlite_token_auth');
   }else{
    check((await request(address.port,'/api/v1/play-bootstrap/challenge',{install_id:'jmi_'+'A'.repeat(43)})).status===200,'ACCOUNT_CHALLENGE');mark('actual_sqlite_challenge_write');
    check(graph.providers.counts.syntheticAccessTokens===1&&graph.providers.counts.syntheticVoidedPages===1,'SYNTHETIC_REFUND_SWEEP');mark('original_refund_sweep_with_explicit_fake_provider');
   }
   let settle;const pending=new Promise(resolve=>{settle=resolve;});const tracked=gate.run(()=>gate.trackAwait(()=>pending));
   lastStage=role+'_drain';const draining=app.drain(approval,{timeoutMs:2000});check(app.snapshot().state==='DRAINING'&&app.snapshot().inFlight>0,'DRAIN_PENDING');
   check((await request(address.port,'/api/v1/access')).status===503,'DRAIN_ADMISSION');
   check(graph.databases.some(db=>!db.closed),'EARLY_DATABASE_CLOSE');settle();await tracked;receipt=await draining;
   check(app.isReceiptCurrent(receipt)&&app.snapshot().inFlight===0,'DRAIN_RECEIPT');mark('drain_waits_actual_work_then_writer_zero');
   const intervals=graph.timers.size;await app.activate(approval,receipt);check(loadCount===1&&graph.timers.size===intervals,'DUPLICATE_LIFECYCLE');
   receipt=await app.drain(approval,{timeoutMs:2000});await app.close();check(graph.timers.size===0&&graph.databases.every(db=>db.closed),'CLOSE_LIFECYCLE');mark('resume_once_and_quiescent_store_close');
   lastStage=role+'_preservation';const Native=deps.require('better-sqlite3'),read=new Native(dbPath,{readonly:true,fileMustExist:true});
   try{
    check(read.pragma('integrity_check',{simple:true})==='ok','SQLITE_INTEGRITY');
    const table=role==='gateway'?'beta_tokens':'play_integrity_challenges';check(read.prepare('SELECT count(*) AS n FROM '+table).get().n===1,'DATA_PRESERVATION');
    details.sqlite={version:read.prepare('SELECT sqlite_version() AS version').get().version,applicationId:read.pragma('application_id',{simple:true}),preservedSyntheticRows:1};
   }finally{read.close();}
   details.databaseSha256=sha(fs.readFileSync(dbPath));
   details.closedDatabaseFiles=[...new Set(graph.databases.map(db=>db.relativePath))].map(file=>{
    const absolute=path.join(root,file),db=new Native(absolute,{readonly:true,fileMustExist:true});try{check(db.pragma('integrity_check',{simple:true})==='ok','ALL_SQLITE_INTEGRITY');return{file,sha256:sha(fs.readFileSync(absolute)),integrity:'ok'};}finally{db.close();}
   });mark('real_sqlite_integrity_and_preserved_rows');details.status='SYNTHETIC_RUNTIME_PASS';
  }finally{
   await app.close();hold.close();check(graph.timers.size===0&&graph.databases.every(db=>db.closed),'FINAL_CLEANUP');
   if(!boot){details.loadedPublicModules=graph.loaded.map(file=>({file,sha256:sha(pkg.payload[file])}));details.sdkActualRequireCount=graph.sdkImports;details.fakeProviderCalls={...graph.providers.counts};}
  }
 }
 details.restartBootCount=boots.length;return details;
}
async function runSmoke({accountPackage,accountArtifact,gatewayPackage,gatewayArtifact,dependenciesDir,fixtureRoot}){
 lastStage='preflight';
 check(process.versions.node==='24.15.0'&&process.arch==='x64','NODE_ABI');assertPlainDirectory(fixtureRoot);check(fs.readdirSync(fixtureRoot).length===0,'ROOT_NOT_EMPTY');
 if(process.platform==='linux')check(fixtureRoot==='/var/data'&&(fs.statSync(fixtureRoot).mode&0o777)===0o700,'LINUX_FIXTURE_ROOT');
 const packages=[verifyPackage(accountPackage,accountArtifact,'account'),verifyPackage(gatewayPackage,gatewayArtifact,'gateway')];
 const audits=packages.map(pkg=>auditDependencies(pkg,dependenciesDir));validatePublicEnvironment(packages[0]);
 if(process.platform==='linux')prepareSyntheticSecrets();
 const network=networkBoundary(),restoreDependencies=dependencyBoundary(audits[0]),report={format:'legacy-runtime-smoke-v1',node:process.version,abi:process.versions.modules,platform:process.platform,arch:process.arch,
  sourceUnchanged:true,productionApproval:false,deployed:false,providerCalls:0,ambientCredentialsPassed:false,
  scope:'PINNED_RUNTIME_BILLING_ONLY_AND_GATEWAY_SYNTHETIC_ONLY',limitations:['Account AI-approved factory and real provider authentication not exercised','GoogleAuth access token and Play voided-purchase page are explicit synthetic seams; original request parsing/lifecycle retained','No production identity/operator authorization','Application-level guards are not OS sandboxing'],roles:[]};
 try{
  // Prove the boundary rejects a concrete outbound socket before any runtime import.
  try{new net.Socket().connect({host:'192.0.2.1',port:443});fail('NETWORK_GUARD');}catch(error){check(error.message==='LEGACY_SMOKE_NETWORK_DENIED','NETWORK_GUARD');}
  for(let index=0;index<packages.length;index++)report.roles.push(await exerciseRole(packages[index],audits[index],fixtureRoot,network));
  const dependencyRoot=audits[0].root;
  report.loadedRuntimeDependencyFiles=Object.keys(require.cache).filter(file=>beneath(dependencyRoot,file)).sort().map(file=>({path:path.relative(dependencyRoot,file).replace(/\\/g,'/'),sha256:sha(fs.readFileSync(file))}));
  report.dependencies=audits.map((audit,index)=>({role:packages[index].manifest.role,lockVersionAndResolutionMatch:true,entries:audit.entries}));
  report.network=network.snapshot();check(report.network.attemptsDenied===1&&report.network.events[0]==='socket','UNEXPECTED_NETWORK_ATTEMPT');
  report.status='SYNTHETIC_SMOKE_PASS';return report;
 }finally{restoreDependencies();network.restore();}
}
function parseArgs(args){const result={};for(let i=0;i<args.length;i+=2){check(/^--[a-z-]+$/.test(args[i])&&typeof args[i+1]==='string','CLI');check(!Object.hasOwn(result,args[i].slice(2)),'CLI_DUPLICATE');result[args[i].slice(2)]=args[i+1];}
 const required=['account-package','account-artifact','gateway-package','gateway-artifact','dependencies-dir','fixture-root','report'];check(JSON.stringify(Object.keys(result).sort())===JSON.stringify(required.sort()),'CLI_SET');return result;}
if(require.main===module){
 const args=process.argv.slice(2);
 if(process.env.LEGACY_RUNTIME_SMOKE_CHILD!=='1'){
  const env={LEGACY_RUNTIME_SMOKE_CHILD:'1'};for(const key of ['SystemRoot','WINDIR','ComSpec'])if(process.env[key])env[key]=process.env[key];
  const result=spawnSync(process.execPath,[__filename,...args],{env,encoding:'utf8',timeout:90000,maxBuffer:1024*1024});
  if(result.stdout)process.stdout.write(result.stdout);if(result.stderr)process.stderr.write('LEGACY_SMOKE_CHILD_DIAGNOSTIC_REDACTED\n');process.exitCode=result.status===0?0:1;
 }else{
  (async()=>{const input=parseArgs(args),reportPath=path.resolve(input.report);check(!fs.existsSync(reportPath),'REPORT_EXISTS');
   const report=await runSmoke({accountPackage:JSON.parse(fs.readFileSync(input['account-package'],'utf8')),accountArtifact:input['account-artifact'],gatewayPackage:JSON.parse(fs.readFileSync(input['gateway-package'],'utf8')),gatewayArtifact:input['gateway-artifact'],dependenciesDir:path.resolve(input['dependencies-dir']),fixtureRoot:path.resolve(input['fixture-root'])});
   fs.writeFileSync(reportPath,json(report),{flag:'wx',mode:0o600});console.log(JSON.stringify({status:report.status,roles:report.roles.map(({role,status})=>({role,status})),reportSha256:sha(json(report))}));
  })().catch(error=>{console.log(JSON.stringify({status:'BLOCKED',stage:lastStage,reason:/^LEGACY_[A-Z_]+$/.test(error.message)?error.message:'LEGACY_SMOKE_RUNTIME_ERROR',code:typeof error.code==='string'&&/^[A-Z_]+$/.test(error.code)?error.code:undefined}));process.exitCode=1;});
 }
}
module.exports={verifyPackage,auditDependencies,scopedFs,networkBoundary,dependencyBoundary,assertLockedDependencyFile,providerSeam,environmentFor,validatePublicEnvironment,runSmoke,parseArgs};
