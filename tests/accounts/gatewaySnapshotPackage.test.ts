import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {existsSync,linkSync,lstatSync,mkdirSync,mkdtempSync,promises as fs,readFileSync,readdirSync,writeFileSync} from 'fs';
import {join,resolve} from 'path';
import {createGatewaySnapshotPackage} from '../../scripts/recovery/gatewaySnapshotPackage';
import {restoreEncryptedSnapshot,snapshotRestoreBaselineSha256,verifyEncryptedSnapshot} from '../../scripts/recovery/encryptedSnapshot';
const sha=(b:Buffer|string)=>createHash('sha256').update(b).digest('hex');
const history='p5-03b-mock-20260923.sqlite';
const auxiliary=[['owner09a.enc','owner09a.enc',344],['backups/'+history,'historical.sqlite',32768],['backups/'+history+'-wal','historical.sqlite-wal',0],['backups/'+history+'-shm','historical.sqlite-shm',32768]] as const;
const opened:Database.Database[]=[];
function fixture(closed=false){
  const root=mkdtempSync(resolve('artifacts/gateway-package-')),source=join(root,'source'),work=join(root,'work');
  mkdirSync(source,{mode:0o700});mkdirSync(work,{mode:0o700});mkdirSync(join(source,'backups'),{mode:0o700});
  const db=new Database(join(source,'gateway.sqlite'));opened.push(db);db.pragma('journal_mode=WAL');
  db.exec("CREATE TABLE pending(id INTEGER PRIMARY KEY,payload TEXT); INSERT INTO pending VALUES(1,'SYNTHETIC_PRIVATE_PENDING')");
  if(closed)db.close();
  for(const [i,[original,,bytes]]of auxiliary.entries())writeFileSync(join(source,...original.split('/')),Buffer.alloc(bytes,65+i),{mode:0o600});
  return{root,source,work,db,input:{mode:'synthetic-only' as const,generation:'pc-gateway-synthetic',syntheticSource:source,workingDirectory:work,snapshotKey:Buffer.alloc(32,97)}};
}
afterEach(()=>{jest.restoreAllMocks();for(const d of opened.splice(0)){try{d.close();}catch{}}});
// Preserve all new synthetic and failure evidence; no operational data is used.
test.each([false,true])('Gateway closed=%s captures current DB and independently authenticates all opaque auxiliary bytes',async closed=>{
  const f=fixture(closed),before=auxiliary.map(([p])=>sha(readFileSync(join(f.source,...p.split('/')))));
  const sourceDb=sha(readFileSync(join(f.source,'gateway.sqlite'))),result=await createGatewaySnapshotPackage(f.input);
  expect(result).toMatchObject({status:'GATEWAY_PACKAGE_ENCRYPTED',databaseCount:1,rows:1,dataKeyCount:0,supplementalFileCount:4,supplementalBytes:65880,
    sourceMutation:false,auxiliaryHistoryBackedUp:true,supplementalSemanticRecoveryVerified:false});
  const role=join(f.work,'gateway'),raw=readFileSync(join(role,'metadata.json')),m=JSON.parse(raw.toString());
  expect(sha(raw)).toBe(result.metadataSha256);expect(snapshotRestoreBaselineSha256(m.baseline)).toBe(result.baselineSha256);
  expect(m.capture.receipt.auxiliaryNotBackedUp.map((e:any)=>[e.name,e.backedUp])).toEqual([['backups',false],['owner09a.enc',false]]);
  expect(m.capture.receipt.protectedContainersExcluded).toEqual([]);
  expect(m.supplemental.files.map((e:any)=>[e.originalPath,e.file,e.bytes,e.sha256])).toEqual(auxiliary.map(([p,a,n],i)=>[p,a,n,before[i]]));
  expect(m.supplemental.classification).toBe('OPAQUE_BYTES_PRESERVED_NOT_SEMANTIC_RECOVERY');
  await expect(verifyEncryptedSnapshot({directory:join(role,'supplemental'),key:f.input.snapshotKey,trustedReceiptSha256:result.supplementalReceiptSha256}))
    .resolves.toMatchObject({status:'ENCRYPTED_BYTES_VERIFIED',fileCount:4,plaintextBytes:65880});
  await expect(restoreEncryptedSnapshot({directory:join(role,'snapshot'),outputDirectory:join(f.root,'restored'),key:f.input.snapshotKey,baseline:m.baseline,
    trustedBaselineSha256:result.baselineSha256,trustedReceiptSha256:result.snapshotReceiptSha256,mode:'synthetic-only',
    limits:{maxFileBytes:1024*1024,maxTotalBytes:1024*1024,timeoutMs:30000}})).resolves.toMatchObject({status:'OFFLINE_SQLITE_RESTORE_VERIFIED',fileCount:1});
  const restored=new Database(join(f.root,'restored','data','gateway.sqlite'),{readonly:true});opened.push(restored);
  expect(restored.prepare('SELECT payload FROM pending').get()).toEqual({payload:'SYNTHETIC_PRIVATE_PENDING'});
  expect(auxiliary.map(([p])=>sha(readFileSync(join(f.source,...p.split('/')))))).toEqual(before);
  expect(sha(readFileSync(join(f.source,'gateway.sqlite')))).toBe(sourceDb);
  expect(JSON.stringify(result)+raw.toString()).not.toMatch(/SYNTHETIC_PRIVATE_PENDING|YWFhYWFhYWFh/);
  expect(readdirSync(role).sort()).toEqual(['metadata.json','snapshot','supplemental']);
  // Historical .sqlite is deliberately invalid SQLite. Successful opaque authentication never decoded it.
});
test.each(['extra-root','extra-history','missing-history','wrong-size','history-directory','hardlink'])('unreviewed auxiliary boundary %s is rejected before staging',async kind=>{
  const f=fixture();
  if(kind==='extra-root')writeFileSync(join(f.source,'unknown'),'SYNTHETIC');
  if(kind==='extra-history')writeFileSync(join(f.source,'backups','unknown'),'SYNTHETIC');
  if(kind==='missing-history')await fs.rename(join(f.source,'backups',history),join(f.root,'held'));
  if(kind==='wrong-size')writeFileSync(join(f.source,'owner09a.enc'),'BAD');
  if(kind==='history-directory'){await fs.rename(join(f.source,'backups',history),join(f.root,'held'));mkdirSync(join(f.source,'backups',history));}
  if(kind==='hardlink')linkSync(join(f.source,'owner09a.enc'),join(f.root,'held'));
  await expect(createGatewaySnapshotPackage(f.input)).rejects.toThrow(/^GATEWAY_PACKAGE_(FILE_SET|SIZE|PATH)$/);
  expect(readdirSync(f.work)).toEqual([]);
});
test.each(['owner','historical','historical-wal','historical-shm','extra-history','stage-content','stage-extra'])('mutation %s during capture cannot produce final package receipt',async kind=>{
  const f=fixture(),original=Database.prototype.backup;let changed=false;
  jest.spyOn(Database.prototype,'backup').mockImplementation(function(this:Database.Database,...args:Parameters<typeof original>){return original.apply(this,args).then(r=>{
    if(!changed){changed=true;
      if(kind==='owner')writeFileSync(join(f.source,'owner09a.enc'),Buffer.alloc(344,99));
      if(kind==='historical')writeFileSync(join(f.source,'backups',history),Buffer.alloc(32768,99));
      if(kind==='historical-wal')writeFileSync(join(f.source,'backups',history+'-wal'),'X');
      if(kind==='historical-shm')writeFileSync(join(f.source,'backups',history+'-shm'),Buffer.alloc(32768,99));
      if(kind==='extra-history')writeFileSync(join(f.source,'backups','unknown'),'SYNTHETIC');
      if(kind==='stage-content')writeFileSync(join(f.work,'supplemental-inputs','owner09a.enc'),Buffer.alloc(344,99));
      if(kind==='stage-extra')writeFileSync(join(f.work,'supplemental-inputs','unknown'),'SYNTHETIC');
    }return r;});});
  await expect(createGatewaySnapshotPackage(f.input)).rejects.toThrow(/^(GATEWAY_PACKAGE|QUIET_CAPTURE)_(INPUT_CHANGED|PRESERVED_ENTRY_CHANGED|STAGING_CHANGED)$/);
  expect(existsSync(join(f.work,'gateway','metadata.json'))).toBe(false);expect(existsSync(join(f.work,'supplemental-inputs','owner09a.enc'))).toBe(true);
});
test('inputs are frozen before await and existing output is never overwritten',async()=>{
  const f=fixture(),original=Database.prototype.backup;
  jest.spyOn(Database.prototype,'backup').mockImplementation(function(this:Database.Database,...args:Parameters<typeof original>){f.input.generation='pc-mutation';f.input.workingDirectory=join(f.root,'other');return original.apply(this,args);});
  expect((await createGatewaySnapshotPackage(f.input)).generation).toBe('pc-gateway-synthetic');expect(existsSync(join(f.root,'other'))).toBe(false);
  const g=fixture();writeFileSync(join(g.work,'keep'),'PRESERVE');
  await expect(createGatewaySnapshotPackage(g.input)).rejects.toThrow('GATEWAY_PACKAGE_WORK_NOT_EMPTY');expect(readFileSync(join(g.work,'keep'),'utf8')).toBe('PRESERVE');
});
test('scope, key and extra wrapping-key inputs fail before reads',async()=>{
  const f=fixture();
  await expect(createGatewaySnapshotPackage({...f.input,snapshotKey:Buffer.alloc(31)})).rejects.toThrow('GATEWAY_PACKAGE_KEY_INPUT');
  await expect(createGatewaySnapshotPackage({...f.input,wrappingKey:Buffer.alloc(32)} as any)).rejects.toThrow('GATEWAY_PACKAGE_INPUT');
  await expect(createGatewaySnapshotPackage({...f.input,syntheticSource:'/var/data/just-speak'})).rejects.toThrow('GATEWAY_PACKAGE_SYNTHETIC_SCOPE');
  await expect(createGatewaySnapshotPackage({...f.input,mode:'linux-private'})).rejects.toThrow('GATEWAY_PACKAGE_BINDING');
  await expect(createGatewaySnapshotPackage({...f.input,workingDirectory:f.source})).rejects.toThrow('GATEWAY_PACKAGE_WORK_OVERLAP');
  expect(readdirSync(f.work)).toEqual([]);
});

test.each([false,true])('POSIX directory link counts grow with owned children, closed=%s',async closed=>{
  const f=fixture(closed),original=fs.lstat,observed=new Map<string,Set<number>>();
  jest.spyOn(fs,'lstat').mockImplementation((async(...args:any[])=>{
    const s=await (original as any)(...args),p=String(args[0]);
    if(s.isDirectory()&&(p===f.work||p===join(f.work,'gateway'))){
      // Linux directories account for '.' plus their parent's entry and each
      // immediate child directory. Windows fixture stat does not expose this.
      s.nlink=2+readdirSync(p).filter(n=>lstatSync(join(p,n)).isDirectory()).length;
      const counts=observed.get(p)??new Set<number>();counts.add(s.nlink);observed.set(p,counts);
    }
    return s;
  }) as any);
  await expect(createGatewaySnapshotPackage(f.input)).resolves.toMatchObject({status:'GATEWAY_PACKAGE_ENCRYPTED',databaseCount:1,supplementalFileCount:4});
  expect(observed.get(f.work)?.has(2)).toBe(true);expect(observed.get(f.work)?.has(closed?6:5)).toBe(true);
  expect(observed.get(join(f.work,'gateway'))?.has(2)).toBe(true);expect(observed.get(join(f.work,'gateway'))?.has(4)).toBe(true);
});

test('source directory link-count change is still rejected',async()=>{
  const f=fixture(),originalStat=fs.lstat,originalBackup=Database.prototype.backup;let changed=false;
  jest.spyOn(fs,'lstat').mockImplementation((async(...args:any[])=>{
    const s=await (originalStat as any)(...args);if(String(args[0])===f.source&&changed)s.nlink+=1;return s;
  }) as any);
  jest.spyOn(Database.prototype,'backup').mockImplementation(function(this:Database.Database,...args:Parameters<typeof originalBackup>){return originalBackup.apply(this,args).then(r=>{changed=true;return r;});});
  await expect(createGatewaySnapshotPackage(f.input)).rejects.toThrow(/^(GATEWAY_PACKAGE_INPUT_CHANGED|QUIET_CAPTURE_SOURCE_SET_CHANGED)$/);
  expect(existsSync(join(f.work,'gateway','metadata.json'))).toBe(false);
});
