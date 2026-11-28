import * as fs from 'fs';
import {createHash,randomUUID} from 'crypto';
import {createServer,createConnection,type Socket} from 'net';
import {dirname,isAbsolute,join,resolve} from 'path';
import {LocalMaintenanceQuiescence} from './maintenanceQuiescence';
import {runMaintenanceAsync} from './maintenanceWork';
import {managedBaselinePrepareDigest} from './managedBudgetRuntime';
import {managedBaselineApprovalDigest} from './managedAiBudget';
import type {ManagedBaselineApproval,ManagedBaselineReceipt} from './managedAiBudget';
import type {ManagedBaselinePreparation,ManagedBaselinePrepareRequest} from './managedBudgetRuntime';
import type {TrustedLocalBudgetBinding,TrustedLocalBudgetMaintenance} from './accountVerificationRuntime';

/** Deployment administrator authority is the Linux owner-only socket boundary.
 * It is NOT Firebase owner authentication. Existing HTTP/owner guards are unchanged.
 * This port can only read, prepare and add an explicitly reviewed cost baseline. */
export type BudgetDeploymentIdentity=Readonly<{serviceId:string;instanceId:string;sourceSha:string;artifactSha256:string;bootId:string}>;
export type BudgetDeploymentOptions={identity:BudgetDeploymentIdentity;maintenance:TrustedLocalBudgetMaintenance;
 readActualIdentity:()=>BudgetDeploymentIdentity;isOpen:()=>boolean;quiescence:LocalMaintenanceQuiescence;now?:()=>number;timeoutMs?:number};
export type BudgetDeploymentRequest={version:1;command:'status';identity:BudgetDeploymentIdentity}
 |{version:1;command:'prepare';identity:BudgetDeploymentIdentity;sequence:number;binding:TrustedLocalBudgetBinding;requestedAtMs:number;expiresAtMs:number}
 |{version:1;command:'reconcile';identity:BudgetDeploymentIdentity;sequence:number;binding:TrustedLocalBudgetBinding;preparationId:string;approval:ManagedBaselineApproval;confirmedSha256:string};
const prefix='BUDGET_DEPLOYMENT_';
const fail=(code:string):never=>{throw Error(prefix+code);};
const check=(value:unknown,code:string):void=>{if(!value)fail(code);};
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value)
 &&[Object.prototype,null].includes(Object.getPrototypeOf(value))&&Object.values(Object.getOwnPropertyDescriptors(value)).every(d=>'value'in d);
const fields=(value:object)=>Object.keys(value).sort().join(',');
const integer=(value:unknown):value is number=>Number.isSafeInteger(value)&&Number(value)>=0;
const hex=(value:unknown)=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const label=(value:unknown)=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,96}$/.test(value);
const sha=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
function identityValid(value:unknown):value is BudgetDeploymentIdentity{return record(value)
 &&fields(value)==='artifactSha256,bootId,instanceId,serviceId,sourceSha'&&label(value.serviceId)&&label(value.instanceId)&&label(value.bootId)
 &&typeof value.sourceSha==='string'&&/^[a-f0-9]{40}$/.test(value.sourceSha)&&hex(value.artifactSha256);}
function sameIdentity(value:unknown,expected:BudgetDeploymentIdentity){return identityValid(value)&&Object.keys(expected).every(k=>value[k as keyof BudgetDeploymentIdentity]===expected[k as keyof BudgetDeploymentIdentity]);}
function bindingValid(value:unknown):value is TrustedLocalBudgetBinding{return record(value)
 &&fields(value)==='generation,ownerIdentitySha256,projectId,revision,utcMonth'&&label(value.generation)&&hex(value.ownerIdentitySha256)
 &&typeof value.projectId==='string'&&/^proj_[A-Za-z0-9_-]{1,128}$/.test(value.projectId)&&integer(value.revision)
 &&typeof value.utcMonth==='string'&&/^\d{4}-(0[1-9]|1[0-2])$/.test(value.utcMonth);}
function sameBinding(value:unknown,expected:TrustedLocalBudgetBinding,revision=expected.revision){return bindingValid(value)
 &&value.generation===expected.generation&&value.projectId===expected.projectId&&value.ownerIdentitySha256===expected.ownerIdentitySha256
 &&value.utcMonth===expected.utcMonth&&value.revision===revision;}

/** Synthetic tests inject the boundary. Production must use the Linux opener. */
export function createManagedBudgetDeploymentController(options:BudgetDeploymentOptions&{assertBoundary:()=>void}){
 const now=options.now??Date.now,timeoutMs=options.timeoutMs??10000,identity=Object.freeze({...options.identity});
 check(identityValid(identity)&&typeof options.readActualIdentity==='function'&&typeof options.isOpen==='function'
  &&typeof options.assertBoundary==='function'&&options.quiescence instanceof LocalMaintenanceQuiescence
  &&options.quiescence.snapshot().boundSurfaces.includes('managed-budget-sync')&&integer(timeoutMs)&&timeoutMs>=1&&timeoutMs<=10000,'OPTIONS_INVALID');
 const initial=options.maintenance.getBinding();check(bindingValid(initial),'BINDING_INVALID');
 let sequence=1,busy=false,closed=false,cancel:(()=>void)|undefined;
 let pending:{preparation:ManagedBaselinePreparation;approval:ManagedBaselineApproval;digest:string}|undefined;
 let lastReceipt:ManagedBaselineReceipt|undefined;
 const projection=()=>({identity,authority:'SAME_OS_UID_DEPLOYMENT_ADMIN' as const,scope:'BASELINE_ONLY_LOCAL_PROCESS' as const,
  firebaseOwnerAuthenticated:false as const,nextSequence:sequence,busy,closed,prepared:!!pending,lastReceipt});
 const close=()=>{closed=true;pending=undefined;cancel?.();};
 const boundary=()=>{check(!closed&&options.isOpen()&&options.quiescence.isAdmitting(),'CLOSED');options.assertBoundary();
  check(sameIdentity(options.readActualIdentity(),identity),'IDENTITY_CHANGED');options.assertBoundary();};
 const rejected=(code:string)=>({ok:false as const,code,...projection()});
 return Object.freeze({snapshot:projection,close,async dispatch(raw:unknown){
  if(!record(raw)||raw.version!==1||!['status','prepare','reconcile'].includes(String(raw.command)))return rejected('INVALID_REQUEST');
  const command=raw.command;
  const expected=command==='status'?'command,identity,version':command==='prepare'?'binding,command,expiresAtMs,identity,requestedAtMs,sequence,version'
   :'approval,binding,command,confirmedSha256,identity,preparationId,sequence,version';
  if(fields(raw)!==expected||!sameIdentity(raw.identity,identity))return rejected('BINDING_OR_FIELDS_INVALID');
  if(closed)return rejected('CLOSED');
  if(busy)return rejected('BUSY');
  if(command!=='status'&&(!integer(raw.sequence)||raw.sequence!==sequence||!bindingValid(raw.binding)))return rejected('REPLAY_OR_BINDING');
  if(command==='reconcile'&&!record(raw.approval))return rejected('RECEIPT_OR_DIGEST_INVALID');
  // Capture plain JSON now; later caller mutation cannot alter the reviewed command.
  const request=structuredClone(raw) as unknown as BudgetDeploymentRequest;
  const at=now();if(!integer(at))return rejected('CLOCK_INVALID');
  if(request.command==='prepare'&&(!integer(request.requestedAtMs)||request.requestedAtMs>at||at-request.requestedAtMs>300000
   ||!integer(request.expiresAtMs)||request.expiresAtMs<=at||request.expiresAtMs>request.requestedAtMs+300000))return rejected('EXPIRY_INVALID');
  const selected=pending;
  if(request.command==='reconcile'&&(!selected||request.preparationId!==selected.preparation.receiptId
   ||JSON.stringify(request.approval)!==JSON.stringify(selected.approval)||request.confirmedSha256!==selected.digest
   ||at>=selected.preparation.expiresAtMs))return rejected('RECEIPT_OR_DIGEST_INVALID');
  busy=true;if(command!=='status')++sequence;
  const deadline=Date.now()+timeoutMs;let cancelled=false,timer:ReturnType<typeof setTimeout>|undefined;
  let rejectCancel!:(cause:Error)=>void;
  const cancellation=new Promise<never>((_,reject)=>{rejectCancel=reject;});
  cancel=()=>{cancelled=true;rejectCancel(Error(prefix+'CANCELLED'));};
  const current=(binding?:TrustedLocalBudgetBinding,revision=binding?.revision)=>{
   check(!cancelled&&Date.now()<deadline,'TIMEOUT');boundary();
   const n=now();check(integer(n)&&n>=at,'CLOCK_CHANGED');
   if(binding)check(sameBinding(options.maintenance.getBinding(),binding,revision),'BINDING_CHANGED');
   if(request.command==='prepare')check(n<request.expiresAtMs,'EXPIRED');
   if(request.command==='reconcile')check(!!selected&&pending===selected&&n<selected.preparation.expiresAtMs,'EXPIRED');
  };
  timer=setTimeout(()=>{cancelled=true;pending=undefined;rejectCancel(Error(prefix+'TIMEOUT'));},timeoutMs);
  const operation=Promise.resolve().then(()=>runMaintenanceAsync(options.quiescence,'managed-budget-sync',async()=>{
   current();
   if(request.command==='status')return {binding:options.maintenance.getBinding()};
   current(request.binding);
   if(request.command==='prepare'){
    pending=undefined;
    const prepareRequest:ManagedBaselinePrepareRequest={version:1,requestId:randomUUID(),projectId:request.binding.projectId,
     ownerIdentitySha256:request.binding.ownerIdentitySha256,generation:request.binding.generation,expectedRevision:request.binding.revision,
     requestedAtMs:request.requestedAtMs,expiresAtMs:request.expiresAtMs};
    const digest=managedBaselinePrepareDigest(prepareRequest);
    const actor={identitySha256:request.binding.ownerIdentitySha256,assertCurrent:(approved:string)=>{check(approved===digest,'DIGEST_CHANGED');current(request.binding);}};
    const prepared=await options.maintenance.prepareProviderBaseline(prepareRequest,actor);current(request.binding);
    check(prepared.projectId===request.binding.projectId&&prepared.ownerIdentitySha256===request.binding.ownerIdentitySha256
     &&prepared.generation===request.binding.generation&&prepared.expectedRevision===request.binding.revision&&prepared.utcMonth===request.binding.utcMonth
     &&integer(prepared.minimumMonthlyMicros)&&integer(prepared.expectedMonthlyMicros)&&prepared.minimumMonthlyMicros>=prepared.expectedMonthlyMicros
     &&prepared.expiresAtMs<=request.expiresAtMs&&prepared.expiresAtMs>now(),'PREPARATION_INVALID');
    const preparation=Object.freeze(structuredClone(prepared));
    const approval:ManagedBaselineApproval=Object.freeze({version:1,changeId:randomUUID(),projectId:preparation.projectId,ownerIdentitySha256:preparation.ownerIdentitySha256,
     generation:preparation.generation,expectedRevision:preparation.expectedRevision,utcMonth:preparation.utcMonth,expectedMonthlyMicros:preparation.expectedMonthlyMicros,
     minimumMonthlyMicros:preparation.minimumMonthlyMicros,providerObservationSha256:preparation.providerObservationSha256,approvedAtMs:now(),expiresAtMs:preparation.expiresAtMs});
    pending={preparation,approval,digest:managedBaselineApprovalDigest(approval)};
    return {preparation,approval,approvalSha256:pending.digest,addedMicros:approval.minimumMonthlyMicros-approval.expectedMonthlyMicros};
   }
   const actor={identitySha256:request.binding.ownerIdentitySha256,assertCurrent:(approved:string)=>{
    check(approved===selected!.digest&&request.confirmedSha256===approved,'DIGEST_CHANGED');current(request.binding);
   }};
   const receipt=await options.maintenance.reconcileProviderBaseline(request.approval,actor,selected!.preparation);
   current(request.binding,request.binding.revision+1);
   check(receipt.state==='HOLD'&&receipt.approvalSha256===selected!.digest&&receipt.revision===request.binding.revision+1
    &&receipt.monthlyBaselineMicros===selected!.approval.minimumMonthlyMicros
    &&receipt.addedMicros===selected!.approval.minimumMonthlyMicros-selected!.approval.expectedMonthlyMicros,'RECEIPT_INVALID');
   lastReceipt=Object.freeze({...receipt});pending=undefined;return {receipt:lastReceipt};
  }));
  // Keep the lane and tracker reference until the REAL operation settles after timeout.
  void operation.then(()=>{busy=false;},()=>{busy=false;}).finally(()=>{if(timer)clearTimeout(timer);cancel=undefined;});
  try{const result=await Promise.race([operation,cancellation]);return {ok:true as const,...projection(),...result};}
  catch(cause){pending=undefined;const timeout=cause instanceof Error&&cause.message===prefix+'TIMEOUT';
   return rejected(timeout?'TIMEOUT_OUTCOME_UNCONFIRMED':'CONTROL_OUTCOME_UNCONFIRMED');}
 }});
}

const SOCKET='baseline.sock',DESCRIPTOR='deployment.json',MAX_FRAME=8192,MAX_REPLY=16384;
const inode=(stat:fs.Stats)=>`${stat.dev}:${stat.ino}`;
function linuxDirectory(directory:string){
 check(process.platform==='linux'&&typeof process.getuid==='function','LINUX_REQUIRED');
 check(isAbsolute(directory)&&resolve(directory)===directory&&dirname(directory)!==directory,'DIRECTORY_INVALID');
 const uid=process.getuid!(),identities:string[]=[];
 for(let at=directory;;at=dirname(at)){const stat=fs.lstatSync(at);check(stat.isDirectory()&&!stat.isSymbolicLink(),'DIRECTORY_LINK');
  if(at===directory)check(stat.uid===uid&&(stat.mode&0o7777)===0o700,'PRIVATE_DIRECTORY');
  else check([0,uid].includes(stat.uid)&&((stat.mode&0o022)===0||stat.uid===0&&(stat.mode&0o1000)!==0),'ANCESTOR_WRITABLE');
  identities.push(inode(stat));if(dirname(at)===at)break;}
 check(fs.realpathSync(directory)===directory,'DIRECTORY_REALPATH');return {uid,identity:identities.join('/')};
}
function readRegular(path:string,max:number){
 const before=fs.lstatSync(path);check(before.isFile()&&!before.isSymbolicLink()&&before.nlink===1&&before.size<=max,'FILE_INVALID');
 const fd=fs.openSync(path,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK);
 try{const held=fs.fstatSync(fd);check(held.isFile()&&held.nlink===1&&inode(held)===inode(before)&&held.size===before.size,'FILE_CHANGED');
  const buffer=Buffer.alloc(before.size+1);let count=0;
  while(count<buffer.length){const read=fs.readSync(fd,buffer,count,buffer.length-count,null);if(!read)break;count+=read;}
  const data=buffer.subarray(0,count),after=fs.fstatSync(fd),named=fs.lstatSync(path);
  check(data.length===before.size&&inode(after)===inode(before)&&inode(named)===inode(before)&&after.size===before.size
   &&after.mtimeMs===before.mtimeMs&&after.ctimeMs===before.ctimeMs&&after.nlink===1,'FILE_CHANGED');return data;
 }finally{fs.closeSync(fd);}
}
export function decodeBudgetDeploymentFrame(bytes:Buffer):unknown{
 check(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=MAX_FRAME,'FRAME_INVALID');
 const text=bytes.toString('utf8');check(Buffer.from(text).equals(bytes),'FRAME_INVALID');
 let value:unknown;try{value=JSON.parse(text);}catch{return fail('FRAME_INVALID');}
 check(text===JSON.stringify(value)+'\n','FRAME_INVALID');return value;
}
/** Fresh, already-private directory only. Never overwrite/remove retained files. */
export async function openManagedBudgetDeploymentControl(options:BudgetDeploymentOptions&{directory:string}){
 const {directory}=options,before=linuxDirectory(directory),socketPath=join(directory,SOCKET),descriptorPath=join(directory,DESCRIPTOR);
 check(identityValid(options.identity)&&Buffer.byteLength(socketPath)<=100&&fs.readdirSync(directory).length===0,'DIRECTORY_OR_IDENTITY_INVALID');
 const directoryFd=fs.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);
 const descriptor=JSON.stringify({version:1,authority:'SAME_OS_UID_DEPLOYMENT_ADMIN',socket:SOCKET,identity:options.identity,uid:before.uid,pid:process.pid})+'\n';
 const fd=fs.openSync(descriptorPath,fs.constants.O_CREAT|fs.constants.O_EXCL|fs.constants.O_WRONLY|fs.constants.O_NOFOLLOW,0o600);
 try{fs.writeFileSync(fd,descriptor);fs.fsyncSync(fd);}finally{fs.closeSync(fd);}
 fs.fsyncSync(directoryFd);const descriptorInode=inode(fs.lstatSync(descriptorPath));
 let socketInode:string|undefined,ready=false,stopping=false;
 let controller:ReturnType<typeof createManagedBudgetDeploymentController>|undefined;
 const clients=new Set<Socket>();
 const assertBoundary=()=>{
  check(linuxDirectory(directory).identity===before.identity&&inode(fs.fstatSync(directoryFd))===inode(fs.lstatSync(directory)),'DIRECTORY_CHANGED');
  const d=fs.lstatSync(descriptorPath);check(d.uid===before.uid&&(d.mode&0o7777)===0o600&&inode(d)===descriptorInode,'DESCRIPTOR_CHANGED');
  check(sha(readRegular(descriptorPath,2048))===sha(descriptor),'DESCRIPTOR_CHANGED');
  if(socketInode){const s=fs.lstatSync(socketPath);check(s.isSocket()&&!s.isSymbolicLink()&&s.nlink===1&&s.uid===before.uid&&(s.mode&0o7777)===0o600&&inode(s)===socketInode,'SOCKET_CHANGED');}
  check(fs.readdirSync(directory).sort().join(',')===(socketInode?[DESCRIPTOR,SOCKET].sort().join(','):DESCRIPTOR),'DIRECTORY_CONTENT_CHANGED');
 };
 const server=createServer({allowHalfOpen:true},socket=>{
  if(!ready||stopping||clients.size>=4){socket.destroy();return;}clients.add(socket);let bytes=Buffer.alloc(0),ended=false,invalid=false;
  socket.setTimeout(1000,()=>socket.destroy());socket.on('error',()=>{});socket.on('close',()=>clients.delete(socket));
  socket.on('data',chunk=>{const data=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);if(ended||bytes.length+data.length>MAX_FRAME){invalid=true;socket.destroy();return;}bytes=Buffer.concat([bytes,data]);});
  socket.on('end',()=>{if(invalid||socket.destroyed)return;ended=true;socket.setTimeout(12000,()=>socket.destroy());
   void (async()=>{try{const result=await controller!.dispatch(decodeBudgetDeploymentFrame(bytes)),reply=JSON.stringify(result)+'\n';
    check(Buffer.byteLength(reply)<=MAX_REPLY,'RESPONSE_SIZE');socket.end(reply);
   }catch{socket.end('{"ok":false,"code":"INVALID_FRAME"}\n');}})();});
 });
 server.on('error',()=>{ready=false;controller?.close();});
 try{assertBoundary();await new Promise<void>((yes,no)=>{server.once('error',no);server.listen({path:socketPath,readableAll:false,writableAll:false},()=>{server.off('error',no);yes();});});
  // chmod applies only to the socket just created inside an owner-only directory.
  fs.chmodSync(socketPath,0o600);socketInode=inode(fs.lstatSync(socketPath));assertBoundary();
  controller=createManagedBudgetDeploymentController({...options,assertBoundary});ready=true;
 }catch{controller?.close();for(const c of clients)c.destroy();if(server.listening)await new Promise<void>(done=>server.close(()=>done()));fs.closeSync(directoryFd);throw Error(prefix+'STARTUP_REJECTED');}
 let closed=false;
 return Object.freeze({descriptorPath,identity:options.identity,snapshot:controller.snapshot,
  async close(){if(closed)return;closed=true;stopping=true;ready=false;controller!.close();for(const c of clients)c.destroy();
   if(server.listening)await new Promise<void>(done=>server.close(()=>done()));fs.closeSync(directoryFd);}});
}

/** Explicit client: request/response contain public amounts and binding metadata only. */
export async function sendManagedBudgetDeploymentCommand(directory:string,request:BudgetDeploymentRequest):Promise<Record<string,unknown>>{
 const before=linuxDirectory(directory),socketPath=join(directory,SOCKET),s=fs.lstatSync(socketPath);
 check(s.isSocket()&&s.nlink===1&&s.uid===before.uid&&(s.mode&0o7777)===0o600,'CLIENT_SOCKET');
 const descriptorPath=join(directory,DESCRIPTOR),descriptor=fs.lstatSync(descriptorPath);
 check(descriptor.uid===before.uid&&(descriptor.mode&0o7777)===0o600,'CLIENT_DESCRIPTOR');
 const d=JSON.parse(readRegular(descriptorPath,2048).toString());check(sameIdentity(d.identity,request.identity)&&d.uid===before.uid&&d.socket===SOCKET,'CLIENT_IDENTITY');
 const bytes=Buffer.from(JSON.stringify(request)+'\n');decodeBudgetDeploymentFrame(bytes);
 return new Promise((yes,no)=>{const client=createConnection(socketPath);let out=Buffer.alloc(0);
  const timer=setTimeout(()=>client.destroy(Error(prefix+'CLIENT_TIMEOUT')),12000);
  client.on('connect',()=>client.end(bytes));client.on('error',()=>{clearTimeout(timer);no(Error(prefix+'CLIENT_FAILED'));});
  client.on('data',chunk=>{out=Buffer.concat([out,Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk)]);if(out.length>MAX_REPLY)client.destroy(Error(prefix+'CLIENT_SIZE'));});
  client.on('end',()=>{clearTimeout(timer);try{check(linuxDirectory(directory).identity===before.identity&&inode(fs.lstatSync(socketPath))===inode(s),'CLIENT_CHANGED');
   const text=out.toString('utf8'),value=JSON.parse(text);check(Buffer.from(text).equals(out)&&text===JSON.stringify(value)+'\n'&&record(value),'CLIENT_RESPONSE');yes(value);
  }catch{no(Error(prefix+'CLIENT_FAILED'));}});
 });
}

/** Called before the runtime opens protected inputs. This opts in to a new
 * per-boot private socket; env presence is configuration, never client authority. */
export function prepareBudgetDeploymentLaunch(env:Readonly<Record<string,string|undefined>>,packageRoot=process.cwd()){
 const enabled=env.VERORY_BUDGET_DEPLOYMENT_CONTROL_ENABLED;
 if(enabled===undefined||enabled==='0')return undefined;
 check(enabled==='1'&&env.VERORY_MANAGED_AI_BUDGET_ENABLED==='1','LAUNCH_CONFIG');
 check(process.platform==='linux'&&typeof process.getuid==='function','LINUX_REQUIRED');
 const root=resolve(packageRoot),manifest=join(root,'artifact.json');check(fs.realpathSync(root)===root,'ARTIFACT_PATH');
 const bootId=randomUUID();
 const actual=():BudgetDeploymentIdentity=>{
  const body=readRegular(manifest,2*1024*1024),value=JSON.parse(body.toString('utf8'));
  check(value.format===1&&value.deploymentProfile==='account-verification'&&typeof value.sourceRevision==='string'&&/^[a-f0-9]{40}$/.test(value.sourceRevision),'ARTIFACT_INVALID');
  const identity={serviceId:env.RENDER_SERVICE_ID!,instanceId:env.RENDER_INSTANCE_ID!,sourceSha:env.RENDER_GIT_COMMIT!,artifactSha256:sha(body),bootId};
  check(identityValid(identity)&&identity.serviceId===env.VERORY_VERIFICATION_TARGET_SERVICE_ID,'LAUNCH_IDENTITY');return Object.freeze(identity);
 };
 const identity=actual(),directory=fs.mkdtempSync('/tmp/myopic-budget-');
 const fd=fs.openSync(directory,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW);
 try{const s=fs.fstatSync(fd);check(s.isDirectory()&&s.uid===process.getuid!()&&inode(s)===inode(fs.lstatSync(directory)),'NEW_DIRECTORY');
  fs.fchmodSync(fd,0o700);check((fs.fstatSync(fd).mode&0o7777)===0o700,'NEW_DIRECTORY');fs.fsyncSync(fd);
 }finally{fs.closeSync(fd);}
 linuxDirectory(directory);return {directory,identity,readActualIdentity:actual};
}
