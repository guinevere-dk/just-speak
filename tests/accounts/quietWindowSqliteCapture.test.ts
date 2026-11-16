import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {chmodSync, constants, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, promises as fs, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync} from 'fs';
import {tmpdir} from 'os';
import {join} from 'path';
import {captureQuietWindowSqlite, quietWindowPublicBindingMatches, QuietWindowCaptureInput} from '../../scripts/recovery/quietWindowSqliteCapture';

const opened: Database.Database[] = [];
const hash = (raw: Buffer | string) => createHash('sha256').update(raw).digest('hex');
function fixture(role: 'account' | 'gateway' = 'account', wal = true) {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 'quiet-capture-synthetic-'))); chmodSync(root, 0o700);
  const source = join(root, 'source'), output = join(root, 'output'); mkdirSync(source, {mode: 0o700});
  const names = role === 'account' ? ['account-ai.sqlite', 'allowances.sqlite', 'gateway.sqlite'] : ['gateway.sqlite'];
  const writers = names.map(file => {
    const db = new Database(join(source, file)); opened.push(db);
    if (wal) db.pragma('journal_mode=WAL');
    db.exec("CREATE TABLE job(id INTEGER PRIMARY KEY, state TEXT NOT NULL); INSERT INTO job VALUES(1,'pending')");
    for (const name of readdirSync(source)) chmodSync(join(source, name), 0o600);
    return db;
  });
  const input: QuietWindowCaptureInput = {role, mode: 'synthetic-only', sourceDirectory: source, outputDirectory: output,
    databaseFiles: names, generation: 'synthetic-g1', limits: {maxFileBytes: 1024 * 1024, maxTotalBytes: 8 * 1024 * 1024, timeoutMs: 10000}};
  return {root, source, output, writers, input};
}
afterEach(() => {jest.restoreAllMocks(); for (const db of opened.splice(0).reverse()) {try {db.close();} catch {}}});
// All newly generated fixtures and failed copies are intentionally preserved.

test.each(['account', 'gateway'] as const)('%s native backup uses one observational window and preserves pending rows', async role => {
  const f = fixture(role); const before = Object.fromEntries(readdirSync(f.source).filter(n => !n.endsWith('-shm')).map(n => [n, hash(readFileSync(join(f.source, n)))]));
  const result = await captureQuietWindowSqlite(f.input);
  expect(result.receipt).toMatchObject({provenance: 'OBSERVED_SINGLE_SERVICE_QUIET_WINDOW', mode: 'synthetic-only',
    allWriterFenceProven: false, externalSettlementProven: false, twoServiceBarrierProven: false,
    fullDataAndKeyBackupComplete: false, restoreActivationAuthorized: false, productionApproval: false});
  expect(result.receiptSha256).toBe(hash(JSON.stringify(result.receipt)));
  expect(readdirSync(f.output).sort()).toEqual([...f.input.databaseFiles].sort());
  for (const file of result.receipt.files) {
    const db = new Database(join(f.output, file.file), {readonly: true}); opened.push(db);
    expect(db.prepare('SELECT state FROM job').all()).toEqual([{state: 'pending'}]);
    expect(db.pragma('integrity_check', {simple: true})).toBe('ok'); expect(file.sha256).toBe(hash(readFileSync(join(f.output, file.file))));
  }
  for (const [name, digest] of Object.entries(before)) expect(hash(readFileSync(join(f.source, name)))).toBe(digest);
});

test('stable rollback-journal database also succeeds without source changes', async () => {
  const f = fixture('gateway', false); await expect(captureQuietWindowSqlite(f.input)).resolves.toHaveProperty('receiptSha256');
});

test.each(['mixed-generation', 'logical-aba', 'new-file', 'schema-change'])('%s during actual backup rejects and retains partial output', async kind => {
  const f = fixture(); const original = Database.prototype.backup; let count = 0;
  jest.spyOn(Database.prototype, 'backup').mockImplementation(function(this: Database.Database, ...args: Parameters<typeof original>) {
    return original.apply(this, args).then(value => {
      if (++count === 1) {
        if (kind === 'new-file') writeFileSync(join(f.source, 'unexpected.sqlite'), 'SYNTHETIC', {flag: 'wx'});
        else if (kind === 'schema-change') f.writers[0].exec('CREATE TABLE added(id INTEGER)');
        else {f.writers[0].exec("UPDATE job SET state='retained'"); f.writers[1].exec("UPDATE job SET state='committed'");
          if (kind === 'logical-aba') {f.writers[0].exec("UPDATE job SET state='pending'"); f.writers[1].exec("UPDATE job SET state='pending'");}}
      }
      return value;
    });
  });
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow(/^QUIET_CAPTURE_(SOURCE_COMMIT_OBSERVED|SOURCE_SET_CHANGED)$/);
  expect(existsSync(join(f.output, 'account-ai.sqlite'))).toBe(true); expect(existsSync(join(f.output, 'complete.json'))).toBe(false);
});

test.each(['omitted-db', 'unknown-db', 'duplicate', 'unknown-file', 'unknown-directory', 'journal'])('rejects %s without copying', async kind => {
  const f = fixture();
  if (kind === 'omitted-db') f.input.databaseFiles = ['gateway.sqlite'];
  if (kind === 'unknown-db') f.input.databaseFiles = ['gateway.sqlite', 'managed-ai-budget.sqlite'];
  if (kind === 'duplicate') f.input.databaseFiles = ['gateway.sqlite', 'gateway.sqlite'];
  if (kind === 'unknown-file') writeFileSync(join(f.source, 'unknown.txt'), 'KEEP');
  if (kind === 'unknown-directory') mkdirSync(join(f.source, 'unknown'));
  if (kind === 'journal') writeFileSync(join(f.source, 'gateway.sqlite-journal'), 'KEEP');
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow(/^QUIET_CAPTURE_(FILE_SET_MISMATCH|DATABASE_SET_INVALID)$/);
  expect(existsSync(f.output)).toBe(false);
});

test('protected secrets container is identified but never entered or included', async () => {
  const f = fixture(); const directory = join(f.source, 'secrets'); mkdirSync(directory, {mode: 0o700});
  writeFileSync(join(directory, 'synthetic-protected.txt'), 'SYNTHETIC_CONTENT_NOT_READ');
  const result = await captureQuietWindowSqlite(f.input);
  expect(result.receipt.protectedContainersExcluded).toEqual(['secrets']);
  expect(JSON.stringify(result)).not.toContain('SYNTHETIC_CONTENT'); expect(JSON.stringify(result)).not.toContain('synthetic-protected.txt');
});

const reviewedFile = 'closed-beta-rollback-20261019.json';
const reviewedVerification = 'closed-beta-verification-20261019.json';
const reviewedDirectory = 'credit-pack-backup-20261025-1792914986633';

test('Gateway explicit ancillary preservation remains outside SQLite capture and is never a wildcard', async () => {
  const f=fixture('gateway');writeFileSync(join(f.source,'owner09a.enc'),'SYNTHETIC_OPAQUE');mkdirSync(join(f.source,'backups'));
  writeFileSync(join(f.source,'backups','historical.sqlite'),'SYNTHETIC_NOT_OPENED');
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('FILE_SET_MISMATCH');
  f.input.reviewedPreservedEntries=['owner09a.enc','backups'];
  const result=await captureQuietWindowSqlite(f.input);
  expect(result.receipt.files.map(f=>f.file)).toEqual(['gateway.sqlite']);
  expect(result.receipt.auxiliaryNotBackedUp.map(e=>[e.name,e.backedUp])).toEqual([['backups',false],['owner09a.enc',false]]);
  const a=fixture('account');a.input.reviewedPreservedEntries=['owner09a.enc'];
  await expect(captureQuietWindowSqlite(a.input)).rejects.toThrow('PRESERVED_SET_INVALID');
  const g=fixture('gateway');g.input.reviewedPreservedEntries=['other.enc'];
  await expect(captureQuietWindowSqlite(g.input)).rejects.toThrow('PRESERVED_SET_INVALID');
});
function auxiliaryFixture() {
  const f = fixture();
  writeFileSync(join(f.source, reviewedFile), 'SYNTHETIC_ROLLBACK_PRIVATE_VALUE', {mode: 0o600});
  writeFileSync(join(f.source, reviewedVerification), 'SYNTHETIC_VERIFICATION_PRIVATE_VALUE', {mode: 0o600});
  const directory = join(f.source, reviewedDirectory); mkdirSync(directory, {mode: 0o700});
  writeFileSync(join(directory, 'historical.sqlite'), 'SYNTHETIC_OLD_FILE_NOT_READ', {mode: 0o600});
  f.input.reviewedPreservedEntries = [reviewedFile, reviewedVerification, reviewedDirectory];
  return {...f, directory};
}

test('explicit reviewed auxiliary set stays in place and is never represented as backed up', async () => {
  const f = auxiliaryFixture(); const before = hash(readFileSync(join(f.source, reviewedFile)));
  const result = await captureQuietWindowSqlite(f.input);
  expect(readdirSync(f.output).sort()).toEqual([...f.input.databaseFiles].sort());
  expect(result.receipt.auxiliaryNotBackedUp).toHaveLength(3);
  expect(result.receipt.auxiliaryNotBackedUp.find(entry => entry.name === reviewedFile)).toMatchObject({
    kind: 'file', sha256: before, backedUp: false, inPlacePreserved: true, observation: 'BYTES_AND_METADATA_UNCHANGED'});
  expect(result.receipt.auxiliaryNotBackedUp.find(entry => entry.name === reviewedDirectory)).toMatchObject({
    kind: 'directory', immediateChildren: 1, backedUp: false, contentsRead: false, recursiveScan: false,
    observation: 'IMMEDIATE_METADATA_UNCHANGED_ONLY', recursiveContentsUnchanged: 'NOT_ASSERTED'});
  expect(result.receipt.fullDataAndKeyBackupComplete).toBe(false);
  expect(hash(readFileSync(join(f.source, reviewedFile)))).toBe(before);
  expect(JSON.stringify(result)).not.toContain('SYNTHETIC_'); expect(JSON.stringify(result)).not.toContain('historical.sqlite');
});

test('default strict mode still rejects reviewed historical artifacts without explicit opt-in', async () => {
  const f = auxiliaryFixture(); delete f.input.reviewedPreservedEntries;
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('FILE_SET_MISMATCH');
  expect(existsSync(f.output)).toBe(false);
});

test.each(['unknown.json', 'gateway.sqlite', 'secrets', '../closed-beta-rollback-20261019.json',
  'credit-pack-backup-20261025-9999999999999'])('preserved entry %s is not an arbitrary ignore rule', async name => {
  const f = fixture(); f.input.reviewedPreservedEntries = [name];
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('PRESERVED_SET_INVALID');
  expect(existsSync(f.output)).toBe(false);
});

test('reviewed name cannot be used in another service, duplicated, or silently absent', async () => {
  const f = fixture('gateway'); f.input.reviewedPreservedEntries = [reviewedFile];
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('PRESERVED_SET_INVALID');
  const g = auxiliaryFixture(); g.input.reviewedPreservedEntries = [reviewedFile, reviewedFile];
  await expect(captureQuietWindowSqlite(g.input)).rejects.toThrow('PRESERVED_SET_INVALID');
  const h = fixture(); h.input.reviewedPreservedEntries = [reviewedFile];
  await expect(captureQuietWindowSqlite(h.input)).rejects.toThrow('FILE_SET_MISMATCH');
});

test.each(['file-as-directory', 'directory-as-file', 'hardlinked-child'])('preserved %s fails before copying', async kind => {
  const f = fixture();
  if (kind === 'file-as-directory') {mkdirSync(join(f.source, reviewedFile)); f.input.reviewedPreservedEntries = [reviewedFile];}
  if (kind === 'directory-as-file') {writeFileSync(join(f.source, reviewedDirectory), 'SYNTHETIC'); f.input.reviewedPreservedEntries = [reviewedDirectory];}
  if (kind === 'hardlinked-child') {
    mkdirSync(join(f.source, reviewedDirectory)); writeFileSync(join(f.root, 'held'), 'SYNTHETIC');
    linkSync(join(f.root, 'held'), join(f.source, reviewedDirectory, 'unsafe')); f.input.reviewedPreservedEntries = [reviewedDirectory];
  }
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('PATH_BOUNDARY'); expect(existsSync(f.output)).toBe(false);
});

test.each(['file-content', 'directory-child-change', 'directory-new-child'])('preserved %s mutation rejects captured output', async kind => {
  const f = auxiliaryFixture(); const original = Database.prototype.backup; let changed = false;
  jest.spyOn(Database.prototype, 'backup').mockImplementation(function(this: Database.Database, ...args: Parameters<typeof original>) {
    return original.apply(this, args).then(value => {
      if (!changed) {
        changed = true;
        if (kind === 'file-content') writeFileSync(join(f.source, reviewedFile), 'CHANGED');
        if (kind === 'directory-child-change') writeFileSync(join(f.directory, 'historical.sqlite'), 'CHANGED');
        if (kind === 'directory-new-child') writeFileSync(join(f.directory, 'new.txt'), 'CHANGED');
      }
      return value;
    });
  });
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('PRESERVED_ENTRY_CHANGED');
  expect(existsSync(join(f.output, 'account-ai.sqlite'))).toBe(true);
});

test('reviewed directory metadata enumeration is bounded and unknown extra roots still fail', async () => {
  const f = auxiliaryFixture(); for (let i = 0; i < 64; i++) writeFileSync(join(f.directory, 'file-' + i), 'SYNTHETIC');
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('FILE_LIMIT'); expect(existsSync(f.output)).toBe(false);
  const g = auxiliaryFixture(); writeFileSync(join(g.source, 'not-reviewed.json'), 'SYNTHETIC');
  await expect(captureQuietWindowSqlite(g.input)).rejects.toThrow('FILE_SET_MISMATCH'); expect(existsSync(g.output)).toBe(false);
});

test('preserved file hashing shares the total source byte budget with SQLite inputs', async () => {
  const f = fixture(); f.input.limits = {maxFileBytes: 1024 * 1024, maxTotalBytes: 1024 * 1024, timeoutMs: 10000};
  writeFileSync(join(f.source, reviewedFile), Buffer.alloc(1024 * 1024, 65));
  f.input.reviewedPreservedEntries = [reviewedFile];
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('SIZE_LIMIT');
  expect(existsSync(f.output)).toBe(false);
});

test('hardlinks, linked source and existing output are rejected without overwrite', async () => {
  const f = fixture('gateway'); linkSync(join(f.source, 'gateway.sqlite'), join(f.root, 'alias.sqlite'));
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('PATH_BOUNDARY');
  const g = fixture('gateway'), alias = join(g.root, 'alias'); symlinkSync(g.source, alias, process.platform === 'win32' ? 'junction' : 'dir');
  g.input.sourceDirectory = alias; await expect(captureQuietWindowSqlite(g.input)).rejects.toThrow('PATH_BOUNDARY');
  const h = fixture('gateway'); mkdirSync(h.output); writeFileSync(join(h.output, 'keep'), 'KEEP');
  await expect(captureQuietWindowSqlite(h.input)).rejects.toThrow('OUTPUT_EXISTS'); expect(readFileSync(join(h.output, 'keep'), 'utf8')).toBe('KEEP');
});

test('closed WAL without either sidecar uses only a verified private copy and leaves source bytes and directory unchanged', async () => {
  const f = fixture('gateway'); f.writers[0].close();
  const file = join(f.source, 'gateway.sqlite'), before = readFileSync(file), beforeStat = lstatSync(file), rootStat = lstatSync(f.source);
  expect([before[18], before[19]]).toEqual([2, 2]); expect(readdirSync(f.source)).toEqual(['gateway.sqlite']);
  const originalPragma = Database.prototype.pragma, originalOpen = fs.open;
  const sourceOpenFlags: Array<string | number | undefined> = [];
  jest.spyOn(Database.prototype, 'pragma').mockImplementation(function(this: Database.Database, ...args: Parameters<typeof originalPragma>) {
    // Any SQLite access to the original is a regression, even if it happens to
    // leave no sidecars by the time the final directory assertion runs.
    expect(this.name).not.toBe(file); return originalPragma.apply(this, args);
  });
  jest.spyOn(fs, 'open').mockImplementation(async (...args: Parameters<typeof originalOpen>) => {
    if (args[0] === file) sourceOpenFlags.push(args[1]); return originalOpen(...args);
  });
  const result = await captureQuietWindowSqlite(f.input);
  expect(result.receipt.observedVersions).toEqual([{file: 'gateway.sqlite', before: expect.any(Number), after: expect.any(Number), readerProvenance: 'VERIFIED_PRIVATE_COPY'}]);
  expect(result.receipt).toMatchObject({sourceDbWalBytesUnchanged: true, allWriterFenceProven: false});
  expect(sourceOpenFlags.length).toBeGreaterThanOrEqual(3);
  expect(sourceOpenFlags.every(flags => flags === (constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)))).toBe(true);
  expect(readFileSync(file)).toEqual(before); expect(lstatSync(file)).toMatchObject({ino: beforeStat.ino, size: beforeStat.size, mode: beforeStat.mode, mtimeMs: beforeStat.mtimeMs, ctimeMs: beforeStat.ctimeMs});
  expect(lstatSync(f.source)).toMatchObject({ino: rootStat.ino, mtimeMs: rootStat.mtimeMs, ctimeMs: rootStat.ctimeMs});
  expect(readdirSync(f.source)).toEqual(['gateway.sqlite']);
  expect(readdirSync(f.output + '-closed-wal-inputs')).toEqual(['gateway.sqlite']);
  const copy = new Database(join(f.output, 'gateway.sqlite'), {readonly: true}); opened.push(copy);
  expect(copy.prepare('SELECT state FROM job').get()).toEqual({state: 'pending'});
  expect(copy.pragma('journal_mode', {simple: true})).toBe('delete');
});

test('mixed active WAL and closed WAL retain truthful per-file reader provenance', async () => {
  const f = fixture(); f.writers[0].close();
  const result = await captureQuietWindowSqlite(f.input);
  expect(result.receipt.observedVersions.map(({file, readerProvenance}) => ({file, readerProvenance}))).toEqual([
    {file: 'account-ai.sqlite', readerProvenance: 'VERIFIED_PRIVATE_COPY'},
    {file: 'allowances.sqlite', readerProvenance: 'SOURCE_CONNECTION'},
    {file: 'gateway.sqlite', readerProvenance: 'SOURCE_CONNECTION'},
  ]);
  expect(readdirSync(f.output + '-closed-wal-inputs')).toEqual(['account-ai.sqlite']);
  expect(readdirSync(f.source).filter(name => name.startsWith('account-ai'))).toEqual(['account-ai.sqlite']);
});

test.each(['-wal', '-shm'])('a single remaining %s sidecar still rejects without creating copy staging', async sidecar => {
  const f = fixture('gateway'); f.writers[0].close();
  writeFileSync(join(f.source, 'gateway.sqlite' + sidecar), 'SYNTHETIC_UNPAIRED_SIDECAR', {mode: 0o600});
  const before = readdirSync(f.source);
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('WAL_SIDECARS_REQUIRED');
  expect(readdirSync(f.source)).toEqual(before); expect(existsSync(f.output)).toBe(false);
  expect(existsSync(f.output + '-closed-wal-inputs')).toBe(false);
});

test('source mutation during closed-WAL byte copy rejects and preserves private partials', async () => {
  const f = fixture('gateway'); f.writers[0].close(); const originalOpen = fs.open;
  const source = join(f.source, 'gateway.sqlite'), staged = join(f.output + '-closed-wal-inputs', 'gateway.sqlite');
  jest.spyOn(fs, 'open').mockImplementation(async (...args: Parameters<typeof originalOpen>) => {
    const handle = await originalOpen(...args);
    if (args[0] === staged) {const bytes = readFileSync(source); bytes[bytes.length - 1] ^= 1; writeFileSync(source, bytes);}
    return handle;
  });
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('INPUT_CHANGED');
  expect(existsSync(staged)).toBe(true); expect(existsSync(f.output)).toBe(false);
});

test('a writer adding source WAL sidecars after private copying invalidates the whole observed window', async () => {
  const f = fixture('gateway'); f.writers[0].close(); const original = Database.prototype.backup;
  jest.spyOn(Database.prototype, 'backup').mockImplementation(function(this: Database.Database, ...args: Parameters<typeof original>) {
    return original.apply(this, args).then(value => {
      const writer = new Database(join(f.source, 'gateway.sqlite')); opened.push(writer);
      writer.exec("UPDATE job SET state='committed-after-copy'"); return value;
    });
  });
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('SOURCE_SET_CHANGED');
  expect(existsSync(join(f.output, 'gateway.sqlite'))).toBe(true);
  expect(existsSync(join(f.source, 'gateway.sqlite-wal'))).toBe(true);
});

test('transient source sidecar create/delete churn is rejected even when names and DB bytes return unchanged', async () => {
  const f = fixture('gateway'); f.writers[0].close(); const original = Database.prototype.backup;
  const source = join(f.source, 'gateway.sqlite'), before = readFileSync(source);
  jest.spyOn(Database.prototype, 'backup').mockImplementation(function(this: Database.Database, ...args: Parameters<typeof original>) {
    return original.apply(this, args).then(async value => {
      await new Promise(resolve => setTimeout(resolve, 20));
      const writer = new Database(source); writer.pragma('schema_version');
      expect(existsSync(source + '-wal')).toBe(true); expect(existsSync(source + '-shm')).toBe(true);
      writer.close();
      expect(readdirSync(f.source)).toEqual(['gateway.sqlite']); expect(readFileSync(source)).toEqual(before);
      return value;
    });
  });
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('SOURCE_SET_CHANGED');
  expect(existsSync(join(f.output, 'gateway.sqlite'))).toBe(true);
});

test('private closed-WAL staging is exclusive and never overwrites an existing path', async () => {
  const f = fixture('gateway'); f.writers[0].close(); const directory = f.output + '-closed-wal-inputs';
  mkdirSync(directory, {mode: 0o700}); writeFileSync(join(directory, 'keep'), 'PRESERVE');
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('OUTPUT_EXISTS');
  expect(readFileSync(join(directory, 'keep'), 'utf8')).toBe('PRESERVE'); expect(existsSync(f.output)).toBe(false);
});

test.each(['changed-copy', 'extra-file'])('private closed-WAL staging %s is rejected after backup', async kind => {
  const f = fixture('gateway'); f.writers[0].close(); const original = Database.prototype.backup;
  const directory = f.output + '-closed-wal-inputs';
  jest.spyOn(Database.prototype, 'backup').mockImplementation(function(this: Database.Database, ...args: Parameters<typeof original>) {
    return original.apply(this, args).then(value => {
      if (kind === 'extra-file') writeFileSync(join(directory, 'unexpected'), 'SYNTHETIC');
      else {const file = join(directory, 'gateway.sqlite'), bytes = readFileSync(file); bytes[bytes.length - 1] ^= 1; writeFileSync(file, bytes);}
      return value;
    });
  });
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('OUTPUT_CHANGED');
  expect(existsSync(join(f.output, 'gateway.sqlite'))).toBe(true);
});

test('copied SQL foreign-key corruption is rejected', async () => {
  const f = fixture('gateway'); f.writers[0].pragma('foreign_keys=OFF');
  f.writers[0].exec('CREATE TABLE parent(id INTEGER PRIMARY KEY); CREATE TABLE child(id INTEGER REFERENCES parent(id)); INSERT INTO child VALUES(99)');
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('COPY_INTEGRITY'); expect(existsSync(join(f.output, 'gateway.sqlite'))).toBe(true);
});

test('caller input changes do not alter frozen destination or DB scope', async () => {
  const f = fixture('gateway'); const original = Database.prototype.backup;
  jest.spyOn(Database.prototype, 'backup').mockImplementation(function(this: Database.Database, ...args: Parameters<typeof original>) {
    f.input.outputDirectory = join(f.root, 'unapproved'); f.input.databaseFiles = ['managed-ai-budget.sqlite'];
    return original.apply(this, args);
  });
  const result = await captureQuietWindowSqlite(f.input); expect(result.receipt.files.map(x => x.file)).toEqual(['gateway.sqlite']);
  expect(existsSync(join(f.root, 'unapproved'))).toBe(false);
});

test('abort and invalid bounds reject before output', async () => {
  const f = fixture('gateway'), abort = new AbortController(); abort.abort(); f.input.signal = abort.signal;
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('ABORTED'); expect(existsSync(f.output)).toBe(false);
  const g = fixture('gateway'); g.input.limits.timeoutMs = 60001;
  await expect(captureQuietWindowSqlite(g.input)).rejects.toThrow('LIMITS_INVALID'); expect(existsSync(g.output)).toBe(false);
});

test('synthetic mode cannot point at either production source and private mode needs actual platform binding', async () => {
  const f = fixture('gateway'); f.input.sourceDirectory = '/var/data/just-speak'; f.input.outputDirectory = '/tmp/synthetic-forbidden';
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow(/^QUIET_CAPTURE_(SYNTHETIC_PRODUCTION_PATH|PATH_OVERLAP_OR_INVALID)$/);
  const g = fixture('gateway'); g.input.mode = 'linux-private'; await expect(captureQuietWindowSqlite(g.input)).rejects.toThrow('PLATFORM_BINDING');
});

test.each(['account', 'gateway'] as const)('%s public binding rejects missing or alternate actual runtime DB paths', role => {
  const account = role === 'account', root = account ? '/var/data/verory-account-verification' : '/var/data/just-speak';
  const env: Record<string, string | undefined> = {RENDER: 'true', RENDER_INSTANCE_ID: 'synthetic-instance',
    RENDER_SERVICE_ID: account ? 'srv-db9j7ndg1s2s738ts8mg' : 'srv-dapr62s9v7es739l8ejg',
    RENDER_GIT_COMMIT: account ? '4e1b54c6ebf53bd7ef6f347be3e65441c829563e' : '2c7e5c970cdf95a587178ed988dee1d6b2ada609',
    BETA_STORE_PATH: root + '/gateway.sqlite', BETA_PERSISTENT_ROOT: '/var/data'};
  expect(quietWindowPublicBindingMatches(role, env)).toBe(true);
  for (const name of Object.keys(env)) expect(quietWindowPublicBindingMatches(role, {...env, [name]: undefined})).toBe(false);
  expect(quietWindowPublicBindingMatches(role, {...env, BETA_STORE_PATH: '/var/data/other/gateway.sqlite'})).toBe(false);
  expect(quietWindowPublicBindingMatches(role, {...env, BETA_PERSISTENT_ROOT: root})).toBe(false);
});
