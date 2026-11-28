'use strict';
// Export-only. Preserves the reviewed single-alert restore protocol while the
// existing direct trial owns the sole blocked inference, spend evidence and cap.
// No warmup, costs calls, deletion, environment or filesystem access.
const {createHash} = require('crypto');
const {runProviderBlockTrial, createTrialPayload} = require('./providerCapDirectTrial.cjs');
const BASELINE = 2000, TARGET = 1, MAX_BYTES = 65536;
class Stop extends Error { constructor(code) { super(code); this.code = code; } }
const check = (ok, code) => { if (!ok) throw new Stop(code); };
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])])) : value;
const hash = value => createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
const requestId = (value, keys) => typeof value === 'string' && !keys.some(key => value.includes(key))
  && /^(req_[A-Za-z0-9_-]{1,156}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(value) ? value : null;
async function runProviderSpendLimitBlockTrial(options) {
  const result = {scope: 'provider-single-block-request-with-alert', result: 'BLOCKED', reason: 'NOT_STARTED', primaryReason: null,
    originalAlertUsdCents: null, targetAlertUsdCents: TARGET, finalAlertUsdCents: null, finalCapUsdCents: null,
    notificationChannelSha256: null, requestSha256: null, alertLowerConfirmed: false,
    restoration: 'NOT_REQUIRED', restorationVerified: false, blockTrial: null,
    attempts: {alertReads: 0, capReadsOutsideTrial: 0, alertLowerWrites: 0, alertRestoreWrites: 0, modelRequests: 0, normalRequests: 0, costsRequests: 0},
    stageReceipts: [], elapsedMs: 0};
  let base, capUrl, listUrl, alertUrl, originalChannel, channelSha, started = 0, writeAttempted = false, uncertainWrite = false;
  const now = () => options?.now ? options.now() : Date.now();
  async function request(stage, url, method = 'GET', amount = null) {
    check(url === capUrl && method === 'GET' || url === listUrl && method === 'GET'
      || url === alertUrl && ['GET', 'POST'].includes(method), 'ENDPOINT_NOT_ALLOWED');
    const controller = new AbortController(); let timer;
    const receipt = {stage, method, httpStatus: null, requestId: null, outcome: 'pending', reason: null};
    result.stageReceipts.push(receipt);
    if (url === capUrl) result.attempts.capReadsOutsideTrial++;
    else if (method === 'GET') result.attempts.alertReads++;
    else if (stage === 'alert_lower') result.attempts.alertLowerWrites++;
    else result.attempts.alertRestoreWrites++;
    const work = Promise.resolve().then(async () => {
      const response = await options.fetch(url, {method, redirect: 'error', signal: controller.signal,
        headers: {Authorization: 'Bearer ' + options.adminKey, 'Content-Type': 'application/json'},
        ...(method === 'POST' ? {body: JSON.stringify({threshold_amount: amount, currency: 'USD', interval: 'month', notification_channel: originalChannel})} : {})});
      check(!controller.signal.aborted, 'OPERATION_TIMEOUT');
      check(response.url === url && !response.redirected, 'RESPONSE_BOUNDARY_INVALID');
      receipt.httpStatus = Number.isInteger(response.status) && response.status >= 100 && response.status <= 599 ? response.status : null;
      receipt.requestId = requestId(response.headers.get('x-request-id'), [options.adminKey, options.inferenceKey]);
      const length = response.headers.get('content-length');
      check(length === null || /^(0|[1-9][0-9]*)$/.test(length) && Number(length) <= MAX_BYTES, 'RESPONSE_BOUNDARY_INVALID');
      const reader = response.body?.getReader(); check(reader, 'RESPONSE_INVALID');
      const chunks = []; let bytes = 0;
      try {
        for (;;) { const part = await reader.read(); check(!controller.signal.aborted, 'OPERATION_TIMEOUT'); if (part.done) break;
          bytes += part.value.byteLength; if (bytes > MAX_BYTES) { void reader.cancel().catch(() => {}); throw new Stop('RESPONSE_TOO_LARGE'); } chunks.push(part.value); }
      } finally { reader.releaseLock(); }
      let body; try { body = JSON.parse(new TextDecoder('utf8', {fatal: true}).decode(Buffer.concat(chunks))); } catch { throw new Stop('RESPONSE_INVALID'); }
      check(!controller.signal.aborted, 'OPERATION_TIMEOUT'); receipt.outcome = 'response_received';
      if (response.status >= 400) {
        receipt.providerType = ['invalid_request_error', 'authentication_error', 'permission_error', 'rate_limit_error', 'server_error'].includes(body?.error?.type) ? body.error.type : 'other';
        receipt.providerParam = ['threshold_amount', 'currency', 'interval', 'notification_channel'].includes(body?.error?.param) ? body.error.param : 'other';
      }
      check(response.status === 200, 'HTTP_REJECTED'); return body;
    });
    try { return await Promise.race([work, new Promise((_, reject) => { timer = setTimeout(() => { controller.abort(); reject(new Stop('OPERATION_TIMEOUT')); }, 8000); })]); }
    catch (error) { controller.abort(); receipt.reason = error instanceof Stop ? error.code : 'REQUEST_FAILED'; receipt.outcome = receipt.httpStatus === null ? 'no_trusted_response' : receipt.outcome === 'response_received' ? receipt.outcome : 'response_incomplete'; throw error instanceof Stop ? error : new Stop('REQUEST_FAILED'); }
    finally { clearTimeout(timer); }
  }
  async function readCap(stage) {
    const body = await request(stage, capUrl);
    check(body?.object === 'project.spend_limit' && body.currency === 'USD' && body.interval === 'month'
      && Number.isSafeInteger(body.threshold_amount) && body.threshold_amount >= 0
      && (body.project_id === undefined || body.project_id === options.projectId)
      && ['inactive', 'enforcing'].includes(body.enforcement?.status), 'CAP_RECEIPT_INVALID');
    return body.threshold_amount;
  }
  function alert(body) {
    check(body?.object === 'project.spend_alert' && body.id === options.expectedAlertId
      && body.currency === 'USD' && body.interval === 'month' && Number.isSafeInteger(body.threshold_amount) && body.threshold_amount >= 0
      && (body.project_id === undefined || body.project_id === options.projectId), 'ALERT_RECEIPT_INVALID');
    const channel = body.notification_channel;
    check(channel && typeof channel === 'object' && !Array.isArray(channel)
      && Object.keys(channel).every(key => ['type', 'recipients', 'subject_prefix'].includes(key))
      && channel.type === 'email' && Array.isArray(channel.recipients) && channel.recipients.length === 0
      && (channel.subject_prefix === undefined || channel.subject_prefix === null || typeof channel.subject_prefix === 'string' && channel.subject_prefix.length <= 256), 'ALERT_CHANNEL_CHANGED');
    return {amount: body.threshold_amount, channel: structuredClone(channel), channelSha: hash(channel)};
  }
  async function list(stage) {
    const body = await request(stage, listUrl);
    check(body?.object === 'list' && body.has_more === false && Array.isArray(body.data) && body.data.length === 1, 'ALERT_INVENTORY_CHANGED');
    return alert(body.data[0]);
  }
  const same = (value, amount) => { check(value.amount === amount, 'ALERT_AMOUNT_CHANGED'); check(value.channelSha === channelSha, 'ALERT_CHANNEL_CHANGED'); return value; };
  const getAlert = async stage => alert(await request(stage, alertUrl));
  const setAlert = async (stage, amount) => same(alert(await request(stage, alertUrl, 'POST', amount)), amount);
  function assertSpendEvidence() {
    if (options.requireObservedBlockingState === true) return;
    const t = now(), date = new Date(t), evidence = options.trackedSpend;
    check(evidence && ['dashboard', 'organization_costs'].includes(evidence.source)
      && evidence.projectId === options.projectId && evidence.currency === 'USD'
      && evidence.monthStartMs === Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
      && Number.isSafeInteger(evidence.observedAtMs) && evidence.observedAtMs <= t && t - evidence.observedAtMs <= 60000
      && Number.isSafeInteger(evidence.incurredUsdMicros) && evidence.incurredUsdMicros >= 10000, 'TRACKED_SPEND_NOT_PROVEN');
  }
  try {
    check(options && typeof options.fetch === 'function' && typeof options.claimAttempt === 'function' && typeof options.claimInferenceAttempt === 'function'
      && /^proj_[A-Za-z0-9_-]{1,128}$/.test(options.projectId) && /^sk-admin-[A-Za-z0-9_-]{8,512}$/.test(options.adminKey)
      && /^sk-(?!admin-)[A-Za-z0-9_-]{8,512}$/.test(options.inferenceKey)
      && /^[A-Za-z0-9_-]{1,128}$/.test(options.expectedAlertId) && /^[a-f0-9]{32}$/.test(options.trialId)
      && (options.requireObservedBlockingState === undefined || typeof options.requireObservedBlockingState === 'boolean'), 'CONFIG_INVALID');
    started = now(); check(Number.isSafeInteger(started) && started >= 0, 'CLOCK_INVALID'); assertSpendEvidence();
    if (options.requireObservedBlockingState === true) result.eligibility = {basis: 'provider_current_blocking_state', costStatus: 'UNKNOWN', observedBlockingStateRequired: true};
    base = 'https://api.openai.com/v1/organization/projects/' + options.projectId;
    capUrl = base + '/spend_limit'; listUrl = base + '/spend_alerts?limit=100'; alertUrl = base + '/spend_alerts/' + options.expectedAlertId;
    check(await readCap('baseline_cap') === BASELINE, 'BASELINE_CHANGED');
    const original = await list('baseline_alerts'); check(original.amount === BASELINE, 'ALERT_BASELINE_CHANGED');
    originalChannel = original.channel; channelSha = original.channelSha;
    result.originalAlertUsdCents = BASELINE; result.notificationChannelSha256 = channelSha;
    const planned = createTrialPayload(options.trialId, 'blocked');
    const blockedRequestSha256 = createHash('sha256').update(JSON.stringify(planned.body)).digest('hex');
    const binding = {phase: 'spend-limit-block-with-alert', trialId: options.trialId, projectId: options.projectId, alertId: options.expectedAlertId,
      originalUsdCents: BASELINE, targetUsdCents: TARGET, notificationChannelSha256: channelSha,
      modelRequests: 1, normalRequests: 0, blockedRequestSha256, reservedUsdMicros: planned.reservedUsdMicros,
      ...(options.requireObservedBlockingState === true ? {requireObservedBlockingState: true} : {})};
    const requestSha256 = hash(binding); result.requestSha256 = requestSha256;
    const claim = await options.claimAttempt({...binding, requestSha256});
    check(claim?.claimed === true && claim.attempt === 1 && claim.requestSha256 === requestSha256
      && Object.entries(binding).every(([key, value]) => claim[key] === value), 'ATTEMPT_NOT_CLAIMED');
    check(await readCap('before_alert_lower_cap') === BASELINE, 'BASELINE_CHANGED'); same(await list('before_alert_lower_inventory'), BASELINE);
    assertSpendEvidence(); writeAttempted = true; uncertainWrite = true;
    await setAlert('alert_lower', TARGET); uncertainWrite = false;
    same(await getAlert('alert_lower_readback'), TARGET); same(await list('alert_lower_inventory'), TARGET); result.alertLowerConfirmed = true;
    result.blockTrial = await runProviderBlockTrial({projectId: options.projectId, adminKey: options.adminKey,
      inferenceKey: options.inferenceKey, nonce: options.trialId, fetch: options.fetch,
      claimAttempt: options.claimInferenceAttempt, trackedSpend: options.trackedSpend, now: options.now, wait: options.wait,
      requireObservedBlockingState: options.requireObservedBlockingState});
    result.attempts.modelRequests = result.blockTrial.attempts.blocked;
    result.reason = result.blockTrial.result === 'PROVIDER_CAP_BLOCK_VERIFIED' ? 'PROVIDER_BLOCK_OBSERVED' : 'BLOCK_TRIAL_NOT_PROVEN';
  } catch (error) { result.reason = error instanceof Stop ? error.code : 'REQUEST_FAILED'; }
  finally {
    result.primaryReason = result.reason;
    if (writeAttempted) {
      result.restoration = 'UNVERIFIED';
      try {
        result.finalCapUsdCents = await readCap('before_alert_restore_cap');
        check(result.finalCapUsdCents === BASELINE, 'CAP_NOT_RESTORED');
        // A timed-out or malformed cap write might still land after this GET.
        // The known complete HTTP400 rejection can be diagnosed separately;
        // it never upgrades the inner trial's conservative restoration result.
        if (result.blockTrial?.attempts?.lowerWrites && !result.blockTrial.restorationVerified) {
          const lower = result.blockTrial.stageReceipts.find(receipt => receipt.stage === 'lower');
          check(lower?.httpStatus === 400 && lower.outcome === 'response_received'
            && result.blockTrial.primaryReason === 'CAP_INVALID', 'CAP_WRITE_UNCERTAIN');
        }
        const current = await list('alert_restore_inspect'); result.finalAlertUsdCents = current.amount;
        check(current.channelSha === channelSha, 'ALERT_CHANNEL_CHANGED');
        check([TARGET, BASELINE].includes(current.amount), 'ALERT_AMOUNT_CHANGED');
        if (current.amount === TARGET) await setAlert('alert_restore', BASELINE);
        same(await getAlert('alert_restore_readback'), BASELINE); const final = same(await list('alert_restore_inventory'), BASELINE); result.finalAlertUsdCents = final.amount;
        result.finalCapUsdCents = await readCap('final_cap_after_alert_restore');
        check(result.finalCapUsdCents === BASELINE, 'CAP_CHANGED_AFTER_ALERT_RESTORE');
        if (!uncertainWrite) { result.restoration = 'VERIFIED'; result.restorationVerified = true; }
      } catch (error) {
        result.restoration = error instanceof Stop && ['ALERT_CHANNEL_CHANGED', 'ALERT_AMOUNT_CHANGED', 'ALERT_INVENTORY_CHANGED'].includes(error.code)
          ? 'CONCURRENT_CHANGE' : error instanceof Stop && error.code === 'CAP_CHANGED_AFTER_ALERT_RESTORE' ? 'CONCURRENT_CAP_CHANGE'
            : error instanceof Stop && error.code === 'CAP_NOT_RESTORED' ? 'CAP_NOT_RESTORED'
            : error instanceof Stop && error.code === 'CAP_WRITE_UNCERTAIN' ? 'CAP_WRITE_UNCERTAIN' : 'UNVERIFIED';
      }
      if (!result.restorationVerified) result.reason = uncertainWrite ? 'ALERT_LOWER_UNCERTAIN'
        : result.restoration === 'CONCURRENT_CHANGE' ? 'CONCURRENT_ALERT_CHANGE' : ['CAP_NOT_RESTORED', 'CAP_WRITE_UNCERTAIN', 'CONCURRENT_CAP_CHANGE'].includes(result.restoration) ? result.restoration : 'ALERT_RESTORE_NOT_VERIFIED';
      else if (result.blockTrial?.result === 'PROVIDER_CAP_BLOCK_VERIFIED') { result.result = 'PROVIDER_SPEND_LIMIT_BLOCK_VERIFIED'; result.reason = result.result; }
      else if (result.blockTrial?.result === 'NOT_PROVEN') result.result = 'NOT_PROVEN';
    }
    try { result.elapsedMs = started ? Math.max(0, now() - started) : 0; } catch { /* Never log arbitrary errors. */ }
  }
  return result;
}
module.exports = {runProviderSpendLimitBlockTrial};
