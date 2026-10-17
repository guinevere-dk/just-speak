"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mockSafetyConfig = mockSafetyConfig;
exports.validSafetyConfig = validSafetyConfig;
exports.safetyConfigFromEnv = safetyConfigFromEnv;
const path_1 = require("path");
const fields = {
    perTokenDailyAsr: 'BETA_DAILY_ASR_LIMIT', perTokenDailyLlm: 'BETA_DAILY_LLM_LIMIT',
    globalDailyAttempts: 'BETA_GLOBAL_DAILY_LIMIT', requestsPerMinute: 'BETA_REQUESTS_PER_MINUTE',
    perTokenConcurrency: 'BETA_PER_TOKEN_CONCURRENCY', globalConcurrency: 'BETA_GLOBAL_CONCURRENCY',
    maxAudioBytes: 'BETA_MAX_AUDIO_BYTES', maxJsonBytes: 'BETA_MAX_JSON_BYTES',
    bodyTimeoutMs: 'BETA_BODY_TIMEOUT_MS', headerTimeoutMs: 'BETA_HEADER_TIMEOUT_MS',
    asrTimeoutMs: 'BETA_ASR_TIMEOUT_MS', llmTimeoutMs: 'BETA_LLM_TIMEOUT_MS',
};
/** Mock-only defaults. Live never fills missing settings from this object. */
function mockSafetyConfig(storePath) {
    return { authEnabled: true, storePath, persistentRoot: (0, path_1.dirname)((0, path_1.resolve)(storePath)), perTokenDailyAsr: 20, perTokenDailyLlm: 40,
        globalDailyAttempts: 300, requestsPerMinute: 12, perTokenConcurrency: 1, globalConcurrency: 3,
        maxAudioBytes: 4 * 1024 * 1024, maxJsonBytes: 64 * 1024,
        bodyTimeoutMs: 30000, headerTimeoutMs: 10000, asrTimeoutMs: 45000, llmTimeoutMs: 30000 };
}
function validSafetyConfig(config) {
    if (!config || config.authEnabled !== true || !config.storePath || config.storePath === ':memory:' || !config.persistentRoot)
        return false;
    const root = (0, path_1.resolve)(config.persistentRoot), store = (0, path_1.resolve)(config.storePath), within = (0, path_1.relative)(root, store);
    if (!within || within.startsWith('..') || (0, path_1.isAbsolute)(within) || root === (0, path_1.parse)(root).root)
        return false;
    if (Object.keys(fields).some(k => !Number.isSafeInteger(config[k]) || config[k] <= 0))
        return false;
    return config.perTokenConcurrency <= config.globalConcurrency && config.globalConcurrency <= 32
        && config.maxAudioBytes <= 16 * 1024 * 1024 && config.maxJsonBytes <= 256 * 1024
        && config.headerTimeoutMs <= config.bodyTimeoutMs && config.bodyTimeoutMs <= 120000
        && config.asrTimeoutMs <= 120000 && config.llmTimeoutMs <= 120000;
}
function safetyConfigFromEnv(env, mode) {
    const config = mode === 'mock' ? mockSafetyConfig(env.BETA_STORE_PATH || '.local-beta/gateway.sqlite') : {};
    if (env.BETA_AUTH_ENABLED !== undefined || mode === 'live')
        config.authEnabled = env.BETA_AUTH_ENABLED === '1';
    if (env.BETA_STORE_PATH !== undefined || mode === 'live')
        config.storePath = env.BETA_STORE_PATH;
    if (env.BETA_PERSISTENT_ROOT !== undefined || mode === 'live')
        config.persistentRoot = env.BETA_PERSISTENT_ROOT;
    if (mode === 'live' && (!(0, path_1.isAbsolute)(config.storePath || '') || !(0, path_1.isAbsolute)(config.persistentRoot || '')))
        return undefined;
    for (const [key, name] of Object.entries(fields)) {
        if (env[name] !== undefined || mode === 'live')
            config[key] = /^\d+$/.test(env[name] || '') ? Number(env[name]) : NaN;
    }
    return validSafetyConfig(config) ? config : undefined;
}
