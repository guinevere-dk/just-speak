import {fork, ChildProcess} from 'child_process';
import {lstatSync, readFileSync, readdirSync, realpathSync, rmSync, existsSync} from 'fs';
import {tmpdir} from 'os';
import {basename, dirname, join, parse, resolve, sep} from 'path';
import Database from 'better-sqlite3';
import {assertSnapshotComplete} from '../helpers/snapshotLab';

type ChildMessage = {type: string; pid?: number; root?: string; directory?: string; copied?: number};
type Exit = {code: number | null; signal: NodeJS.Signals | null};

function message(child: ChildProcess, type: string): Promise<ChildMessage> {
  return new Promise((yes, no) => {
    const timer = setTimeout(() => finish(Error('SNAPSHOT_CHILD_IPC_TIMEOUT_' + type)), 10_000);
    const onMessage = (value: unknown) => {
      const data = value as ChildMessage | null;
      if (!data || data.type !== type) return finish(Error('SNAPSHOT_CHILD_UNEXPECTED_MESSAGE_' + type));
      finish(undefined, data);
    };
    const onError = () => finish(Error('SNAPSHOT_CHILD_PROCESS_ERROR'));
    const onExit = () => finish(Error('SNAPSHOT_CHILD_EXITED_BEFORE_' + type));
    const finish = (error?: Error, value?: ChildMessage) => {
      clearTimeout(timer);
      child.off('message', onMessage); child.off('error', onError); child.off('exit', onExit);
      if (error) no(error); else yes(value!);
    };
    child.on('message', onMessage); child.once('error', onError); child.once('exit', onExit);
  });
}

async function bounded<T>(promise: Promise<T>, timeoutMs: number, code: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([promise, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(Error(code)), timeoutMs);
    })]);
  } finally { if (timer) clearTimeout(timer); }
}

function ownedRoot(root: unknown): string {
  if (typeof root !== 'string' || resolve(root) !== root || dirname(root) !== realpathSync(tmpdir()) ||
      !/^verory-snapshot-lab-[A-Za-z0-9]{6}$/.test(basename(root)) || realpathSync(root) !== root) {
    throw Error('UNSAFE_SNAPSHOT_CHILD_ROOT');
  }
  for (let current = root; ; current = dirname(current)) {
    const stat = lstatSync(current);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw Error('UNSAFE_SNAPSHOT_CHILD_ANCESTOR');
    if (current === parse(current).root) break;
  }
  return root;
}

function snapshotDirectory(root: string, name: unknown): string {
  if (typeof name !== 'string' || !/^snapshot-[a-f0-9-]{36}$/.test(name)) throw Error('UNSAFE_SNAPSHOT_CHILD_DIRECTORY');
  const directory = join(ownedRoot(root), name);
  const stat = lstatSync(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || realpathSync(directory) !== directory) throw Error('UNSAFE_SNAPSHOT_CHILD_DIRECTORY');
  return directory;
}

function cleanOwnedRoot(root: string) {
  ownedRoot(root);
  const verifyTree = (directory: string) => {
    for (const name of readdirSync(directory)) {
      const file = resolve(directory, name);
      const stat = lstatSync(file);
      if (!file.startsWith(root + sep) || stat.isSymbolicLink()) throw Error('UNSAFE_SNAPSHOT_CHILD_CLEANUP');
      if (stat.isDirectory()) verifyTree(file);
      else if (!stat.isFile() || stat.nlink !== 1) throw Error('UNSAFE_SNAPSHOT_CHILD_CLEANUP');
    }
  };
  verifyTree(root);
  rmSync(root, {recursive: true, force: false, maxRetries: 3, retryDelay: 100});
}

test('real child kill after one SQLite backup leaves no complete manifest, rejects restore input and preserves prior snapshot', async () => {
  // No inherited Node hooks, service configuration or credentials enter the child.
  const env: NodeJS.ProcessEnv = {NODE_ENV: 'test'};
  for (const name of ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'TMPDIR']) {
    if (process.env[name] !== undefined) env[name] = process.env[name];
  }
  const child = fork(join(__dirname, '../helpers/snapshotCrashChild.cjs'), [], {
    execArgv: [], env, stdio: ['ignore', 'pipe', 'pipe', 'ipc'], windowsHide: true,
  });
  let closed = false;
  const exit = new Promise<Exit>(yes => child.once('close', (code, signal) => {closed = true; yes({code, signal});}));
  // Observe errors even between IPC handshakes, without exposing raw diagnostics.
  let processError = false, stdoutBytes = 0, stderrBytes = 0;
  child.on('error', () => {processError = true;});
  child.stdout!.on('data', (chunk: Buffer) => {stdoutBytes += chunk.length;});
  child.stderr!.on('data', (chunk: Buffer) => {stderrBytes += chunk.length;});
  let root: string | undefined;
  try {
    const created = await message(child, 'created');
    expect(created.pid).toBe(child.pid);
    root = ownedRoot(created.root);
    const baselineReady = message(child, 'baseline');
    child.send({type: 'start'});
    const baseline = snapshotDirectory(root, (await baselineReady).directory);
    expect(() => assertSnapshotComplete(baseline)).not.toThrow();
    const before = Object.fromEntries(readdirSync(baseline).map(name => [name, readFileSync(join(baseline, name))]));
    expect(Object.keys(before).sort()).toEqual(['account-deletions.sqlite', 'accounts.sqlite', 'manifest.json']);

    const pausedReady = message(child, 'backup-paused');
    child.send({type: 'begin-interrupted'});
    const paused = await pausedReady;
    expect(paused.pid).toBe(child.pid);
    expect(paused.copied).toBe(1);
    const partial = snapshotDirectory(root, paused.directory);
    expect(partial).not.toBe(baseline);
    expect(readdirSync(partial)).toEqual(['account-deletions.sqlite']);
    const backup = new Database(join(partial, 'account-deletions.sqlite'), {readonly: true, fileMustExist: true});
    try {
      expect(backup.pragma('integrity_check', {simple: true})).toBe('ok');
      expect(backup.prepare('SELECT count(*) AS count FROM account_deletion_requests').get()).toEqual({count: 1});
    } finally {backup.close();}
    // All source locks are genuinely held while the child is paused.
    for (const name of ['accounts.sqlite', 'account-deletions.sqlite']) {
      const writer = new Database(join(root, 'source', name));
      try {writer.pragma('busy_timeout=0'); expect(() => writer.exec('BEGIN IMMEDIATE')).toThrow(/locked/);}
      finally {if (writer.inTransaction) writer.exec('ROLLBACK'); writer.close();}
    }

    expect(child.exitCode).toBeNull();
    expect(child.signalCode).toBeNull();
    // Kill only this fork's handle; never enumerate or terminate other processes.
    expect(child.kill('SIGKILL')).toBe(true);
    const ended = await bounded(exit, 10_000, 'SNAPSHOT_CHILD_KILL_EXIT_TIMEOUT');
    // Windows may report a nonzero code rather than the POSIX signal string.
    expect(ended.signal === 'SIGKILL' || (ended.code !== null && ended.code !== 0)).toBe(true);
    expect(closed).toBe(true);
    expect(processError).toBe(false);
    expect(stdoutBytes).toBe(0);
    expect(stderrBytes).toBe(0);

    expect(existsSync(join(partial, 'manifest.json'))).toBe(false);
    // This is the same completeness gate invoked by SnapshotLab.restore().
    expect(() => assertSnapshotComplete(partial)).toThrow('INCOMPLETE_SNAPSHOT');
    expect(readdirSync(root).some(name => name.startsWith('restore-'))).toBe(false);
    expect(readdirSync(baseline).sort()).toEqual(Object.keys(before).sort());
    for (const [name, bytes] of Object.entries(before)) expect(readFileSync(join(baseline, name))).toEqual(bytes);
    expect(() => assertSnapshotComplete(baseline)).not.toThrow();

    // Crash recovery releases every fence; committed source rows remain readable.
    for (const [name, table] of [['accounts.sqlite', 'accounts'], ['account-deletions.sqlite', 'account_deletion_requests']]) {
      const db = new Database(join(root, 'source', name), {fileMustExist: true});
      try {
        db.pragma('busy_timeout=0'); db.exec('BEGIN IMMEDIATE'); db.exec('ROLLBACK');
        expect(db.pragma('integrity_check', {simple: true})).toBe('ok');
        expect(db.prepare('SELECT count(*) AS count FROM ' + table).get()).toEqual({count: 1});
      } finally {db.close();}
    }
  } finally {
    if (!closed) {
      child.kill('SIGKILL');
      await bounded(exit, 10_000, 'SNAPSHOT_CHILD_CLEANUP_EXIT_TIMEOUT');
    }
    // Never remove a fixture while its child may still be using it.
    if (root) cleanOwnedRoot(root);
  }
}, 45_000);
