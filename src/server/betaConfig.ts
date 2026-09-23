import { dirname, isAbsolute, parse, relative, resolve } from 'path';

export interface BetaSafetyConfig {
  authEnabled: true;
  storePath: string;
  persistentRoot: string;
  perTokenDailyAsr: number;
  perTokenDailyLlm: number;
  globalDailyAttempts: number;
  requestsPerMinute: number;
  perTokenConcurrency: number;
  globalConcurrency: number;
  maxAudioBytes: number;
  maxJsonBytes: number;
  bodyTimeoutMs: number;
  headerTimeoutMs: number;
  asrTimeoutMs: number;
  llmTimeoutMs: number;
}
const fields = {
  perTokenDailyAsr: 'BETA_DAILY_ASR_LIMIT', perTokenDailyLlm: 'BETA_DAILY_LLM_LIMIT',
  globalDailyAttempts: 'BETA_GLOBAL_DAILY_LIMIT', requestsPerMinute: 'BETA_REQUESTS_PER_MINUTE',
  perTokenConcurrency: 'BETA_PER_TOKEN_CONCURRENCY', globalConcurrency: 'BETA_GLOBAL_CONCURRENCY',
  maxAudioBytes: 'BETA_MAX_AUDIO_BYTES', maxJsonBytes: 'BETA_MAX_JSON_BYTES',
  bodyTimeoutMs: 'BETA_BODY_TIMEOUT_MS', headerTimeoutMs: 'BETA_HEADER_TIMEOUT_MS',
  asrTimeoutMs: 'BETA_ASR_TIMEOUT_MS', llmTimeoutMs: 'BETA_LLM_TIMEOUT_MS',
} as const;
/** Mock-only defaults. Live never fills missing settings from this object. */
export function mockSafetyConfig(storePath: string): BetaSafetyConfig {
  return { authEnabled: true, storePath, persistentRoot: dirname(resolve(storePath)), perTokenDailyAsr: 20, perTokenDailyLlm: 40,
    globalDailyAttempts: 300, requestsPerMinute: 12, perTokenConcurrency: 1, globalConcurrency: 3,
    maxAudioBytes: 4 * 1024 * 1024, maxJsonBytes: 64 * 1024,
    bodyTimeoutMs: 30000, headerTimeoutMs: 10000, asrTimeoutMs: 45000, llmTimeoutMs: 30000 };
}
export function validSafetyConfig(config?: BetaSafetyConfig): config is BetaSafetyConfig {
  if (!config || config.authEnabled !== true || !config.storePath || config.storePath === ':memory:' || !config.persistentRoot) return false;
  const root=resolve(config.persistentRoot), store=resolve(config.storePath), within=relative(root,store);
  if (!within || within.startsWith('..') || isAbsolute(within) || root===parse(root).root) return false;
  if (Object.keys(fields).some(k => !Number.isSafeInteger(config[k as keyof typeof fields]) || config[k as keyof typeof fields] <= 0)) return false;
  return config.perTokenConcurrency <= config.globalConcurrency && config.globalConcurrency <= 32
    && config.maxAudioBytes <= 16 * 1024 * 1024 && config.maxJsonBytes <= 256 * 1024
    && config.headerTimeoutMs <= config.bodyTimeoutMs && config.bodyTimeoutMs <= 120000
    && config.asrTimeoutMs <= 120000 && config.llmTimeoutMs <= 120000;
}
export function safetyConfigFromEnv(env: Record<string,string|undefined>, mode: 'mock' | 'live'): BetaSafetyConfig | undefined {
  const config: any = mode === 'mock' ? mockSafetyConfig(env.BETA_STORE_PATH || '.local-beta/gateway.sqlite') : {};
  if (env.BETA_AUTH_ENABLED !== undefined || mode === 'live') config.authEnabled = env.BETA_AUTH_ENABLED === '1';
  if (env.BETA_STORE_PATH !== undefined || mode === 'live') config.storePath = env.BETA_STORE_PATH;
  if (env.BETA_PERSISTENT_ROOT !== undefined || mode === 'live') config.persistentRoot = env.BETA_PERSISTENT_ROOT;
  if (mode === 'live' && (!isAbsolute(config.storePath || '') || !isAbsolute(config.persistentRoot || ''))) return undefined;
  for (const [key, name] of Object.entries(fields)) {
    if (env[name] !== undefined || mode === 'live') config[key] = /^\d+$/.test(env[name] || '') ? Number(env[name]) : NaN;
  }
  return validSafetyConfig(config) ? config : undefined;
}
