'use strict';
// Fresh chroot/netns synthetic evidence only; never a deployment entrypoint.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),Module=require('node:module'),http=require('node:http'),net=require('node:net'),dns=require('node:dns');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex'),check=(v,c)=>{if(!v)throw Error('RECOVERY_LINUX_'+c);},json=x=>JSON.stringify(x,null,2)+'\n';
let stage='preflight';
function verifyInput(root,expected){
 check(path.isAbsolute(root)&&/^[a-f0-9]{64}$/.test(expected),'INPUT');
 const read=file=>{const st=fs.lstatSync(file);check(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size<=4*1024*1024,'FILE_BOUNDARY');const b=fs.readFileSync(file);check(b.length===st.size,'FILE_CHANGED');return b;};
 const raw=read(path.join(root,'recovery-inputs.json'));check(sha(raw)===expected,'MANIFEST_SHA');const m=JSON.parse(raw);
 check(m.format==='legacy-recovery-linux-input-v1'&&m.helperRevision==='c5c8c3cd79c98d97d5dcebb804d680d05a3c92d5'&&m.compiler==='6.0.3','MANIFEST_BINDING');
 const payload={},expectedFiles=new Set([...Object.keys(m.files),'recovery-inputs.json','run-legacy-recovery-linux.sh']);check(expectedFiles.size<512,'FILE_COUNT');let total=0;
 const walk=(folder,rel='')=>{const st=fs.lstatSync(folder);check(st.isDirectory()&&!st.isSymbolicLink(),'DIRECTORY_BOUNDARY');
  for(const name of fs.readdirSync(folder)){const p=path.join(folder,name),r=rel?rel+'/'+name:name,s=fs.lstatSync(p);check(!s.isSymbolicLink(),'ENTRY_LINK');
   if(s.isDirectory()){check([...expectedFiles].some(x=>x.startsWith(r+'/')),'EXTRA_DIRECTORY');walk(p,r);}
   else {check(expectedFiles.has(r),'EXTRA_FILE');const b=read(p);total+=b.length;check(total<32*1024*1024,'INPUT_SIZE');
    if(m.files[r]){check(sha(b)===m.files[r].sha256&&b.length===m.files[r].bytes,'FILE_HASH');payload[r]=b.toString('utf8');}expectedFiles.delete(r);}
  }
 };walk(root);check(expectedFiles.size===0,'MISSING_FILE');return{manifest:m,payload,totalBytes:total};
}
function loadGraph(input,loadDependency){
 const cache=new Map();const load=name=>{if(cache.has(name))return cache.get(name).exports;check(typeof input.payload[name]==='string'&&name.endsWith('.js'),'MODULE');
  const module={exports:{}};cache.set(name,module);
  const requireLocal=request=>{if(request.startsWith('.')){const p=path.posix.normalize(path.posix.join(path.posix.dirname(name),request));return load(p.endsWith('.js')?p:p+'.js');}
   if(Module.isBuiltin(request))return require(request);check(request==='better-sqlite3','MODULE_EXTERNAL');return loadDependency(request);};
  const file=path.join('/input',...name.split('/'));new Function('require','module','exports','__filename','__dirname',input.payload[name])(requireLocal,module,module.exports,file,path.dirname(file));return module.exports;
 };return{load,cache};
}
function networkBoundary(){
 const sockets=new Set(),ports=new Set(),original={connect:net.Socket.prototype.connect,lookup:dns.lookup,resolve:dns.resolve,fetch:global.fetch};let denied=0;
 const no=()=>{denied++;throw Error('RECOVERY_LINUX_NETWORK_DENIED');};
 net.Socket.prototype.connect=function(...args){let o=args[0];if(Array.isArray(o))o=o[0];if(typeof o==='string')o={path:o};if(typeof o==='number')o={port:o,host:args[1]};
  if(!o||!((typeof o.path==='string'&&sockets.has(o.path))||(o.host==='127.0.0.1'&&ports.has(Number(o.port)))))return no();return original.connect.apply(this,args);};
 dns.lookup=function(host,...args){if(host!=='127.0.0.1')return no();return original.lookup.call(this,host,...args);};dns.resolve=no;global.fetch=async()=>no();
 return{ports,sockets,snapshot:()=>({denied,externalRequestsSent:0,osBoundary:'EXTERNAL_CHROOT_NETWORK_NAMESPACE_REQUIRED'}),restore(){net.Socket.prototype.connect=original.connect;dns.lookup=original.lookup;dns.resolve=original.resolve;global.fetch=original.fetch;}};
}
const request=(port,route)=>new Promise((done,reject)=>{const r=http.get({hostname:'127.0.0.1',port,path:route},res=>{let body='';res.on('data',x=>{body+=x;check(body.length<8192,'HTTP_SIZE');});res.on('end',()=>{try{done({status:res.statusCode,body:JSON.parse(body)});}catch{reject(Error('RECOVERY_LINUX_HTTP_BODY'));}});});r.on('error',reject);r.setTimeout(3000,()=>r.destroy(Error('RECOVERY_LINUX_HTTP_TIMEOUT')));});
const mkdir=p=>{fs.mkdirSync(p,{mode:0o700});check((fs.statSync(p).mode&0o777)===0o700,'PRIVATE_DIRECTORY');return p;};
async function operatorProbe(input,graph,smoke,audit,network){
 const launcher=graph.load('toolkit/scripts/recovery/legacyMaintenanceLauncher.js'),operator=graph.load('toolkit/scripts/recovery/legacyOperatorControl.js'),results=[];
 for(const role of ['account','gateway']){
  stage=role+'_launcher';const verified=launcher.verifyLegacyPackageDirectory({directory:'/input/'+role,expectedArtifactId:input.manifest.artifacts[role]});check(verified.gitBound,'GIT_BOUND');
  const area=mkdir('/var/data/operator-'+role),holdDirectory=mkdir(path.join(area,'hold'));let firstIdentity,environmentReads=0,dependencyLoads=0;
  for(let boot=0;boot<2;boot++){
   const operatorDirectory=mkdir(path.join(area,'control-'+boot)),instance={serviceId:verified.serviceId,instanceId:'synthetic-'+role,deploymentSha:input.manifest.helperRevision};
   process.env.RENDER_SERVICE_ID=instance.serviceId;process.env.RENDER_INSTANCE_ID=instance.instanceId;process.env.RENDER_GIT_COMMIT=instance.deploymentSha;
   const app=await launcher.launchLegacyMaintenance({mode:'linux-private',verifiedPackage:verified,approvedInstance:instance,
    environmentContract:{serviceIdKey:'RENDER_SERVICE_ID',instanceIdKey:'RENDER_INSTANCE_ID',deploymentShaKey:'RENDER_GIT_COMMIT'},holdDirectory,operatorDirectory,front:{host:'127.0.0.1',port:0},
    authorizeActivation:async c=>({approved:true,purpose:'operator-approved-runtime',identity:c.identity,deploymentSha:c.approvedDeploymentSha,processId:c.processId,dependencyEvidenceSha256:sha(json(audit.entries)),expiresAtMs:Date.now()+30000}),
    loadPublicDependency:name=>{dependencyLoads++;return audit.require(name);},readRuntimeEnvironment:()=>{environmentReads++;return smoke.environmentFor('gateway','/var/data');}});
   network.ports.add(app.frontAddress.port);network.sockets.add(path.join(operatorDirectory,'control.sock'));
   const send=(command,sequence,extra={})=>operator.sendLegacyOperatorCommand(operatorDirectory,{version:1,command,identity:app.identity,...(sequence?{sequence}:{}),...extra});
   try{
    check(app.snapshot().state==='HOLD'&&(await request(app.frontAddress.port,'/health')).body.applicationReady===false,'HOLD');check((await send('status')).ok,'UNIX_STATUS');
    const sock=fs.lstatSync(path.join(operatorDirectory,'control.sock')),descriptor=fs.lstatSync(app.descriptorPath);check(sock.isSocket()&&sock.uid===process.getuid()&&(sock.mode&0o777)===0o600
     &&descriptor.isFile()&&descriptor.uid===process.getuid()&&(descriptor.mode&0o777)===0o600,'UNIX_OWNER_MODE');
    if(boot===0){check(environmentReads===0&&dependencyLoads===0,'COLD_RUNTIME_LOADED');firstIdentity=app.identity;}
    else {check(app.identity.bootId!==firstIdentity.bootId,'RESTART_BOOT');const stale=await operator.sendLegacyOperatorCommand(operatorDirectory,{version:1,command:'activate',identity:firstIdentity,sequence:1});check(!stale.ok&&app.snapshot().state==='HOLD','OLD_BOOT_ACCEPTED');}
    if(role==='gateway'&&boot===0){
     check((await send('activate',1)).ok&&app.snapshot().state==='ACTIVE','ACTIVATE');check((await request(app.frontAddress.port,'/health')).body.status==='healthy','LEGACY_HEALTH');
     const drain=await send('drain',2,{timeoutMs:3000});check(drain.ok&&drain.state==='DRAINED'&&drain.inFlight===0,'DRAIN');
     check((await send('resume',3,{receiptId:drain.receiptId})).ok,'RESUME');check(!(await send('resume',3,{receiptId:drain.receiptId})).ok,'REPLAY');check(environmentReads===1,'RUNTIME_LOADED_TWICE');
    }
    if(boot===0){fs.writeFileSync(app.descriptorPath,'{"syntheticTamper":true}\n');const tampered=await send('status');check(!tampered.ok&&tampered.state==='CLOSED','DESCRIPTOR_TAMPER');}
   }finally{await app.close();delete process.env.RENDER_SERVICE_ID;delete process.env.RENDER_INSTANCE_ID;delete process.env.RENDER_GIT_COMMIT;}
  }
  for(const kind of ['stale','weak']){
   const directory=kind==='stale'?path.join(area,'control-0'):mkdir(path.join(area,'weak-control'));if(kind==='weak')fs.chmodSync(directory,0o755);
   let refused=false;try{await operator.openLegacyOperatorControl({directory,identity:firstIdentity,owner:{},target:{close:async()=>{throw Error('RECOVERY_LINUX_UNEXPECTED_TARGET');}},readActualIdentity:async()=>firstIdentity});}
   catch(e){check(e.message===(kind==='stale'?'LEGACY_OPERATOR_DIRECTORY_NOT_EMPTY_OR_SOCKET_LONG':'LEGACY_OPERATOR_PRIVATE_DIRECTORY'),'CONTROL_BOUNDARY_ERROR');refused=true;}check(refused,'CONTROL_BOUNDARY_ACCEPTED');
  }
  results.push({role,artifactId:verified.artifactId,sourceSha:verified.productSourceSha,deployedBaselineSha:verified.deployedBaselineSha,boots:2,environmentReads,dependencyLoads,
   actualRuntime:role==='gateway'?'ORIGINAL_GATEWAY_MOCK':'NOT_LOADED',socketOwner:process.getuid(),checks:['cold_hold','native_unix_0600','same_uid_only','restart_hold','stale_boot_denied','descriptor_tamper_closed','stale_directory_denied','weak_mode_denied',...(role==='gateway'?['actual_mock_runtime','drain_writer_zero','resume_once','replay_denied']:[])]});
 }
 return results;
}
async function captureProbe(graph,Database){
 stage='native_capture';const capture=graph.load('toolkit/scripts/recovery/sqliteSnapshotCapture.js'),keys=graph.load('toolkit/scripts/recovery/recoveryKeyEnvelope.js');
 const inventory=graph.load('toolkit/src/server/accounts/accountRecoveryInventory.js').accountRecoveryInventory({phase:'bootstrap',creditPacks:false,subscriptionSales:false,reports:false,operations:false,managedBudget:false});
 const area=mkdir('/var/data/capture-fixtures');let counter=0;
 function fixture(){const root=mkdir(path.join(area,'case-'+(++counter))),source=mkdir(path.join(root,'source')),file=path.join(source,'gateway.sqlite');
  const db=new Database(file);try{db.exec("CREATE TABLE fixture(id INTEGER PRIMARY KEY, value TEXT);INSERT INTO fixture VALUES(1,'SYNTHETIC_ONLY')");}finally{db.close();}fs.chmodSync(file,0o600);
  const before=fs.readFileSync(file),inventorySha256=capture.sqliteCaptureInventorySha256(inventory),generation='linux-synthetic-'+counter,sourceSha='a'.repeat(40);
  const hold={scope:'ALL_WRITERS',receiptSha256:sha('SYNTHETIC_HOLD:'+counter),sourceSha,generation,inventorySha256,pendingWriters:0};
  return{root,source,file,before,hold,input:{sourceDirectory:source,outputDirectory:path.join(root,'snapshot'),generation,sourceSha,inventory,approvedFiles:[{file:'gateway.sqlite',bytes:before.length,sha256:sha(before)}],mode:'linux-private',shmPolicy:'strict-byte-identical',limits:{maxFileBytes:1048576,maxTotalBytes:4194304,timeoutMs:10000}}};
 }
 const f=fixture(),receipt=await capture.captureSqliteSnapshots(f.input,{hold:f.hold,assertHeld:async h=>check(h.receiptSha256===f.hold.receiptSha256,'FIXTURE_HOLD')});
 check(receipt.receipt.sourceBytesUnchanged&&fs.readFileSync(f.file).equals(f.before),'SOURCE_CHANGED');check((fs.statSync(path.join(f.input.outputDirectory,'gateway.sqlite')).mode&0o777)===0o600,'SNAPSHOT_MODE');
 let negatives=0;for(const kind of ['directory','file']){const bad=fixture();fs.chmodSync(kind==='directory'?bad.source:bad.file,kind==='directory'?0o755:0o644);
  try{await capture.captureSqliteSnapshots(bad.input,{hold:bad.hold,assertHeld:async()=>{}});}catch(e){check(e.message==='SQLITE_CAPTURE_PRIVATE_BOUNDARY','WEAK_CAPTURE_ERROR');negatives++;}}
 const wrapping=crypto.randomBytes(32),material=crypto.randomBytes(32),binding={generation:f.input.generation,sourceSha:f.input.sourceSha,inventorySha256:f.hold.inventorySha256};let opened;
 try{const keyFile=path.join(f.root,'keys.enc'),keyInput={file:keyFile,wrappingKey:wrapping,binding,mode:'linux-private',keys:[{family:'billing',generation:'synthetic-key-1',key:material}]};
  const sealed=await keys.sealRecoveryKeyEnvelope(keyInput),open={file:keyFile,wrappingKey:wrapping,binding,mode:'linux-private',expectedKeys:[{family:'billing',generation:'synthetic-key-1'}],trustedSha256:sealed.sha256};
  await keys.withOpenedRecoveryKeys(open,async list=>{check(list[0].key.equals(material),'KEY_ROUNDTRIP');opened=list[0].key;});check(opened.every(x=>x===0),'KEY_NOT_CLEARED');
  fs.chmodSync(keyFile,0o644);try{await keys.verifyRecoveryKeyEnvelope(open);}catch(e){check(e.message==='RECOVERY_KEYS_PRIVATE_BOUNDARY','WEAK_KEY_ERROR');negatives++;}
  const weak=mkdir(path.join(area,'weak-key-dir'));fs.chmodSync(weak,0o755);try{await keys.sealRecoveryKeyEnvelope({...keyInput,file:path.join(weak,'keys.enc')});}catch(e){check(e.message==='RECOVERY_KEYS_PRIVATE_BOUNDARY','WEAK_KEY_DIR_ERROR');negatives++;}
 }finally{wrapping.fill(0);material.fill(0);}
 check(negatives===4,'NEGATIVE_BOUNDARIES');return{captureReceiptSha256:receipt.receiptSha256,actualSqliteBackup:true,sourceUnchanged:true,privateMode:'linux-private',weakModeRejections:negatives,keyRoundTrip:true,keyBuffersCleared:true,externalWriterFence:'SYNTHETIC_ONLY_NO_PRODUCTION_PROOF'};
}
async function main(argv){
 check(argv.length===4&&argv[0]==='--manifest-sha'&&argv[2]==='--report'&&argv[3]==='/out/runtime.json','CLI');
 check(process.platform==='linux'&&process.arch==='x64'&&process.version==='v24.15.0'&&process.getuid()!==0,'RUNTIME');
 check(Object.keys(process.env).every(x=>['PATH','HOME','LANG'].includes(x)),'ENVIRONMENT');process.umask(0o077);
 for(const p of ['/var/data','/out','/tmp']){const s=fs.lstatSync(p);check(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o777)===0o700,'FIXTURE_ROOT');}
 const input=verifyInput('/input',argv[1]);stage='dependency_audit';
 const smoke=require('/input/legacyRuntimeSmoke.cjs'),pkg={manifest:JSON.parse(input.payload['account/artifact.json']),payload:Object.fromEntries(Object.entries(input.payload).filter(([p])=>p.startsWith('account/')).map(([p,x])=>[p.slice(8),x]))};
 const audit=smoke.auditDependencies(pkg,'/deps/node_modules'),restoreDependencies=smoke.dependencyBoundary(audit),network=networkBoundary();
 const native='/deps/node_modules/better-sqlite3/prebuilds/linux-x64.node',nativeSha256=sha(fs.readFileSync(native)),graph=loadGraph(input,name=>audit.require(name));let report;
 try{
  try{await global.fetch('https://synthetic.invalid');}catch(e){check(e.message==='RECOVERY_LINUX_NETWORK_DENIED','NETWORK_NEGATIVE');}
  const operators=await operatorProbe(input,graph,smoke,audit,network),capture=await captureProbe(graph,audit.require('better-sqlite3'));
  stage='pc_drill';const drill=graph.load('toolkit/scripts/recovery/syntheticPcBackupDrill.js'),normal=await drill.runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY'}),tamper=await drill.runSyntheticPcBackupDrill({mode:'SYNTHETIC_ONLY',fault:'key-envelope-tamper'});
  check(normal.report.status==='SYNTHETIC_DRILL_PASS'&&normal.report.keyBuffersCleared,'DRILL');check(tamper.report.status==='SYNTHETIC_DRILL_FAILED'&&tamper.report.keyBuffersCleared,'TAMPER_DRILL');
  check(network.snapshot().denied===1,'UNEXPECTED_NETWORK_ATTEMPT');
  report={status:'LINUX_RECOVERY_SYNTHETIC_PASS',helperRevision:input.manifest.helperRevision,inputManifestSha256:argv[1],node:process.version,abi:process.versions.modules,uid:process.getuid(),nativeSha256,
   dependencyEntries:audit.entries.length,operators,capture,drill:{success:normal.report,tamper:tamper.report},network:network.snapshot(),productionApproval:false,productionAccess:false,actualAccountRuntime:false,filesDeleted:0};
 }finally{network.restore();restoreDependencies();}
 stage='receipt';const text=json(report);check(Buffer.byteLength(text)<=524288&&!/-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|sk-proj-|sk-admin-|github_pat_|C:[\\/]Users/i.test(text),'OUTPUT');fs.writeFileSync(argv[3],text,{flag:'wx',mode:0o600});return report;
}
if(require.main===module)main(process.argv.slice(2)).then(()=>console.log('LINUX_RECOVERY_SYNTHETIC_PASS'),error=>{
 const report={status:'FAILED',stage,reason:/^(?:RECOVERY_LINUX|LEGACY_[A-Z]+|SQLITE_CAPTURE|RECOVERY_KEYS)_[A-Z_]+$/.test(error?.message)?error.message:'RECOVERY_LINUX_SAFE_STOP',productionApproval:false};
 try{if(process.argv.at(-1)==='/out/runtime.json')fs.writeFileSync('/out/runtime.json',json(report),{flag:'wx',mode:0o600});}catch{}
 console.log(json(report));process.exitCode=1;
});
module.exports={verifyInput,loadGraph,networkBoundary,main};
