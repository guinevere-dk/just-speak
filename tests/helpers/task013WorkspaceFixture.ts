import fs from 'node:fs';
import path from 'node:path';
import {createHash, randomBytes} from 'node:crypto';
import {spawnSync} from 'node:child_process';

const {SOURCE_FILES, REQUIRED_FLAGS} = require('../../scripts/androidPlayPreflight.cjs');
export const repositoryRoot = path.resolve(__dirname, '../..');
export const sha256 = (bytes: Buffer | string) => createHash('sha256').update(bytes).digest('hex');
export type Snapshot = Record<string, {sha256?: string; bytes?: number; mtimeMs: number; links?: number; link?: true}>;

export function syntheticEnvironment(temp: string): NodeJS.ProcessEnv {
  return {NODE_ENV: 'test', PATH: process.env.PATH, PATHEXT: '.COM;.EXE;.BAT;.CMD',
    SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR, TEMP: temp, TMP: temp,
    GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_SYSTEM: process.platform === 'win32' ? 'NUL' : '/dev/null',
    GIT_CONFIG_GLOBAL: process.platform === 'win32' ? 'NUL' : '/dev/null',
    GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0'};
}

export function git(repository: string, args: string[], environment: NodeJS.ProcessEnv): string {
  const result = spawnSync('git', ['-c', 'core.hooksPath=', '-c', 'commit.gpgsign=false',
    '-c', 'core.fsmonitor=false', '-c', 'core.autocrlf=false', '-c', 'user.name=Synthetic Fixture',
    '-c', 'user.email=synthetic@example.invalid', '-C', repository, ...args],
  {cwd: repository, env: environment, encoding: 'utf8', windowsHide: true, timeout: 20000});
  if (result.status !== 0) throw new Error('TASK013_SYNTHETIC_GIT_FAILED_' + result.status);
  return result.stdout.trim();
}

export function snapshot(root: string, excluded?: string): Snapshot {
  const result: Snapshot = {};
  function walk(folder: string) {
    for (const name of fs.readdirSync(folder).sort()) {
      const file = path.join(folder, name);
      if (excluded && file === excluded) continue;
      const stat = fs.lstatSync(file);
      const relative = path.relative(root, file).split(path.sep).join('/');
      if (stat.isSymbolicLink()) result[relative] = {link: true, mtimeMs: stat.mtimeMs};
      else if (stat.isDirectory()) walk(file);
      else result[relative] = {sha256: sha256(fs.readFileSync(file)), bytes: stat.size, mtimeMs: stat.mtimeMs, links: stat.nlink};
    }
  }
  walk(root);
  return result;
}

export function createFixture(parent: string, serial: number) {
  const repository = path.join(parent, 'repository-' + serial);
  const environment = syntheticEnvironment(parent);
  fs.mkdirSync(repository);
  for (const name of SOURCE_FILES as string[]) {
    const destination = path.join(repository, name);
    fs.mkdirSync(path.dirname(destination), {recursive: true});
    fs.writeFileSync(destination, fs.readFileSync(path.join(repositoryRoot, name)), {flag: 'wx'});
  }
  fs.writeFileSync(path.join(repository, 'App.tsx'), 'export default function SyntheticApp() { return null; }\n', {flag: 'wx'});
  fs.writeFileSync(path.join(repository, 'AppMain.tsx'), 'export const AppContent = () => null;\n', {flag: 'wx'});
  fs.writeFileSync(path.join(repository, 'package-lock.json'), '{"lockfileVersion":3,"packages":{}}\n', {flag: 'wx'});
  fs.writeFileSync(path.join(repository, 'src/task013Synthetic.ts'), "export const fixture = 'synthetic-only';\n", {flag: 'wx'});
  fs.writeFileSync(path.join(repository, 'android/gradlew'), '#!/bin/sh\nprintf synthetic-only\nexit 1\n', {flag: 'wx'});
  git(repository, ['init', '--template=', '-b', 'codex/isolated-learning-transfer'], environment);
  git(repository, ['add', '--', ...SOURCE_FILES, 'App.tsx', 'AppMain.tsx', 'package-lock.json', 'src/task013Synthetic.ts', 'android/gradlew'], environment);
  git(repository, ['update-index', '--chmod=+x', 'android/gradlew'], environment);
  git(repository, ['commit', '-m', 'Synthetic TASK-013 immutable source fixture'], environment);
  const sourceSha = git(repository, ['rev-parse', 'HEAD'], environment);
  const outputRoot = path.join(repository, '.local-beta/play-candidates', randomBytes(16).toString('hex'));
  // Parent containers are an explicit fixture setup, never a side effect of a
  // losing atomic claimant. The candidate leaf itself remains nonexistent.
  fs.mkdirSync(path.dirname(outputRoot), {recursive: true});
  const options = {sourceSha, outputRoot, variant: 'internalPlayRelease', abi: 'arm64-v8a',
    versionName: '1.1.9', versionCode: 88, packageName: 'com.justspeak.app',
    flags: Object.fromEntries(REQUIRED_FLAGS.map((name: string) => [name, true]))};
  const engineEnvironment = Object.fromEntries(Object.entries(environment).filter(([name]) => !name.startsWith('GIT_')));
  const dependencies = {repository, environment: engineEnvironment};
  return {repository, environment, sourceSha, outputRoot, options, dependencies};
}

export function writeSentinel(repository: string, relative: string, marker = 'TASK013_SYNTHETIC_SENTINEL') {
  const file = path.join(repository, relative);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, marker, {flag: 'wx'});
  return file;
}
