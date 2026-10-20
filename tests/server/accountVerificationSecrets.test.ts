import * as fs from 'fs';
import {stageManagedVerificationSecrets} from '../../src/server/accounts/accountVerificationSecrets';
type Node={kind:'file'|'dir'|'link';mode:bigint;uid:bigint;ino:bigint;nlink:bigint;data:Buffer;target?:string};
const authEmail='verory-auth-verifier@verory.iam.gserviceaccount.com',pubEmail='verory-play-billing@verory.iam.gserviceaccount.com';
const noFollowFlag=0x20000; // Linux O_NOFOLLOW for the virtual filesystem on any test host.
const env={RENDER:'true',VERORY_RENDER_SECRET_STAGING_AUTHORIZED:'1',VERORY_VERIFICATION_PHASE:'billing-only',VERORY_PLAY_PUBLISHER_EMAIL:pubEmail,VERORY_RTDN_PUSH_EMAIL:'verory-rtdn-push@verory.iam.gserviceaccount.com',GOOGLE_PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON:JSON.stringify({client_email:'integrity@another-project.iam.gserviceaccount.com'})};
const credential=(email:string)=>Buffer.from(JSON.stringify({type:'service_account',project_id:'verory',client_email:email,private_key:'BEGIN PRIVATE KEY synthetic fixture, never a credential'}));
function filesystem(){
 const nodes=new Map<string,Node>(),handles=new Map<number,Node>();let inode=1n,fd=10;
 const error=(code:string)=>Object.assign(Error(code),{code});
 const put=(path:string,kind:Node['kind'],data=Buffer.alloc(0),mode=0o600,uid=1000,target?:string)=>{const n={kind,data:Buffer.from(data),mode:BigInt(mode),uid:BigInt(uid),ino:inode++,nlink:1n,target};nodes.set(path,n);return n;};
 const get=(p:string)=>{const n=nodes.get(p);if(!n)throw error('ENOENT');return n;};
 const stat=(n:Node)=>({mode:n.mode,uid:n.uid,ino:n.ino,dev:1n,nlink:n.nlink,size:BigInt(n.data.length),mtimeNs:1n,isFile:()=>n.kind==='file',isDirectory:()=>n.kind==='dir',isSymbolicLink:()=>n.kind==='link'} as fs.BigIntStats);
 const version='/managed/..2026_10_17_00_00_00.1';
 put('/managed','dir',undefined,0o777,0);put(version,'dir',undefined,0o755,0);put('/data','dir',undefined,0o755,0);
 const names=['verory-auth-verifier.json','verory-publisher.json','verory-subscription.hex'];
 for(const [i,name] of names.entries()){const p=version+'/'+name;put(p,'file',i===0?credential(authEmail):i===1?credential(pubEmail):Buffer.from('0123456789abcdef'.repeat(4)+'\n'),0o640,0);put('/managed/'+name,'link',undefined,0o777,0,p);}
 const hooks:{onOpen?:(p:string)=>void;onLink?:(p:string)=>void;shortWrites?:boolean;mountInfo?:string}={};
 const io={
  readFileSync:(p:string)=>{if(p!=='/proc/self/mountinfo')throw error('UNEXPECTED_READ');return hooks.mountInfo??'1 0 0:1 / /managed ro,relatime - tmpfs tmpfs rw\n';},
  lstatSync:(p:string)=>stat(get(p)),realpathSync:(p:string)=>{const n=get(p);return n.kind==='link'?n.target!:p;},
  mkdirSync:(p:string,o:{mode:number})=>{if(nodes.has(p))throw error('EEXIST');put(p,'dir',undefined,o.mode);},
  openSync:(p:string,flags:number,mode?:number)=>{hooks.onOpen?.(p);let n=nodes.get(p);if(n&&flags&fs.constants.O_EXCL)throw error('EEXIST');if(!n){if(!(flags&fs.constants.O_CREAT))throw error('ENOENT');n=put(p,'file',undefined,mode);}
   if(n.kind==='link')throw error('ELOOP');if(!(flags&noFollowFlag))throw Error('NOFOLLOW_REQUIRED');handles.set(++fd,n);return fd;},
  fstatSync:(h:number)=>stat(handles.get(h)!),readSync:(h:number,b:Buffer,o:number,l:number,p:number)=>{const data=handles.get(h)!.data;return data.copy(b,o,p,Math.min(p+l,data.length));},
  writeSync:(h:number,b:Buffer,o:number,l:number)=>{const n=hooks.shortWrites?Math.min(l,7):l;const f=handles.get(h)!;f.data=Buffer.concat([f.data,b.subarray(o,o+n)]);return n;},
  closeSync:(h:number)=>{handles.delete(h);},fsyncSync:()=>{},
  linkSync:(s:string,d:string)=>{hooks.onLink?.(d);if(nodes.has(d))throw error('EEXIST');const n=get(s);n.nlink++;nodes.set(d,n);},
  unlinkSync:(p:string)=>{const n=get(p);n.nlink--;nodes.delete(p);},
 } as unknown as NonNullable<Parameters<typeof stageManagedVerificationSecrets>[1]>['io'];
 const options={io,noFollowFlag,platform:'linux',uid:1000,sourceUid:0,managedRoot:'/managed',storeRoot:'/data/store'};
 const run=(changes:Record<string,string|undefined>={})=>stageManagedVerificationSecrets({...env,...changes},options);
 const destination=(i:number)=>'/data/store/secrets/'+names[i];
 return {nodes,put,get,hooks,run,options,destination,source:(i:number)=>version+'/'+names[i],addReport:()=>{const p=version+'/verory-ai-reports.hex';put(p,'file',Buffer.from('fedcba9876543210'.repeat(4)+'\n'),0o640,0);put('/managed/verory-ai-reports.hex','link',undefined,0o777,0,p);return p;}};
}
test('managed read-only links become owner-only regular files; retry preserves the same keys and source bytes',()=>{
 const f=filesystem(),before=f.get(f.source(0)).data.toString();f.hooks.shortWrites=true;f.run();
 expect(f.get('/data/store').mode).toBe(0o700n);expect(f.get('/data/store/secrets').mode).toBe(0o700n);
 const inodes=[0,1,2].map(i=>f.get(f.destination(i)).ino);for(let i=0;i<3;i++)expect(f.get(f.destination(i))).toMatchObject({kind:'file',mode:0o600n,uid:1000n,nlink:1n});
 f.run();expect([0,1,2].map(i=>f.get(f.destination(i)).ino)).toEqual(inodes);expect(f.get(f.source(0)).data.toString()).toBe(before);expect([...f.nodes.keys()].some(p=>p.endsWith('.tmp'))).toBe(false);
});
test('default-off performs no filesystem work; opt-in is restricted to Render billing-only Linux',()=>{
 const f=filesystem();f.run({VERORY_RENDER_SECRET_STAGING_AUTHORIZED:'0'});expect(f.nodes.has('/data/store')).toBe(false);
 for(const c of [{RENDER:'false'},{VERORY_VERIFICATION_PHASE:'bootstrap'},{VERORY_VERIFICATION_PHASE:'ai-approved',VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'0'}])expect(()=>f.run(c)).toThrow('VERIFICATION_SECRET_STAGING_INVALID');
 expect(()=>stageManagedVerificationSecrets(env,{...f.options,platform:'win32'})).toThrow('VERIFICATION_SECRET_STAGING_INVALID');
 for(const noFollowFlag of [0,-1,NaN])expect(()=>stageManagedVerificationSecrets(env,{...f.options,noFollowFlag})).toThrow('VERIFICATION_SECRET_STAGING_INVALID');
});
test.each(['source-owner','source-world-readable','source-writable','source-hardlink','source-is-symlink','source-oversized','version-writable','managed-owner','managed-symlink','writable-mount','missing-mount','nested-mount','escape','wrong-name','non-projection','auth-project','auth-principal','publisher-principal','identity-reuse','bad-json','bad-key','constant-key'])(
 'rejects unsafe source or identity before creating a private directory: %s',kind=>{
 const f=filesystem(),n=f.get(f.source(0));
 switch(kind){
  case 'source-owner':n.uid=1000n;break;case 'source-world-readable':n.mode=0o644n;break;case 'source-writable':n.mode=0o660n;break;case 'source-hardlink':n.nlink=2n;break;
  case 'source-is-symlink':n.kind='link';break;case 'source-oversized':n.data=Buffer.alloc(32769);break;
  case 'version-writable':f.get('/managed/..2026_10_17_00_00_00.1').mode=0o775n;break;case 'managed-owner':f.get('/managed').uid=1000n;break;case 'managed-symlink':f.get('/managed').kind='link';break;
  case 'writable-mount':f.hooks.mountInfo='1 0 0:1 / /managed rw - tmpfs tmpfs rw\n';break;case 'missing-mount':f.hooks.mountInfo='';break;case 'nested-mount':f.hooks.mountInfo='1 0 0:1 / /managed ro - tmpfs tmpfs rw\n2 1 0:2 / /managed/nested rw - tmpfs tmpfs rw\n';break;
  case 'escape':f.get('/managed/verory-auth-verifier.json').target='/elsewhere/verory-auth-verifier.json';break;
  case 'wrong-name':f.get('/managed/verory-auth-verifier.json').target=f.source(1);break;
  case 'non-projection':f.get('/managed/verory-auth-verifier.json').kind='file';break;
  case 'auth-project':n.data=Buffer.from(credential(authEmail).toString().replace('"verory"','"other"'));break;
  case 'auth-principal':n.data=credential(pubEmail);break;case 'publisher-principal':f.get(f.source(1)).data=credential(authEmail);break;
  case 'identity-reuse':expect(()=>f.run({VERORY_RTDN_PUSH_EMAIL:pubEmail})).toThrow('VERIFICATION_SECRET_STAGING_INVALID');expect(f.nodes.has('/data/store')).toBe(false);return;
  case 'bad-json':n.data=Buffer.from('{synthetic malformed');break;case 'bad-key':f.get(f.source(2)).data=Buffer.from('not a key');break;case 'constant-key':f.get(f.source(2)).data=Buffer.from('00'.repeat(32));break;
 }
 expect(()=>f.run()).toThrow('VERIFICATION_SECRET_STAGING_INVALID');expect(f.nodes.has('/data/store')).toBe(false);
});
test.each(['directory-link','directory-owner','directory-mode','file-link','file-hardlink','file-mode','file-owner','changed-source'])(
 'existing private keys are never replaced or permission-repaired: %s',kind=>{
 const f=filesystem();f.run();const n=f.get(f.destination(0)),before=Buffer.from(n.data),inode=n.ino;
 switch(kind){case 'directory-link':f.get('/data/store/secrets').kind='link';break;case 'directory-owner':f.get('/data/store/secrets').uid=0n;break;case 'directory-mode':f.get('/data/store/secrets').mode=0o755n;break;
 case 'file-link':n.kind='link';break;case 'file-hardlink':n.nlink=2n;break;case 'file-mode':n.mode=0o640n;break;case 'file-owner':n.uid=0n;break;case 'changed-source':f.get(f.source(0)).data=Buffer.from(credential(authEmail).toString().replace('fixture','different fixture'));break;}
 expect(()=>f.run()).toThrow('VERIFICATION_SECRET_STAGING_INVALID');expect(f.get(f.destination(0)).data).toEqual(before);expect(f.get(f.destination(0)).ino).toBe(inode);
});
test('source replacement between lstat and open is detected without copying bytes',()=>{const f=filesystem();f.hooks.onOpen=p=>{if(p===f.source(0))f.get(p).ino+=1000n;};expect(()=>f.run()).toThrow('VERIFICATION_SECRET_STAGING_INVALID');expect(f.nodes.has('/data/store')).toBe(false);});
test('racing destination creation is preserved; only this attempt\'s new files and temp files are removed',()=>{
 const f=filesystem();f.hooks.onLink=p=>{if(p===f.destination(1))f.put(p,'file',Buffer.from('synthetic concurrent existing key'));};
 expect(()=>f.run()).toThrow('VERIFICATION_SECRET_STAGING_INVALID');expect(f.nodes.has(f.destination(0))).toBe(false);expect(f.get(f.destination(1)).data.toString()).toBe('synthetic concurrent existing key');expect([...f.nodes.keys()].some(p=>p.endsWith('.tmp'))).toBe(false);
});

test('report key staging is explicit, distinct, private and stable; unrelated existing keys retain their inodes',()=>{
 const f=filesystem();f.run();const original=[0,1,2].map(i=>f.get(f.destination(i)).ino);f.addReport();
 const config={VERORY_AI_REPORTS_ENABLED:'1',VERORY_AI_REPORT_KEY_FILE:'/var/data/verory-account-verification/secrets/verory-ai-reports.hex'};
 f.run(config);const dest='/data/store/secrets/verory-ai-reports.hex',n=f.get(dest),inode=n.ino;
 expect(n).toMatchObject({kind:'file',mode:0o600n,uid:1000n,nlink:1n});f.run(config);expect(f.get(dest).ino).toBe(inode);
 expect([0,1,2].map(i=>f.get(f.destination(i)).ino)).toEqual(original);
});
test.each(['missing','reuse','constant','path','changed'])('report staging rejects %s without replacing any existing key',kind=>{
 const f=filesystem();f.run();const source=f.addReport(),config={VERORY_AI_REPORTS_ENABLED:'1',VERORY_AI_REPORT_KEY_FILE:'/var/data/verory-account-verification/secrets/verory-ai-reports.hex'};
 if(kind==='missing')f.nodes.delete(source);
 if(kind==='reuse')f.get(source).data=Buffer.from(f.get(f.source(2)).data);
 if(kind==='constant')f.get(source).data=Buffer.from('aa'.repeat(32));
 if(kind==='path')config.VERORY_AI_REPORT_KEY_FILE='/etc/secrets/verory-ai-reports.hex';
 if(kind==='changed'){f.run(config);f.get(source).data=Buffer.from('012345abcdef9876'.repeat(4));}
 const prior=[0,1,2].map(i=>f.get(f.destination(i)).ino);
 expect(()=>f.run(config)).toThrow('VERIFICATION_SECRET_STAGING_INVALID');
 expect([0,1,2].map(i=>f.get(f.destination(i)).ino)).toEqual(prior);
});


const aiStage={VERORY_VERIFICATION_PHASE:'ai-approved',VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED:'1',OPENAI_UPSTREAM_MODE:'live',OPENAI_LIVE_AUTHORIZED:'1',OPENAI_API_KEY:'synthetic-test-not-a-key',VERORY_AI_RESULT_KEY_FILE:'/var/data/verory-account-verification/secrets/verory-ai-results.hex'};
function addResult(f:ReturnType<typeof filesystem>){const p='/managed/..2026_10_17_00_00_00.1/verory-ai-results.hex';f.put(p,'file',Buffer.from('13579bdf02468ace'.repeat(4)),0o640,0);f.put('/managed/verory-ai-results.hex','link',undefined,0o777,0,p);return p;}
test('explicit AI staging adds a distinct stable result key and preserves all billing/report keys',()=>{
 const f=filesystem(),reports={VERORY_AI_REPORTS_ENABLED:'1',VERORY_AI_REPORT_KEY_FILE:'/var/data/verory-account-verification/secrets/verory-ai-reports.hex'};
 f.addReport();f.run(reports);const prior=[0,1,2].map(i=>f.get(f.destination(i)).ino),report=f.get('/data/store/secrets/verory-ai-reports.hex').ino;
 addResult(f);f.run({...reports,...aiStage});const dest='/data/store/secrets/verory-ai-results.hex',inode=f.get(dest).ino;f.run({...reports,...aiStage});
 expect(f.get(dest)).toMatchObject({ino:inode,mode:0o600n,uid:1000n,nlink:1n});expect([0,1,2].map(i=>f.get(f.destination(i)).ino)).toEqual(prior);expect(f.get('/data/store/secrets/verory-ai-reports.hex').ino).toBe(report);
});
test.each(['missing','subscription-reuse','report-reuse','constant','path','changed','unapproved'])('AI result staging rejects %s without replacing existing keys',kind=>{
 const f=filesystem(),reports={VERORY_AI_REPORTS_ENABLED:'1',VERORY_AI_REPORT_KEY_FILE:'/var/data/verory-account-verification/secrets/verory-ai-reports.hex'};f.addReport();f.run(reports);const p=addResult(f),config={...reports,...aiStage};
 if(kind==='missing')f.nodes.delete(p);if(kind==='subscription-reuse')f.get(p).data=Buffer.from(f.get(f.source(2)).data);if(kind==='report-reuse')f.get(p).data=Buffer.from(f.get('/data/store/secrets/verory-ai-reports.hex').data);if(kind==='constant')f.get(p).data=Buffer.from('bb'.repeat(32));if(kind==='path')config.VERORY_AI_RESULT_KEY_FILE='/etc/secrets/verory-ai-results.hex';if(kind==='unapproved')config.VERORY_ACCOUNT_AI_EXECUTION_AUTHORIZED='0';if(kind==='changed'){f.run(config);f.get(p).data=Buffer.from('2468ace013579bdf'.repeat(4));}
 const prior=[0,1,2].map(i=>f.get(f.destination(i)).ino);expect(()=>f.run(config)).toThrow('VERIFICATION_SECRET_STAGING_INVALID');expect([0,1,2].map(i=>f.get(f.destination(i)).ino)).toEqual(prior);
});
