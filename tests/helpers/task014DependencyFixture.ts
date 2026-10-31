import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';

export const repositoryRoot = path.resolve(__dirname, '../..');
export const sha256 = (value: Buffer | string) => createHash('sha256').update(value).digest('hex');
export type FileSnapshot = Record<string, {sha256?: string; bytes: number; mtimeMs: number; nlink: number; mode: number; identity: string; link?: boolean}>;
export type SyntheticPackage = {name: string; version?: string; metadata?: Record<string, unknown>; files?: Record<string, string>};

export function writeFile(root: string, relative: string, contents: string): string {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  fs.writeFileSync(file, contents, {flag: 'wx'});
  return file;
}

export function packageFiles(root: string, item: SyntheticPackage) {
  const packageDirectory = path.join(root, 'node_modules', item.name);
  const metadata = {name: item.name, version: item.version || '1.0.0', main: 'index.cjs', ...item.metadata};
  writeFile(packageDirectory, 'package.json', JSON.stringify(metadata, null, 2) + '\n');
  for (const [name, value] of Object.entries(item.files || {'index.cjs': "module.exports = 'SYNTHETIC_PACKAGE_OK';\n"})) writeFile(packageDirectory, name, value);
  return packageDirectory;
}

export function snapshot(root: string): FileSnapshot {
  const result: FileSnapshot = {};
  function walk(folder: string) {
    for (const entry of fs.readdirSync(folder).sort()) {
      const file = path.join(folder, entry);
      const stat = fs.lstatSync(file);
      const relative = path.relative(root, file).split(path.sep).join('/');
      if (stat.isSymbolicLink()) {
        result[relative] = {bytes: stat.size, mtimeMs: stat.mtimeMs, nlink: stat.nlink, mode: stat.mode, identity: `${stat.dev}:${stat.ino}`, link: true};
      } else if (stat.isDirectory()) walk(file);
      else result[relative] = {sha256: sha256(fs.readFileSync(file)), bytes: stat.size, mtimeMs: stat.mtimeMs, nlink: stat.nlink, mode: stat.mode, identity: `${stat.dev}:${stat.ino}`};
    }
  }
  walk(root);
  return result;
}

export function createDependencyFixture(parent: string, id: number, packages: SyntheticPackage[] = [{name: 'fixture-main'}], direct?: Record<string, string>) {
  const root = path.join(parent, 'fixture-' + id);
  const original = path.join(root, 'parent');
  const workspaceRoot = path.join(original, 'clone', 'workspace');
  fs.mkdirSync(workspaceRoot, {recursive: true});
  const dependencies = direct || Object.fromEntries(packages.map(item => [item.name, item.version || '1.0.0']));
  const manifest = {name: 'task014-synthetic-app', version: '1.0.0', private: true, dependencies};
  writeFile(workspaceRoot, 'package.json', JSON.stringify(manifest, null, 2) + '\n');
  const lockPackages: Record<string, unknown> = {'': manifest};
  for (const item of packages) {
    packageFiles(workspaceRoot, item);
    lockPackages['node_modules/' + item.name] = {version: item.version || '1.0.0', resolved: 'https://synthetic.invalid/' + item.name + '.tgz', integrity: 'sha512-U1lOVEhFVElDX09OTFk=', ...item.metadata};
  }
  writeFile(workspaceRoot, 'package-lock.json', JSON.stringify({name: manifest.name, version: manifest.version, lockfileVersion: 3, requires: true, packages: lockPackages}, null, 2) + '\n');
  return {root, original, workspaceRoot, packages, packagePath: (name = 'fixture-main') => path.join(workspaceRoot, 'node_modules', name)};
}

export function rewriteJson(file: string, mutate: (value: any) => void) {
  const value = JSON.parse(fs.readFileSync(file, 'utf8'));
  mutate(value);
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

export function exactManifest(workspaceRoot: string) {
  return {schemaVersion: 1, files: Object.entries(snapshot(workspaceRoot)).map(([file, item]) => {
    if (item.link || !item.sha256) throw new Error('SYNTHETIC_MANIFEST_LINK_REJECTED');
    return {path: file, size: item.bytes, sha256: item.sha256};
  })};
}

export function syntheticEnvironment(temp: string): NodeJS.ProcessEnv {
  return {NODE_ENV: 'test', TEMP: temp, TMP: temp, PATH: process.env.PATH,
    ...(process.platform === 'win32' ? {SystemRoot: process.env.SystemRoot, WINDIR: process.env.WINDIR, PATHEXT: '.COM;.EXE;.BAT;.CMD'} : {})};
}

export function runWorker(fixture: ReturnType<typeof createDependencyFixture>, mode: string, extra: Record<string, unknown> = {}) {
  const request = path.join(fixture.root, mode + '.request.json');
  fs.writeFileSync(request, JSON.stringify({workspaceRoot: fixture.workspaceRoot, mode, ...extra}, null, 2) + '\n', {flag: 'wx'});
  const worker = path.join(repositoryRoot, 'tests/helpers/task014DependencyWorker.cjs');
  const result = spawnSync(process.execPath, [worker, request], {cwd: fixture.workspaceRoot,
    env: syntheticEnvironment(fixture.root), encoding: 'utf8', windowsHide: true, timeout: 20000});
  const stdout = String(result.stdout || ''), stderr = String(result.stderr || '');
  const stdoutFile = writeFile(fixture.root, mode + '.stdout.log', stdout);
  const stderrFile = writeFile(fixture.root, mode + '.stderr.log', stderr);
  return {status: result.status, signal: result.signal, error: result.error?.message,
    stdout, stderr, stdoutSha256: sha256(stdout), stderrSha256: sha256(stderr),
    stdoutFile: path.relative(repositoryRoot, stdoutFile).split(path.sep).join('/'),
    stderrFile: path.relative(repositoryRoot, stderrFile).split(path.sep).join('/'),
    parsed: stdout.trim() ? JSON.parse(stdout) : null};
}
