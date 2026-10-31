import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createFixture, repositoryRoot, sha256, snapshot, syntheticEnvironment} from '../helpers/task013WorkspaceFixture';

const engine = require('../../scripts/androidPlayIsolatedWorkspace.cjs');
let evidenceRoot: string;
let serial = 0;
const evidence: any[] = [];
beforeAll(() => {evidenceRoot = fs.mkdtempSync(path.join(repositoryRoot, 'artifacts/task-013-rework-workspace-process-'));});
afterAll(() => fs.writeFileSync(path.join(evidenceRoot, 'process-evidence.json'), JSON.stringify({
  schemaVersion: 1, scope: 'fresh synthetic subprocess fixtures', nativeBuildExecuted: false,
  signingExecuted: false, actualDependenciesCopied: false, cases: evidence,
}, null, 2) + '\n', {flag: 'wx'}));
const fixture = () => createFixture(evidenceRoot, ++serial);
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
async function waitFor(file: string) {
  const until = Date.now() + 20000;
  while (!fs.existsSync(file)) {
    if (Date.now() > until) throw new Error('SYNTHETIC_WORKER_PHASE_TIMEOUT');
    await delay(20);
  }
}
function launch(item: ReturnType<typeof fixture>, controlDirectory: string, mode: 'race' | 'kill', id: string) {
  const request = path.join(controlDirectory, id + '.input.json');
  fs.writeFileSync(request, JSON.stringify({repository: item.repository, options: item.options, controlDirectory, mode, id}), {flag: 'wx'});
  const environment: NodeJS.ProcessEnv = {NODE_ENV: 'test', ...Object.fromEntries(
    Object.entries(syntheticEnvironment(evidenceRoot)).filter(([name]) => !name.startsWith('GIT_')))};
  const child = spawn(process.execPath, [path.join(repositoryRoot, 'tests/helpers/task013WorkspaceWorker.cjs'), request], {
    cwd: item.repository, env: environment, windowsHide: true,
  });
  let stdout = '', stderr = '';
  child.stdout.on('data', bytes => stdout += String(bytes));
  child.stderr.on('data', bytes => stderr += String(bytes));
  const done = new Promise<{status: number | null; signal: NodeJS.Signals | null; stdout: string; stderr: string}>((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (status, signal) => resolve({status, signal, stdout, stderr}));
  });
  return {child, done};
}
function recordConsole(directory: string, name: string, result: {stdout: string; stderr: string}) {
  const raw = result.stdout + result.stderr;
  const file = path.join(directory, name + '.console.log');
  fs.writeFileSync(file, raw, {flag: 'wx'});
  expect(raw).not.toMatch(/SYNTHETIC_NEVER_ECHO|synthetic@example\.invalid/);
  expect(raw).not.toContain(repositoryRoot);
  return {path: path.relative(repositoryRoot, file).split(path.sep).join('/'), sha256: sha256(raw)};
}

test('two actual processes competing after admission yield exactly one atomic claim and an unchanged winner after loser retry', async () => {
  const item = fixture();
  const before = snapshot(item.repository);
  const control = fs.mkdtempSync(path.join(evidenceRoot, 'race-control-'));
  const children = [launch(item, control, 'race', 'a'), launch(item, control, 'race', 'b')];
  try {
    await Promise.all(['a', 'b'].map(id => waitFor(path.join(control, id + '.ready'))));
    fs.writeFileSync(path.join(control, 'release'), 'ATOMIC_CLAIM_RACE_START', {flag: 'wx'});
    const results = await Promise.all(children.map(child => child.done));
    expect(results.map(result => result.status).sort()).toEqual([1, 2]);
    expect(results.every(result => result.stderr === '')).toBe(true);
    const parsed = results.map(result => JSON.parse(result.stdout));
    expect(parsed.filter(result => result.ok)).toHaveLength(1);
    expect(parsed.find(result => result.ok).report).toMatchObject({reservation: 'CLAIMED', sourceCopy: 'COMPLETE',
      status: 'BLOCKED_DEPENDENCY_ISOLATION', workspacePrepared: false, buildAllowed: false});
    const loser = parsed.find(result => !result.ok);
    expect(loser.error).toMatch(/^PLAY_ISOLATION_(?:OUTPUT_EXISTS|FAILED)$/);
    expect(snapshot(item.repository, item.outputRoot)).toEqual(before);
    const complete = snapshot(item.outputRoot);
    expect(() => engine.prepareWorkspace(item.options, item.dependencies)).toThrow(/^PLAY_ISOLATION_[A-Z_]+$/);
    expect(snapshot(item.outputRoot)).toEqual(complete);
    const logs = results.map((result, index) => recordConsole(control, 'worker-' + index, result));
    evidence.push({label: 'two-process-atomic-claim', attempts: 2, winners: 1, losers: 1,
      parsed, logs, winnerUnchangedOnRetry: true, originalUnchanged: true,
      before, after: snapshot(item.repository, item.outputRoot), completeSnapshot: complete});
  } finally {
    for (const child of children) if (child.child.exitCode === null && child.child.signalCode === null) child.child.kill('SIGKILL');
    await Promise.all(children.map(child => child.done));
  }
}, 90000);

test('actual process termination after first copied file preserves incomplete output and forbids automatic reuse', async () => {
  const item = fixture();
  const before = snapshot(item.repository);
  const control = fs.mkdtempSync(path.join(evidenceRoot, 'kill-control-'));
  const worker = launch(item, control, 'kill', 'killed');
  try {
    await waitFor(path.join(control, 'killed.ready'));
    expect(fs.existsSync(path.join(item.outputRoot, 'lease.json'))).toBe(true);
    expect(fs.existsSync(path.join(item.outputRoot, 'evidence/source-complete.json'))).toBe(false);
    expect(worker.child.kill('SIGKILL')).toBe(true);
    const result = await worker.done;
    expect(result.status !== 0).toBe(true);
    expect(result.status !== 2).toBe(true);
    expect(fs.existsSync(path.join(item.outputRoot, 'evidence/source-complete.json'))).toBe(false);
    expect(fs.existsSync(path.join(item.outputRoot, 'evidence/result.json'))).toBe(false);
    const partial = snapshot(item.outputRoot);
    expect(Object.keys(partial).some(file => file.startsWith('workspace/'))).toBe(true);
    expect(() => engine.prepareWorkspace(item.options, item.dependencies)).toThrow(/^PLAY_ISOLATION_[A-Z_]+$/);
    expect(snapshot(item.outputRoot)).toEqual(partial);
    expect(snapshot(item.repository, item.outputRoot)).toEqual(before);
    const log = recordConsole(control, 'killed-worker', result);
    evidence.push({label: 'actual-mid-copy-process-kill', observedPhase: 'AFTER_FIRST_PHYSICAL_COPY',
      exitCode: result.status, signal: result.signal, log, partialPreserved: true, sourceCompleteMarker: false,
      reuseRejected: true, originalUnchanged: true, before, after: snapshot(item.repository, item.outputRoot), partial});
  } finally {
    if (worker.child.exitCode === null && worker.child.signalCode === null) worker.child.kill('SIGKILL');
    await worker.done;
  }
}, 90000);
