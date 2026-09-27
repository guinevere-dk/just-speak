import { existsSync, mkdirSync, realpathSync, writeFileSync } from 'fs';
import { dirname, resolve, sep } from 'path';
import { BetaStore } from '../src/server/betaStore';
/** Explicit local operator content access. No network/provider imports or automatic evaluation. */
export function runEvaluationPoolCommand(args:string[]) {
  const [command,...options]=args;
  const value=(name:string)=>{const i=options.indexOf(name);return i<0?undefined:options[i+1];};
  const path=resolve(value('--store')||process.env.BETA_STORE_PATH||'.local-beta/gateway.sqlite');
  if(!existsSync(path)) throw new Error('Existing operational store required');
  const store=new BetaStore(path,undefined,Number(process.env.BETA_EVAL_RETENTION_DAYS||180));
  try {
    if(command==='purge') return {purged:store.participation.purge()};
    if(command==='summary') return store.list();
    if(command!=='export') throw new Error('Use export, purge, or summary');
    const output=value('--output');if(!output)throw new Error('Output required');
    const root=resolve('.local-beta/evaluation-exports'),target=resolve(output);
    if(!target.startsWith(root+sep)||!target.endsWith('.jsonl'))throw new Error('Use ignored .local-beta/evaluation-exports/*.jsonl');
    mkdirSync(dirname(target),{recursive:true,mode:0o700});
    if(realpathSync(dirname(target))!==dirname(target)||realpathSync(root)!==root)throw new Error('Redirected export path');
    const rows=store.participation.export({since:value('--since'),until:value('--until'),limit:Number(value('--limit')||100),
      thumbsDown:options.includes('--thumbs-down'),reason:value('--reason'),family:value('--family'),topic:value('--topic')});
    writeFileSync(target,rows.map(r=>JSON.stringify(r)).join('\n')+(rows.length?'\n':''),{flag:'wx',mode:0o600});
    return {exported:rows.length};
  } finally {store.close();}
}
if(require.main===module) {
  try {console.log(JSON.stringify(runEvaluationPoolCommand(process.argv.slice(2))));}
  catch {console.error('Evaluation operation failed. Check local store, filters and ignored output path.');process.exitCode=1;}
}
