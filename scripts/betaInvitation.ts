import { mkdirSync, realpathSync, writeFileSync } from 'fs';
import { dirname, resolve, sep } from 'path';
import { BetaStore } from '../src/server/betaStore';
import { ACTIVATION_ORIGIN } from '../src/config/betaActivation';
const option = (name: string) => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
function main() {
  const root = resolve('.local-beta/secrets'), target = resolve(option('--output-file') || '');
  if (!target.startsWith(root + sep) || !target.endsWith('.invitation')) throw new Error('Output path required');
  mkdirSync(dirname(target), { recursive: true, mode: 0o700 });
  if (realpathSync(dirname(target)) !== dirname(target) || realpathSync(root) !== root) throw new Error('Redirected path');
  const dbPath = resolve(option('--store') || process.env.BETA_STORE_PATH || '.local-beta/gateway.sqlite');
  mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
  const store = new BetaStore(dbPath);
  try {
    const issued = store.createActivation(option('--label') || 'tester');
    try {
      // URL fragment is never sent in a browser GET or HTTP Referer. Do not log/reference-dump it.
      writeFileSync(target, ACTIVATION_ORIGIN + '/activate#ref=' + issued.reference + '\n', { flag: 'wx', mode: 0o600 });
      console.log(JSON.stringify({ id: issued.id, expiresAt: issued.expiresAt, status: 'written_once_to_file' }));
    } catch { store.revokeActivation(issued.id); throw new Error('Invitation delivery failed'); }
  } finally { store.close(); }
}
try { main(); } catch { console.error('Invitation creation failed. Check the local store and ignored output file path.'); process.exitCode = 1; }
