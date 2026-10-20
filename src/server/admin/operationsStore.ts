import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {lstatSync,realpathSync,openSync,closeSync,constants} from 'fs';
import {resolve,dirname,basename,isAbsolute} from 'path';
import {captureAdminMonitor,OperationDay,ProviderCosts} from '../../config/adminMonitor';
const ID=0x564f5053,DAY=86400000;
const SQL={meta:'CREATE TABLE meta (id INTEGER PRIMARY KEY CHECK(id=1),started INTEGER NOT NULL,updated INTEGER)',days:'CREATE TABLE days (day TEXT PRIMARY KEY,calls INTEGER NOT NULL,success INTEGER NOT NULL,failure INTEGER NOT NULL,unknown INTEGER NOT NULL,retries INTEGER NOT NULL,latency INTEGER NOT NULL)',seen:'CREATE TABLE seen (id TEXT PRIMARY KEY,created INTEGER NOT NULL)',costs:'CREATE TABLE costs (id INTEGER PRIMARY KEY CHECK(id=1),payload TEXT NOT NULL)'};
/** Dedicated numerical operations ledger. Never stores email, UID, tokens, audio, prompts, or raw logs. */
export class OperationsStore{
 private db:Database.Database;private degraded=false;
 constructor(path:string,root:string,private readonly now=Date.now){
  if(!isAbsolute(path)||!isAbsolute(root)||resolve(root)!==root||resolve(path)!==path||dirname(path)!==root||basename(path)!=='operations.sqlite'||realpathSync(root)!==root||!lstatSync(root).isDirectory())throw Error('OPERATIONS_PATH_INVALID');
  for(const suffix of ['','-wal','-shm','-journal']){try{const s=lstatSync(path+suffix);if(!s.isFile()||s.isSymbolicLink()||s.nlink!==1||process.platform!=='win32'&&((s.mode&0o777)!==0o600||typeof process.getuid==='function'&&s.uid!==process.getuid()))throw Error('OPERATIONS_PATH_INVALID');}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}}
  try{lstatSync(path);}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;closeSync(openSync(path,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|constants.O_NOFOLLOW,0o600));}
  this.db=new Database(path);
  try{this.db.pragma('busy_timeout=1000');this.db.transaction(()=>{
   const objects=this.db.prepare("SELECT name,type,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%'").all() as {name:string;type:string;sql:string}[];
   const id=this.db.pragma('application_id',{simple:true}),v=this.db.pragma('user_version',{simple:true});
   if(id===0&&v===0&&!objects.length){for(const sql of Object.values(SQL))this.db.exec(sql);this.db.prepare('INSERT INTO meta VALUES(1,?,NULL)').run(this.now());this.db.pragma('application_id='+ID);this.db.pragma('user_version=1');}
   else if(id!==ID||v!==1||objects.length!==4||objects.some(o=>o.type!=='table'||(SQL as Record<string,string>)[o.name]!==o.sql))throw Error('OPERATIONS_DATABASE_INVALID');
   if(this.db.pragma('integrity_check',{simple:true})!=='ok')throw Error('OPERATIONS_DATABASE_INVALID');
  }).immediate();this.db.pragma('journal_mode=WAL');this.db.pragma('synchronous=FULL');}catch(e){this.db.close();throw e;}
 }
 observe(line:string){
  try{
   if(line.length>16384)return;const e=JSON.parse(line),now=this.now();
   if(e.event!=='beta_upstream_attempt'||e.upstreamMode!=='live'||!['transcription','answer_generation'].includes(e.operation)||!/^gw_[a-f0-9-]{36}$/.test(e.gatewayRequestId)||!['success','failure','unknown'].includes(e.outcome)||!Number.isSafeInteger(e.latencyMs)||e.latencyMs<0||e.latencyMs>3600000)return;
   const start=Date.parse(e.startTimestamp);if(!Number.isSafeInteger(start)||start>now||start<now-32*DAY)return;
   const day=new Date(start).toISOString().slice(0,10),id=createHash('sha256').update(JSON.stringify([e.gatewayRequestId,e.operation,start])).digest('hex');
   this.db.transaction(()=>{
    if(!this.db.prepare('INSERT OR IGNORE INTO seen VALUES(?,?)').run(id,start).changes)return;
    this.db.prepare('INSERT INTO days VALUES(?,1,?,?,?,?,?) ON CONFLICT(day) DO UPDATE SET calls=calls+1,success=success+excluded.success,failure=failure+excluded.failure,unknown=unknown+excluded.unknown,retries=retries+excluded.retries,latency=latency+excluded.latency').run(day,Number(e.outcome==='success'),Number(e.outcome==='failure'),Number(e.outcome==='unknown'),Number(['automatic','manual'].includes(e.retryKind)),e.latencyMs);
    this.db.prepare('UPDATE meta SET updated=? WHERE id=1').run(now);
    this.db.prepare('DELETE FROM seen WHERE created<?').run(now-32*DAY);this.db.prepare('DELETE FROM days WHERE day<?').run(new Date(now-31*DAY).toISOString().slice(0,10));
   }).immediate();
  }catch{this.degraded=true;}
 }
 read(){const meta=this.db.prepare('SELECT started,updated FROM meta WHERE id=1').get() as {started:number;updated:number|null};const rows=this.db.prepare('SELECT day dateUtc,calls,success,failure,unknown,retries,latency latencyMs FROM days WHERE day>=? ORDER BY day').all(new Date(this.now()-31*DAY).toISOString().slice(0,10)) as OperationDay[];return {collectionStartedAtMs:meta.started,operationsUpdatedAtMs:meta.updated,operationsDegraded:this.degraded,days:rows};}
 loadCosts():ProviderCosts|null{const row=this.db.prepare('SELECT payload FROM costs WHERE id=1').get() as {payload:string}|undefined;if(!row)return null;const costs=JSON.parse(row.payload);return captureAdminMonitor({version:1,generatedAtMs:this.now(),...this.read(),costs}).costs;}
 saveCosts(costs:ProviderCosts){const clean=captureAdminMonitor({version:1,generatedAtMs:this.now(),...this.read(),costs}).costs;this.db.prepare('INSERT INTO costs VALUES(1,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload').run(JSON.stringify(clean));}
 close(){this.db.close();}
}
