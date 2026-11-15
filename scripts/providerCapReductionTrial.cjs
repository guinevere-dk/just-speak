'use strict';
// Export-only cap configuration probe. No environment/files/network on import.
// The caller must durably claim a fresh trialId, preserving all previous trials.
const {createHash} = require('crypto');
const {sanitizeCapErrorMessage} = require('./providerCapDirectTrial.cjs');
const BASELINE = 2000, MAX_BYTES = 65536, TIMEOUT_MS = 8000;
const integer = value => Number.isSafeInteger(value) && value >= 0;
class Stop extends Error { constructor(code) { super(code); this.code = code; } }
const check = (valid, code) => { if (!valid) throw new Stop(code); };
const safeRequestId = (value, key) => typeof value === 'string' && !value.includes(key)
  && /^(req_[A-Za-z0-9_-]{1,156}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(value) ? value : null;
function errorSummary(body) {
  const error = body?.error;
  return {
    providerError: ['invalid_request_error','invalid_value','permission_denied','insufficient_permissions','invalid_api_key','rate_limit_exceeded'].includes(error?.code) ? error.code : 'other',
    providerType: error?.type == null ? null : ['invalid_request_error','authentication_error','permission_error','rate_limit_error','server_error'].includes(error.type) ? error.type : 'other',
    providerParam: error?.param == null ? null : ['threshold_amount','currency','interval','project_id'].includes(error.param) ? error.param : 'other',
  };
}
function capSummary(body, expectedProject, expectedAmount) {
  return {
    objectKind: body?.object === 'project.spend_limit' ? 'project' : body?.object == null ? 'missing' : 'other',
    currencyIsUSD: body?.currency === 'USD', intervalIsMonth: body?.interval === 'month',
    thresholdIsSafeInteger: integer(body?.threshold_amount), thresholdEqualsExpected: expectedAmount === null ? null : body?.threshold_amount === expectedAmount,
    projectMatches: body?.project_id === undefined ? null : body.project_id === expectedProject,
    enforcement: ['inactive','enforcing'].includes(body?.enforcement?.status) ? body.enforcement.status : 'unknown',
  };
}
async function runProviderCapReductionTrial(options) {
  const result = {scope: 'provider-cap-configuration-only', result: 'BLOCKED', reason: 'NOT_STARTED', primaryReason: null,
    baselineUsdCents: null, targetUsdCents: null, finalUsdCents: null, finalEnforcement: 'unknown',
    lowerConfirmed: false, restoration: 'NOT_REQUIRED', restorationVerified: false, requestSha256: null,
    attempts: {capReads: 0, lowerWrites: 0, restoreWrites: 0, modelRequests: 0, costsRequests: 0}, stageReceipts: [], elapsedMs: 0};
  let started = 0, writeAttempted = false, lowerUncertain = false, lowerReadback = false;
  const now = () => options?.now ? options.now() : Date.now();
  let url;
  async function request(stage, method, amount = null) {
    const controller = new AbortController(); let timer;
    const diagnostic = {stage, method, httpStatus: null, requestId: null, outcome: 'pending', reason: null};
    result.stageReceipts.push(diagnostic);
    if (method === 'GET') result.attempts.capReads++;
    else if (stage === 'lower') result.attempts.lowerWrites++;
    else result.attempts.restoreWrites++;
    const operation = Promise.resolve().then(async () => {
      const response = await options.fetch(url, {method, redirect: 'error', signal: controller.signal,
        headers: {Authorization: 'Bearer ' + options.adminKey, 'Content-Type': 'application/json'},
        ...(method === 'POST' ? {body: JSON.stringify({threshold_amount: amount, currency: 'USD', interval: 'month'})} : {})});
      check(!controller.signal.aborted, 'OPERATION_TIMEOUT');
      check(response.url === url && !response.redirected, 'RESPONSE_BOUNDARY_INVALID');
      diagnostic.httpStatus = Number.isInteger(response.status) && response.status >= 100 && response.status <= 599 ? response.status : null;
      diagnostic.requestId = safeRequestId(response.headers.get('x-request-id'), options.adminKey);
      const length = response.headers.get('content-length');
      check(length === null || /^(0|[1-9][0-9]*)$/.test(length) && Number(length) <= MAX_BYTES, 'RESPONSE_BOUNDARY_INVALID');
      const reader = response.body?.getReader(); check(reader, 'RESPONSE_INVALID');
      const chunks = []; let bytes = 0;
      try {
        for (;;) {
          const part = await reader.read(); check(!controller.signal.aborted, 'OPERATION_TIMEOUT');
          if (part.done) break;
          bytes += part.value.byteLength;
          if (bytes > MAX_BYTES) { void reader.cancel().catch(() => {}); throw new Stop('RESPONSE_TOO_LARGE'); }
          chunks.push(part.value);
        }
      } finally { reader.releaseLock(); }
      let body;
      try { body = JSON.parse(new TextDecoder('utf8', {fatal: true}).decode(Buffer.concat(chunks))); }
      catch { throw new Stop('RESPONSE_INVALID'); }
      check(!controller.signal.aborted, 'OPERATION_TIMEOUT');
      diagnostic.outcome = 'response_received';
      if (response.status >= 400) {
        Object.assign(diagnostic, errorSummary(body));
        // The shared sanitizer needs two keys; duplicate the sole admin key.
        // Cap-only probing deliberately never asks for/loads an inference key.
        diagnostic.safeMessage = sanitizeCapErrorMessage({url, httpStatus: response.status, body,
          projectId: options.projectId, keys: [options.adminKey, options.adminKey]});
      } else Object.assign(diagnostic, capSummary(body, options.projectId, amount));
      return {status: response.status, body};
    });
    try {
      return await Promise.race([operation, new Promise((_, reject) => { timer = setTimeout(() => {
        controller.abort(); reject(new Stop('OPERATION_TIMEOUT'));
      }, TIMEOUT_MS); })]);
    } catch (error) {
      controller.abort(); diagnostic.reason = error instanceof Stop ? error.code : 'REQUEST_FAILED';
      diagnostic.outcome = diagnostic.httpStatus === null ? 'no_trusted_response' : 'response_incomplete';
      throw error instanceof Stop ? error : new Stop('REQUEST_FAILED');
    } finally { clearTimeout(timer); }
  }
  function cap(response) {
    check(response.status === 200, 'CAP_HTTP_REJECTED');
    const body = response.body;
    check(body?.object === 'project.spend_limit' && body.currency === 'USD' && body.interval === 'month'
      && integer(body.threshold_amount) && (body.project_id === undefined || body.project_id === options.projectId)
      && ['inactive','enforcing'].includes(body.enforcement?.status), 'CAP_RECEIPT_INVALID');
    return {amount: body.threshold_amount, enforcement: body.enforcement.status};
  }
  const read = async stage => cap(await request(stage, 'GET'));
  const write = async (stage, amount) => cap(await request(stage, 'POST', amount));
  try {
    check(options && typeof options.fetch === 'function' && typeof options.claimAttempt === 'function'
      && /^proj_[A-Za-z0-9_-]{1,128}$/.test(options.projectId)
      && /^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(options.adminKey)
      && /^[a-f0-9]{32}$/.test(options.trialId) && integer(options.targetUsdCents)
      && options.targetUsdCents >= 1 && options.targetUsdCents < BASELINE, 'CONFIG_INVALID');
    started = now(); check(integer(started), 'CLOCK_INVALID'); result.targetUsdCents = options.targetUsdCents;
    url = 'https://api.openai.com/v1/organization/projects/' + options.projectId + '/spend_limit';
    const baseline = await read('baseline'); result.baselineUsdCents = baseline.amount;
    check(baseline.amount === BASELINE, 'BASELINE_CHANGED');
    const binding = {phase: 'cap-reduction', trialId: options.trialId, projectId: options.projectId,
      targetUsdCents: options.targetUsdCents, baselineUsdCents: BASELINE, modelRequests: 0};
    const requestSha256 = createHash('sha256').update(JSON.stringify(binding)).digest('hex'); result.requestSha256 = requestSha256;
    const claim = await options.claimAttempt({...binding, requestSha256});
    check(claim?.claimed === true && claim.attempt === 1 && claim.requestSha256 === requestSha256
      && Object.entries(binding).every(([key, value]) => claim[key] === value), 'ATTEMPT_NOT_CLAIMED');
    check((await read('before_lower')).amount === BASELINE, 'BASELINE_CHANGED');
    writeAttempted = true; lowerUncertain = true;
    const lowered = await write('lower', options.targetUsdCents);
    check(lowered.amount === options.targetUsdCents, 'LOWER_NOT_CONFIRMED'); lowerUncertain = false;
    check((await read('lower_readback')).amount === options.targetUsdCents, 'LOWER_NOT_CONFIRMED');
    lowerReadback = true; result.lowerConfirmed = true; result.reason = 'LOWER_CONFIRMED';
  } catch (error) { result.reason = error instanceof Stop ? error.code : 'REQUEST_FAILED'; }
  finally {
    result.primaryReason = result.reason;
    if (writeAttempted) {
      result.restoration = 'UNVERIFIED';
      try {
        const current = await read('restore_inspect'); result.finalUsdCents = current.amount; result.finalEnforcement = current.enforcement;
        if (current.amount !== options.targetUsdCents && current.amount !== BASELINE) result.restoration = 'CONCURRENT_CHANGE';
        else {
          if (current.amount === options.targetUsdCents) check((await write('restore', BASELINE)).amount === BASELINE, 'RESTORE_INVALID');
          const final = await read('restore_verify'); result.finalUsdCents = final.amount; result.finalEnforcement = final.enforcement;
          if (final.amount === BASELINE && !lowerUncertain) { result.restoration = 'VERIFIED'; result.restorationVerified = true; }
        }
      } catch { /* Public stage receipts retain only sanitized failure metadata. */ }
      if (!result.restorationVerified) result.reason = lowerUncertain ? 'LOWER_WRITE_UNCERTAIN'
        : result.restoration === 'CONCURRENT_CHANGE' ? 'CONCURRENT_CAP_CHANGE' : 'RESTORE_NOT_VERIFIED';
      else if (lowerReadback) { result.result = 'CAP_REDUCTION_ROUND_TRIP_PASS'; result.reason = result.result; }
    }
    try { result.elapsedMs = started ? Math.max(0, now() - started) : 0; } catch { /* No arbitrary clock error output. */ }
  }
  return result;
}
module.exports = {runProviderCapReductionTrial};
