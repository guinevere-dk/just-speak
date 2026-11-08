import { mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { createGatewayServer } from './gatewayServer';
import { safetyConfigFromEnv } from './betaConfig';
import { BetaStore } from './betaStore';
import { createGatewayShutdown } from './gracefulShutdown';
import { playIntegrityVerifierFromEnv } from './playIntegrity';
import { accountRuntimeFromEnv } from './accounts/accountRuntime';
import {accountCanaryRuntimeFromEnv} from './accounts/accountCanaryRuntime';
import {assertLegacyGatewayMode} from './accounts/publicCostMode';

// Deliberately no dotenv/benchmark credential loader. Mock never reads a provider key.
const requestedMode=process.env.OPENAI_UPSTREAM_MODE || (process.env.BETA_ENV==='production'?'':'mock');
// Closure-08: account verification is the only candidate paid entrypoint.
// Reject before stores, credentials, listeners or independent beta quotas.
assertLegacyGatewayMode(requestedMode);
if (!['mock','live'].includes(requestedMode) || (process.env.BETA_ENV==='production' && requestedMode!=='live')) {
  console.error('Gateway configuration invalid'); process.exitCode=1;
} else {
  const mode=requestedMode as 'mock'|'live';
  const safety=safetyConfigFromEnv(process.env,mode);
  const port=Number(process.env.PORT||3000);
  let store: BetaStore | undefined;
  try {
    if (safety) { const path=resolve(safety.storePath); mkdirSync(dirname(path),{recursive:true,mode:0o700}); store=new BetaStore(path, undefined, Number(process.env.BETA_EVAL_RETENTION_DAYS || 180)); }
  } catch { console.error('Beta store unavailable; AI routes disabled'); }
  let accounts: ReturnType<typeof accountRuntimeFromEnv>;
  let canary:ReturnType<typeof accountCanaryRuntimeFromEnv>,canaryFailed=false;
  try { canary=accountCanaryRuntimeFromEnv(process.env,store,safety);if(!canary)accounts = accountRuntimeFromEnv(process.env, store); }
  catch { canaryFailed=process.env.VERORY_ACCOUNT_CANARY_ENABLED!==undefined&&process.env.VERORY_ACCOUNT_CANARY_ENABLED!=='0';console.error('Account authority unavailable; account routes disabled'); }
  if (!Number.isInteger(port) || port<1 || port>65535||canaryFailed) { accounts?.close();canary?.close(); store?.close(); console.error('Gateway configuration unavailable'); process.exitCode=1; }
  else {
    const host=process.env.BETA_BIND_HOST||'127.0.0.1';
    const server=createGatewayServer({upstreamMode:mode,safety,store,
      appLinkFingerprints: process.env.ANDROID_APP_LINK_SHA256?.split(',').map((value: string) => value.trim()),
      playIntegrityVerifier:playIntegrityVerifierFromEnv(process.env),
      ...(canary??{accountSessions:accounts?.service}),readinessCheck:canary?.ready,
      openAiKey:mode==='live'?process.env.OPENAI_API_KEY:undefined,
      isLiveCallAuthorized:mode==='live' && process.env.OPENAI_LIVE_AUTHORIZED==='1'});
    server.listen(port,host,() => console.log(JSON.stringify({event:'gateway_listening',host,port,mode})));
    store?.participation.purge();store?.quality.purge();
    const retentionTimer=setInterval(()=>{try{store?.participation.purge();store?.quality.purge();accounts?.purge();}catch{console.error('Retention cleanup failed');}},3600000);
    retentionTimer.unref();server.once('close',()=>clearInterval(retentionTimer));
    const stores = { close: () => { accounts?.close();canary?.close(); store?.close(); } };
    const shutdown=createGatewayShutdown(server,stores);
    process.on('SIGINT',shutdown); process.on('SIGTERM',shutdown);
    server.on('error',() => { console.error('Gateway listener unavailable'); stores.close(); process.exitCode=1; });
  }
}
