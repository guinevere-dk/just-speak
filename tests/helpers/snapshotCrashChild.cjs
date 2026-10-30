// A disposable, offline test process. It never imports a server entry point.
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

process.umask(0o077);
const offline = () => { throw new Error('SNAPSHOT_CHILD_NETWORK_FORBIDDEN'); };
global.fetch = offline;
for (const name of ['node:http', 'node:https']) {
  const api = require(name);
  api.request = offline;
  api.get = offline;
}
require('node:net').connect = offline;
require('node:net').createConnection = offline;
require('node:tls').connect = offline;

// Transpile the same TypeScript helper used by Jest, in memory only.
require.extensions['.ts'] = (module, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    fileName: filename,
    compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true},
  });
  module._compile(result.outputText, filename);
};

const Database = require('better-sqlite3');
const {SnapshotLab} = require('./snapshotLab.ts');
const {SqliteAccountStore} = require('../../src/server/accounts/sqliteAccountStore.ts');
const {SqliteAccountDeletionRequests} = require('../../src/server/accounts/accountDeletionRequests.ts');

const send = message => new Promise((resolve, reject) => {
  if (!process.send || !process.connected) return reject(new Error('SNAPSHOT_CHILD_IPC_CLOSED'));
  process.send(message, error => error ? reject(error) : resolve());
});
const receive = type => new Promise((resolve, reject) => {
  process.once('message', message => {
    if (!message || message.type !== type) reject(new Error('SNAPSHOT_CHILD_PROTOCOL'));
    else resolve();
  });
});

// If its parent disappears, this test process cannot remain alive indefinitely.
// Parent waits for actual process exit before cleaning its verified temp root.
const watchdog = setTimeout(() => process.exit(92), 30_000);
process.once('disconnect', () => process.exit(93));

async function main() {
  if (!process.send) throw new Error('SNAPSHOT_CHILD_REQUIRES_IPC');
  const lab = new SnapshotLab();
  const start = receive('start');
  await send({type: 'created', pid: process.pid, root: lab.root});
  await start;

  const now = Date.UTC(2026, 9, 30);
  const accountId = 'va_00000000-0000-0000-0000-000000000004';
  const accounts = new SqliteAccountStore(path.join(lab.source, 'accounts.sqlite'), lab.source, () => now);
  const requests = new SqliteAccountDeletionRequests(path.join(lab.source, 'account-deletions.sqlite'), lab.source, () => now);
  // Both service connections remain open so committed rows live in WAL files.
  const writer = new Database(path.join(lab.source, 'accounts.sqlite'));
  writer.prepare('INSERT INTO accounts VALUES(?,?,?,?,NULL)').run(
    accountId, 'https://securetoken.google.com/synthetic', 'synthetic-crash-account', 'd'.repeat(64),
  );
  writer.close();
  requests.request({account: {kind: 'signed_in', identity: {
    accountId, provider: 'firebase', issuer: 'https://securetoken.google.com/synthetic', subject: 'synthetic-crash-account',
  }, session: {accountId, revoked: false, expiresAtMs: now + 60_000}}});

  const validate = directory => {
    const accountDb = new Database(path.join(directory, 'accounts.sqlite'), {readonly: true, fileMustExist: true});
    const requestDb = new Database(path.join(directory, 'account-deletions.sqlite'), {readonly: true, fileMustExist: true});
    try {
      const rows = requestDb.prepare('SELECT account_id FROM account_deletion_requests').all();
      if (rows.length !== 1 || rows.some(row => !accountDb.prepare('SELECT 1 FROM accounts WHERE account_id=?').get(row.account_id))) {
        throw new Error('SNAPSHOT_CHILD_FIXTURE_MISMATCH');
      }
    } finally { requestDb.close(); accountDb.close(); }
  };
  lab.seal();
  const baseline = await lab.snapshot(validate);
  const begin = receive('begin-interrupted');
  await send({type: 'baseline', directory: path.basename(baseline.directory)});
  await begin;

  await lab.snapshot(validate, async index => {
    if (index !== 0) throw new Error('SNAPSHOT_CHILD_PASSED_KILL_POINT');
    const partial = fs.readdirSync(lab.root).filter(name => name.startsWith('snapshot-') && name !== path.basename(baseline.directory));
    if (partial.length !== 1) throw new Error('SNAPSHOT_CHILD_PARTIAL_NOT_UNIQUE');
    // This IPC acknowledgement is sent only after SQLite backup() has resolved.
    // The asynchronous hook then holds the real snapshot before the manifest.
    await send({type: 'backup-paused', pid: process.pid, directory: partial[0], copied: index + 1});
    await new Promise(() => {});
  });
  // A missing await in SnapshotLab would reach this and fail the parent test.
  accounts.close();
  requests.close();
  throw new Error('SNAPSHOT_CHILD_UNEXPECTED_COMPLETION');
}

main().catch(async () => {
  // Do not log exceptions, paths, rows, tokens or keys from this process.
  try { await send({type: 'failed', code: 'SNAPSHOT_CHILD_FAILED'}); } catch {}
  clearTimeout(watchdog);
  process.exit(91);
});
