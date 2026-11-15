import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {chmodSync, closeSync, existsSync, linkSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, statSync, symlinkSync, writeFileSync, writeSync, promises as fsp} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {accountRecoveryInventory} from '../../src/server/accounts/accountRecoveryInventory';
import {captureSqliteSnapshots, sqliteCaptureInventorySha256, SqliteSnapshotCaptureInput, SqliteCapturePorts} from '../../scripts/recovery/sqliteSnapshotCapture';
const hash=(value:Buffer|string)=>createHash('sha256').update(value).digest('hex');
const features={phase:'bootstrap' as const,creditPacks:false,subscriptionSales:false,reports:false,operations:false,managedBudget:false};
const inventory=accountRecoveryInventory(features);
const roots:string[]=[];
function fixture() {
  const root=realpathSync.native(mkdtempSync(join(tmpdir(),'sqlite-capture-fixture-')));roots.push(root);chmodSync(root,0o700);
  const source=join(root,'source'),output=join(root,'capture');mkdirSync(source,{mode:0o700});
  const original=new Database(join(source,'gateway.sqlite'));
  original.exec('PRAGMA foreign_keys=ON; CREATE TABLE parent(id INTEGER PRIMARY KEY, value TEXT); CREATE TABLE child(id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES parent(id)); INSERT INTO parent VALUES(1,\'SYNTHETIC_RECORD\'); INSERT INTO child VALUES(1,1);');original.close();
  chmodSync(join(source,'gateway.sqlite'),0o600);
  const input:SqliteSnapshotCaptureInput={sourceDirectory:source,outputDirectory:output,generation:'synthetic-g1',sourceSha:'a'.repeat(40),inventory,
    approvedFiles:[],mode:'synthetic-only',shmPolicy:'strict-byte-identical',limits:{maxFileBytes:1024*1024,maxTotalBytes:4*1024*1024,timeoutMs:10000}};
  const refresh=()=>{input.approvedFiles=readdirSync(source).map(file=>{const bytes=readFileSync(join(source,file));return{file,bytes:bytes.length,sha256:hash(bytes)};});};refresh();
  const ports:SqliteCapturePorts={hold:{scope:'ALL_WRITERS',receiptSha256:'b'.repeat(64),generation:input.generation,sourceSha:input.sourceSha,inventorySha256:sqliteCaptureInventorySha256(inventory),pendingWriters:0},assertHeld:jest.fn(async()=>{})};
  return{root,source,output,input,ports,refresh};
}
// Retain only newly created synthetic fixtures, including every failed output.

test('real SQLite backup preserves source bytes and produces a standalone exact-set snapshot with integrity and receipt hashes',async()=>{
  const f=fixture(),before=readFileSync(join(f.source,'gateway.sqlite'));
  const result=await captureSqliteSnapshots(f.input,f.ports);
  expect(result.receipt).toMatchObject({method:'SQLITE_BACKUP_API',sourceBytesUnchanged:true,productionApproval:false,externalFence:'CALLER_VERIFIED_PORT_REQUIRED'});
  expect(result.receiptSha256).toBe(hash(JSON.stringify(result.receipt)));
  expect(result.files).toHaveLength(1);expect(readdirSync(f.output)).toEqual(['gateway.sqlite']);
  expect(readFileSync(join(f.source,'gateway.sqlite'))).toEqual(before);
  const copy=readFileSync(join(f.output,'gateway.sqlite'));expect(result.files[0]).toEqual({file:'gateway.sqlite',bytes:copy.length,sha256:hash(copy)});
  const db=new Database(join(f.output,'gateway.sqlite'),{readonly:true,fileMustExist:true});
  try{expect(db.prepare('SELECT * FROM parent').all()).toEqual([{id:1,value:'SYNTHETIC_RECORD'}]);expect(db.pragma('integrity_check',{simple:true})).toBe('ok');}finally{db.close();}
  expect(f.ports.assertHeld).toHaveBeenCalledTimes(6);
});

test('WAL committed rows with previously initialized reader marks retain every source and sidecar byte',async()=>{
  const f=fixture(),db=new Database(join(f.source,'gateway.sqlite'));
  try{
    db.pragma('journal_mode = WAL');db.prepare('INSERT INTO parent VALUES(?,?)').run(2,'SYNTHETIC_WAL');db.prepare('SELECT * FROM parent').all();
    f.refresh();const before=Object.fromEntries(f.input.approvedFiles.map(e=>[e.file,readFileSync(join(f.source,e.file))]));
    const result=await captureSqliteSnapshots(f.input,f.ports);expect(result.files).toHaveLength(1);
    for(const [name,content]of Object.entries(before))expect(readFileSync(join(f.source,name))).toEqual(content);
    const copy=new Database(join(f.output,'gateway.sqlite'),{readonly:true,fileMustExist:true});try{expect(copy.prepare('SELECT count(*) AS n FROM parent').get()).toEqual({n:2});}finally{copy.close();}
  }finally{db.close();}
});

test('explicit reader-mark policy permits only observed SQLite slots while DB/WAL data stay byte identical',async()=>{
  const f=fixture(),db=new Database(join(f.source,'gateway.sqlite'));f.input.shmPolicy='sqlite-reader-mark-only';
  try{
    db.pragma('journal_mode = WAL');db.prepare('INSERT INTO parent VALUES(?,?)').run(2,'SYNTHETIC_WAL');f.refresh();
    const before=Object.fromEntries(f.input.approvedFiles.map(e=>[e.file,readFileSync(join(f.source,e.file))]));
    const result=await captureSqliteSnapshots(f.input,f.ports);
    expect(result.receipt).toMatchObject({sourceBytesUnchanged:false,persistentDbWalBytesUnchanged:true,shmReaderMarksObserved:[{file:'gateway.sqlite-shm',slots:[1]}]});
    for(const name of ['gateway.sqlite','gateway.sqlite-wal'])expect(readFileSync(join(f.source,name))).toEqual(before[name]);
    const copy=new Database(join(f.output,'gateway.sqlite'),{readonly:true});try{expect(copy.prepare('SELECT count(*) AS n FROM parent').get()).toEqual({n:2});}finally{copy.close();}
  }finally{db.close();}
});

test('strict policy rejects changed reader marks and never presents them as byte-identical',async()=>{
  const f=fixture(),db=new Database(join(f.source,'gateway.sqlite'));
  try{db.pragma('journal_mode=WAL');db.prepare('INSERT INTO parent VALUES(?,?)').run(2,'SYNTHETIC_WAL');f.refresh();
    await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('INPUT_CHANGED');expect(existsSync(join(f.output,'gateway.sqlite'))).toBe(true);
  }finally{db.close();}
});

test.each(['outside-reader-marks','invalid-reader-value'])('reader-mark option still rejects %s SHM mutation',async kind=>{
  const f=fixture(),db=new Database(join(f.source,'gateway.sqlite'));f.input.shmPolicy='sqlite-reader-mark-only';
  try{
    db.pragma('journal_mode=WAL');db.prepare('INSERT INTO parent VALUES(?,?)').run(2,'SYNTHETIC_WAL');f.refresh();let calls=0;
    f.ports.assertHeld=async()=>{if(++calls===4){const fd=openSync(join(f.source,'gateway.sqlite-shm'),'r+');try{writeSync(fd,Buffer.from([234,234,234,234]),0,4,kind==='outside-reader-marks'?1000:116);}finally{closeSync(fd);}}};
    await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('INPUT_CHANGED');expect(existsSync(join(f.output,'gateway.sqlite'))).toBe(true);
  }finally{db.close();}
});

test('WAL header without complete existing sidecars is rejected before readonly open creates any file',async()=>{
  const f=fixture(),db=new Database(join(f.source,'gateway.sqlite'));db.pragma('journal_mode = WAL');db.close();f.refresh();
  const before=readdirSync(f.source);
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('WAL_SIDECARS_REQUIRED');
  expect(readdirSync(f.source)).toEqual(before);expect(existsSync(f.output)).toBe(false);
});

test.each(['local','pending','binding','stale'])('%s HOLD cannot authorize capture',async kind=>{
  const f=fixture();
  if(kind==='local')(f.ports.hold as any).scope='LOCAL_PROCESS_ONLY';
  if(kind==='pending')(f.ports.hold as any).pendingWriters=1;
  if(kind==='binding')(f.ports.hold as any).inventorySha256='0'.repeat(64);
  if(kind==='stale')f.ports.assertHeld=async()=>{throw Error('SYNTHETIC_STALE');};
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow(/^SQLITE_CAPTURE_HOLD_/);
  expect(existsSync(f.output)).toBe(false);
});

test.each(['missing','extra','wrong-hash','wrong-size','duplicate'])('exact manifest rejects %s before creating output',async kind=>{
  const f=fixture();
  if(kind==='missing')f.input.approvedFiles=[];
  if(kind==='extra')writeFileSync(join(f.source,'undeclared.sqlite'),'SYNTHETIC_EXTRA',{flag:'wx'});
  if(kind==='wrong-hash')f.input.approvedFiles=[{...f.input.approvedFiles[0],sha256:'0'.repeat(64)}];
  if(kind==='wrong-size')f.input.approvedFiles=[{...f.input.approvedFiles[0],bytes:2}];
  if(kind==='duplicate')f.input.approvedFiles=[f.input.approvedFiles[0],f.input.approvedFiles[0]];
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow(/^SQLITE_CAPTURE_/);expect(existsSync(f.output)).toBe(false);
});

test('source mutation during capture fails, retains the partial snapshot and never restores the changed source',async()=>{
  const f=fixture();let calls=0;
  f.ports.assertHeld=async()=>{if(++calls===4){const db=new Database(join(f.source,'gateway.sqlite'));try{db.prepare('INSERT INTO parent VALUES(?,?)').run(7,'SYNTHETIC_RACE');}finally{db.close();}}};
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('INPUT_CHANGED');
  expect(readdirSync(f.output)).toEqual(['gateway.sqlite']);
  const db=new Database(join(f.source,'gateway.sqlite'),{readonly:true});try{expect(db.prepare('SELECT count(*) AS n FROM parent').get()).toEqual({n:2});}finally{db.close();}
});

test('lost external HOLD after backup leaves incomplete evidence',async()=>{
  const f=fixture();let calls=0;f.ports.assertHeld=async()=>{if(++calls===4)throw Error('SYNTHETIC_FENCE_LOST');};
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('HOLD_NOT_VERIFIED');
  expect(existsSync(join(f.output,'gateway.sqlite'))).toBe(true);expect(existsSync(join(f.output,'complete.json'))).toBe(false);
});

test('foreign key violation is detected in copied database and preserved for inspection',async()=>{
  const f=fixture(),db=new Database(join(f.source,'gateway.sqlite'));db.pragma('foreign_keys = OFF');db.prepare('INSERT INTO child VALUES(?,?)').run(2,999);db.close();f.refresh();
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('SQLITE_INTEGRITY');expect(existsSync(join(f.output,'gateway.sqlite'))).toBe(true);
});

test('existing destination, source hardlink and linked output parent are rejected without overwriting',async()=>{
  const f=fixture();mkdirSync(f.output);writeFileSync(join(f.output,'keep'),'KEEP',{flag:'wx'});
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow(/^SQLITE_CAPTURE_/);expect(readFileSync(join(f.output,'keep'),'utf8')).toBe('KEEP');
  const h=fixture();linkSync(join(h.source,'gateway.sqlite'),join(h.root,'hardlink'));
  await expect(captureSqliteSnapshots(h.input,h.ports)).rejects.toThrow('PATH_BOUNDARY');expect(existsSync(h.output)).toBe(false);
  const j=fixture(),alias=join(j.root,'alias');symlinkSync(j.source,alias,process.platform==='win32'?'junction':'dir');j.input.outputDirectory=join(alias,'copy');
  await expect(captureSqliteSnapshots(j.input,j.ports)).rejects.toThrow('PATH_BOUNDARY');expect(existsSync(join(j.source,'copy'))).toBe(false);
});

test('timeout, abort, missing limits and overlapping paths fail before SQLite capture',async()=>{
  const f=fixture();f.input.limits.timeoutMs=1;f.ports.assertHeld=()=>new Promise(done=>setTimeout(done,5));
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('TIME_LIMIT');expect(existsSync(f.output)).toBe(false);
  const a=fixture(),controller=new AbortController();controller.abort();a.input.signal=controller.signal;
  await expect(captureSqliteSnapshots(a.input,a.ports)).rejects.toThrow('ABORTED');
  const l=fixture();(l.input as any).limits=undefined;await expect(captureSqliteSnapshots(l.input,l.ports)).rejects.toThrow('METADATA_INVALID');
  const o=fixture();o.input.outputDirectory=join(o.source,'copy');await expect(captureSqliteSnapshots(o.input,o.ports)).rejects.toThrow('PATH_OVERLAP_OR_INVALID');
});

test('source bounds are explicit and prohibit oversized capture',async()=>{
  const f=fixture();f.input.limits.maxFileBytes=512;f.input.limits.maxTotalBytes=512;
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('METADATA_INVALID');expect(existsSync(f.output)).toBe(false);
});

test('an unresolved external fence check cannot bypass the explicit capture deadline',async()=>{
  const f=fixture();f.input.limits.timeoutMs=10;f.ports.assertHeld=()=>new Promise(()=>{});
  await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('TIME_LIMIT');expect(existsSync(f.output)).toBe(false);
});

test('fsync failure preserves its newly reserved incomplete output and never returns completion',async()=>{
  const f=fixture(),original=fsp.open.bind(fsp),spy=jest.spyOn(fsp,'open').mockImplementation(async(...args:Parameters<typeof fsp.open>)=>{
    const opened=await original(...args);if(String(args[0])===join(f.output,'gateway.sqlite'))opened.sync=async()=>{throw Error('SYNTHETIC_FSYNC');};return opened;
  });
  try{await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('IO_OR_DATABASE_FAILED');expect(existsSync(join(f.output,'gateway.sqlite'))).toBe(true);expect(statSync(join(f.output,'gateway.sqlite')).size).toBe(0);}
  finally{spy.mockRestore();}
});

(process.platform==='linux'?test:test.skip)('native Linux owner/0700/0600 enforcement accepts private fixture and rejects weak directory/file modes',async()=>{
  const f=fixture();f.input.mode='linux-private';expect((await captureSqliteSnapshots(f.input,f.ports)).files).toHaveLength(1);
  expect(statSync(f.output).mode&0o777).toBe(0o700);expect(statSync(join(f.output,'gateway.sqlite')).mode&0o777).toBe(0o600);
  for(const directory of [true,false]){const bad=fixture();bad.input.mode='linux-private';chmodSync(directory?bad.source:join(bad.source,'gateway.sqlite'),directory?0o755:0o644);
    await expect(captureSqliteSnapshots(bad.input,bad.ports)).rejects.toThrow('PRIVATE_BOUNDARY');expect(existsSync(bad.output)).toBe(false);}
});

(process.platform==='win32'?test:test.skip)('Windows synthetic mode cannot be relabeled Linux-private permission proof',async()=>{
  const f=fixture();f.input.mode='linux-private';await expect(captureSqliteSnapshots(f.input,f.ports)).rejects.toThrow('INPUT_INVALID');expect(existsSync(f.output)).toBe(false);
});
