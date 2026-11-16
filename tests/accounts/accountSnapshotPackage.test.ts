import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync} from 'fs';
import {join, resolve} from 'path';
import {createAccountSnapshotPackage} from '../../scripts/recovery/accountSnapshotPackage';
import {restoreEncryptedSnapshot, snapshotRestoreBaselineSha256, verifyEncryptedSnapshot} from '../../scripts/recovery/encryptedSnapshot';
import {verifyRecoveryKeyEnvelope, withOpenedRecoveryKeys} from '../../scripts/recovery/recoveryKeyEnvelope';

const files = ['account-ai','account-deletions','account-service','accounts','ai-reports','allowances','credit-packs','gateway','operations','subscription-sales','subscriptions'].map(n => n + '.sqlite');
const descriptors = [
  {family: 'billing', file: 'verory-subscription.hex', value: 31},
  {family: 'reports', file: 'verory-ai-reports.hex', value: 43},
  {family: 'results', file: 'verory-ai-results.hex', value: 59},
] as const;
const sha = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
const open: Database.Database[] = [];
function fixture(omitKey?: string) {
  const root = mkdtempSync(resolve('artifacts/account-package-')), source = join(root,'source'), work = join(root,'work');
  mkdirSync(source,{mode:0o700}); mkdirSync(work,{mode:0o700}); mkdirSync(join(source,'secrets'),{mode:0o700});
  const writers = files.map(file => {
    const db = new Database(join(source,file)); open.push(db); db.pragma('journal_mode=WAL');
    db.exec('CREATE TABLE pending(id INTEGER PRIMARY KEY, marker TEXT NOT NULL)');
    db.prepare('INSERT INTO pending VALUES(1,?)').run('SYNTHETIC_ONLY_' + file); return db;
  });
  for (const descriptor of descriptors) if (descriptor.file !== omitKey) {
    writeFileSync(join(source,'secrets',descriptor.file),Buffer.alloc(32,descriptor.value).toString('hex')+'\n',{mode:0o600});
  }
  // Names are recognized, but these fake credential contents must never be read.
  writeFileSync(join(source,'secrets','verory-auth-verifier.json'),'FAKE_AUTH_DO_NOT_EXPORT',{mode:0o600});
  writeFileSync(join(source,'secrets','verory-publisher.json'),'FAKE_PUBLISHER_DO_NOT_EXPORT',{mode:0o600});
  writeFileSync(join(source,'closed-beta-rollback-20261019.json'),'FAKE_ROLLBACK_PRESERVE',{mode:0o600});
  writeFileSync(join(source,'closed-beta-verification-20261019.json'),'FAKE_VERIFICATION_PRESERVE',{mode:0o600});
  mkdirSync(join(source,'credit-pack-backup-20261025-1792914986633'),{mode:0o700});
  const input = {mode:'synthetic-only' as const,generation:'pc-account-synthetic',syntheticSource:source,workingDirectory:work,
    snapshotKey:Buffer.alloc(32,71),wrappingKey:Buffer.alloc(32,83)};
  return {root,source,work,writers,input};
}
afterEach(() => {jest.restoreAllMocks(); for(const db of open.splice(0).reverse()) {try{db.close();}catch{}}});
// Synthetic inputs and partial evidence remain in artifacts; no existing data is removed.

test('all 11 current Account DBs encrypt, authenticate data-key envelope and restore against independent baseline',async()=>{
  const f=fixture(); const before=Object.fromEntries(readdirSync(f.source).filter(n=>n.endsWith('.sqlite')||n.endsWith('-wal')).map(n=>[n,sha(readFileSync(join(f.source,n)))]));
  const keyBefore=descriptors.map(d=>sha(readFileSync(join(f.source,'secrets',d.file))));
  const result=await createAccountSnapshotPackage(f.input);
  expect(result).toMatchObject({status:'ACCOUNT_PACKAGE_ENCRYPTED',databaseCount:11,rows:11,dataKeyCount:3,sourceMutation:false,
    allWriterFenceProven:false,auxiliaryHistoryBackedUp:false});
  const role=join(f.work,'account'),raw=readFileSync(join(role,'metadata.json')),meta=JSON.parse(raw.toString('utf8'));
  expect(sha(raw)).toBe(result.metadataSha256);
  expect(snapshotRestoreBaselineSha256(meta.baseline)).toBe(result.baselineSha256);
  expect(meta.capture.receipt.auxiliaryNotBackedUp).toHaveLength(3);
  expect(meta.limitations).toMatchObject({twoServiceBarrierProven:false,authPublisherCredentialsBackedUp:false,restoreActivationAuthorized:false});
  const envelope={...meta.keyEnvelope,file:join(role,'keys.enc'),wrappingKey:f.input.wrappingKey,mode:'synthetic-only' as const};
  await expect(verifyRecoveryKeyEnvelope(envelope)).resolves.toMatchObject({status:'KEY_ENVELOPE_AUTHENTICATED',keyCount:3});
  await withOpenedRecoveryKeys(envelope,async materials=>{
    expect(materials).toHaveLength(3);
    for(const material of materials){const d=descriptors.find(x=>x.family===material.family)!;expect(material.key).toEqual(Buffer.alloc(32,d.value));}
  });
  await expect(verifyEncryptedSnapshot({directory:join(role,'snapshot'),key:f.input.snapshotKey,trustedReceiptSha256:meta.trustedReceiptSha256}))
    .resolves.toMatchObject({status:'ENCRYPTED_BYTES_VERIFIED',fileCount:11});
  const out=join(f.root,'restored');
  await expect(restoreEncryptedSnapshot({directory:join(role,'snapshot'),outputDirectory:out,key:f.input.snapshotKey,baseline:meta.baseline,
    trustedBaselineSha256:meta.trustedBaselineSha256,trustedReceiptSha256:meta.trustedReceiptSha256,mode:'synthetic-only',
    limits:{maxFileBytes:1024*1024,maxTotalBytes:16*1024*1024,timeoutMs:30000}})).resolves.toMatchObject({status:'OFFLINE_SQLITE_RESTORE_VERIFIED'});
  for(const file of files){const db=new Database(join(out,'data',file),{readonly:true});open.push(db);expect(db.prepare('SELECT marker FROM pending').get()).toEqual({marker:'SYNTHETIC_ONLY_'+file});}
  for(const [name,digest]of Object.entries(before))expect(sha(readFileSync(join(f.source,name)))).toBe(digest);
  expect(descriptors.map(d=>sha(readFileSync(join(f.source,'secrets',d.file))))).toEqual(keyBefore);
  const exposed=JSON.stringify(result)+raw.toString('utf8');
  for(const key of [f.input.snapshotKey,f.input.wrappingKey,...descriptors.map(d=>Buffer.alloc(32,d.value))]){
    expect(exposed).not.toContain(key.toString('base64'));expect(exposed).not.toContain(key.toString('hex'));
  }
  expect(exposed).not.toMatch(/FAKE_AUTH|FAKE_PUBLISHER|SYNTHETIC_ONLY_/);
});

test.each(['missing','extra'])('unapproved %s data-key file set fails before capture',async kind=>{
  const f=fixture(kind==='missing'?descriptors[0].file:undefined);
  if(kind==='extra')writeFileSync(join(f.source,'secrets','unreviewed.hex'),'SYNTHETIC_UNKNOWN');
  await expect(createAccountSnapshotPackage(f.input)).rejects.toThrow('ACCOUNT_PACKAGE_SECRET_SET');
  expect(readdirSync(f.work)).toEqual([]);
});

test.each(['bad-text','ascii-high-bit','too-large'])('key format %s is rejected without raw-value disclosure',async kind=>{
  const f=fixture();
  const raw=kind==='bad-text'?Buffer.alloc(64,71):kind==='ascii-high-bit'?Buffer.alloc(64,0xe1):Buffer.alloc(4096,65);
  writeFileSync(join(f.source,'secrets',descriptors[0].file),raw);
  await expect(createAccountSnapshotPackage(f.input)).rejects.toThrow(/^ACCOUNT_PACKAGE_KEY_FORMAT(?:_OR_CHANGE)?$/);
  expect(readdirSync(f.work)).toEqual([]);
});

test('data key changed during DB capture prevents final metadata despite retained partial encrypted outputs',async()=>{
  const f=fixture();const original=Database.prototype.backup;let changed=false;
  jest.spyOn(Database.prototype,'backup').mockImplementation(function(this:Database.Database,...args:Parameters<typeof original>){
    return original.apply(this,args).then(value=>{if(!changed){changed=true;writeFileSync(join(f.source,'secrets',descriptors[0].file),Buffer.alloc(32,99).toString('hex'));}return value;});
  });
  await expect(createAccountSnapshotPackage(f.input)).rejects.toThrow('ACCOUNT_PACKAGE_KEY_CHANGED');
  expect(existsSync(join(f.work,'capture','gateway.sqlite'))).toBe(true);
  expect(existsSync(join(f.work,'account','metadata.json'))).toBe(false);
});

test('generation and work scope are frozen before asynchronous capture',async()=>{
  const f=fixture();const original=Database.prototype.backup;
  jest.spyOn(Database.prototype,'backup').mockImplementation(function(this:Database.Database,...args:Parameters<typeof original>){
    f.input.generation='pc-mutated';f.input.workingDirectory=join(f.root,'unapproved');return original.apply(this,args);
  });
  const result=await createAccountSnapshotPackage(f.input);
  expect(result.generation).toBe('pc-account-synthetic');expect(existsSync(join(f.root,'unapproved'))).toBe(false);
});

test('synthetic path substring and real service path cannot expand fixture scope',async()=>{
  const f=fixture();
  for(const source of ['/var/data/verory-account-verification',resolve('not-artifacts','source')]){
    await expect(createAccountSnapshotPackage({...f.input,syntheticSource:source})).rejects.toThrow('ACCOUNT_PACKAGE_SYNTHETIC_SCOPE');
  }
  await expect(createAccountSnapshotPackage({...f.input,workingDirectory:resolve('not-artifacts','work')})).rejects.toThrow('ACCOUNT_PACKAGE_SYNTHETIC_SCOPE');
  await expect(createAccountSnapshotPackage({...f.input,mode:'linux-private'})).rejects.toThrow('ACCOUNT_PACKAGE_BINDING');
});

test('invalid keys, extra input and existing output fail closed',async()=>{
  const f=fixture();
  await expect(createAccountSnapshotPackage({...f.input,wrappingKey:f.input.snapshotKey})).rejects.toThrow('ACCOUNT_PACKAGE_KEY_INPUT');
  await expect(createAccountSnapshotPackage({...f.input,snapshotKey:Buffer.alloc(31)})).rejects.toThrow('ACCOUNT_PACKAGE_KEY_INPUT');
  await expect(createAccountSnapshotPackage({...f.input,override:true} as any)).rejects.toThrow('ACCOUNT_PACKAGE_INPUT');
  writeFileSync(join(f.work,'keep'),'PRESERVE');
  await expect(createAccountSnapshotPackage(f.input)).rejects.toThrow('ACCOUNT_PACKAGE_WORK_NOT_EMPTY');
  expect(readFileSync(join(f.work,'keep'),'utf8')).toBe('PRESERVE');
});

test('an additional unreviewed SQLite file is not omitted from an apparently complete package',async()=>{
  const f=fixture();writeFileSync(join(f.source,'unreviewed.sqlite'),'SYNTHETIC');
  await expect(createAccountSnapshotPackage(f.input)).rejects.toThrow('QUIET_CAPTURE_FILE_SET_MISMATCH');
  expect(readdirSync(f.work)).toEqual([]);
});
