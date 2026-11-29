'use strict';

const { createHash } = require('crypto');
const fs = require('fs');
const path = require('path');
const { GoogleAuth } = require('google-auth-library');

const DEFAULT_PACKAGE = 'com.justspeak.app';
const ALLOWED_TRACKS = ['internal', 'alpha', 'beta', 'production'];
const MAX_AAB_BYTES = 150 * 1024 * 1024;
const MAX_RELEASE_NOTES_LEN = 500;
const REPO_ROOT = path.resolve(__dirname, '..');

function normalizeForCompare(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function assertExternalCredentialsPath(credentialsPath, repoRoot = REPO_ROOT) {
  if (typeof credentialsPath !== 'string' || !credentialsPath.trim()) {
    throw new Error('CREDENTIALS_PATH_MUST_BE_OUTSIDE_REPO');
  }
  const normalizedCreds = normalizeForCompare(credentialsPath);
  const normalizedRepo = normalizeForCompare(repoRoot);
  const rel = path.relative(normalizedRepo, normalizedCreds);
  if (rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel))) {
    throw new Error('CREDENTIALS_PATH_MUST_BE_OUTSIDE_REPO');
  }
  return path.resolve(credentialsPath);
}

function parseArgs(argv, env = process.env) {
  const args = Array.isArray(argv) ? argv : [];
  let credentials = env.VERORY_PLAY_RELEASE_CREDENTIALS_FILE || '';
  let aab = '';
  let track = 'internal';
  let status = 'completed';
  let releaseName = '';
  let notesKo = '';
  let expectedVersionCode;
  let packageName = DEFAULT_PACKAGE;
  let dryRun = false;
  let checkAuth = false;
  let allowProduction = false;
  let confirmProduction = false;

  const takeValue = (flag, index) => {
    if (index + 1 >= args.length || args[index + 1].startsWith('--')) {
      throw new Error(`MISSING_VALUE: ${flag}`);
    }
    return args[index + 1];
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--credentials') {
      credentials = takeValue(arg, i++);
    } else if (arg === '--aab') {
      aab = takeValue(arg, i++);
    } else if (arg === '--track') {
      track = takeValue(arg, i++);
    } else if (arg === '--status') {
      status = takeValue(arg, i++);
    } else if (arg === '--release-name') {
      releaseName = takeValue(arg, i++);
    } else if (arg === '--notes-ko') {
      notesKo = takeValue(arg, i++);
    } else if (arg === '--expected-version-code') {
      const raw = takeValue(arg, i++);
      if (!/^[1-9][0-9]*$/.test(raw) || !Number.isSafeInteger(Number(raw))) {
        throw new Error('INVALID_EXPECTED_VERSION_CODE');
      }
      expectedVersionCode = Number(raw);
    } else if (arg === '--package') {
      packageName = takeValue(arg, i++);
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--check-auth') {
      checkAuth = true;
    } else if (arg === '--allow-production') {
      allowProduction = true;
    } else if (arg === '--confirm-production') {
      confirmProduction = true;
    } else {
      throw new Error(`UNKNOWN_ARGUMENT: ${arg}`);
    }
  }

  if (!credentials.trim()) {
    throw new Error('CREDENTIALS_REQUIRED');
  }
  if (!ALLOWED_TRACKS.includes(track)) {
    throw new Error(`INVALID_TRACK: ${track}`);
  }
  if (track === 'production' && !(allowProduction && confirmProduction)) {
    throw new Error('PRODUCTION_CONFIRMATION_REQUIRED');
  }
  if (!['completed', 'draft'].includes(status)) {
    throw new Error(`INVALID_STATUS: ${status}`);
  }
  if (notesKo && notesKo.length > MAX_RELEASE_NOTES_LEN) {
    throw new Error('RELEASE_NOTES_TOO_LONG');
  }
  if (!checkAuth && (!aab.trim() || !/\.aab$/i.test(aab.trim()))) {
    throw new Error('INVALID_AAB_PATH');
  }

  return {
    credentials: credentials.trim(),
    aab: aab.trim(),
    track,
    status,
    releaseName,
    notesKo,
    expectedVersionCode,
    packageName: packageName.trim() || DEFAULT_PACKAGE,
    dryRun,
    checkAuth,
    allowProduction,
    confirmProduction,
  };
}

function sanitizeErrorMessage(raw, token) {
  let msg = typeof raw === 'string' ? raw : 'UNKNOWN_ERROR';
  if (token) {
    msg = msg.split(token).join('[REDACTED]');
  }
  return msg.slice(0, 400);
}

async function uploadPlayBundle(options, deps = {}) {
  const credsPath = assertExternalCredentialsPath(options.credentials, deps.repoRoot);
  const pkg = options.packageName || DEFAULT_PACKAGE;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const readFile = deps.readFileSync ?? fs.readFileSync;
  const lstat = deps.lstatSync ?? fs.lstatSync;

  if (deps.skipFileCheck !== true) {
    const stat = lstat(credsPath);
    if (!stat.isFile() || stat.isSymbolicLink()) {
      throw new Error('CREDENTIALS_FILE_INVALID');
    }
  }

  let token;
  if (deps.getAccessToken) {
    token = await deps.getAccessToken(credsPath);
  } else {
    const auth = new GoogleAuth({
      keyFile: credsPath,
      scopes: ['https://www.googleapis.com/auth/androidpublisher'],
    });
    const client = await auth.getClient();
    const res = await client.getAccessToken();
    token = typeof res === 'string' ? res : res?.token;
  }

  if (typeof token !== 'string' || !token.trim()) {
    throw new Error('PLAY_AUTH_TOKEN_UNAVAILABLE');
  }

  const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkg)}`;
  const uploadBase = `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${encodeURIComponent(pkg)}`;

  async function api(url, init = {}) {
    const headers = {
      Accept: 'application/json',
      ...(init.headers || {}),
      Authorization: `Bearer ${token}`,
    };
    const response = await fetchImpl(url, { ...init, headers, redirect: 'error' });
    const text = typeof response.text === 'function' ? await response.text() : '';
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { rawText: text };
      }
    }
    if (!response.ok) {
      const apiMsg = data?.error?.message || data?.rawText || response.statusText || 'REQUEST_FAILED';
      throw new Error(`PLAY_API_HTTP_${response.status}: ${sanitizeErrorMessage(apiMsg, token)}`);
    }
    return data;
  }

  const edit = await api(`${base}/edits`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  const editId = edit?.id;
  if (typeof editId !== 'string' || !editId.trim()) {
    throw new Error('PLAY_EDIT_ID_MISSING');
  }

  let committed = false;
  const deleteEditSafe = async () => {
    try {
      await api(`${base}/edits/${encodeURIComponent(editId)}`, { method: 'DELETE' });
    } catch {
      // Best-effort cleanup of uncommitted edit.
    }
  };

  try {
    if (options.checkAuth) {
      await api(`${base}/edits/${encodeURIComponent(editId)}`, { method: 'DELETE' });
      return {
        ok: true,
        mode: 'check-auth',
        packageName: pkg,
        editId,
      };
    }

    if (deps.skipFileCheck !== true) {
      const aabStat = lstat(options.aab);
      if (!aabStat.isFile() || aabStat.isSymbolicLink()) {
        throw new Error('AAB_FILE_INVALID');
      }
    }

    const bytes = readFile(options.aab);
    if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > MAX_AAB_BYTES) {
      throw new Error('AAB_SIZE_INVALID');
    }
    const aabSha256 = createHash('sha256').update(bytes).digest('hex');

    const bundle = await api(`${uploadBase}/edits/${encodeURIComponent(editId)}/bundles?uploadType=media`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(bytes.length),
      },
      body: bytes,
    });

    if (!Number.isSafeInteger(bundle?.versionCode)) {
      throw new Error('PLAY_BUNDLE_VERSION_CODE_MISSING');
    }
    if (options.expectedVersionCode !== undefined && bundle.versionCode !== options.expectedVersionCode) {
      throw new Error(`VERSION_CODE_MISMATCH: expected ${options.expectedVersionCode}, got ${bundle.versionCode}`);
    }

    await api(`${base}/edits/${encodeURIComponent(editId)}/tracks/${encodeURIComponent(options.track)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        track: options.track,
        releases: [
          {
            ...(options.releaseName ? { name: options.releaseName } : {}),
            versionCodes: [String(bundle.versionCode)],
            status: options.status,
            ...(options.notesKo ? { releaseNotes: [{ language: 'ko-KR', text: options.notesKo }] } : {}),
          },
        ],
      }),
    });

    await api(`${base}/edits/${encodeURIComponent(editId)}:validate`, {
      method: 'POST',
    });

    if (options.dryRun) {
      await api(`${base}/edits/${encodeURIComponent(editId)}`, { method: 'DELETE' });
      return {
        ok: true,
        mode: 'dry-run',
        committed: false,
        packageName: pkg,
        track: options.track,
        editId,
        versionCode: bundle.versionCode,
        aabSha256,
        bytes: bytes.length,
      };
    }

    await api(`${base}/edits/${encodeURIComponent(editId)}:commit`, {
      method: 'POST',
    });
    committed = true;

    return {
      ok: true,
      mode: 'commit',
      committed: true,
      packageName: pkg,
      track: options.track,
      editId,
      versionCode: bundle.versionCode,
      aabSha256,
      bytes: bytes.length,
    };
  } catch (err) {
    if (!committed) {
      await deleteEditSafe();
    }
    throw err;
  }
}

if (require.main === module) {
  Promise.resolve()
    .then(() => parseArgs(process.argv.slice(2), process.env))
    .then((options) => uploadPlayBundle(options))
    .then((result) => {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    })
    .catch((err) => {
      process.stderr.write(`${JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) })}\n`);
      process.exitCode = 1;
    });
}

module.exports = {
  DEFAULT_PACKAGE,
  ALLOWED_TRACKS,
  MAX_AAB_BYTES,
  MAX_RELEASE_NOTES_LEN,
  assertExternalCredentialsPath,
  parseArgs,
  uploadPlayBundle,
};
