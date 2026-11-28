import {createHash} from 'crypto';
import {lstatSync, readFileSync, realpathSync} from 'fs';
import {isAbsolute, join, relative, resolve, sep} from 'path';
import {spawnSync} from 'child_process';
import {WindowsRestoreBoundary} from './encryptedSnapshot';

/** Trusted wrapper port. Native ACL checks are real; this is not a sandbox or
 * an OS network policy. Same-user/admin mutation must be excluded externally. */
export function createWindowsPrivateRestoreBoundary(input: {
  powershell: string; root: string; helper: string; trustedHelperSha256: string;
  executionMode: 'windows-private' | 'synthetic-only';
}): WindowsRestoreBoundary {
  const config = Object.freeze({...input});
  const fail = (): never => {throw Error('SNAPSHOT_RESTORE_WINDOWS_BOUNDARY_FAILED');};
  if (process.platform !== 'win32' || !['windows-private', 'synthetic-only'].includes(config.executionMode)
    || !/^[a-f0-9]{64}$/.test(config.trustedHelperSha256)) fail();
  for (const value of [config.powershell, config.root, config.helper]) if (!isAbsolute(value) || resolve(value) !== value) fail();
  if (config.executionMode === 'windows-private' && !['C:\\MyOPIcRestoreChecks', 'C:\\MyOPIcBackups\\server'].includes(config.root)) fail();
  const validateHelper = () => {
    const info = lstatSync(config.helper);
    if (!info.isFile() || info.isSymbolicLink() || info.nlink !== 1 || info.size > 32 * 1024
      || realpathSync.native(config.helper) !== config.helper
      || createHash('sha256').update(readFileSync(config.helper)).digest('hex') !== config.trustedHelperSha256) fail();
  };
  const check = (operation: 'create' | 'directory' | 'file', target: string) => {
    if (config.executionMode === 'windows-private' && config.root === 'C:\\MyOPIcBackups\\server' && operation === 'create') fail();
    validateHelper();
    const inside = relative(config.root, target);
    if (resolve(target) !== target || isAbsolute(inside) || inside === '..' || inside.startsWith('..' + sep)) fail();
    // A fresh explicit environment excludes NODE_OPTIONS, provider keys, and
    // inherited application configuration. No online/package commands exist.
    const systemRoot = process.env.SystemRoot;
    if (!systemRoot || !/^[A-Za-z]:\\Windows$/i.test(systemRoot)) fail();
    const result = spawnSync(config.powershell, ['-NoProfile', '-NonInteractive', '-File', config.helper,
      '-Operation', operation, '-Root', config.root, '-Target', target, '-ExecutionMode', config.executionMode], {
      windowsHide: true, timeout: 10_000, maxBuffer: 4096, encoding: 'utf8', shell: false,
      env: {SystemRoot: systemRoot, WINDIR: systemRoot, PATH: join(systemRoot, 'System32'), NODE_ENV: 'production'},
    });
    if (result.error || result.signal || result.status !== 0 || result.stderr.trim() || result.stdout.trim() !== '{"ok":true}') fail();
    validateHelper();
  };
  validateHelper();
  return Object.freeze({kind: 'windows-private-boundary-v1' as const,
    async createDirectory(target: string) {check('create', target);},
    async assertPath(target: string, directory: boolean) {check(directory ? 'directory' : 'file', target);}});
}
