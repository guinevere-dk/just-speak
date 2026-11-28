import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {constants, promises as fs, Stats} from 'fs';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'path';
import {captureQuietWindowSqlite, quietWindowPublicBindingMatches} from './quietWindowSqliteCapture';
import {encryptSnapshot, snapshotRestoreBaselineSha256, SnapshotRestoreBaseline} from './encryptedSnapshot';

const SOURCE = '/var/data/just-speak';
const SOURCE_SHA = '2c7e5c970cdf95a587178ed988dee1d6b2ada609';
const HISTORY = 'p5-03b-mock-20260923.sqlite';
const AUXILIARY = Object.freeze([
  {originalPath:'owner09a.enc',file:'owner09a.enc',bytes:344,purpose:'UNKNOWN'},
  {originalPath:'backups/'+HISTORY,file:'historical.sqlite',bytes:32768,purpose:'HISTORICAL_BACKUP'},
  {originalPath:'backups/'+HISTORY+'-wal',file:'historical.sqlite-wal',bytes:0,purpose:'HISTORICAL_BACKUP'},
  {originalPath:'backups/'+HISTORY+'-shm',file:'historical.sqlite-shm',bytes:32768,purpose:'HISTORICAL_BACKUP'},
]);
type Input = {mode:'linux-private'|'synthetic-only';generation:string;workingDirectory:string;snapshotKey:Buffer;syntheticSource?:string};
const hash = (value:Buffer|string) => createHash('sha256').update(value).digest('hex');
function fail(code:string):never {throw Error('GATEWAY_PACKAGE_'+code);}
const identical = (a:Stats,b:Stats) => a.dev===b.dev&&a.ino===b.ino&&a.mode===b.mode&&a.nlink===b.nlink&&a.uid===b.uid&&a.gid===b.gid;
// Only newly owned output directories grow child directories during packaging.
// POSIX nlink grows with those children; exact child sets are checked separately.
// Source directories and every file retain the stricter nlink/stable checks.
const ownedDirectoryIdentity = (a:Stats,b:Stats) => a.dev===b.dev&&a.ino===b.ino&&a.mode===b.mode&&a.uid===b.uid&&a.gid===b.gid;
const stable = (a:Stats,b:Stats) => identical(a,b)&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
const equal = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b);
const within = (child:string,parent:string) => {const r=relative(parent,child);return !r||!isAbsolute(r)&&r!=='..'&&!r.startsWith('..'+sep);};
async function checked(path:string,directory:boolean,mode:Input['mode']) {
  if(!isAbsolute(path)||resolve(path)!==path)fail('PATH');
  let leaf!:Stats;
  for(let at=path;;at=dirname(at)) {
    const s=await fs.lstat(at);
    if(s.isSymbolicLink()||(at===path?directory?!s.isDirectory():!s.isFile()||s.nlink!==1:!s.isDirectory()))fail('PATH');
    if(at===path){leaf=s;if(mode==='linux-private'&&(s.uid!==process.getuid!()||(s.mode&0o777)!==(directory?0o700:0o600)))fail('PRIVATE_PATH');}
    if(dirname(at)===at)break;
  }
  if(await fs.realpath(path)!==path)fail('PATH');
  return leaf;
}
async function names(path:string) {
  const d=await fs.opendir(path), entries:string[]=[];
  try{for(let e;(e=await d.read());){if(entries.length>=16)fail('FILE_SET');entries.push(e.name);}}
  finally{await d.close();}
  return entries.sort();
}
async function readBounded(path:string,bytes:number,mode:Input['mode']) {
  const before=await checked(path,false,mode);if(before.size!==bytes||bytes>16*1024*1024)fail('SIZE');
  const fd=await fs.open(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0));const raw=Buffer.alloc(bytes+1);
  try{
    if(!stable(before,await fd.stat()))fail('INPUT_CHANGED');
    let count=0;while(count<raw.length){const r=await fd.read(raw,count,raw.length-count,null);if(!r.bytesRead)break;count+=r.bytesRead;}
    if(count!==bytes||!stable(before,await fd.stat())||!stable(before,await checked(path,false,mode)))fail('INPUT_CHANGED');
    return {stat:before,raw:Buffer.from(raw.subarray(0,bytes)),sha256:hash(raw.subarray(0,bytes))};
  }finally{raw.fill(0);await fd.close();}
}
async function writeNew(path:string,raw:Buffer) {
  const fd=await fs.open(path,constants.O_CREAT|constants.O_EXCL|constants.O_WRONLY|(constants.O_NOFOLLOW??0),0o600);
  try{await fd.writeFile(raw);await fd.sync();}finally{await fd.close();}
}

/** Only current gateway.sqlite is a SQLite recovery set. Four exact ancillary
 * files are separately encrypted as opaque bytes, never decoded or opened as
 * SQLite. No provider/auth key reads, source writes, deletes or app startup.
 * Failed plaintext staging and partial ciphertext remain private and retained. */
export async function createGatewaySnapshotPackage(input:Input) {
  let key:Buffer|undefined;
  try{
    if(!input||Object.getPrototypeOf(input)!==Object.prototype||!['linux-private','synthetic-only'].includes(input.mode)
      ||!/^pc-[a-z0-9-]{1,60}$/.test(input.generation)
      ||Object.keys(input).some(k=>!['mode','generation','workingDirectory','snapshotKey','syntheticSource'].includes(k)))fail('INPUT');
    if(!Buffer.isBuffer(input.snapshotKey)||input.snapshotKey.length!==32)fail('KEY_INPUT');
    key=Buffer.from(input.snapshotKey);
    const {mode,generation,workingDirectory:work}=input, source=mode==='linux-private'?SOURCE:input.syntheticSource;
    if(!source||mode==='linux-private'&&(input.syntheticSource!==undefined||!quietWindowPublicBindingMatches('gateway',process.env)))fail('BINDING');
    const instance=process.env.RENDER_INSTANCE_ID;
    if(mode==='synthetic-only')for(const p of [source,work]){
      const root=resolve(__dirname,'../../artifacts');if(typeof p!=='string'||p===root||!within(p,root))fail('SYNTHETIC_SCOPE');
    }
    if(typeof work!=='string'||within(work,source)||within(source,work))fail('WORK_OVERLAP');
    const sourceIdentity=await checked(source,true,mode), workIdentity=await checked(work,true,mode);
    if((await names(work)).length)fail('WORK_NOT_EMPTY');
    const backups=join(source,'backups'), historyIdentity=await checked(backups,true,mode);
    const sourceNames=await names(source), historyNames=[HISTORY,HISTORY+'-wal',HISTORY+'-shm'].sort();
    const permitted=['gateway.sqlite','gateway.sqlite-wal','gateway.sqlite-shm','owner09a.enc','backups'];
    if(!['gateway.sqlite','owner09a.enc','backups'].every(n=>sourceNames.includes(n))||sourceNames.some(n=>!permitted.includes(n))
      ||!equal(await names(backups),historyNames))fail('FILE_SET');
    const assertSource=async()=>{
      if(!stable(sourceIdentity,await checked(source,true,mode))||!stable(historyIdentity,await checked(backups,true,mode))
        ||!equal(sourceNames,await names(source))||!equal(historyNames,await names(backups)))fail('INPUT_CHANGED');
      if(mode==='linux-private'&&(!quietWindowPublicBindingMatches('gateway',process.env)||instance!==process.env.RENDER_INSTANCE_ID))fail('BINDING');
    };
    // Validate every exact auxiliary input before creating any output.
    const originals:Array<{stat:Stats;sha256:string}>=[];
    for(const a of AUXILIARY){const r=await readBounded(join(source,...a.originalPath.split('/')),a.bytes,mode);try{originals.push({stat:r.stat,sha256:r.sha256});}finally{r.raw.fill(0);}}
    await assertSource();
    const stage=join(work,'supplemental-inputs');await fs.mkdir(stage,{mode:0o700});const stageIdentity=await checked(stage,true,mode);
    const stagedStats:Stats[]=[];
    for(const [i,a]of AUXILIARY.entries()){
      const r=await readBounded(join(source,...a.originalPath.split('/')),a.bytes,mode);
      try{if(!stable(originals[i].stat,r.stat)||r.sha256!==originals[i].sha256)fail('INPUT_CHANGED');await writeNew(join(stage,a.file),r.raw);stagedStats.push(await checked(join(stage,a.file),false,mode));}finally{r.raw.fill(0);}
    }
    const files=AUXILIARY.map((a,i)=>({...a,sha256:originals[i].sha256}));
    const assertStaging=async()=>{
      if(!ownedDirectoryIdentity(stageIdentity,await checked(stage,true,mode))||!equal(await names(stage),files.map(f=>f.file).sort()))fail('STAGING_CHANGED');
      for(const [i,f]of files.entries()){const r=await readBounded(join(stage,f.file),f.bytes,mode);try{if(r.sha256!==f.sha256||!stable(stagedStats[i],r.stat))fail('STAGING_CHANGED');}finally{r.raw.fill(0);}}
    };
    await assertSource();await assertStaging();
    const captured=await captureQuietWindowSqlite({role:'gateway',mode,sourceDirectory:source,outputDirectory:join(work,'capture'),
      databaseFiles:['gateway.sqlite'],generation,reviewedPreservedEntries:['owner09a.enc','backups'],
      limits:{maxFileBytes:16*1024*1024,maxTotalBytes:64*1024*1024,timeoutMs:60000}});
    const roleDir=join(work,'gateway');await fs.mkdir(roleDir,{mode:0o700});const roleIdentity=await checked(roleDir,true,mode);
    const encrypted=await encryptSnapshot({sourceDirectory:join(work,'capture'),outputDirectory:join(roleDir,'snapshot'),key,generation,sourceSha:SOURCE_SHA,
      files:captured.receipt.files.map(({file,bytes,sha256})=>({file,bytes,sha256}))});
    const baseline:SnapshotRestoreBaseline={version:1,generation,sourceSha:SOURCE_SHA,snapshotReceiptSha256:encrypted.receiptSha256,files:[]};
    for(const f of captured.receipt.files){
      const path=join(work,'capture',f.file),before=await readBounded(path,f.bytes,mode);
      try{if(before.sha256!==f.sha256)fail('CAPTURE_CHANGED');}finally{before.raw.fill(0);}
      const db=new Database(path,{readonly:true,fileMustExist:true,timeout:0});
      try{
        db.pragma('trusted_schema=OFF');db.pragma('query_only=ON');db.pragma('temp_store=MEMORY');
        if(db.pragma('integrity_check(1)',{simple:true})!=='ok'||db.prepare('PRAGMA foreign_key_check').get())fail('COPY_INTEGRITY');
        const rows=db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name LIMIT 1025').all() as Array<{type:string;name:string}>;
        if(rows.length>1024||hash(JSON.stringify({applicationId:db.pragma('application_id',{simple:true}),userVersion:db.pragma('user_version',{simple:true}),rows}))!==f.schemaSha256)fail('SCHEMA');
        const tables=rows.filter(r=>r.type==='table').map(r=>r.name).sort().map(table=>{
          if(!/^[a-zA-Z_][a-zA-Z0-9_]{0,127}$/.test(table))fail('TABLE_NAME');
          const {n}=db.prepare('SELECT count(*) AS n FROM "'+table+'"').get() as {n:number};
          if(!Number.isSafeInteger(n)||n<0)fail('TABLE_COUNT');return{table,rows:n};
        });baseline.files.push({...f,tables});
      }finally{db.close();}
      const after=await readBounded(path,f.bytes,mode);try{if(after.sha256!==f.sha256)fail('CAPTURE_CHANGED');}finally{after.raw.fill(0);}
    }
    await assertSource();await assertStaging();
    const supplementalEncrypted=await encryptSnapshot({sourceDirectory:stage,outputDirectory:join(roleDir,'supplemental'),key,generation,sourceSha:SOURCE_SHA,
      files:files.map(({file,bytes,sha256})=>({file,bytes,sha256}))});
    for(const [i,a]of AUXILIARY.entries()){
      const r=await readBounded(join(source,...a.originalPath.split('/')),a.bytes,mode);
      try{if(!stable(originals[i].stat,r.stat)||r.sha256!==originals[i].sha256)fail('INPUT_CHANGED');}finally{r.raw.fill(0);}
    }
    await assertSource();await assertStaging();
    const expectedWork=['capture','gateway','supplemental-inputs'];
    if(captured.receipt.observedVersions.some(v=>v.readerProvenance==='VERIFIED_PRIVATE_COPY'))expectedWork.push('capture-closed-wal-inputs');
    if(!ownedDirectoryIdentity(workIdentity,await checked(work,true,mode))||!equal(await names(work),expectedWork.sort())
      ||!ownedDirectoryIdentity(roleIdentity,await checked(roleDir,true,mode))||!equal(await names(roleDir),['snapshot','supplemental']))fail('STAGING_CHANGED');
    const supplemental={version:1,classification:'OPAQUE_BYTES_PRESERVED_NOT_SEMANTIC_RECOVERY',trustedReceiptSha256:supplementalEncrypted.receiptSha256,
      fileCount:files.length,plaintextBytes:supplementalEncrypted.plaintextBytes,files};
    const metadata={version:1,role:'gateway',generation,sourceSha:SOURCE_SHA,capture:captured,baseline,
      trustedBaselineSha256:snapshotRestoreBaselineSha256(baseline),trustedReceiptSha256:encrypted.receiptSha256,supplemental,
      limitations:{allWriterFenceProven:false,twoServiceBarrierProven:false,authProviderCredentialsBackedUp:false,restoreActivationAuthorized:false,supplementalSemanticRecoveryVerified:false}};
    const raw=Buffer.from(JSON.stringify(metadata));await writeNew(join(roleDir,'metadata.json'),raw);
    return{status:'GATEWAY_PACKAGE_ENCRYPTED',role:'gateway',generation,sourceSha:SOURCE_SHA,metadataSha256:hash(raw),captureReceiptSha256:captured.receiptSha256,
      baselineSha256:metadata.trustedBaselineSha256,snapshotReceiptSha256:encrypted.receiptSha256,supplementalReceiptSha256:supplementalEncrypted.receiptSha256,
      databaseCount:baseline.files.length,rows:baseline.files.reduce((n,f)=>n+f.tables.reduce((a,t)=>a+t.rows,0),0),bytes:encrypted.plaintextBytes,dataKeyCount:0,
      supplementalFileCount:files.length,supplementalBytes:supplementalEncrypted.plaintextBytes,sourceMutation:false,allWriterFenceProven:false,
      auxiliaryHistoryBackedUp:true,supplementalSemanticRecoveryVerified:false};
  }catch(error){
    if(error instanceof Error&&/^(GATEWAY_PACKAGE|QUIET_CAPTURE|SNAPSHOT)_[A-Z_]+$/.test(error.message))throw error;
    return fail('IO_OR_VERIFICATION');
  }finally{key?.fill(0);}
}
