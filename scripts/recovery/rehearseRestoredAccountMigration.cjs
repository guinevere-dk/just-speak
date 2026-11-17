'use strict';
// Fixed Account copy-only rehearsal. Never starts a server, provider, scheduler,
// settlement worker or application. Originals are held/copied by the PS wrapper.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process'),Module=require('node:module'),util=require('node:util');
const ROOT=path.resolve(__dirname,'../..');
const OLD='4e1b54c6ebf53bd7ef6f347be3e65441c829563e',SOURCE='6c3a100f5460327df8eea21f5003dc516e63fe90',TARGET='e070fde59ba363937a70cf569260d6bdb8c0f016';
const OLD_ARTIFACT='e0e6de099471857a28ee11c9d439729d1c09698ba8f6fbfa7e16417e462a82b1',NEW_ARTIFACT='322c1a7a43ec380010a7f5478d5e20269d62f510a149ae96f3058ed0a8457177';
const GENERATION='pc-20261116t020530-451a828b',CUTOVER=1796050800000;
const RECEIPT_SHA='bc6aebdb9715f560bb3f2366891b90607bbe87ceee7e449beb47957cc09e63d7',RESTORE_SHA='7f2ba0cdacdaf11283855edbc73c4d3aaf11c6f5a19a6f9ab8973dc144d7afed';
const DATABASES=['account-ai','account-deletions','account-service','accounts','ai-reports','allowances','credit-packs','gateway','operations','subscription-sales','subscriptions'].map(n=>n+'.sqlite');
const TABLES={
 'credit-packs':['credit_accounts','credit_purchases','credit_revocations','credit_jobs'],
 'account-ai':['ai_flows','ai_stages','ai_expired_stages'],
 'account-deletions':['account_deletion_requests'],
 subscriptions:['billing_accounts','billing_subscriptions'],
};
const NEXT_TABLES={
 'credit-packs':[...TABLES['credit-packs'],'credit_recoveries','credit_free_policy','credit_free_windows'],
 'account-ai':[...TABLES['account-ai'],'ai_settlements'],
 'account-deletions':[...TABLES['account-deletions'],'account_deletion_journal','deletion_watermark'],
 subscriptions:[...TABLES.subscriptions,'billing_revocations'],
};
const VERSIONS={'credit-packs':1,'account-ai':2,'account-deletions':1,subscriptions:1};
const NEXT_VERSIONS={'credit-packs':3,'account-ai':3,'account-deletions':3,subscriptions:2};
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const fail=code=>{throw Error('ACCOUNT_MIGRATION_'+code);};
const ok=(value,code)=>{if(!value)fail(code);};
const exact=(object,keys,code='SHAPE')=>ok(object&&typeof object==='object'&&!Array.isArray(object)&&Object.getPrototypeOf(object)===Object.prototype&&Object.keys(object).sort().join('|')===[...keys].sort().join('|'),code);
const eq=(a,b,code)=>ok(util.isDeepStrictEqual(a,b),code);
const decode=(text,max)=>{ok(typeof text==='string'&&text.length<=Math.ceil(max/3)*4+4,'FRAME');const b=Buffer.from(text,'base64');ok(b.length<=max&&b.toString('base64')===text,'FRAME');return b;};
const canonical=value=>JSON.parse(value.toString('utf8'));
function regular(file,max){const s=fs.lstatSync(file);ok(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1&&s.size<=max&&fs.realpathSync.native(file)===file,'FILE_BOUNDARY');return s;}
function directory(target){ok(path.isAbsolute(target)&&path.resolve(target)===target,'PATH');for(let at=target;;at=path.dirname(at)){const s=fs.lstatSync(at);ok(s.isDirectory()&&!s.isSymbolicLink(),'DIRECTORY_BOUNDARY');if(path.dirname(at)===at)break;}ok(fs.realpathSync.native(target)===target,'DIRECTORY_BOUNDARY');}
function readPublic(file,max){regular(file,max);return fs.readFileSync(file);}
function offlineBoundary(){
 let attempts=0;const replacements=[];const deny=()=>{attempts++;fail('NETWORK_FORBIDDEN');};
 const replace=(object,key)=>{const prior=object[key];object[key]=deny;replacements.push(()=>{object[key]=prior;});};
 replace(global,'fetch');for(const [name,keys] of [['http',['request','get']],['https',['request','get']],['net',['connect','createConnection']],['tls',['connect']],['dns',['lookup','resolve']],['dgram',['createSocket']]]){
  const api=require(name);for(const key of keys)replace(api,key);
 }
 replace(require('net').Socket.prototype,'connect');
 return {count:()=>attempts,close:()=>replacements.reverse().forEach(restore=>restore())};
}
/** Public Git objects only. No checkout/build/index, hooks, credentials or network. */
function publicLoaders(gitExecutable){
 ok(path.isAbsolute(gitExecutable)&&path.basename(gitExecutable).toLowerCase()===(process.platform==='win32'?'git.exe':'git'),'GIT_PATH');
 // The installed public MSIX Git executable has package-manager hard links.
 // Single-link constraints remain mandatory for every data/helper input.
 const executable=fs.lstatSync(gitExecutable);ok(executable.isFile()&&!executable.isSymbolicLink()&&executable.size<=32*1024*1024&&fs.realpathSync.native(gitExecutable)===gitExecutable,'GIT_PATH');
 const git=(commit,file)=>{
  ok([OLD,TARGET,SOURCE].includes(commit)&&/^[A-Za-z0-9_./-]+$/.test(file)&&!file.includes('..'),'PUBLIC_CODE_PATH');
  return cp.execFileSync(gitExecutable,['--no-pager','-c','core.fsmonitor=false','show',commit+':'+file],{cwd:ROOT,windowsHide:true,timeout:10000,maxBuffer:8*1024*1024,
   env:{SystemRoot:process.env.SystemRoot||'',WINDIR:process.env.SystemRoot||'',PATH:path.dirname(gitExecutable),GIT_OPTIONAL_LOCKS:'0',GIT_NO_REPLACE_OBJECTS:'1',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null'}});
 };
 const release=(commit,pin)=>{
  const bytes=git(commit,'artifact.json');ok(hash(bytes)===pin,'ARTIFACT_PIN');const manifest=canonical(bytes),cache=new Map();
  ok(manifest.deploymentProfile==='account-verification','ARTIFACT_PROFILE');if(commit===TARGET)ok(manifest.sourceRevision===SOURCE,'SOURCE_PIN');
  const load=file=>{if(cache.has(file))return cache.get(file).exports;ok(file.startsWith('app/')&&file.endsWith('.js')&&manifest.files[file],'MODULE_ALLOWLIST');
   const bytes=git(commit,file);ok(hash(bytes)===manifest.files[file],'MODULE_HASH');const filename=path.join(ROOT,'artifacts','account-migration-virtual-'+commit,file),m=new Module(filename,module);
   m.filename=filename;m.paths=Module._nodeModulePaths(ROOT);cache.set(file,m);
   m.require=spec=>{if(spec.startsWith('.')){const stem=path.posix.normalize(path.posix.join(path.posix.dirname(file),spec));return load(manifest.files[stem+'.js']?stem+'.js':stem+'/index.js');}
    ok(Module.isBuiltin(spec)||spec==='better-sqlite3','MODULE_DEPENDENCY');return Module.prototype.require.call(m,spec);};
   m._compile(bytes.toString('utf8'),filename);return m.exports;
  };
  return {Credit:load('app/src/server/billing/creditPackLedger.js').SqliteCreditPackLedger,Ai:load('app/src/server/accounts/accountAiResults.js').SqliteAccountAiResults,
   Requests:load('app/src/server/accounts/accountDeletionRequests.js').SqliteAccountDeletionRequests,Subscriptions:load('app/src/server/billing/subscriptionStore.js').SqliteSubscriptionStore};
 };
 const recoveryCache=new Map(),ts=require('typescript');
 const recovery=name=>{if(recoveryCache.has(name))return recoveryCache.get(name).exports;ok(['encryptedSnapshot','recoveryKeyEnvelope','windowsPrivateRestore'].includes(name),'RECOVERY_MODULE');
  const file='scripts/recovery/'+name+'.ts',bytes=git(SOURCE,file),filename=path.join(__dirname,name+'.ts'),m=new Module(filename,module);m.filename=filename;m.paths=Module._nodeModulePaths(__dirname);recoveryCache.set(name,m);
  m.require=spec=>{if(spec.startsWith('./'))return recovery(spec.slice(2));ok(['crypto','fs','path','stream','stream/promises','child_process','better-sqlite3'].includes(spec),'RECOVERY_DEPENDENCY');return Module.prototype.require.call(m,spec);};
  m._compile(ts.transpileModule(bytes.toString('utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);return m.exports;
 };
 return {old:release(OLD,OLD_ARTIFACT),candidate:release(TARGET,NEW_ARTIFACT),recovery,git};
}
function validateInput(input){
 exact(input,['version','mode','sourceGeneration','attemptDirectory','metadataBase64','publicReceiptBase64','restoreCompleteBase64','nowMs','cutoverAtMs','keyDocumentBase64','powershell','helperSha256','gitExecutable','syntheticRoot']);
 ok(input.version===1&&['windows-private','synthetic-only'].includes(input.mode)&&input.sourceGeneration===GENERATION&&input.cutoverAtMs===CUTOVER,'INPUT_BINDING');
 ok(Number.isSafeInteger(input.nowMs)&&input.nowMs>=Date.parse('2026-11-01T00:00:00+09:00')&&input.nowMs<CUTOVER,'CLOCK');
 let restoreRoot,cipherRoot;
 if(input.mode==='windows-private'){ok(process.platform==='win32'&&input.syntheticRoot==='','WINDOWS_REQUIRED');restoreRoot='C:\\MyOPIcRestoreChecks';cipherRoot='C:\\MyOPIcBackups\\server';}
 else {ok(path.dirname(input.syntheticRoot)===path.join(ROOT,'artifacts')&&/^account-migration-test-[a-f0-9]{32}$/.test(path.basename(input.syntheticRoot)),'SYNTHETIC_SCOPE');directory(input.syntheticRoot);restoreRoot=path.join(input.syntheticRoot,'restore');cipherRoot=path.join(input.syntheticRoot,'server');}
 ok(path.dirname(input.attemptDirectory)===restoreRoot&&/^account-migration-e070fde-[a-f0-9]{32}$/.test(path.basename(input.attemptDirectory)),'ATTEMPT_PATH');
 directory(input.attemptDirectory);eq(fs.readdirSync(input.attemptDirectory).sort(),['candidate','reference'],'ATTEMPT_CONTENTS');
 const publicBytes=decode(input.publicReceiptBase64,8192),metadataBytes=decode(input.metadataBase64,131072),completionBytes=decode(input.restoreCompleteBase64,131072);
 if(input.mode==='windows-private')ok(hash(publicBytes)===RECEIPT_SHA&&hash(completionBytes)===RESTORE_SHA,'INDEPENDENT_RECEIPT_PIN');
 const receipt=canonical(publicBytes),metadata=canonical(metadataBytes),completion=canonical(completionBytes);
 exact(receipt,['status','generation','sourceSha','metadataSha256','captureReceiptSha256','baselineSha256','snapshotReceiptSha256','keyEnvelopeSha256','databaseCount','dataKeyCount','bytes','rows','archiveBytes','archiveSha256']);
 ok(receipt.status==='ACCOUNT_PACKAGE_ENCRYPTED'&&receipt.generation===GENERATION&&receipt.sourceSha===OLD&&receipt.databaseCount===11&&receipt.dataKeyCount===3,'CAPTURE_BINDING');
 ok(hash(metadataBytes)===receipt.metadataSha256&&metadata.version===1&&metadata.role==='account'&&metadata.generation===GENERATION&&metadata.sourceSha===OLD,'METADATA_BINDING');
 const baseline=metadata.baseline;ok(baseline&&baseline.generation===GENERATION&&baseline.sourceSha===OLD&&baseline.snapshotReceiptSha256===receipt.snapshotReceiptSha256,'BASELINE_BINDING');
 ok(metadata.trustedBaselineSha256===receipt.baselineSha256&&metadata.trustedReceiptSha256===receipt.snapshotReceiptSha256,'BASELINE_DIGEST');
 eq(baseline.files.map(f=>f.file).sort(),DATABASES,'BASELINE_FILES');
 ok(Number.isSafeInteger(receipt.bytes)&&receipt.bytes>0&&receipt.bytes<=64*1024*1024&&baseline.files.reduce((n,f)=>n+f.bytes,0)===receipt.bytes,'BASELINE_SIZE');
 for(const f of baseline.files)ok(Number.isSafeInteger(f.bytes)&&f.bytes>0&&f.bytes<=64*1024*1024&&/^[a-f0-9]{64}$/.test(f.sha256),'BASELINE_FILE');
 exact(completion,['version','status','snapshotReceiptSha256','baselineSha256','fileCount','plaintextBytes','privacy','productionApproval','applicationStarted','independentFreshnessVerified']);
 ok(completion.version===1&&completion.status==='OFFLINE_SQLITE_RESTORE_VERIFIED'&&completion.snapshotReceiptSha256===receipt.snapshotReceiptSha256&&completion.baselineSha256===receipt.baselineSha256&&completion.fileCount===11&&completion.plaintextBytes===receipt.bytes&&completion.privacy===input.mode&&completion.productionApproval===false&&completion.applicationStarted===false&&completion.independentFreshnessVerified===false,'RESTORE_BINDING');
 // Completion bytes are independently pinned in actual mode; never accept a
 // self-reported successful SQLite open as authority for the original copy.
 const envelope=metadata.keyEnvelope;ok(envelope&&envelope.trustedSha256===receipt.keyEnvelopeSha256&&envelope.binding.generation===GENERATION&&envelope.binding.sourceSha===OLD,'ENVELOPE_BINDING');
 eq(envelope.expectedKeys.map(k=>k.family).sort(),['billing','reports','results'],'KEY_FAMILIES');
 const copies=['reference','candidate'].map(name=>path.join(input.attemptDirectory,name));
 for(const copy of copies){directory(copy);eq(fs.readdirSync(copy).sort(),DATABASES,'COPY_FILES');for(const f of baseline.files){const file=path.join(copy,f.file);regular(file,64*1024*1024);ok(fs.statSync(file).size===f.bytes&&hash(fs.readFileSync(file))===f.sha256,'COPY_HASH');}}
 return {receipt,metadata,baseline,envelope,copies,restoreRoot,cipherRoot};
}
function snapshot(directory,tables){
 const Database=require('better-sqlite3'),result={};
 for(const [file,names] of Object.entries(tables)){const db=new Database(path.join(directory,file+'.sqlite'),{readonly:true,fileMustExist:true,timeout:500});
  try{db.pragma('trusted_schema=OFF');db.pragma('query_only=ON');db.pragma('temp_store=MEMORY');ok(db.pragma('integrity_check(1)',{simple:true})==='ok'&&!db.prepare('PRAGMA foreign_key_check').get(),'SQLITE_INTEGRITY');
   const data={};for(const name of names){const count=db.prepare('SELECT count(*) n FROM '+name).get().n;ok(Number.isSafeInteger(count)&&count<=100000,'ROW_LIMIT');data[name]=db.prepare('SELECT * FROM '+name+' ORDER BY rowid').all();}
   result[file]={version:db.pragma('user_version',{simple:true}),tables:data};
  }finally{db.close();}
 }
 return result;
}
function openStores(release,directory,keys,now,managed){
 const opened=[];try{
  const credit=new release.Credit(path.join(directory,'credit-packs.sqlite'),directory,keys.billing,now,undefined,false,managed?{kind:'kst-calendar-v1',cutoverAtMs:CUTOVER}:undefined);opened.push(credit);
  const ai=new release.Ai(path.join(directory,'account-ai.sqlite'),directory,keys.results,86400000,now);opened.push(ai);
  const requests=new release.Requests(path.join(directory,'account-deletions.sqlite'),directory,now);opened.push(requests);
  const subscriptions=new release.Subscriptions(path.join(directory,'subscriptions.sqlite'),directory,keys.billing,now);opened.push(subscriptions);
  return {credit,ai,requests,subscriptions,close(){while(opened.length)opened.pop().close();}};
 }catch(error){while(opened.length)opened.pop().close();throw error;}
}
function diskState(directory,file){return Object.fromEntries(['','-wal','-shm','-journal'].map(suffix=>{const at=path.join(directory,file+'.sqlite'+suffix);return[suffix,fs.existsSync(at)?hash(readPublic(at,64*1024*1024)):null];}));}
function checkNewJournal(initial,current,now){
 const ai=initial['account-ai'].tables,journal=current['account-ai'].tables.ai_settlements;ok(journal.length===ai.ai_flows.length,'AI_JOURNAL_COUNT');
 for(const flow of ai.ai_flows){const row=journal.find(r=>r.account_id===flow.account_id&&r.job_id===flow.job_id);ok(row&&row.created_at===now&&row.applied===0&&row.outcome===null,'AI_PENDING_PRESERVATION');
  const expired=ai.ai_stages.find(s=>s.account_id===flow.account_id&&s.job_id===flow.job_id&&s.operation===flow.final_operation&&s.state==='retained'&&s.expires_at<=now);
  if(expired)ok(row.decision==='commit'&&row.result_id===expired.result_id&&row.sha256===expired.sha256,'EXPIRED_FINAL_RECEIPT');else ok(row.decision==='open','AI_PENDING_CHANGED');
 }
 const d=current['account-deletions'].tables;ok(d.account_deletion_journal.length===0&&d.deletion_watermark.length===1&&d.deletion_watermark[0].history==='legacy-unknown'&&d.deletion_watermark[0].completed_count===0,'DELETION_HISTORY');
 const c=current['credit-packs'].tables;ok(c.credit_recoveries.length===0&&c.credit_free_windows.length===0&&c.credit_free_policy.length===1&&c.credit_free_policy[0].cutover_at===CUTOVER,'CREDIT_POLICY');
 ok(current.subscriptions.tables.billing_revocations.length===0,'SUBSCRIPTION_REVOCATIONS');
}
async function main(input){
 const guard=offlineBoundary();let wrapping,snapshotKey,keyBytes,oldStores,newStores;let phase='PUBLIC_BINDING';
 try{
  const checked=validateInput(input),loaders=publicLoaders(input.gitExecutable),recovery=loaders.recovery('encryptedSnapshot');
  ok(recovery.snapshotRestoreBaselineSha256(checked.baseline)===checked.receipt.baselineSha256,'BASELINE_HASH');
  let readBoundary,copyBoundary;
  if(input.mode==='windows-private'){
   const helper=path.join(__dirname,'windowsRestoreBoundary.ps1'),bytes=readPublic(helper,32768),committed=loaders.git(SOURCE,'scripts/recovery/windowsRestoreBoundary.ps1');
   ok(hash(bytes)===input.helperSha256&&bytes.toString().replace(/\r\n/g,'\n')===committed.toString().replace(/\r\n/g,'\n'),'BOUNDARY_SOURCE');
   const win=loaders.recovery('windowsPrivateRestore');const options={powershell:input.powershell,helper,trustedHelperSha256:input.helperSha256,executionMode:'windows-private'};
   readBoundary=win.createWindowsPrivateRestoreBoundary({...options,root:checked.cipherRoot});copyBoundary=win.createWindowsPrivateRestoreBoundary({...options,root:checked.restoreRoot});
   for(const dir of checked.copies){await copyBoundary.assertPath(dir,true);for(const name of DATABASES)await copyBoundary.assertPath(path.join(dir,name),false);}
  }
  const initial=snapshot(checked.copies[0],TABLES);eq(snapshot(checked.copies[1],TABLES),initial,'COPY_ROWS');
  eq(Object.fromEntries(Object.entries(initial).map(([name,v])=>[name,v.version])),VERSIONS,'OLD_VERSIONS');
  phase='KEY_ENVELOPE';keyBytes=decode(input.keyDocumentBase64,2048);input.keyDocumentBase64='';const document=canonical(keyBytes);
  exact(document,['generation','kind','mode','purpose','snapshotKeyBase64','version','wrappingKeyBase64'],'KEY_DOCUMENT');
  ok(document.generation===GENERATION&&document.kind==='myopic-recovery-keys-v1'&&document.version===1&&document.purpose==='OFFLINE_RECOVERY_PHONE_COPY'&&document.mode===(input.mode==='windows-private'?'production-preparation':'synthetic-only'),'KEY_DOCUMENT');
  snapshotKey=decode(document.snapshotKeyBase64,32);wrapping=decode(document.wrappingKeyBase64,32);document.snapshotKeyBase64='';document.wrappingKeyBase64='';ok(snapshotKey.length===32&&wrapping.length===32&&!snapshotKey.equals(wrapping),'KEY_DOCUMENT');
  const envelope=loaders.recovery('recoveryKeyEnvelope'),cipherFile=path.join(checked.cipherRoot,GENERATION,'account','keys.enc');
  const result=await envelope.withOpenedRecoveryKeys({file:cipherFile,wrappingKey:wrapping,binding:checked.envelope.binding,expectedKeys:checked.envelope.expectedKeys,trustedSha256:checked.receipt.keyEnvelopeSha256,
   mode:input.mode, ...(readBoundary?{windowsBoundary:readBoundary}:{})},async materials=>{
   eq(materials.map(k=>k.family).sort(),['billing','reports','results'],'KEY_FAMILIES');const keys=Object.fromEntries(materials.map(k=>[k.family,k.key]));
   try{
    phase='MIGRATION';const now=()=>input.nowMs;oldStores=openStores(loaders.old,checked.copies[0],keys,now,false);newStores=openStores(loaders.candidate,checked.copies[1],keys,now,true);
    const oldRows=snapshot(checked.copies[0],TABLES),newRows=snapshot(checked.copies[1],NEXT_TABLES);
    for(const [file,tables] of Object.entries(TABLES))for(const table of tables)eq(newRows[file].tables[table],oldRows[file].tables[table],'LEGACY_ROWS_CHANGED');
    eq(newRows['credit-packs'].tables.credit_accounts,initial['credit-packs'].tables.credit_accounts,'ACCOUNT_RIGHTS');
    for(const table of TABLES['credit-packs'])eq(newRows['credit-packs'].tables[table],initial['credit-packs'].tables[table],'CREDIT_RIGHTS');
    for(const table of TABLES.subscriptions)eq(newRows.subscriptions.tables[table],initial.subscriptions.tables[table],'PAID_RECEIPTS');
    eq(Object.fromEntries(Object.entries(newRows).map(([name,v])=>[name,v.version])),NEXT_VERSIONS,'NEW_VERSIONS');checkNewJournal(initial,newRows,input.nowMs);
    const pending=value=>value.pendingConsumptions().sort((a,b)=>a.purchaseRef.localeCompare(b.purchaseRef));eq(pending(oldStores.credit),pending(newStores.credit),'CONSUME_RETRY');
    for(const row of initial.subscriptions.tables.billing_accounts)eq(oldStores.subscriptions.tokensForAccount(row.account_id),newStores.subscriptions.tokensForAccount(row.account_id),'TOKEN_REPRODUCTION');
    for(const stage of initial['account-ai'].tables.ai_stages)if(stage.state==='retained'&&stage.expires_at>input.nowMs)eq(oldStores.ai.recover(stage.account_id,stage.job_id,stage.operation),newStores.ai.recover(stage.account_id,stage.job_id,stage.operation),'AI_RECEIPT_REPRODUCTION');
    const funding=newStores.credit.fundingSnapshot();ok(funding.paidRealAvailable+funding.paidTestAvailable+funding.paidUnknownAvailable===funding.paidAvailable&&funding.paidRealReserved+funding.paidTestReserved+funding.paidUnknownReserved===funding.paidReserved,'FUNDING_SUMS');
    const beforeRestart=snapshot(checked.copies[1],NEXT_TABLES);oldStores.close();oldStores=undefined;newStores.close();newStores=undefined;
    phase='RESTART';newStores=openStores(loaders.candidate,checked.copies[1],keys,now,true);eq(snapshot(checked.copies[1],NEXT_TABLES),beforeRestart,'RESTART_ROWS');eq(newStores.credit.fundingSnapshot(),funding,'RESTART_RIGHTS');newStores.close();newStores=undefined;
    phase='ROLLBACK_REJECTION';for(const [file,Class,code,args] of [
     ['credit-packs',loaders.old.Credit,'NOT_CREDIT_PACK_DATABASE',[keys.billing,now]],['account-ai',loaders.old.Ai,'NOT_ACCOUNT_RESULT_DATABASE',[keys.results,86400000,now]],
     ['account-deletions',loaders.old.Requests,'NOT_DELETION_DATABASE',[now]],['subscriptions',loaders.old.Subscriptions,'NOT_SUBSCRIPTION_DATABASE',[keys.billing,now]],
    ]){const before=diskState(checked.copies[1],file);let rejection;try{const store=new Class(path.join(checked.copies[1],file+'.sqlite'),checked.copies[1],...args);store.close();}catch(error){rejection=error instanceof Error?error.message:'';}ok(rejection===code,'OLD_ROLLBACK_ACCEPTED');eq(diskState(checked.copies[1],file),before,'ROLLBACK_CHANGED_FILES');}
    phase='FINAL_BOUNDARY';for(const dir of checked.copies){for(const file of checked.baseline.files)if(!Object.hasOwn(TABLES,file.file.slice(0,-7)))ok(hash(readPublic(path.join(dir,file.file),64*1024*1024))===file.sha256,'UNTOUCHED_DATABASE_CHANGED');
     for(const name of fs.readdirSync(dir))ok(DATABASES.includes(name)||Object.keys(TABLES).some(file=>['-wal','-shm','-journal'].some(suffix=>name===file+'.sqlite'+suffix)),'FINAL_FILE_SET');
     if(copyBoundary){await copyBoundary.assertPath(dir,true);for(const name of fs.readdirSync(dir))await copyBoundary.assertPath(path.join(dir,name),false);}
    }
    ok(guard.count()===0,'NETWORK_ATTEMPT');return {status:'RESTORED_ACCOUNT_MIGRATION_VERIFIED',sourceCommit:OLD,targetCommit:TARGET,targetSourceCommit:SOURCE,targetArtifactSha256:NEW_ARTIFACT,
     generation:GENERATION,sourceFiles:11,candidateFiles:11,keyCount:3,nowMs:input.nowMs,cutoverAtMs:CUTOVER,versionsBefore:VERSIONS,versionsAfter:NEXT_VERSIONS,
     originalTablesMatchOldAtSameTime:true,creditAndPurchaseRowsPreserved:true,ttlComparedWithOld:true,pendingAndReceiptsPreserved:true,nonMigratingFilesUnchanged:true,restartVerified:true,oldRollbackRejected:true,
     newManagedBudgetCreated:false,migrationOnly:true,networkRequests:0,applicationStarted:false,osIsolation:false,networkOsEnforced:false,productionApproval:false};
   }finally{if(newStores){newStores.close();newStores=undefined;}if(oldStores){oldStores.close();oldStores=undefined;}}
  });
  return result;
 }catch{const error=Error('RESTORED_ACCOUNT_MIGRATION_FAILED');error.phase=phase;throw error;}
 finally{wrapping?.fill(0);snapshotKey?.fill(0);keyBytes?.fill(0);guard.close();}
}
function run(){
 const chunks=[];let total=0;process.stdin.on('data',chunk=>{total+=chunk.length;if(total>262144){for(const b of chunks)b.fill(0);process.stdout.write('{"status":"STOP","code":"ACCOUNT_MIGRATION_FRAME_LIMIT"}\n');process.exitCode=1;process.stdin.destroy();return;}chunks.push(chunk);});
 process.stdin.on('end',async()=>{let raw;try{raw=Buffer.concat(chunks);const input=canonical(raw);raw.fill(0);for(const b of chunks)b.fill(0);const result=await main(input);process.stdout.write(JSON.stringify(result)+'\n');}
  catch(error){process.stdout.write(JSON.stringify({status:'STOP',code:'RESTORED_ACCOUNT_MIGRATION_FAILED',phase:['PUBLIC_BINDING','KEY_ENVELOPE','MIGRATION','RESTART','ROLLBACK_REJECTION','FINAL_BOUNDARY'].includes(error.phase)?error.phase:'INPUT',partialPreserved:true})+'\n');process.exitCode=1;}
  finally{raw?.fill(0);for(const b of chunks)b.fill(0);}});
}
module.exports={main,run,publicLoaders,constants:{OLD,SOURCE,TARGET,OLD_ARTIFACT,NEW_ARTIFACT,GENERATION,CUTOVER,RECEIPT_SHA,RESTORE_SHA,DATABASES}};
if(require.main===module)run();
