/**
 * runGateway.ts
 * Standalone Gateway Server Runner
 * 
 * Invariants:
 * - Default: mock upstream mode, isLiveCallAuthorized = false (fails closed).
 * - Live mode requires BOTH OPENAI_UPSTREAM_MODE=live AND OPENAI_LIVE_AUTHORIZED=1.
 * - Loads .env.local on the server using loadBenchmarkEnv (credentials never touch the client).
 */

import { createGatewayServer } from './gatewayServer';
import { loadBenchmarkEnv } from '../ai/benchmark/benchmarkEnv';

// Safely load local environment variables on the server (override: false)
loadBenchmarkEnv();

const PORT = parseInt(process.env.PORT || '3000', 10);
const UPSTREAM_MODE = (process.env.OPENAI_UPSTREAM_MODE === 'live' || process.env.UPSTREAM_MODE === 'live') ? 'live' : 'mock';
const IS_LIVE_AUTHORIZED = UPSTREAM_MODE === 'live' && (process.env.OPENAI_LIVE_AUTHORIZED === '1' || process.env.OPENAI_LIVE_AUTHORIZED === 'true');

const server = createGatewayServer({
  port: PORT,
  upstreamMode: UPSTREAM_MODE,
  isLiveCallAuthorized: IS_LIVE_AUTHORIZED,
  onLog: (msg) => {
    console.log(`[${new Date().toISOString()}] ${msg}`);
  },
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`=======================================================`);
  console.log(` App Gateway listening on http://0.0.0.0:${PORT}`);
  console.log(` Upstream Mode: ${UPSTREAM_MODE}`);
  console.log(` Live Calls Authorized: ${IS_LIVE_AUTHORIZED}`);
  console.log(`=======================================================`);
});
