import Database from 'better-sqlite3';
import {mkdtempSync,mkdirSync,lstatSync,realpathSync,readdirSync,readFileSync,writeFileSync,openSync,closeSync,statfsSync} from 'fs';
import {join,resolve,parse} from 'path';
import {tmpdir} from 'os';
import {createHash,randomUUID} from 'crypto';
const hash=(v:Buffer|string)=>createHash('sha256').update(v).digest('hex');
const quote=(s:string)=>'"'+s.replace(/"/g,'""')+'"';
function safe(path:string,directory=false){
 for(let p=resolve(path);;p=resolve(p,'..')){const s=lstatSync(p);if(s.isSymbolicLink()||(!s.isDirectory()&&(!s.isFile()||s.nlink!==1)))throw Error('UNSAFE_PATH');if(p===parse(p).root)break;}
 const s=lstatSync(path);if(directory?!s.isDirectory():!s.isFile())throw Error('UNSAFE_PATH');
 if(process.platform!=='win32'&&(s.mode&0o077))throw Error('PRIVATE_PATH_REQUIRED');
}
function inspect(file:string){safe(file);const db=new Database(file,{readonly:true,fileMustExist:true});try{
 if(db.pragma('integrity_check',{simple:true})!=='ok'||(db.pragma('foreign_key_check') as unknown[]).length)throw Error('CORRUPT_DATABASE');
 const schema=db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all() as {type:string;name:string;sql:string}[];
 const tables=schema.filter(s=>s.type==='table').map(s=>{const rows=db.prepare('SELECT * FROM '+quote(s.name)).all().map(r=>JSON.stringify(r)).sort();return {name:s.name,count:rows.length,hash:hash(JSON.stringify(rows))};});
 return {applicationId:Number(db.pragma('application_id',{simple:true})),version:Number(db.pragma('user_version',{simple:true})),schemaHash:hash(JSON.stringify(schema)),logicalHash:hash(JSON.stringify(tables))};
 }finally{db.close();}}
type Entry=ReturnType<typeof inspect>&{name:string;bytes:number;sha256:string};
type Manifest={kind:'synthetic-only';sourceIdentity:string;capturedAt:string;generation:string;fence:string;complete:true;files:Entry[]};
/** Completeness gate shared with the real-kill fixture. Passing this gate alone
 * conveys no authenticity, freshness, key or restore approval. */
export function assertSnapshotComplete(directory:string){
 safe(directory,true);
 try{const file=join(directory,'manifest.json');safe(file);const m=JSON.parse(readFileSync(file,'utf8'));
  if(m.kind!=='synthetic-only'||m.complete!==true||!Array.isArray(m.files)||!m.files.length)throw Error();
 }catch{throw Error('INCOMPLETE_SNAPSHOT');}
}
/** Test fixture only: no caller-supplied source or restore path, no production CLI.
 * Caller validates domain invariants and decrypts with separate in-memory keys.
 * A returned directory is never permission to promote a snapshot into service. */
export class SnapshotLab {
 readonly root=realpathSync(mkdtempSync(join(tmpdir(),'verory-snapshot-lab-')));
 readonly source=join(this.root,'source');private readonly sourceIdentity=randomUUID();private sealed:Record<string,ReturnType<typeof inspect>>={};private latest='';private readonly observedDeletions=new Set<string>();
 private readonly observedPurchases=new Map<string,Set<string>>();
 constructor(){mkdirSync(this.source,{mode:0o700});}
 seal(){this.sealed=Object.fromEntries(this.names(this.source).map(n=>[n,inspect(join(this.source,n))]));if(!Object.keys(this.sealed).length)throw Error('EMPTY_SET');}
 private names(dir:string){safe(dir,true);const files=readdirSync(dir);if(files.some(n=>!/^[-a-z]+\.sqlite(?:-wal|-shm)?$/.test(n)))throw Error('UNEXPECTED_FILE');for(const f of files)safe(join(dir,f));return files.filter(n=>n.endsWith('.sqlite')).sort();}
 private verifySet(dir:string){const names=this.names(dir);if(JSON.stringify(names)!==JSON.stringify(Object.keys(this.sealed).sort()))throw Error('INCOMPLETE_SET');for(const n of names){const m=inspect(join(dir,n)),s=this.sealed[n];if(m.applicationId!==s.applicationId||m.version!==s.version||m.schemaHash!==s.schemaHash)throw Error('SCHEMA_CHANGED');}return names;}
 private deletionBoundary(){
  if(!this.sealed['account-deletions.sqlite']||!this.sealed['accounts.sqlite'])return;
  const db=new Database(join(this.source,'account-deletions.sqlite'),{readonly:true,fileMustExist:true});
  try{const ids=new Set((db.prepare("SELECT request_id FROM account_deletion_requests WHERE state='completed'").all() as {request_id:string}[]).map(r=>r.request_id));
   if([...this.observedDeletions].some(id=>!ids.has(id)))throw Error('NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK');
   const covered=new Set<string>();
   for(const id of ids){const row=db.prepare('SELECT personal_inventory FROM account_deletion_journal WHERE request_id=?').get(id) as {personal_inventory:string}|undefined;
    if(!row)throw Error('NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK');
    for(const guard of JSON.parse(row.personal_inventory).replayGuards)covered.add(guard.scope+':'+guard.purchaseRef);
   }
   // An orphan replay tombstone may be an unobserved deletion whose short-lived
   // journal already expired. Absence of a journal is never proof of no deletion.
   for(const [scope,table,tombstones] of [['credit-packs','credit_purchases','credit_revocations'],['allowances','allowance_periods','allowance_revocations'],['subscriptions','billing_subscriptions','billing_revocations']]){
    if(!this.sealed[scope+'.sqlite'])continue;
    const ledger=new Database(join(this.source,scope+'.sqlite'),{readonly:true,fileMustExist:true});
    try{const current=new Set((ledger.prepare('SELECT DISTINCT purchase_ref FROM '+table+' WHERE purchase_ref IS NOT NULL').all() as {purchase_ref:string}[]).map(r=>r.purchase_ref));
     const revoked=new Set((ledger.prepare('SELECT DISTINCT purchase_ref FROM '+tombstones).all() as {purchase_ref:string}[]).map(r=>r.purchase_ref));
     const previous=this.observedPurchases.get(scope)??new Set<string>();
     for(const ref of new Set([...previous,...revoked]))if(!current.has(ref)&&(!revoked.has(ref)||!covered.has(scope+':'+ref)))throw Error('NO_GO_REVIEW_REQUIRED_DELETION_WATERMARK');
     current.forEach(ref=>previous.add(ref));this.observedPurchases.set(scope,previous);
    }finally{ledger.close();}
   }
   ids.forEach(id=>this.observedDeletions.add(id));
  }finally{db.close();}
 }
 async snapshot(validate:(dir:string)=>void,afterFile?:(index:number)=>void|Promise<void>){
 const names=this.verifySet(this.source),locks:Database.Database[]=[];
 const output=join(this.root,'snapshot-'+randomUUID());mkdirSync(output,{mode:0o700});
 try{
  // Real SQLite write locks in this isolated fixture, acquired for the WHOLE set.
  // Production writers/provider requests need a separate distributed drain fence.
  for(const name of names){const db=new Database(join(this.source,name));locks.push(db);db.pragma('busy_timeout=0');db.exec('BEGIN IMMEDIATE');}
  this.deletionBoundary();validate(this.source);const before=names.map(n=>inspect(join(this.source,n)));
  const free=statfsSync(output);const required=names.reduce((n,f)=>n+lstatSync(join(this.source,f)).size+( (()=>{try{return lstatSync(join(this.source,f+'-wal')).size;}catch{return 0;}})()),0);
  if(free.bavail*free.bsize<required*2+1048576)throw Error('SPACE_REQUIRED');
  const files:Entry[]=[];
  for(const [index,name] of names.entries()){
   const target=join(output,name);closeSync(openSync(target,'wx',0o600));const db=new Database(join(this.source,name),{readonly:true,fileMustExist:true});
   try{await db.backup(target);}finally{db.close();}
   const standalone=new Database(target);try{standalone.pragma('journal_mode=DELETE');}finally{standalone.close();}
   await afterFile?.(index);const metadata=inspect(target);if(JSON.stringify(metadata)!==JSON.stringify(before[index]))throw Error('SOURCE_CHANGED');
   files.push({name,...metadata,bytes:lstatSync(target).size,sha256:hash(readFileSync(target))});
  }
  if(names.some((n,i)=>JSON.stringify(inspect(join(this.source,n)))!==JSON.stringify(before[i])))throw Error('SOURCE_CHANGED');
  const manifest:Manifest={kind:'synthetic-only',sourceIdentity:this.sourceIdentity,capturedAt:new Date().toISOString(),generation:randomUUID(),fence:randomUUID(),complete:true,files};
  const text=JSON.stringify(manifest);writeFileSync(join(output,'manifest.json'),text,{flag:'wx',mode:0o600});this.latest=hash(text);
  return {directory:output,trustedDigest:this.latest};
 }finally{for(const db of locks.reverse()){if(db.inTransaction)db.exec('ROLLBACK');db.close();}}
 }
 async restore(snapshot:{directory:string;trustedDigest:string},validate:(dir:string)=>void){
 const directory=resolve(snapshot.directory);if(resolve(directory,'..')!==this.root||!directory.startsWith(join(this.root,'snapshot-')))throw Error('FOREIGN_SNAPSHOT');safe(directory,true);
 assertSnapshotComplete(directory);
 const manifestPath=join(directory,'manifest.json');safe(manifestPath);const text=readFileSync(manifestPath,'utf8');
 if(hash(text)!==snapshot.trustedDigest||snapshot.trustedDigest!==this.latest)throw Error('UNTRUSTED_OR_STALE_GENERATION');
 const manifest=JSON.parse(text) as Manifest;
 if(manifest.kind!=='synthetic-only'||manifest.sourceIdentity!==this.sourceIdentity||manifest.complete!==true||JSON.stringify(manifest.files.map(f=>f.name))!==JSON.stringify(Object.keys(this.sealed).sort()))throw Error('INCOMPLETE_SET');
 if(readdirSync(directory).sort().join('|')!==[...manifest.files.map(f=>f.name),'manifest.json'].sort().join('|'))throw Error('UNEXPECTED_FILE');
 for(const f of manifest.files){const p=join(directory,f.name);safe(p);if(lstatSync(p).size!==f.bytes||hash(readFileSync(p))!==f.sha256)throw Error('MIXED_OR_CORRUPT_GENERATION');}
 // The lab has a readable current source, so any post-snapshot write means
 // review, even if no newer snapshot exists. Real disaster recovery requires
 // independent durable provider/deletion watermarks; this is not that adapter.
 try{this.verifySet(this.source);}catch{throw Error('NO_GO_REVIEW_REQUIRED_SOURCE_UNAVAILABLE');}
 this.deletionBoundary();
 if(manifest.files.some(f=>inspect(join(this.source,f.name)).logicalHash!==f.logicalHash))throw Error('POST_SNAPSHOT_WRITES_REQUIRE_REVIEW');
 const output=join(this.root,'restore-'+randomUUID());mkdirSync(output,{mode:0o700});
 const space=statfsSync(output);if(space.bavail*space.bsize<manifest.files.reduce((n,f)=>n+f.bytes,0)*2+1048576)throw Error('SPACE_REQUIRED');
 for(const f of manifest.files){const target=join(output,f.name);closeSync(openSync(target,'wx',0o600));const db=new Database(join(directory,f.name),{readonly:true,fileMustExist:true});try{await db.backup(target);}finally{db.close();}if(inspect(target).logicalHash!==f.logicalHash)throw Error('RESTORE_CHANGED');}
 this.verifySet(output);validate(output);return {directory:output,status:'synthetic-verified' as const,productionApproval:false as const};
 }
}
