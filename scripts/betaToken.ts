import { mkdirSync, realpathSync, writeFileSync } from 'fs';
import { dirname, resolve, sep } from 'path';
import { BetaStore } from '../src/server/betaStore';

function option(args: string[], name: string) { const i=args.indexOf(name); return i<0?undefined:args[i+1]; }
/** Local admin only. No dotenv, HTTP route or plaintext-recovery function. */
function main() {
  const [command,...args]=process.argv.slice(2);
  const dbPath=resolve(option(args,'--store')||process.env.BETA_STORE_PATH||'.local-beta/gateway.sqlite');
  mkdirSync(dirname(dbPath),{recursive:true,mode:0o700});
  const store=new BetaStore(dbPath);
  try {
    if (command==='list') { console.log(JSON.stringify(store.list(),null,2)); return; }
    if (command==='revoke') {
      const id=option(args,'--id');
      if (!id || !/^bt_[a-f0-9-]{36}$/.test(id) || !store.revoke(id)) throw new Error('Invalid record ID');
      console.log(JSON.stringify({id,status:'revoked'})); return;
    }
    if (command!=='create') throw new Error('Unknown command');
    const output=option(args,'--output-file');
    if (!output && !args.includes('--stdout')) throw new Error('Use --output-file .local-beta/secrets/name.token');
    let target: string | undefined;
    if (output) {
      const secretRoot=resolve('.local-beta/secrets'); target=resolve(output);
      if (!target.startsWith(secretRoot+sep) || !target.endsWith('.token')) throw new Error('Output must be an ignored .local-beta/secrets/*.token file');
      mkdirSync(dirname(target),{recursive:true,mode:0o700});
      if (realpathSync(dirname(target))!==dirname(target) || realpathSync(secretRoot)!==secretRoot) throw new Error('Secret path must not be redirected');
    }
    const asr=option(args,'--asr-limit'), llm=option(args,'--llm-limit');
    const issued=store.create(option(args,'--label')||'tester',asr===undefined?undefined:Number(asr),llm===undefined?undefined:Number(llm));
    try {
      if (target) { writeFileSync(target,issued.token+'\n',{flag:'wx',mode:0o600}); console.log(JSON.stringify({id:issued.record.id,status:'created',credential:'written_once_to_file'})); }
      else process.stdout.write(issued.token+'\n'); // Explicit interactive --stdout only; never used by acceptance automation.
    } catch { store.revoke(issued.record.id); throw new Error('Credential delivery failed; record revoked'); }
  } finally { store.close(); }
}
try { main(); } catch { console.error('Beta token command failed. Check command, safe paths and local store permissions.'); process.exitCode=1; }
