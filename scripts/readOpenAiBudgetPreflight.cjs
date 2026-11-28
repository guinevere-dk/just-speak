'use strict';

// Six bounded GET requests (five with explicit cost-read omission). No network on import, writes, DB, model inference,
// retries or response/error body logging. Keys stay in memory and request headers.
const ORIGIN = 'https://api.openai.com';
const MAX_BYTES = 1024 * 1024, MAX_GETS = 7, TIMEOUT_MS = 8000, DAY = 86400;
const ID = /^proj_[A-Za-z0-9_-]{1,128}$/;
const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
function safeRequestId(value, secrets) {
  return typeof value === 'string' && value.length <= 128
    && (/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value) || /^req_[A-Za-z0-9_-]+$/.test(value))
    && !secrets.some(secret => value.includes(secret)) ? value : null;
}
function readCostSummary(raw, projectId, startSeconds, endSeconds) {
  const unknown = {status: 'UNKNOWN', totalUsd: null, bucketCount: null, resultCount: null, hasMore: null};
  if (!raw || raw.object !== 'page' || !Array.isArray(raw.data) || raw.data.length > 31
    || raw.has_more !== false || (raw.next_page !== undefined && raw.next_page !== null)) return unknown;
  const dates = new Set(); let nano = 0, resultCount = 0;
  for (const bucket of raw.data) {
    if (!bucket || bucket.object !== 'bucket' || !Number.isSafeInteger(bucket.start_time)
      || bucket.start_time < startSeconds || bucket.start_time >= endSeconds || bucket.start_time % DAY
      || !Number.isSafeInteger(bucket.end_time) || bucket.end_time <= bucket.start_time
      || bucket.end_time > bucket.start_time + DAY || dates.has(bucket.start_time)
      || !Array.isArray(bucket.results) || bucket.results.length > 1000) return unknown;
    dates.add(bucket.start_time);
    for (const row of bucket.results) {
      if (!row || row.object !== 'organization.costs.result' || row.project_id !== projectId
        || row.amount?.currency !== 'usd' || typeof row.amount.value !== 'number'
        || !Number.isFinite(row.amount.value) || Math.abs(row.amount.value) > 1e6) return unknown;
      nano += Math.round(row.amount.value * 1e9); resultCount++;
      if (!Number.isSafeInteger(nano) || Math.abs(nano) > 1e15) return unknown;
    }
  }
  return {status: 'VERIFIED', totalUsd: nano / 1e9, bucketCount: raw.data.length, resultCount, hasMore: false};
}
function readCapSummary(raw, kind, projectId) {
  if (!raw || raw.object !== kind + '.spend_limit' || raw.currency !== 'USD' || raw.interval !== 'month'
    || !Number.isSafeInteger(raw.threshold_amount) || raw.threshold_amount < 0
    || !['inactive', 'enforcing'].includes(raw.enforcement?.status)
    || (kind === 'project' && own(raw, 'project_id') && raw.project_id !== projectId)) {
    return {status: 'UNKNOWN', usdCents: null, enforcement: 'unknown'};
  }
  return {status: 'VERIFIED', usdCents: raw.threshold_amount, enforcement: raw.enforcement.status};
}
function readKeyMatchSummary(raw, inferenceKey) {
  const unknown = {status: 'UNKNOWN', keyCount: null, redactedMatchCount: null, uniqueRedactedMatch: false};
  if (!raw || !Array.isArray(raw.data) || raw.data.length > 100 || raw.has_more !== false) return unknown;
  let matches = 0;
  for (const row of raw.data) {
    if (typeof row?.redacted_value !== 'string' || row.redacted_value.length > 512) return unknown;
    const match = row.redacted_value.match(/^(sk-[A-Za-z0-9_-]+)(?:\.{3}|\*+)([A-Za-z0-9_-]+)$/);
    if (!match || match[1].length < 7 || match[2].length < 4 || match[1].length + match[2].length >= inferenceKey.length) return unknown;
    if (inferenceKey.startsWith(match[1]) && inferenceKey.endsWith(match[2])) matches++;
  }
  return {status: matches === 1 ? 'VERIFIED' : 'UNKNOWN', keyCount: raw.data.length,
    redactedMatchCount: matches, uniqueRedactedMatch: matches === 1};
}
function validateBindings(env, serviceId, projectId) {
  if (!/^srv-[a-z0-9]{10,40}$/.test(serviceId ?? '') || env.RENDER_SERVICE_ID !== serviceId) return 'WRONG_RENDER_SERVICE';
  if (!ID.test(projectId ?? '')) return 'INVALID_PROJECT';
  for (const key of ['OPENAI_COSTS_PROJECT_ID', 'OPENAI_PROJECT_ID', 'OPENAI_PROJECT']) {
    if (env[key] !== undefined && env[key] !== projectId) return 'PROJECT_ENV_MISMATCH';
  }
  if (!/^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(env.OPENAI_COSTS_ADMIN_KEY ?? '')) return 'ADMIN_KEY_MISSING_OR_INVALID';
  if (!/^sk-(?!admin-)[A-Za-z0-9_-]{16,4096}$/.test(env.OPENAI_API_KEY ?? '')) return 'INFERENCE_KEY_MISSING_OR_INVALID';
  return null;
}
async function runReadOnlyPreflight({env, serviceId, projectId, fetchImpl = globalThis.fetch, now = Date.now(), onStage = () => {}, skipCostsRead = false}) {
  const reason = validateBindings(env, serviceId, projectId);
  const result = {result: 'STOP', requestCount: 0, writes: 0, inferenceCalls: 0, stages: []};
  if (reason) return {...result, reason};
  if (typeof skipCostsRead !== 'boolean') return {...result, reason: 'INVALID_COSTS_MODE'};
  if (!Number.isSafeInteger(now) || now <= 0 || typeof fetchImpl !== 'function') return {...result, reason: 'RUNTIME_INVALID'};
  const date = new Date(now), start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) / 1000;
  const end = Math.floor(now / 1000);
  if (!skipCostsRead && end <= start) return {...result, reason: 'COST_PERIOD_TOO_SHORT'};
  const secrets = [env.OPENAI_COSTS_ADMIN_KEY, env.OPENAI_API_KEY];
  async function get(stage, url, inference = false) {
    const controller = new AbortController(), timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let receipt = {stage, method: 'GET', http: null, requestId: null, status: 'UNKNOWN'};
    try {
      const target = new URL(url);
      if (target.origin !== ORIGIN || target.username || target.password || target.hash || result.requestCount >= MAX_GETS) throw Error();
      result.requestCount++;
      const response = await fetchImpl(target.toString(), {method: 'GET',
        headers: {Authorization: 'Bearer ' + (inference ? env.OPENAI_API_KEY : env.OPENAI_COSTS_ADMIN_KEY)},
        redirect: 'error', signal: controller.signal});
      receipt.http = Number.isInteger(response.status) && response.status >= 100 && response.status <= 599 ? response.status : null;
      receipt.requestId = safeRequestId(response.headers.get('x-request-id'), secrets);
      if (!response.ok || response.redirected) { await response.body?.cancel(); throw Error(); }
      const announced = response.headers.get('content-length');
      if (announced !== null && (!/^\d+$/.test(announced) || Number(announced) > MAX_BYTES)) { await response.body?.cancel(); throw Error(); }
      const reader = response.body?.getReader(); if (!reader) throw Error();
      const chunks = []; let size = 0;
      try {
        for (;;) {
          const part = await reader.read(); if (part.done) break;
          size += part.value.byteLength;
          if (size > MAX_BYTES) { await reader.cancel(); throw Error(); }
          chunks.push(part.value);
        }
      } finally { reader.releaseLock(); }
      const raw = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      return {raw, projectMatches: response.headers.get('openai-project') === projectId, receipt};
    } catch { return {raw: null, projectMatches: false, receipt}; }
    finally { clearTimeout(timer); }
  }
  function record(response, summary) {
    const safe = {...response.receipt, ...summary}; result.stages.push(safe); onStage(safe); return safe;
  }
  const projectPath = ORIGIN + '/v1/organization/projects/' + projectId;
  const project = await get('project', projectPath);
  const projectVerified = project.raw?.object === 'organization.project' && project.raw?.id === projectId && project.raw?.status === 'active';
  record(project, {status: projectVerified ? 'VERIFIED' : 'UNKNOWN', matchesExpectedProject: projectVerified});
  if (!projectVerified) return {...result, reason: 'PROJECT_NOT_VERIFIED'};
  const capResponse = await get('project_cap', projectPath + '/spend_limit');
  const projectCap = record(capResponse, readCapSummary(capResponse.raw, 'project', projectId));
  const orgResponse = await get('organization_cap', ORIGIN + '/v1/organization/spend_limit');
  const organizationCap = record(orgResponse, readCapSummary(orgResponse.raw, 'organization', projectId));
  const costsUrl = new URL(ORIGIN + '/v1/organization/costs');
  for (const [key, value] of [['start_time', start], ['end_time', end], ['bucket_width', '1d'], ['limit', 31],
    ['project_ids', projectId], ['group_by', 'project_id']]) costsUrl.searchParams.append(key, String(value));
  if (skipCostsRead) {
    record({receipt: {stage: 'project_utc_month_costs', method: 'GET', http: null, requestId: null}},
      {status: 'NOT_REQUESTED', costStatus: 'UNKNOWN', totalUsd: null, bucketCount: null, resultCount: null, hasMore: null});
  } else {
    const costs = await get('project_utc_month_costs', costsUrl.toString());
    record(costs, readCostSummary(costs.raw, projectId, start, end));
  }
  const keys = await get('project_api_key_binding', projectPath + '/api_keys?limit=100');
  record(keys, readKeyMatchSummary(keys.raw, env.OPENAI_API_KEY));
  // No OpenAI-Project header: observe the key's own returned project binding.
  const models = await get('inference_key_project_binding', ORIGIN + '/v1/models', true);
  const modelsValid = models.raw?.object === 'list' && Array.isArray(models.raw.data) && models.raw.data.length <= 1000;
  record(models, {status: modelsValid && models.projectMatches ? 'VERIFIED' : 'UNKNOWN',
    responseProjectMatches: modelsValid && models.projectMatches});
  return {...result, result: result.stages.every(stage => stage.status === 'VERIFIED') ? 'READ_ONLY_PREFLIGHT_COMPLETE' : 'PARTIAL',
    organizationCapBelowProject: projectCap.status === 'VERIFIED' && organizationCap.status === 'VERIFIED'
      ? organizationCap.usdCents < projectCap.usdCents : null,
    costsArePublishedSnapshotOnly: !skipCostsRead, ...(skipCostsRead ? {costsNotRequested: true} : {}), hardLimitBlockingProven: false};
}

module.exports = {runReadOnlyPreflight, readCostSummary, readCapSummary, readKeyMatchSummary, validateBindings};
if (require.main === module) {
  const args = process.argv.slice(2);
  if (!(args.length === 4 || args.length === 5 && args[4] === '--skip-costs-read') || args[0] !== '--service' || args[2] !== '--project') {
    process.stdout.write(JSON.stringify({result: 'STOP', reason: 'EXPLICIT_SERVICE_AND_PROJECT_REQUIRED'}) + '\n'); process.exitCode = 1;
  } else {
    runReadOnlyPreflight({env: process.env, serviceId: args[1], projectId: args[3], skipCostsRead: args.length === 5,
      onStage: stage => process.stdout.write(JSON.stringify(stage) + '\n')})
      .then(result => { const {stages, ...summary} = result; process.stdout.write(JSON.stringify(summary) + '\n'); process.exitCode = result.result === 'READ_ONLY_PREFLIGHT_COMPLETE' ? 0 : 1; })
      .catch(() => { process.stdout.write(JSON.stringify({result: 'STOP', reason: 'PREFLIGHT_FAILED'}) + '\n'); process.exitCode = 1; });
  }
}
