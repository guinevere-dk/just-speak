import { mkdirSync } from 'fs';
import { dirname, resolve } from 'path';
import { createGatewayServer } from './gatewayServer';
import { safetyConfigFromEnv } from './betaConfig';
import { BetaStore } from './betaStore';

// Deliberately no dotenv/benchmark credential loader. Mock never reads a provider key.
const requestedMode=process.env.OPENAI_UPSTREAM_MODE || (process.env.BETA_ENV==='production'?'':'mock');
if (!['mock','live'].includes(requestedMode) || (process.env.BETA_ENV==='production' && requestedMode!=='live')) {
  console.error('Gateway configuration invalid'); process.exitCode=1;
} else {
  const mode=requestedMode as 'mock'|'live';
  const safety=safetyConfigFromEnv(process.env,mode);
  const port=Number(process.env.PORT||3000);
  let store: BetaStore | undefined;
  try {
    if (safety) { const path=resolve(safety.storePath); mkdirSync(dirname(path),{recursive:true,mode:0o700}); store=new BetaStore(path); }
  } catch { console.error('Beta store unavailable; AI routes disabled'); }
  if (!Number.isInteger(port) || port<1 || port>65535) { store?.close(); console.error('Gateway port invalid'); process.exitCode=1; }
  else {
    const server=createGatewayServer({upstreamMode:mode,safety,store,
      openAiKey:mode==='live'?process.env.OPENAI_API_KEY:undefined,
      isLiveCallAuthorized:mode==='live' && process.env.OPENAI_LIVE_AUTHORIZED==='1'});
    server.listen(port,process.env.BETA_BIND_HOST||'127.0.0.1',() => console.log(JSON.stringify({event:'gateway_listening',port,mode})));
    const shutdown=() => { server.close(() => { store?.close(); process.exit(0); }); setTimeout(() => process.exit(1),5000).unref(); };
    process.on('SIGINT',shutdown); process.on('SIGTERM',shutdown);
    server.on('error',() => { console.error('Gateway listener unavailable'); store?.close(); process.exitCode=1; });
  }
}
