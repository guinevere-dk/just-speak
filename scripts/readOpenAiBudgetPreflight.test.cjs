'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {runReadOnlyPreflight, readCostSummary, readKeyMatchSummary} = require('./readOpenAiBudgetPreflight.cjs');
const now = Date.UTC(2026, 10, 15, 1), start = Date.UTC(2026, 10, 1) / 1000, end = now / 1000;
const projectId = 'proj_synthetic', serviceId = 'srv-synthetic12345';
const inference = 'sk-proj-synthetic-private-material-1234', admin = 'sk-admin-synthetic-secret-material';
const env = () => ({RENDER_SERVICE_ID: serviceId, OPENAI_COSTS_ADMIN_KEY: admin, OPENAI_API_KEY: inference});
const costs = () => ({object: 'page', has_more: false, next_page: null, data: [{object: 'bucket', start_time: start,
  end_time: start + 86400, results: [{object: 'organization.costs.result', project_id: projectId, amount: {currency: 'usd', value: 0}}]}]});
const apiKeys = () => ({object: 'list', has_more: false, data: [{redacted_value: 'sk-proj-...1234', name: 'PRIVATE USER NAME'}]});
function fixture() {
  return [
    {object: 'organization.project', id: projectId, status: 'active', name: 'PRIVATE PROJECT NAME'},
    {object: 'project.spend_limit', project_id: projectId, currency: 'USD', interval: 'month', threshold_amount: 2000, enforcement: {status: 'inactive'}},
    {object: 'organization.spend_limit', currency: 'USD', interval: 'month', threshold_amount: 1500, enforcement: {status: 'inactive'}},
    costs(), apiKeys(), {object: 'list', data: [{id: 'PRIVATE MODEL NAME'}]},
  ];
}
function fetchFixture(raws = fixture(), overrides = {}) {
  const requests = [];
  const fetchImpl = async (url, options) => {
    requests.push({url, options}); const index = requests.length - 1;
    if (overrides.throwAt === index) throw Error(admin + ' ' + inference);
    const headers = {'x-request-id': '112644b1-78d8-4f86-bc47-bed386c1e13f', ...(index === 5 ? {'openai-project': projectId} : {}), ...overrides.headers?.[index]};
    return new Response(typeof raws[index] === 'string' ? raws[index] : JSON.stringify(raws[index]), {status: overrides.status?.[index] ?? 200, headers});
  };
  return {fetchImpl, requests};
}
const run = (f, extra = {}) => runReadOnlyPreflight({env: env(), serviceId, projectId, now, fetchImpl: f.fetchImpl, ...extra});
test('six GETs verify published data and key binding without proving hard-limit denial', async () => {
  const f = fetchFixture(), emitted = [], result = await run(f, {onStage: stage => emitted.push(stage)});
  assert.equal(result.result, 'READ_ONLY_PREFLIGHT_COMPLETE'); assert.equal(result.requestCount, 6);
  assert.equal(result.organizationCapBelowProject, true); assert.equal(result.hardLimitBlockingProven, false);
  assert.equal(result.writes, 0); assert.equal(result.inferenceCalls, 0); assert.equal(emitted.length, 6);
  const billing = result.stages.find(s => s.stage === 'project_utc_month_costs');
  assert.equal(billing.totalUsd, 0); assert.equal(billing.hasMore, false);
  for (const {url, options} of f.requests) {
    assert.equal(new URL(url).origin, 'https://api.openai.com'); assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error'); assert.ok(options.signal instanceof AbortSignal); assert.equal(options.body, undefined);
    assert.equal(Object.keys(options.headers).length, 1); assert.equal(options.headers['OpenAI-Project'], undefined);
  }
  assert.equal(f.requests[5].options.headers.Authorization, 'Bearer ' + inference);
  assert.ok(f.requests.slice(0, 5).every(r => r.options.headers.Authorization === 'Bearer ' + admin));
  const costUrl = new URL(f.requests[3].url);
  assert.equal(costUrl.searchParams.get('project_ids'), projectId); assert.equal(costUrl.searchParams.get('group_by'), 'project_id');
  assert.equal(costUrl.searchParams.get('start_time'), String(start)); assert.equal(costUrl.searchParams.get('end_time'), String(end));
});
test('wrong service, malformed keys and project env mismatches stop before network', async () => {
  const changes = [{RENDER_SERVICE_ID: 'srv-other12345678'}, {OPENAI_COSTS_ADMIN_KEY: ''}, {OPENAI_API_KEY: admin},
    {OPENAI_COSTS_PROJECT_ID: 'proj_other'}, {OPENAI_PROJECT_ID: 'proj_other'}, {OPENAI_PROJECT: 'proj_other'}];
  for (const change of changes) {
    const f = fetchFixture(), result = await run(f, {env: {...env(), ...change}});
    assert.equal(result.result, 'STOP'); assert.equal(f.requests.length, 0); assert.equal(result.requestCount, 0);
  }
});
test('wrong project response stops all remaining GETs', async () => {
  const raw = fixture(); raw[0].id = 'proj_other'; const f = fetchFixture(raw), result = await run(f);
  assert.equal(result.reason, 'PROJECT_NOT_VERIFIED'); assert.equal(f.requests.length, 1);
});
test('missing or malformed cost data is UNKNOWN, never a zero balance', () => {
  const changes = [null, {}, {...costs(), data: undefined}, {...costs(), has_more: true}, {...costs(), next_page: 'more'},
    {...costs(), data: [{}]}, {...costs(), data: [{...costs().data[0], results: undefined}]},
    {...costs(), data: [{...costs().data[0], results: null}]}, {...costs(), data: [costs().data[0], costs().data[0]]}];
  for (const raw of changes) {
    const result = readCostSummary(raw, projectId, start, end);
    assert.equal(result.status, 'UNKNOWN'); assert.equal(result.totalUsd, null);
  }
});
test('cost row must have expected project, lower-case usd currency, finite numeric amount and bounded times', () => {
  const row = costs().data[0].results[0];
  for (const mutation of [{project_id: 'proj_other'}, {project_id: null}, {amount: {currency: 'USD', value: 0}},
    {amount: {currency: 'usd', value: '0'}}, {amount: {currency: 'usd', value: NaN}}, {amount: {currency: 'usd', value: 1000001}}]) {
    const raw = costs(); raw.data[0].results = [{...row, ...mutation}];
    assert.equal(readCostSummary(raw, projectId, start, end).totalUsd, null);
  }
  for (const mutation of [{start_time: start - 1}, {start_time: start + 1}, {end_time: start}, {end_time: start + 86401}]) {
    const raw = costs(); Object.assign(raw.data[0], mutation);
    assert.equal(readCostSummary(raw, projectId, start, end).status, 'UNKNOWN');
  }
});
test('valid empty page means no published rows, with explicit snapshot-only caveat', async () => {
  const raw = fixture(); raw[3] = {object: 'page', data: [], has_more: false};
  const result = await run(fetchFixture(raw));
  assert.equal(result.stages[3].totalUsd, 0); assert.equal(result.stages[3].resultCount, 0);
  assert.equal(result.costsArePublishedSnapshotOnly, true);
});
test('cost values sum using bounded integer nanos and preserve credits', () => {
  const raw = costs(), row = raw.data[0].results[0];
  raw.data[0].results = [0.1, 0.2, -0.05].map(value => ({...row, amount: {currency: 'usd', value}}));
  assert.equal(readCostSummary(raw, projectId, start, end).totalUsd, 0.25);
});
test('partial/paginated/ambiguous redacted keys do not establish unique binding', () => {
  const duplicate = apiKeys(); duplicate.data.push({...duplicate.data[0]});
  for (const raw of [null, {...apiKeys(), has_more: true}, {...apiKeys(), data: [{redacted_value: 'sk-...1234'}]}, duplicate]) {
    const result = readKeyMatchSummary(raw, inference); assert.equal(result.status, 'UNKNOWN'); assert.equal(result.uniqueRedactedMatch, false);
  }
});
test('models mismatch is UNKNOWN even if admin key metadata has one match', async () => {
  const f = fetchFixture(fixture(), {headers: {5: {'openai-project': 'proj_other'}}}), result = await run(f);
  assert.equal(result.stages[4].uniqueRedactedMatch, true); assert.equal(result.stages[5].status, 'UNKNOWN');
  assert.equal(result.result, 'PARTIAL');
});
test('secret values, names, model IDs, raw error bodies and bad request IDs never appear', async () => {
  const raw = fixture(); raw[3] = {error: {message: admin + inference}};
  const f = fetchFixture(raw, {status: {3: 403}, headers: {3: {'x-request-id': 'req_' + admin}}});
  const result = await run(f), output = JSON.stringify(result);
  for (const secret of [admin, inference, 'PRIVATE USER NAME', 'PRIVATE PROJECT NAME', 'PRIVATE MODEL NAME', projectId, serviceId]) assert.ok(!output.includes(secret));
  assert.equal(result.stages[3].requestId, null); assert.equal(result.stages[3].totalUsd, null);
});
test('oversized response announced or streamed is refused without retry', async () => {
  for (const announced of [false, true]) {
    const raw = fixture(); raw[3] = 'x'.repeat(1024 * 1024 + 1);
    const f = fetchFixture(raw, announced ? {headers: {3: {'content-length': String(1024 * 1024 + 1)}}} : {});
    const result = await run(f); assert.equal(result.stages[3].status, 'UNKNOWN'); assert.equal(f.requests.length, 6);
  }
});
test('transport failure is sanitized and never retried', async () => {
  const f = fetchFixture(fixture(), {throwAt: 0}), result = await run(f);
  assert.equal(result.result, 'STOP'); assert.equal(f.requests.length, 1);
  assert.ok(!JSON.stringify(result).includes(admin)); assert.ok(!JSON.stringify(result).includes(inference));
});
test('explicit skipCostsRead makes five GETs and leaves cost NOT_REQUESTED/UNKNOWN instead of zero or complete', async () => {
  const raw = fixture().filter((_, index) => index !== 3);
  const f = fetchFixture(raw, {headers: {4: {'openai-project': projectId}}});
  const result = await run(f, {skipCostsRead: true});
  assert.equal(result.requestCount, 5); assert.equal(result.result, 'PARTIAL'); assert.equal(result.costsNotRequested, true);
  assert.equal(f.requests.some(r => new URL(r.url).pathname === '/v1/organization/costs'), false);
  const cost = result.stages.find(stage => stage.stage === 'project_utc_month_costs');
  assert.equal(cost.status, 'NOT_REQUESTED'); assert.equal(cost.costStatus, 'UNKNOWN'); assert.equal(cost.totalUsd, null); assert.equal(cost.http, null);
  assert.equal(result.stages.filter(stage => stage.stage !== 'project_utc_month_costs').every(stage => stage.status === 'VERIFIED'), true);
  assert.equal(result.hardLimitBlockingProven, false);
});
test('default cost read remains mandatory and an invalid skip flag makes no network request', async () => {
  const defaultFixture = fetchFixture(); assert.equal((await run(defaultFixture, {skipCostsRead: false})).requestCount, 6);
  for (const skipCostsRead of ['true', 1, null]) {
    const f = fetchFixture(); const result = await run(f, {skipCostsRead});
    assert.equal(result.reason, 'INVALID_COSTS_MODE'); assert.equal(f.requests.length, 0);
  }
});
test('skipped cost query is not blocked by the first second of the UTC month', async () => {
  const raw = fixture().filter((_, index) => index !== 3), f = fetchFixture(raw, {headers: {4: {'openai-project': projectId}}});
  const result = await run(f, {skipCostsRead: true, now: start * 1000});
  assert.equal(result.requestCount, 5); assert.equal(result.result, 'PARTIAL');
});
