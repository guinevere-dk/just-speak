import Database from 'better-sqlite3';
import {createHash,randomUUID} from 'crypto';
import {mkdtempSync,mkdirSync,lstatSync,realpathSync,readdirSync,readFileSync,writeFileSync,renameSync} from 'fs';
import {join,resolve,parse} from 'path';
import {tmpdir} from 'os';
const hash=(v:string|Buffer)=>createHash('sha256').update(v).digest('hex');
const quote=(v:string)=>'"'+v.replace(/"/g,'""')+'"';
function safe(p:string){for(let n=resolve(p);;n=resolve(n,'..')){const s=lstatSync(n);if(s.isSymbolicLink()||(!s.isDirectory()&&(!s.isFile()||s.nlink!==1)))throw Error('UNSAFE_PATH');if(n===parse(n).root)break;}}
function inspect(file:string){safe(file);const db=new Database(file,{readonly:true,fileMustExist:true});try{
 if(db.pragma('integrity_check',{simple:true})!=='ok'||(db.pragma('foreign_key_check') as unknown[]).length)throw Error('CORRUPT_DATABASE');
 const schema=db.prepare("SELECT type,name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all() as {type:string;name:string;sql:string}[];
 const rows=schema.filter(s=>s.type==='table').map(s=>({name:s.name,rows:db.prepare('SELECT * FROM '+quote(s.name)).all().map(r=>JSON.stringify(r)).sort()}));
 return {applicationId:Number(db.pragma('application_id',{simple:true})),version:Number(db.pragma('user_version',{simple:true})),schema:hash(JSON.stringify(schema)),logical:hash(JSON.stringify(rows))};
 }finally{db.close();}}
export type RecoveryBoundary={purchaseWatermark:string;deletionWatermark:string;keyGeneration:string;codeSha:string};
type Entry=ReturnType<typeof inspect>&{name:string;bytes:number;sha256:string};
type Manifest={kind:'RELEASE-002-SYNTHETIC-ONLY';generation:string;boundary:RecoveryBoundary;files:Entry[];complete:true};
/** Fixture-only: paths can only originate in this fresh lab. No production CLI,
 * SDK, credential read, writer-stop adapter or live restore authorization.
 * Boundary values simulate separately durable operator/provider evidence; the
 * fixture codeSha/keyGeneration are labels, not measurements of code or keys. */
export class Release002RecoveryLab {
 readonly root=realpathSync(mkdtempSync(join(tmpdir(),'release002-restore-')));
 readonly source=join(this.root,'source');
 private sealed:Record<string,ReturnType<typeof inspect>>={};
 private latest='';
 boundary:RecoveryBoundary={purchaseWatermark:hash('synthetic-purchases-1'),deletionWatermark:hash('synthetic-deletions-1'),keyGeneration:hash('synthetic-key-generation-1'),codeSha:'6065f6f70f7ed2fc2fa522e65d90dfdcb5315044'};
 constructor(){mkdirSync(this.source,{mode:0o700});}
 private names(dir:string){safe(dir);const names=readdirSync(dir);for(const n of names){if(!/^[-a-z]+\.sqlite(?:-wal|-shm)?$/.test(n))throw Error('UNEXPECTED_FILE');safe(join(dir,n));}return names.filter(n=>n.endsWith('.sqlite')).sort();}
 seal(){if(Object.keys(this.sealed).length)throw Error('ALREADY_SEALED');this.sealed=Object.fromEntries(this.names(this.source).map(n=>[n,inspect(join(this.source,n))]));if(!Object.keys(this.sealed).length)throw Error('EMPTY_SET');}
 private set(dir:string){const names=this.names(dir);if(JSON.stringify(names)!==JSON.stringify(Object.keys(this.sealed).sort()))throw Error('INCOMPLETE_SET');return names;}
 private shape(name:string,current:ReturnType<typeof inspect>){const expected=this.sealed[name];
  if(!expected||current.applicationId!==expected.applicationId||current.version!==expected.version||current.schema!==expected.schema)throw Error('SCHEMA_GENERATION_MISMATCH');
 }
 async snapshot(validate:(dir:string)=>void,interrupt?:(index:number)=>void){
  const names=this.set(this.source),locks:Database.Database[]=[],directory=join(this.root,'snapshot-'+randomUUID());mkdirSync(directory,{mode:0o700});
  try{
   // Whole-set locks are sufficient only for this one-process synthetic fixture.
   for(const n of names){const db=new Database(join(this.source,n));locks.push(db);db.pragma('busy_timeout=0');db.exec('BEGIN IMMEDIATE');}
   const before=names.map(n=>inspect(join(this.source,n)));names.forEach((n,i)=>this.shape(n,before[i]));
   validate(this.source);const boundary={...this.boundary},files:Entry[]=[];
   for(const [i,name] of names.entries()){
    const source=new Database(join(this.source,name),{readonly:true,fileMustExist:true}),target=join(directory,name);
    try{await source.backup(target);}finally{source.close();}
    const standalone=new Database(target);try{standalone.pragma('journal_mode=DELETE');}finally{standalone.close();}
    interrupt?.(i);const m=inspect(target);if(JSON.stringify(m)!==JSON.stringify(before[i]))throw Error('MIXED_GENERATION');
    files.push({name,...m,bytes:lstatSync(target).size,sha256:hash(readFileSync(target))});
   }
   if(JSON.stringify(boundary)!==JSON.stringify(this.boundary)||names.some((n,i)=>JSON.stringify(inspect(join(this.source,n)))!==JSON.stringify(before[i])))throw Error('SOURCE_CHANGED');
   const manifest:Manifest={kind:'RELEASE-002-SYNTHETIC-ONLY',generation:randomUUID(),boundary,files,complete:true};
   const text=JSON.stringify(manifest);writeFileSync(join(directory,'manifest.partial'),text,{flag:'wx',mode:0o600});
   renameSync(join(directory,'manifest.partial'),join(directory,'manifest.json'));this.latest=hash(text);
   return {directory,trustedDigest:this.latest};
  }finally{for(const db of locks.reverse()){if(db.inTransaction)db.exec('ROLLBACK');db.close();}}
 }
 async restore(snapshot:{directory:string;trustedDigest:string},validate:(dir:string)=>void){
  const dir=resolve(snapshot.directory);if(resolve(dir,'..')!==this.root||!dir.startsWith(join(this.root,'snapshot-')))throw Error('FOREIGN_SNAPSHOT');safe(dir);
  let text:string;try{safe(join(dir,'manifest.json'));text=readFileSync(join(dir,'manifest.json'),'utf8');}catch{throw Error('INCOMPLETE_SNAPSHOT');}
  if(hash(text)!==snapshot.trustedDigest||snapshot.trustedDigest!==this.latest)throw Error('UNTRUSTED_GENERATION');
  const m=JSON.parse(text) as Manifest;
  if(m.kind!=='RELEASE-002-SYNTHETIC-ONLY'||m.complete!==true||JSON.stringify(m.files.map(f=>f.name))!==JSON.stringify(Object.keys(this.sealed).sort()))throw Error('INCOMPLETE_SET');
  if(JSON.stringify(m.boundary)!==JSON.stringify(this.boundary))throw Error('EXTERNAL_BOUNDARY_CHANGED');
  if(readdirSync(dir).sort().join('|')!==[...m.files.map(f=>f.name),'manifest.json'].sort().join('|'))throw Error('UNEXPECTED_FILE');
  for(const f of m.files){this.shape(f.name,f);const p=join(dir,f.name);safe(p);if(lstatSync(p).size!==f.bytes||hash(readFileSync(p))!==f.sha256)throw Error('CORRUPT_SNAPSHOT');}
  // No independent production attestation adapter exists. Lost current source
  // or intervening writes remain NO_GO, even if the old snapshot is intact.
  try{this.set(this.source);}catch{throw Error('SOURCE_UNAVAILABLE_NO_GO');}
  for(const f of m.files){const current=inspect(join(this.source,f.name));this.shape(f.name,current);if(current.logical!==f.logical)throw Error('POST_SNAPSHOT_WRITES_NO_GO');}
  const output=join(this.root,'restore-'+randomUUID());mkdirSync(output,{mode:0o700});
  for(const f of m.files){const source=new Database(join(dir,f.name),{readonly:true,fileMustExist:true});try{await source.backup(join(output,f.name));}finally{source.close();}
   const restored=inspect(join(output,f.name));this.shape(f.name,restored);if(restored.logical!==f.logical)throw Error('RESTORE_CHANGED');}
  validate(output);return {directory:output,productionApproval:false as const};
 }
}
