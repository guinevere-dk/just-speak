import Database from 'better-sqlite3';
import {createHash} from 'crypto';
import {chmodSync, existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, symlinkSync, writeFileSync} from 'fs';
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

test('hardlinks, linked source and existing output are rejected without overwrite', async () => {
  const f = fixture('gateway'); linkSync(join(f.source, 'gateway.sqlite'), join(f.root, 'alias.sqlite'));
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('PATH_BOUNDARY');
  const g = fixture('gateway'), alias = join(g.root, 'alias'); symlinkSync(g.source, alias, process.platform === 'win32' ? 'junction' : 'dir');
  g.input.sourceDirectory = alias; await expect(captureQuietWindowSqlite(g.input)).rejects.toThrow('PATH_BOUNDARY');
  const h = fixture('gateway'); mkdirSync(h.output); writeFileSync(join(h.output, 'keep'), 'KEEP');
  await expect(captureQuietWindowSqlite(h.input)).rejects.toThrow('OUTPUT_EXISTS'); expect(readFileSync(join(h.output, 'keep'), 'utf8')).toBe('KEEP');
});

test('missing WAL sidecars fail before readonly SQLite can create them', async () => {
  const f = fixture('gateway'); f.writers[0].close(); const before = readdirSync(f.source);
  await expect(captureQuietWindowSqlite(f.input)).rejects.toThrow('WAL_SIDECARS_REQUIRED');
  expect(readdirSync(f.source)).toEqual(before); expect(existsSync(f.output)).toBe(false);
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
