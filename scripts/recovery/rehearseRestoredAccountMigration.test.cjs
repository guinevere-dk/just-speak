'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),cp=require('node:child_process');
const api=require('./rehearseRestoredAccountMigration.cjs'),C=api.constants,ROOT=path.resolve(__dirname,'../..'),Database=require('better-sqlite3');
const git=cp.execFileSync(process.platform==='win32'?'where.exe':'which',['git'],{encoding:'utf8'}).trim().split(/\r?\n/)[0];
const loaders=api.publicLoaders(git),Old=loaders.old,hash=b=>crypto.createHash('sha256').update(b).digest('hex'),NOW=Date.parse('2026-11-17T09:00:00+09:00');
const fingerprint='a'.repeat(64),billing=()=>Buffer.alloc(32,91),results=()=>Buffer.alloc(32,92),reports=()=>Buffer.alloc(32,93),wrapping=()=>Buffer.alloc(32,94),snapshotKey=()=>Buffer.alloc(32,95);
const tokenRef=t=>'play_'+hash(t),resultId=j=>'res_'+createHash16(j);
function createHash16(value){return crypto.createHash('md5').update(value).digest('hex');}
function privateRowsDigest(dir){return Object.fromEntries(fs.readdirSync(dir).sort().map(name=>[name,hash(fs.readFileSync(path.join(dir,name)))]));}
async function fixture(){
 const root=path.join(ROOT,'artifacts','account-migration-test-'+crypto.randomBytes(16).toString('hex'));fs.mkdirSync(root,{mode:0o700});
 const original=path.join(root,'original-data'),restore=path.join(root,'restore'),cipher=path.join(root,'server',C.GENERATION,'account');
 fs.mkdirSync(original,{mode:0o700});fs.mkdirSync(restore,{mode:0o700});fs.mkdirSync(cipher,{recursive:true,mode:0o700});
 let clock=NOW-86400000-2000;
 const p=id=>({obfuscatedAccountId:'synthetic_binding_0123456789',account:{kind:'signed_in',identity:{accountId:id,provider:'firebase',subject:'PRIVATE_SYNTHETIC_SUBJECT',issuer:'https://synthetic.invalid'},session:{sessionId:'synthetic-session',accountId:id,expiresAtMs:NOW+86400000,revoked:false}}});
 const credit=new Old.Credit(path.join(original,'credit-packs.sqlite'),original,billing(),()=>clock),ai=new Old.Ai(path.join(original,'account-ai.sqlite'),original,results(),86400000,()=>clock),deletions=new Old.Requests(path.join(original,'account-deletions.sqlite'),original,()=>clock),subscriptions=new Old.Subscriptions(path.join(original,'subscriptions.sqlite'),original,billing(),()=>clock);
 const spend=(owner,job)=>{credit.reserve(p(owner),job,fingerprint);credit.complete(p(owner),job,resultId(job),fingerprint);};
 const catalog=JSON.parse(cp.execFileSync(git,['show',C.TARGET+':artifact.json'],{encoding:'utf8',cwd:ROOT}));assert.equal(catalog.sourceRevision,C.SOURCE);
 const terms=require('../../src/commerce/billing/creditPacks.ts');
 const contract=origin=>JSON.stringify({version:terms.CREDIT_PACK_TERMS_VERSION,terms:terms.CREDIT_PACK_TERMS,productId:'verory_coaching_5',credits:5,catalogPriceKrw:2900,orderId:'GPA.1234-5678-9012-34567',purchaseCompletionTime:new Date(clock).toISOString(),recordedAtMs:clock,...(origin==='unknown'?{}:{purchaseOrigin:origin})});
 for(const owner of ['free','real','test','unknown','debt','ai'])credit.enroll(p(owner));
 spend('free','free-complete');credit.reserve(p('free'),'free-unfinished',fingerprint);
 for(const origin of ['real','test','unknown']){credit.grant(p(origin),'PRIVATE_SYNTHETIC_TOKEN_'+origin,'verory_coaching_5',contract(origin));for(let i=0;i<3;i++)spend(origin,origin+'-free-'+i);spend(origin,origin+'-paid-complete');credit.reserve(p(origin),origin+'-paid-unfinished',fingerprint);}
 credit.grant(p('debt'),'PRIVATE_SYNTHETIC_REFUND','verory_coaching_5',contract('real'));for(let i=0;i<5;i++)spend('debt','debt-'+i);credit.reserve(p('debt'),'refunded-hold',fingerprint);credit.revokePurchase(tokenRef('PRIVATE_SYNTHETIC_REFUND'));
 ai.claim('ai','expired-final','synthetic-session','answer_generation','answer_generation',fingerprint);const expired=ai.retain('ai','expired-final','answer_generation',{schema_version:'1.0',status:'ready',answer:'PRIVATE_SYNTHETIC_EXPIRED_ANSWER'});
 credit.reserve(p('ai'),'expired-final',fingerprint);
 const done=p('va_'+crypto.randomUUID()),pending=p('va_'+crypto.randomUUID()),r=deletions.request(done),lease=deletions.claim(r.requestId);deletions.identityDeleted(r.requestId,lease.lease);deletions.complete(r.requestId,lease.lease);
 clock=NOW-3000;deletions.request(pending);
 ai.claim('ai','fresh-final','synthetic-session','answer_generation','answer_generation',fingerprint);const fresh=ai.retain('ai','fresh-final','answer_generation',{schema_version:'1.0',status:'ready',answer:'PRIVATE_SYNTHETIC_FRESH_ANSWER'});
 ai.claim('ai','dispatched','synthetic-session','answer_generation','answer_generation',fingerprint);credit.reserve(p('ai'),'fresh-final',fingerprint);credit.reserve(p('ai'),'dispatched',fingerprint);
 subscriptions.registerAccount('subscriber');const ticket=subscriptions.begin('subscriber','PRIVATE_SYNTHETIC_SUBSCRIPTION');subscriptions.publish(ticket,'PRIVATE_SYNTHETIC_SUBSCRIPTION',p('subscriber').obfuscatedAccountId,{purchaseRef:tokenRef('PRIVATE_SYNTHETIC_SUBSCRIPTION'),productId:'fixture-subscription',basePlanId:'fixture-monthly',state:'active',expiresAtMs:NOW+86400000,verifiedAtMs:clock,eligible:true,acknowledgementPending:false,allowancePeriodKey:'c'.repeat(64)});
 [credit,ai,deletions,subscriptions].forEach(s=>s.close());
 for(const name of C.DATABASES){const file=path.join(original,name),db=new Database(file);if(!['credit-packs.sqlite','account-ai.sqlite','account-deletions.sqlite','subscriptions.sqlite'].includes(name))db.exec("CREATE TABLE preserved(marker TEXT); INSERT INTO preserved VALUES('PRIVATE_SYNTHETIC_UNOPENED')");db.pragma('journal_mode=DELETE');db.close();fs.chmodSync(file,0o600);}
 const files=C.DATABASES.map(file=>{const db=new Database(path.join(original,file),{readonly:true});try{const objects=db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name LIMIT 4097').all();return {file,bytes:fs.statSync(path.join(original,file)).size,sha256:hash(fs.readFileSync(path.join(original,file))),schemaSha256:hash(JSON.stringify({applicationId:db.pragma('application_id',{simple:true}),userVersion:db.pragma('user_version',{simple:true}),rows:objects})),tables:objects.filter(o=>o.type==='table').map(o=>({table:o.name,rows:db.prepare('SELECT count(*) n FROM "'+o.name+'"').get().n}))};}finally{db.close();}});
 const baseline={version:1,generation:C.GENERATION,sourceSha:C.OLD,snapshotReceiptSha256:'e'.repeat(64),files},baselineSha=loaders.recovery('encryptedSnapshot').snapshotRestoreBaselineSha256(baseline);
 const binding={generation:C.GENERATION,sourceSha:C.OLD,inventorySha256:'f'.repeat(64)},materials=[{family:'billing',generation:'synthetic-billing',key:billing()},{family:'results',generation:'synthetic-results',key:results()},{family:'reports',generation:'synthetic-reports',key:reports()}];
 const sealed=await loaders.recovery('recoveryKeyEnvelope').sealRecoveryKeyEnvelope({file:path.join(cipher,'keys.enc'),wrappingKey:wrapping(),binding,keys:materials,mode:'synthetic-only'});
 const metadata={version:1,role:'account',generation:C.GENERATION,sourceSha:C.OLD,baseline,trustedBaselineSha256:baselineSha,trustedReceiptSha256:baseline.snapshotReceiptSha256,keyEnvelope:{binding,expectedKeys:materials.map(({family,generation})=>({family,generation})),trustedSha256:sealed.sha256}},metadataBytes=Buffer.from(JSON.stringify(metadata));
 const bytes=files.reduce((n,f)=>n+f.bytes,0),receipt={status:'ACCOUNT_PACKAGE_ENCRYPTED',generation:C.GENERATION,sourceSha:C.OLD,metadataSha256:hash(metadataBytes),captureReceiptSha256:'1'.repeat(64),baselineSha256:baselineSha,snapshotReceiptSha256:baseline.snapshotReceiptSha256,keyEnvelopeSha256:sealed.sha256,databaseCount:11,dataKeyCount:3,bytes,rows:files.reduce((n,f)=>n+f.tables.reduce((a,t)=>a+t.rows,0),0),archiveBytes:1,archiveSha256:'2'.repeat(64)};
 const completion={version:1,status:'OFFLINE_SQLITE_RESTORE_VERIFIED',snapshotReceiptSha256:receipt.snapshotReceiptSha256,baselineSha256:baselineSha,fileCount:11,plaintextBytes:bytes,privacy:'synthetic-only',productionApproval:false,applicationStarted:false,independentFreshnessVerified:false};
 const keyDocument={generation:C.GENERATION,kind:'myopic-recovery-keys-v1',mode:'synthetic-only',purpose:'OFFLINE_RECOVERY_PHONE_COPY',snapshotKeyBase64:snapshotKey().toString('base64'),version:1,wrappingKeyBase64:wrapping().toString('base64')};
 const attempt=path.join(restore,'account-migration-e070fde-'+crypto.randomBytes(16).toString('hex'));fs.mkdirSync(attempt,{mode:0o700});
 for(const role of ['reference','candidate']){const dir=path.join(attempt,role);fs.mkdirSync(dir,{mode:0o700});for(const file of C.DATABASES)fs.copyFileSync(path.join(original,file),path.join(dir,file),fs.constants.COPYFILE_EXCL);}
 const input={version:1,mode:'synthetic-only',sourceGeneration:C.GENERATION,attemptDirectory:attempt,metadataBase64:metadataBytes.toString('base64'),publicReceiptBase64:Buffer.from(JSON.stringify(receipt)).toString('base64'),restoreCompleteBase64:Buffer.from(JSON.stringify(completion)).toString('base64'),nowMs:NOW,cutoverAtMs:C.CUTOVER,keyDocumentBase64:Buffer.from(JSON.stringify(keyDocument)).toString('base64'),powershell:'unused',helperSha256:'0'.repeat(64),gitExecutable:git,syntheticRoot:root};
 return {root,original,input,before:privateRowsDigest(original),expired,fresh,receipt,metadata,keyDocument};
}
test('actual pinned old/new emitted openers preserve rights, TTL-equivalent rows, receipts and pending work on two synthetic copies',async()=>{
 const f=await fixture(),r=await api.main(f.input);assert.equal(r.status,'RESTORED_ACCOUNT_MIGRATION_VERIFIED');assert.equal(r.oldRollbackRejected,true);assert.equal(r.newManagedBudgetCreated,false);assert.equal(r.networkRequests,0);assert.equal(r.pendingAndReceiptsPreserved,true);assert.deepEqual(privateRowsDigest(f.original),f.before);
 assert.doesNotMatch(JSON.stringify(r),/PRIVATE_SYNTHETIC|GPA\.|synthetic-session|subscriber|snapshotKeyBase64|wrappingKeyBase64/);
 const db=new Database(path.join(f.input.attemptDirectory,'candidate','account-ai.sqlite'),{readonly:true});try{assert.deepEqual(db.prepare("SELECT decision,result_id,sha256,applied FROM ai_settlements WHERE job_id='expired-final'").get(),{decision:'commit',result_id:f.expired.resultId,sha256:f.expired.sha256,applied:0});assert.equal(db.prepare("SELECT state,payload FROM ai_stages WHERE job_id='expired-final'").get().payload,null);assert.equal(db.prepare("SELECT decision FROM ai_settlements WHERE job_id='dispatched'").get().decision,'open');}finally{db.close();}
});
test('changed copied DB fails before any schema migration or key use and preserves original',async()=>{const f=await fixture(),file=path.join(f.input.attemptDirectory,'candidate','accounts.sqlite');fs.appendFileSync(file,'tamper');await assert.rejects(api.main(f.input),/RESTORED_ACCOUNT_MIGRATION_FAILED/);assert.deepEqual(privateRowsDigest(f.original),f.before);const db=new Database(path.join(f.input.attemptDirectory,'candidate','credit-packs.sqlite'),{readonly:true});try{assert.equal(db.pragma('user_version',{simple:true}),1);}finally{db.close();}});
test('wrong wrapping key fails authentication without migrating either copy or exposing injected material',async()=>{const f=await fixture();f.keyDocument.wrappingKeyBase64=Buffer.alloc(32,23).toString('base64');f.input.keyDocumentBase64=Buffer.from(JSON.stringify(f.keyDocument)).toString('base64');await assert.rejects(api.main(f.input),error=>error.message==='RESTORED_ACCOUNT_MIGRATION_FAILED'&&error.phase==='KEY_ENVELOPE');assert.deepEqual(privateRowsDigest(f.original),f.before);});
test('fresh output is single-use; rerun rejects migrated state instead of accepting partial previous work',async()=>{const f=await fixture(),again=structuredClone(f.input);await api.main(f.input);await assert.rejects(api.main(again),error=>error.phase==='PUBLIC_BINDING');assert.deepEqual(privateRowsDigest(f.original),f.before);});
test('wrong receipt binding, clock, extra input and completion status are rejected before source effects',async()=>{
 for(const kind of ['receipt','clock','extra','completion']){const f=await fixture();if(kind==='receipt'){f.receipt.sourceSha='a'.repeat(40);f.input.publicReceiptBase64=Buffer.from(JSON.stringify(f.receipt)).toString('base64');}if(kind==='clock')f.input.nowMs=C.CUTOVER;if(kind==='extra')f.input.OPENAI_API_KEY='PRIVATE_SYNTHETIC_SECRET';if(kind==='completion'){const completion=JSON.parse(Buffer.from(f.input.restoreCompleteBase64,'base64'));completion.status='UNVERIFIED';f.input.restoreCompleteBase64=Buffer.from(JSON.stringify(completion)).toString('base64');}
  await assert.rejects(api.main(f.input),error=>error.message==='RESTORED_ACCOUNT_MIGRATION_FAILED'&&error.phase==='PUBLIC_BINDING');assert.deepEqual(privateRowsDigest(f.original),f.before);
 }
});
test('a linked extra attempt entry is rejected where junction creation is available',async t=>{
 const f=await fixture();try{fs.symlinkSync(f.original,path.join(f.input.attemptDirectory,'extra-link'),'junction');}catch(error){if(['EPERM','EACCES','ENOTSUP'].includes(error.code)){t.skip('environment disallows synthetic junction creation');return;}throw error;}
 await assert.rejects(api.main(f.input),error=>error.phase==='PUBLIC_BINDING');assert.deepEqual(privateRowsDigest(f.original),f.before);
});
test('application network guard denies an injected dependency request before any external dispatch',async()=>{
 const f=await fixture(),entry=require.cache[require.resolve('better-sqlite3')],original=entry.exports,fetch=global.fetch;let outsideCalls=0;
 global.fetch=()=>{outsideCalls++;throw Error('PRIVATE_SYNTHETIC_NETWORK_LEAK');};entry.exports=function(){global.fetch('https://synthetic.invalid');};
 try{await assert.rejects(api.main(f.input),error=>error.message==='RESTORED_ACCOUNT_MIGRATION_FAILED');assert.equal(outsideCalls,0);assert.deepEqual(privateRowsDigest(f.original),f.before);}
 finally{entry.exports=original;global.fetch=fetch;}
});
test('CLI emits a fixed bounded failure without raw injected key/error text',()=>{
 const child=cp.spawnSync(process.execPath,[path.join(__dirname,'rehearseRestoredAccountMigration.cjs')],{input:JSON.stringify({PRIVATE_SYNTHETIC_SECRET:'must-not-escape'}),encoding:'utf8',timeout:10000});assert.equal(child.status,1);assert.equal(child.stderr,'');assert.ok(child.stdout.length<1024);assert.doesNotMatch(child.stdout,/PRIVATE_SYNTHETIC|must-not-escape/);assert.equal(JSON.parse(child.stdout).code,'RESTORED_ACCOUNT_MIGRATION_FAILED');
});
test('oversized stdin is rejected with a bounded fixed response',()=>{
 const child=cp.spawnSync(process.execPath,[path.join(__dirname,'rehearseRestoredAccountMigration.cjs')],{input:Buffer.alloc(270000,65),encoding:'utf8',timeout:10000,maxBuffer:4096});assert.equal(child.status,1);assert.equal(child.stderr,'');assert.equal(JSON.parse(child.stdout).code,'ACCOUNT_MIGRATION_FRAME_LIMIT');
});
