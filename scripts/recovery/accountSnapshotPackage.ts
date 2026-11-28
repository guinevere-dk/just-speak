import Database from 'better-sqlite3';
import {createHash, timingSafeEqual} from 'crypto';
import {constants, promises as fs, Stats} from 'fs';
import {dirname, isAbsolute, join, relative, resolve, sep} from 'path';
import {captureQuietWindowSqlite, quietWindowPublicBindingMatches} from './quietWindowSqliteCapture';
import {encryptSnapshot, snapshotRestoreBaselineSha256, SnapshotRestoreBaseline} from './encryptedSnapshot';
import {sealRecoveryKeyEnvelope, RecoveryKeyMaterial} from './recoveryKeyEnvelope';

const SOURCE = '/var/data/verory-account-verification';
const SOURCE_SHA = '4e1b54c6ebf53bd7ef6f347be3e65441c829563e';
const DBS = ['account-ai','account-deletions','account-service','accounts','ai-reports','allowances','credit-packs','gateway','operations','subscription-sales','subscriptions'].map(n => n + '.sqlite');
const AUX = ['closed-beta-rollback-20261019.json','closed-beta-verification-20261019.json','credit-pack-backup-20261025-1792914986633'];
const KEY_FILES = [{family: 'billing', file: 'verory-subscription.hex'}, {family: 'reports', file: 'verory-ai-reports.hex'}, {family: 'results', file: 'verory-ai-results.hex'}] as const;
const hash = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
function fail(s: string): never {throw Error('ACCOUNT_PACKAGE_' + s);}
const same = (a: Stats, b: Stats) => a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs && a.mode === b.mode && a.nlink === b.nlink;
type Input = {mode: 'linux-private' | 'synthetic-only'; generation: string; workingDirectory: string; snapshotKey: Buffer; wrappingKey: Buffer; syntheticSource?: string};

async function checked(path: string, directory: boolean, mode: Input['mode']) {
  if (!isAbsolute(path) || resolve(path) !== path) fail('PATH');
  let leaf!: Stats;
  for (let at = path; ; at = dirname(at)) {
    const s = await fs.lstat(at);
    if (s.isSymbolicLink() || (at === path ? directory ? !s.isDirectory() : !s.isFile() || s.nlink !== 1 : !s.isDirectory())) fail('PATH');
    if (at === path) {leaf = s; if (mode === 'linux-private' && (s.uid !== process.getuid!() || (s.mode & 0o777) !== (directory ? 0o700 : 0o600))) fail('PRIVATE_PATH');}
    if (dirname(at) === at) break;
  }
  return leaf;
}
async function keyFile(path: string, mode: Input['mode']) {
  const before = await checked(path, false, mode);
  if (before.size < 64 || before.size > 66) fail('KEY_FORMAT');
  const h = await fs.open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)); let raw: Buffer | undefined;
  try {
    if (!same(before, await h.stat())) fail('KEY_CHANGED');
    raw = Buffer.alloc(67); const count = await h.read(raw, 0, raw.length, 0);
    const hex = raw.subarray(0,count.bytesRead).toString('utf8').trim();
    if (count.bytesRead !== before.size || !/^[a-fA-F0-9]{64}$/.test(hex) || !same(before, await h.stat()) || !same(before, await checked(path, false, mode))) fail('KEY_FORMAT_OR_CHANGE');
    return {key: Buffer.from(hex, 'hex'), stat: before};
  } finally {raw?.fill(0); await h.close();}
}
async function writeNew(path: string, value: unknown) {
  const h = await fs.open(path, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | (constants.O_NOFOLLOW ?? 0), 0o600);
  const raw = Buffer.from(JSON.stringify(value));
  try {await h.writeFile(raw); await h.sync(); return hash(raw);} finally {await h.close();}
}

/** Current Account databases + the three data-decryption keys. Historical
 * auxiliary evidence and auth/publisher credentials remain untouched in place.
 * No app startup, source writes, downloads, network or activation. Caller owns
 * process timeout and encrypted transport; partial output is always retained. */
export async function createAccountSnapshotPackage(input: Input) {
  const materials: RecoveryKeyMaterial[] = [], originals: Array<{path: string; stat: Stats; key: Buffer}> = [];
  let snapshot: Buffer | undefined, wrapping: Buffer | undefined;
  try {
    if (!input || !['linux-private','synthetic-only'].includes(input.mode) || !/^pc-[a-z0-9-]{1,60}$/.test(input.generation)
      || Object.keys(input).some(k => !['mode','generation','workingDirectory','snapshotKey','wrappingKey','syntheticSource'].includes(k))) fail('INPUT');
    if (!Buffer.isBuffer(input.snapshotKey) || !Buffer.isBuffer(input.wrappingKey) || input.snapshotKey.length !== 32 || input.wrappingKey.length !== 32 || timingSafeEqual(input.snapshotKey,input.wrappingKey)) fail('KEY_INPUT');
    snapshot = Buffer.from(input.snapshotKey); wrapping = Buffer.from(input.wrappingKey);
    const mode = input.mode, generation = input.generation, source = mode === 'linux-private' ? SOURCE : input.syntheticSource;
    if (!source || mode === 'linux-private' && (input.syntheticSource !== undefined || !quietWindowPublicBindingMatches('account',process.env))) fail('BINDING');
    const work = input.workingDirectory, rel = relative(source,work);
    if (mode === 'synthetic-only') {
      const fixtureRoot = resolve(__dirname,'../../artifacts');
      for (const path of [source,work]) {
        const below = relative(fixtureRoot,path);
        if (!below || isAbsolute(below) || below === '..' || below.startsWith('..'+sep)) fail('SYNTHETIC_SCOPE');
      }
    }
    if (!rel || !rel.startsWith('..') && !isAbsolute(rel)) fail('WORK_OVERLAP');
    await checked(source,true,mode); await checked(work,true,mode);
    if ((await fs.readdir(work)).length !== 0) fail('WORK_NOT_EMPTY');
    const secretDir = join(source,'secrets'), secretIdentity = await checked(secretDir,true,mode);
    const knownSecrets = [...KEY_FILES.map(k => k.file),'verory-auth-verifier.json','verory-publisher.json'];
    const secretNames = (await fs.readdir(secretDir)).sort();
    if (secretNames.some(n => !knownSecrets.includes(n)) || KEY_FILES.some(k => !secretNames.includes(k.file))) fail('SECRET_SET');
    for (const descriptor of KEY_FILES) {
      const path = join(secretDir,descriptor.file), read = await keyFile(path,mode);
      originals.push({path,...read}); materials.push({family:descriptor.family,generation:descriptor.family+'-current',key:read.key});
    }
    const captured = await captureQuietWindowSqlite({role:'account',mode,sourceDirectory:source,outputDirectory:join(work,'capture'),
      databaseFiles:DBS,generation,reviewedPreservedEntries:AUX,
      limits:{maxFileBytes:16*1024*1024,maxTotalBytes:64*1024*1024,timeoutMs:60000}});
    const roleDir = join(work,'account'); await fs.mkdir(roleDir,{mode:0o700});
    const encryptedDir = join(roleDir,'snapshot');
    const encrypted = await encryptSnapshot({sourceDirectory:join(work,'capture'),outputDirectory:encryptedDir,key:snapshot,
      generation,sourceSha:SOURCE_SHA,files:captured.receipt.files.map(({file,bytes,sha256})=>({file,bytes,sha256}))});
    const baseline: SnapshotRestoreBaseline = {version:1,generation,sourceSha:SOURCE_SHA,snapshotReceiptSha256:encrypted.receiptSha256,files:[]};
    for (const file of captured.receipt.files) {
      const path = join(work,'capture',file.file), raw = await fs.readFile(path);
      try {if (raw.length !== file.bytes || hash(raw) !== file.sha256) fail('CAPTURE_CHANGED');} finally {raw.fill(0);}
      const db = new Database(path,{readonly:true,fileMustExist:true,timeout:0});
      try {
        db.pragma('trusted_schema=OFF'); db.pragma('query_only=ON'); db.pragma('temp_store=MEMORY');
        if (db.pragma('integrity_check(1)',{simple:true}) !== 'ok' || db.prepare('PRAGMA foreign_key_check').get()) fail('COPY_INTEGRITY');
        const rows = db.prepare('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name LIMIT 1025').all() as Array<{type:string;name:string}>;
        if (rows.length>1024 || hash(JSON.stringify({applicationId:db.pragma('application_id',{simple:true}),userVersion:db.pragma('user_version',{simple:true}),rows})) !== file.schemaSha256) fail('SCHEMA');
        const tables = rows.filter(r=>r.type==='table').map(r=>r.name).sort().map(table=>{
          if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,127}$/.test(table)) fail('TABLE_NAME');
          const {n} = db.prepare('SELECT count(*) AS n FROM "'+table+'"').get() as {n:number};
          if (!Number.isSafeInteger(n)||n<0) fail('TABLE_COUNT'); return {table,rows:n};
        });
        baseline.files.push({...file,tables});
      } finally {db.close();}
      const again = await fs.readFile(path); try {if(hash(again)!==file.sha256)fail('CAPTURE_CHANGED');}finally{again.fill(0);}
    }
    const inventorySha256 = hash(JSON.stringify({role:'account',sourceSha:SOURCE_SHA,files:DBS}));
    const binding = {generation,sourceSha:SOURCE_SHA,inventorySha256};
    const envelope = await sealRecoveryKeyEnvelope({file:join(roleDir,'keys.enc'),wrappingKey:wrapping,binding,mode,keys:materials});
    if (!same(secretIdentity,await checked(secretDir,true,mode)) || JSON.stringify(secretNames)!==JSON.stringify((await fs.readdir(secretDir)).sort())) fail('SECRET_SET_CHANGED');
    for (const original of originals) {
      const now = await keyFile(original.path,mode);
      try {if(!same(original.stat,now.stat)||!timingSafeEqual(original.key,now.key))fail('KEY_CHANGED');}finally{now.key.fill(0);}
    }
    const metadata = {version:1,role:'account',generation,sourceSha:SOURCE_SHA,capture:captured,
      baseline,trustedBaselineSha256:snapshotRestoreBaselineSha256(baseline),trustedReceiptSha256:encrypted.receiptSha256,
      keyEnvelope:{binding,expectedKeys:materials.map(({family,generation})=>({family,generation})),trustedSha256:envelope.sha256},
      limitations:{allWriterFenceProven:false,twoServiceBarrierProven:false,auxiliaryHistoryBackedUp:false,authPublisherCredentialsBackedUp:false,restoreActivationAuthorized:false}};
    const metadataSha256 = await writeNew(join(roleDir,'metadata.json'),metadata);
    return {status:'ACCOUNT_PACKAGE_ENCRYPTED',role:'account',generation,sourceSha:SOURCE_SHA,metadataSha256,
      captureReceiptSha256:captured.receiptSha256,baselineSha256:metadata.trustedBaselineSha256,snapshotReceiptSha256:encrypted.receiptSha256,
      keyEnvelopeSha256:envelope.sha256,databaseCount:baseline.files.length,rows:baseline.files.reduce((n,f)=>n+f.tables.reduce((a,t)=>a+t.rows,0),0),
      bytes:encrypted.plaintextBytes,dataKeyCount:materials.length,sourceMutation:false,allWriterFenceProven:false,auxiliaryHistoryBackedUp:false};
  } catch(error) {
    if(error instanceof Error && /^(ACCOUNT_PACKAGE|QUIET_CAPTURE|SNAPSHOT|RECOVERY_KEYS)_[A-Z_]+$/.test(error.message))throw error;
    return fail('IO_OR_VERIFICATION');
  } finally {snapshot?.fill(0);wrapping?.fill(0);for(const original of originals)original.key.fill(0);}
}
