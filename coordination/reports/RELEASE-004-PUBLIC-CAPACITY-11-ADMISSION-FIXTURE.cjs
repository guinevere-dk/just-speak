'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('node:http');

const policyPath = '/internal/operations/admission-policy';
const approved = 498;
let policy = { limit: 500, revision: 1 };
const completedChanges = new Map();

function json(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function handle(req, res) {
  if (req.url === '/admission' && req.method === 'GET') {
    return json(res, 202, { state: 'pending' });
  }
  if (req.url !== policyPath) return json(res, 404, { error: 'not_found' });
  if (req.headers.authorization !== 'Fixture synthetic-admin') {
    return json(res, 403, { error: 'forbidden' });
  }
  if (req.method === 'GET') return json(res, 200, policy);
  if (req.method !== 'PATCH') return json(res, 405, { error: 'method' });

  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 1024) return json(res, 413, { error: 'too_large' });
  }
  const { limit, expectedRevision, changeId } = JSON.parse(data);
  if (!Number.isSafeInteger(limit) || !Number.isSafeInteger(expectedRevision)
      || typeof changeId !== 'string' || !/^[a-z0-9-]{1,40}$/.test(changeId)) {
    return json(res, 400, { error: 'invalid_change' });
  }
  const payload = JSON.stringify([limit, expectedRevision]);
  const prior = completedChanges.get(changeId);
  if (prior) {
    if (prior.payload !== payload) return json(res, 409, { error: 'change_id_conflict' });
    return json(res, 200, prior.result);
  }
  if (expectedRevision !== policy.revision) return json(res, 409, { error: 'stale_revision' });
  if (limit < approved) return json(res, 409, { error: 'below_approved' });

  policy = { limit, revision: policy.revision + 1 };
  completedChanges.set(changeId, { payload, result: policy });
  return json(res, 200, policy);
}

async function main() {
  const server = createServer((req, res) => {
    handle(req, res).catch(() => json(res, 400, { error: 'invalid_request' }));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const checks = [];
  async function check(name, status, body, { method = 'GET', path = policyPath,
    authorized = true, payload } = {}) {
    const headers = { 'content-type': 'application/json' };
    if (authorized) headers.authorization = 'Fixture synthetic-admin';
    const response = await fetch(base + path, {
      method, headers, body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    assert.equal(response.status, status, name);
    assert.deepEqual(await response.json(), body, name);
    checks.push({ name, status });
    return response.headers;
  }
  const patch = (name, status, body, payload, authorized = true) =>
    check(name, status, body, { method: 'PATCH', payload, authorized });
  try {
    const baseline = { limit: 500, revision: 1 };
    const increase = { limit: 501, revision: 2 };
    const restored = { limit: 500, revision: 3 };
    const up = { limit: 501, expectedRevision: 1, changeId: 'increase' };
    await check('baseline', 200, baseline);
    await check('unauthorized-get', 403, { error: 'forbidden' }, { authorized: false });
    await patch('unauthorized-patch', 403, { error: 'forbidden' }, up, false);
    await patch('increase', 200, increase, up);
    await check('read-increased', 200, increase);
    await patch('idempotent-retry', 200, increase, up);
    await patch('same-id-different-payload', 409, { error: 'change_id_conflict' }, { ...up, limit: 502 });
    await patch('stale-revision', 409, { error: 'stale_revision' }, { ...up, changeId: 'stale' });
    await patch('decline-below-approved', 409, { error: 'below_approved' },
      { limit: 497, expectedRevision: 2, changeId: 'below' });
    await check('failed-writes-preserve-state', 200, increase);
    await patch('decrease-and-restore-cap', 200, restored,
      { limit: 500, expectedRevision: 2, changeId: 'restore' });
    await check('read-restored-cap', 200, restored);
    const pendingHeaders = await check('public-pending', 202, { state: 'pending' },
      { path: '/admission', authorized: false });
    for (const [name, value] of pendingHeaders) {
      assert.doesNotMatch(name + ':' + value, /limit|sequence|position|revision|\b50[01]\b/i);
    }
    console.log(JSON.stringify({ kind: 'LOCAL_LOOPBACK_FIXTURE', checks, pendingBody: { state: 'pending' }, pendingHeadersRedacted: true,
      baseline, increased: increase, restored, rollbackCapRestored: true, liveWrites: 0 }));
  } finally {
    await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
