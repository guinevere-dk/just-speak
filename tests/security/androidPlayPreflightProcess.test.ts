import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomBytes} from 'node:crypto';
import {spawn, spawnSync} from 'node:child_process';

const {SOURCE_FILES} = require('../../scripts/androidPlayPreflight.cjs');
const actualRepository = path.resolve(__dirname, '../..');
const sourceFiles: string[] = [...SOURCE_FILES, 'scripts/androidPlayPreflight.cjs', 'scripts/buildAndroidPlayBundle.ps1'];
const digest = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
const windows = process.platform === 'win32' ? describe : describe.skip;

windows('actual PowerShell Preflight and read-only Git in newly created synthetic repositories', () => {
  let evidenceRoot: string;
  let serial = 0;
  let shell: string;
  let environment: NodeJS.ProcessEnv;
  const evidence: any[] = [];

  beforeAll(() => {
    evidenceRoot = fs.mkdtempSync(path.join(actualRepository, 'artifacts/task-012-preflight-process-'));
    shell = path.join(process.env.SystemRoot!, 'System32/WindowsPowerShell/v1.0/powershell.exe');
    environment = {NODE_ENV: 'test', PATH: process.env.PATH, PATHEXT: '.COM;.EXE;.BAT;.CMD', SystemRoot: process.env.SystemRoot,
      WINDIR: process.env.WINDIR, TEMP: evidenceRoot, TMP: evidenceRoot,
      PSModulePath: path.join(path.dirname(shell), 'Modules'),
      GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_SYSTEM: 'NUL', GIT_CONFIG_GLOBAL: 'NUL',
      GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0'};
  });
  afterAll(() => fs.writeFileSync(path.join(evidenceRoot, 'process-evidence.json'), JSON.stringify({
    schema: 1, scope: 'synthetic-only', powershellPreflightExecuted: true,
    signingExecuted: false, buildExecuted: false, verifyConfigExecuted: false, gradleExecuted: false,
    cases: evidence,
  }, null, 2) + '\n', {flag: 'wx'}));

  function git(repository: string, args: string[]) {
    const result = spawnSync('git', ['-c', 'core.hooksPath=', '-c', 'commit.gpgsign=false',
      '-c', 'core.fsmonitor=false', '-c', 'core.autocrlf=false', '-c', 'user.name=Synthetic Fixture',
      '-c', 'user.email=synthetic@example.invalid', '-C', repository, ...args], {
      cwd: repository, env: environment, encoding: 'utf8', windowsHide: true, timeout: 10000,
    });
    if (result.status !== 0) throw new Error('SYNTHETIC_GIT_SETUP_FAILED_' + result.status);
    return result.stdout.trim();
  }
  function fixture() {
    const repository = path.join(evidenceRoot, 'repository-' + (++serial));
    fs.mkdirSync(repository);
    for (const name of sourceFiles) {
      const destination = path.join(repository, name);
      fs.mkdirSync(path.dirname(destination), {recursive: true});
      fs.writeFileSync(destination, fs.readFileSync(path.join(actualRepository, name)), {flag: 'wx'});
    }
    git(repository, ['init', '--template=', '-b', 'codex/isolated-learning-transfer']);
    git(repository, ['add', '--', ...sourceFiles]);
    git(repository, ['commit', '-m', 'Synthetic source-only preflight fixture']);
    const sourceSha = git(repository, ['rev-parse', 'HEAD']);
    const outputRoot = path.join(repository, '.local-beta/play-candidates', randomBytes(16).toString('hex'));
    const args = ['-NoProfile', '-NonInteractive', '-File', path.join(repository, 'scripts/buildAndroidPlayBundle.ps1'),
      '-Mode', 'Preflight', '-SourceSha', sourceSha, '-OutputRoot', outputRoot,
      '-Variant', 'internalPlayRelease', '-ApplicationId', 'com.justspeak.app', '-VersionName', '1.1.9',
      '-InternalVersionCode', '88', '-ReactNativeArchitectures', 'arm64-v8a',
      '-InternalPlayCanary', '-TransferWorkspace', '-AccountVerificationClient', '-AccountAiVerification', '-AccountBilling'];
    return {repository, sourceSha, outputRoot, args};
  }
  function snapshot(repository: string) {
    const result: any = {};
    function walk(folder: string) {
      for (const name of fs.readdirSync(folder).sort()) {
        const file = path.join(folder, name);
        const stat = fs.lstatSync(file);
        if (stat.isDirectory()) walk(file);
        else {
          const relative = path.relative(repository, file).replaceAll('\\', '/');
          result[relative] = {sha256: digest(fs.readFileSync(file)), bytes: stat.size, mtimeMs: stat.mtimeMs};
        }
      }
    }
    walk(repository);
    return result;
  }
  function record(label: string, item: ReturnType<typeof fixture>, before: any, result: {status: number | null; stdout: string; stderr: string}) {
    const after = snapshot(item.repository);
    expect(after).toEqual(before);
    const logFile = label + '-' + serial + '.console.log';
    const raw = result.stdout + result.stderr;
    fs.writeFileSync(path.join(evidenceRoot, logFile), raw, {flag: 'wx'});
    expect(result.stderr).toBe('');
    const parsed = JSON.parse(result.stdout);
    expect(parsed).toMatchObject({buildAllowed: false, SIGNED_AAB: false, PLAY_UPLOAD: false, PRODUCTION_GO: false});
    expect(raw).not.toContain(item.repository);
    expect(raw).not.toMatch(/synthetic@example\.invalid|SYNTHETIC_NEVER_ECHO/);
    evidence.push({label, sourceSha: item.sourceSha, exit: result.status, output: parsed,
      consoleFile: logFile, consoleSha256: digest(raw), unchanged: true, before, after});
    return parsed;
  }
  function run(item: ReturnType<typeof fixture>, label: string, expectedExit: number,
    args = item.args, env = environment) {
    const before = snapshot(item.repository);
    const result = spawnSync(shell, args, {cwd: item.repository, env, encoding: 'utf8', windowsHide: true, timeout: 30000});
    expect(result.error).toBeUndefined();
    const parsed = record(label, item, before, result);
    expect(result.status).toBe(expectedExit);
    return parsed;
  }

  test('complete PowerShell-to-Node-to-real-Git path checks source and absent ignored output without changing any file', () => {
    const item = fixture();
    const result = run(item, 'valid-preflight', 0);
    expect(result).toMatchObject({sourceSha: item.sourceSha, staticPreflight: 'CHECKED',
      nativeIsolation: 'BLOCKED_NATIVE_ISOLATION', signingWrapper: 'NO_GO_SIGNING_WRAPPER',
      output: {created: false, observedAbsent: true, reserved: false, routingApplied: false},
      playObservation: {queriedThisRun: false, reserved: false}});
    expect(fs.existsSync(item.outputRoot)).toBe(false);
  });

  test('real Git source SHA and dirty-state rejection do not touch sources or Git metadata', () => {
    const item = fixture();
    const args = item.args.map(arg => arg === item.sourceSha ? 'f'.repeat(40) : arg);
    expect(run(item, 'wrong-source', 1, args).error).toBe('PLAY_PREFLIGHT_SOURCE_SHA_REJECTED');
    fs.writeFileSync(path.join(item.repository, 'synthetic-untracked.txt'), 'SYNTHETIC_UNCOMMITTED', {flag: 'wx'});
    expect(run(item, 'dirty-source', 1).error).toBe('PLAY_PREFLIGHT_SOURCE_DIRTY');
  });

  test('preserved output AAB, identity, log, intermediate and snapshot prevent PowerShell preflight', () => {
    const item = fixture();
    for (const name of ['app.aab', 'evidence/identity.json', 'evidence/gradle-redacted.log',
      'intermediates/merged-manifest.xml', 'snapshot/manifest.json']) {
      const file = path.join(item.outputRoot, name);
      fs.mkdirSync(path.dirname(file), {recursive: true});
      fs.writeFileSync(file, 'SYNTHETIC_SENTINEL_' + name, {flag: 'wx'});
    }
    expect(run(item, 'preserved-collision', 1).error).toBe('PLAY_PREFLIGHT_OUTPUT_EXISTS');
  });

  test.each(['filter.task012.clean', 'include.path', 'includeIf.gitdir:**.path'])
  ('default adapter rejects local Git %s by name before status or includes can run', (name: string) => {
    const item = fixture();
    git(item.repository, ['config', '--local', '--no-includes', name, 'SYNTHETIC_NEVER_ECHO']);
    expect(run(item, 'forbidden-git-' + name.replaceAll(/[^a-zA-Z0-9]/g, '-'), 1).error).toBe('PLAY_PREFLIGHT_GIT_REJECTED');
  });

  test.each([
    ['--assume-unchanged', 'app.json'], ['--skip-worktree', 'app.json'],
    ['--assume-unchanged', 'scripts/buildAndroidPlayBundle.ps1'], ['--skip-worktree', 'scripts/buildAndroidPlayBundle.ps1'],
  ])('Git index %s on %s cannot hide modified tracked input', (flag, file) => {
    const item = fixture();
    git(item.repository, ['update-index', flag, '--', file]);
    fs.appendFileSync(path.join(item.repository, file), '\n');
    expect(run(item, 'index-' + flag.slice(2) + '-' + path.basename(file), 1).error)
      .toBe('PLAY_PREFLIGHT_SOURCE_INDEX_FLAGS_REJECTED');
  });

  test('explicit secret-file arguments are rejected without creating or opening any synthetic secret material', () => {
    const item = fixture();
    for (const name of ['KeystorePath', 'CredentialPath', 'FirebaseConfigFile', 'NativeBuildStagingDirectory']) {
      expect(run(item, 'forbidden-parameter-' + name, 1,
        item.args.concat('-' + name, 'SYNTHETIC_NEVER_ECHO')).status).toBe('PREFLIGHT_ARGUMENT_OR_ENVIRONMENT_REJECTED');
    }
  });

  test('Node loader injection is refused by PowerShell before Node can evaluate it', () => {
    const item = fixture();
    for (const name of ['NODE_OPTIONS', 'NODE_PATH']) {
      expect(run(item, 'forbidden-node-' + name, 1, item.args,
        {...environment, [name]: 'SYNTHETIC_NEVER_ECHO'}).status).toBe('PREFLIGHT_ARGUMENT_OR_ENVIRONMENT_REJECTED');
    }
  });

  test('two actual concurrent PowerShell observers grant zero reservations and create no output', async () => {
    const item = fixture();
    const before = snapshot(item.repository);
    function launch(): Promise<{status: number | null; stdout: string; stderr: string}> {
      return new Promise((resolve, reject) => {
        const child = spawn(shell, item.args, {cwd: item.repository, env: environment, windowsHide: true});
        let stdout = '', stderr = '';
        child.stdout.on('data', chunk => stdout += String(chunk));
        child.stderr.on('data', chunk => stderr += String(chunk));
        child.on('error', reject);
        child.on('close', status => resolve({status, stdout, stderr}));
      });
    }
    const results = await Promise.all([launch(), launch()]);
    for (let index = 0; index < results.length; index += 1) {
      expect(results[index].status).toBe(0);
      const parsed = record('concurrent-observer-' + index, item, before, results[index]);
      expect(parsed.output.reserved).toBe(false);
      expect(parsed.outputReservation).toBe(false);
    }
    expect(fs.existsSync(item.outputRoot)).toBe(false);
  }, 30000);
});
