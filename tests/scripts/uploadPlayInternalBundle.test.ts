import path from 'path';

const uploader = require('../../scripts/uploadPlayInternalBundle.cjs');

const {
  assertExternalCredentialsPath,
  parseArgs,
  uploadPlayBundle,
  MAX_RELEASE_NOTES_LEN,
} = uploader;

const REPO_ROOT = path.resolve(__dirname, '../..');
const OUTSIDE_CREDS = 'C:\\Users\\Guiny\\Documents\\Codex\\private-signing\\just-speak-play\\verory-play-release-uploader.json';
const SAMPLE_AAB = 'C:\\b\\v91\\Maeil_OPIc_v91_1.1.12_internalPlayRelease_signed.aab';

function mockResponse(status: number, body: unknown, statusText = 'OK') {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    text: async () => (body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

describe('uploadPlayInternalBundle', () => {
  test('assertExternalCredentialsPath rejects repo paths and accepts external paths', () => {
    expect(() => assertExternalCredentialsPath(path.join(REPO_ROOT, 'creds.json'), REPO_ROOT)).toThrow(
      'CREDENTIALS_PATH_MUST_BE_OUTSIDE_REPO'
    );
    expect(() => assertExternalCredentialsPath(path.join(REPO_ROOT, 'secrets', 'sa.json'), REPO_ROOT)).toThrow(
      'CREDENTIALS_PATH_MUST_BE_OUTSIDE_REPO'
    );
    expect(() => assertExternalCredentialsPath(REPO_ROOT, REPO_ROOT)).toThrow(
      'CREDENTIALS_PATH_MUST_BE_OUTSIDE_REPO'
    );
    expect(assertExternalCredentialsPath(OUTSIDE_CREDS, REPO_ROOT)).toBe(path.resolve(OUTSIDE_CREDS));
  });

  test('parseArgs enforces production double-confirm, notes limit, aab extension, and defaults', () => {
    const basic = parseArgs(['--credentials', OUTSIDE_CREDS, '--aab', SAMPLE_AAB], {});
    expect(basic).toMatchObject({
      credentials: OUTSIDE_CREDS,
      aab: SAMPLE_AAB,
      track: 'internal',
      status: 'completed',
      packageName: 'com.justspeak.app',
      dryRun: false,
      checkAuth: false,
    });

    expect(() =>
      parseArgs(['--credentials', OUTSIDE_CREDS, '--aab', SAMPLE_AAB, '--track', 'production'], {})
    ).toThrow('PRODUCTION_CONFIRMATION_REQUIRED');

    expect(() =>
      parseArgs(
        ['--credentials', OUTSIDE_CREDS, '--aab', SAMPLE_AAB, '--track', 'production', '--allow-production'],
        {}
      )
    ).toThrow('PRODUCTION_CONFIRMATION_REQUIRED');

    expect(
      parseArgs(
        [
          '--credentials',
          OUTSIDE_CREDS,
          '--aab',
          SAMPLE_AAB,
          '--track',
          'production',
          '--allow-production',
          '--confirm-production',
        ],
        {}
      ).track
    ).toBe('production');

    expect(() =>
      parseArgs(
        ['--credentials', OUTSIDE_CREDS, '--aab', SAMPLE_AAB, '--notes-ko', 'a'.repeat(MAX_RELEASE_NOTES_LEN + 1)],
        {}
      )
    ).toThrow('RELEASE_NOTES_TOO_LONG');

    expect(() =>
      parseArgs(['--credentials', OUTSIDE_CREDS, '--aab', 'C:\\b\\app.apk'], {})
    ).toThrow('INVALID_AAB_PATH');
  });

  test('--check-auth opens and immediately deletes an edit without uploading a bundle', async () => {
    const calls: Array<{ url: string; method: string }> = [];
    const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method || 'GET' });
      if (url.endsWith('/edits') && init.method === 'POST') return mockResponse(200, { id: 'edit-check-1' });
      if (url.endsWith('/edits/edit-check-1') && init.method === 'DELETE') return mockResponse(204, '');
      throw new Error(`UNEXPECTED_CALL: ${init.method} ${url}`);
    });

    const res = await uploadPlayBundle(
      parseArgs(['--credentials', OUTSIDE_CREDS, '--check-auth'], {}),
      {
        repoRoot: REPO_ROOT,
        skipFileCheck: true,
        getAccessToken: async () => 'synthetic-token',
        fetchImpl,
      }
    );

    expect(res).toEqual({
      ok: true,
      mode: 'check-auth',
      packageName: 'com.justspeak.app',
      editId: 'edit-check-1',
    });
    expect(calls).toEqual([
      { url: 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits', method: 'POST' },
      { url: 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits/edit-check-1', method: 'DELETE' },
    ]);
  });

  test('full internal upload runs exact 5-step sequence with ko-KR notes and commits', async () => {
    const calls: Array<{ url: string; method: string; body?: unknown; headers?: unknown }> = [];
    const aabBytes = Buffer.from('synthetic-aab-payload');
    const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, method: init.method || 'GET', body: init.body, headers: init.headers });
      if (url.endsWith('/edits') && init.method === 'POST') return mockResponse(200, { id: 'edit-91' });
      if (url.includes('/edits/edit-91/bundles?uploadType=media')) return mockResponse(200, { versionCode: 91 });
      if (url.endsWith('/edits/edit-91/tracks/internal') && init.method === 'PUT') return mockResponse(200, { track: 'internal' });
      if (url.endsWith('/edits/edit-91:validate') && init.method === 'POST') return mockResponse(200, { id: 'edit-91' });
      if (url.endsWith('/edits/edit-91:commit') && init.method === 'POST') return mockResponse(200, { id: 'edit-91' });
      throw new Error(`UNEXPECTED_CALL: ${init.method} ${url}`);
    });

    const options = parseArgs(
      [
        '--credentials',
        OUTSIDE_CREDS,
        '--aab',
        SAMPLE_AAB,
        '--release-name',
        '91 (1.1.12)',
        '--notes-ko',
        '실기기 QA 버그 수정',
        '--expected-version-code',
        '91',
      ],
      {}
    );

    const res = await uploadPlayBundle(options, {
      repoRoot: REPO_ROOT,
      skipFileCheck: true,
      getAccessToken: async () => 'synthetic-token',
      readFileSync: () => aabBytes,
      fetchImpl,
    });

    expect(res).toMatchObject({
      ok: true,
      mode: 'commit',
      committed: true,
      packageName: 'com.justspeak.app',
      track: 'internal',
      editId: 'edit-91',
      versionCode: 91,
      bytes: aabBytes.length,
    });

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      'POST https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits',
      'POST https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/com.justspeak.app/edits/edit-91/bundles?uploadType=media',
      'PUT https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits/edit-91/tracks/internal',
      'POST https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits/edit-91:validate',
      'POST https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits/edit-91:commit',
    ]);

    const trackPayload = JSON.parse(String(calls[2].body));
    expect(trackPayload).toEqual({
      track: 'internal',
      releases: [
        {
          name: '91 (1.1.12)',
          versionCodes: ['91'],
          status: 'completed',
          releaseNotes: [{ language: 'ko-KR', text: '실기기 QA 버그 수정' }],
        },
      ],
    });
  });

  test('--dry-run validates and deletes edit without committing', async () => {
    const calls: string[] = [];
    const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url}`);
      if (url.endsWith('/edits')) return mockResponse(200, { id: 'edit-dry' });
      if (url.includes('/bundles?uploadType=media')) return mockResponse(200, { versionCode: 91 });
      if (url.endsWith('/tracks/internal')) return mockResponse(200, { track: 'internal' });
      if (url.endsWith('/edits/edit-dry:validate')) return mockResponse(200, { id: 'edit-dry' });
      if (url.endsWith('/edits/edit-dry') && init.method === 'DELETE') return mockResponse(204, '');
      throw new Error(`UNEXPECTED_CALL: ${init.method} ${url}`);
    });

    const res = await uploadPlayBundle(
      parseArgs(['--credentials', OUTSIDE_CREDS, '--aab', SAMPLE_AAB, '--dry-run'], {}),
      {
        repoRoot: REPO_ROOT,
        skipFileCheck: true,
        getAccessToken: async () => 'synthetic-token',
        readFileSync: () => Buffer.from('aab'),
        fetchImpl,
      }
    );

    expect(res).toMatchObject({ ok: true, mode: 'dry-run', committed: false, versionCode: 91 });
    expect(calls.some((c) => c.includes(':commit'))).toBe(false);
    expect(calls.at(-1)).toBe(
      'DELETE https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits/edit-dry'
    );
  });

  test('expectedVersionCode mismatch cleans up edit and aborts before track update', async () => {
    const calls: string[] = [];
    const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url}`);
      if (url.endsWith('/edits') && init.method === 'POST') return mockResponse(200, { id: 'edit-mismatch' });
      if (url.includes('/bundles?uploadType=media')) return mockResponse(200, { versionCode: 90 });
      if (url.endsWith('/edits/edit-mismatch') && init.method === 'DELETE') return mockResponse(204, '');
      throw new Error(`UNEXPECTED_CALL: ${init.method} ${url}`);
    });

    await expect(
      uploadPlayBundle(
        parseArgs(
          ['--credentials', OUTSIDE_CREDS, '--aab', SAMPLE_AAB, '--expected-version-code', '91'],
          {}
        ),
        {
          repoRoot: REPO_ROOT,
          skipFileCheck: true,
          getAccessToken: async () => 'synthetic-token',
          readFileSync: () => Buffer.from('aab'),
          fetchImpl,
        }
      )
    ).rejects.toThrow('VERSION_CODE_MISMATCH: expected 91, got 90');

    expect(calls).toEqual([
      'POST https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits',
      'POST https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/com.justspeak.app/edits/edit-mismatch/bundles?uploadType=media',
      'DELETE https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits/edit-mismatch',
    ]);
  });

  test('Google API error deletes edit and redacts bearer token from thrown error', async () => {
    const secretToken = 'ya29.super-secret-token-value';
    const calls: string[] = [];
    const fetchImpl = jest.fn(async (url: string, init: RequestInit) => {
      calls.push(`${init.method} ${url}`);
      if (url.endsWith('/edits') && init.method === 'POST') return mockResponse(200, { id: 'edit-err' });
      if (url.includes('/bundles?uploadType=media')) {
        return mockResponse(403, { error: { message: `Caller denied for token ${secretToken}` } }, 'Forbidden');
      }
      if (url.endsWith('/edits/edit-err') && init.method === 'DELETE') return mockResponse(204, '');
      throw new Error(`UNEXPECTED_CALL: ${init.method} ${url}`);
    });

    let thrown: Error | undefined;
    try {
      await uploadPlayBundle(parseArgs(['--credentials', OUTSIDE_CREDS, '--aab', SAMPLE_AAB], {}), {
        repoRoot: REPO_ROOT,
        skipFileCheck: true,
        getAccessToken: async () => secretToken,
        readFileSync: () => Buffer.from('aab'),
        fetchImpl,
      });
    } catch (e) {
      thrown = e as Error;
    }

    expect(thrown).toBeDefined();
    expect(thrown!.message).toContain('PLAY_API_HTTP_403');
    expect(thrown!.message).toContain('[REDACTED]');
    expect(thrown!.message).not.toContain(secretToken);
    expect(calls.at(-1)).toBe(
      'DELETE https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.justspeak.app/edits/edit-err'
    );
  });
});
