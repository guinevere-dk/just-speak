import { IDatabase } from '../src/data/databaseInterface';
import { createNodeTestDatabase } from '../src/data/nodeDatabase';
import { reconcileAudioAssets } from '../src/data/repository';
import { AudioAsset } from '../src/domain/types';

describe('File Storage & Audio Reconciliation Tests', () => {
  let db: IDatabase;

  beforeEach(async () => {
    db = await createNodeTestDatabase(true);
  });

  test('T08: Audio assets recorded with state="verified" can be queried and played back', async () => {
    const asset: AudioAsset = {
      id: 'aud_valid_1',
      file_uri: 'file:///document/aud_valid_1.m4a',
      relative_path: 'aud_valid_1.m4a',
      duration_ms: 15000,
      file_size_bytes: 64000,
      mime_type: 'audio/m4a',
      category: 'practice_speaking',
      state: 'verified',
      created_at: new Date().toISOString(),
    };

    await db.runAsync(
      `INSERT INTO audio_assets (id, file_uri, relative_path, duration_ms, file_size_bytes, mime_type, category, state, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?);`,
      [
        asset.id,
        asset.file_uri,
        asset.relative_path,
        asset.duration_ms,
        asset.file_size_bytes,
        asset.mime_type,
        asset.category,
        asset.state,
        asset.created_at,
      ]
    );

    const retrieved = await db.getFirstAsync<AudioAsset>(
      `SELECT * FROM audio_assets WHERE id = ?;`,
      [asset.id]
    );
    expect(retrieved).toBeDefined();
    expect(retrieved?.state).toBe('verified');
    expect(retrieved?.file_size_bytes).toBe(64000);
  });

  test('T10 & Reconciliation: Missing physical file is detected during reconciliation and marked missing', async () => {
    await db.runAsync(
      `INSERT INTO audio_assets (id, file_uri, relative_path, duration_ms, file_size_bytes, mime_type, category, state, created_at)
       VALUES
       ('aud_exists', 'file:///doc/exists.m4a', 'exists.m4a', 5000, 20000, 'audio/m4a', 'initial_story', 'verified', '2026-01-01'),
       ('aud_missing', 'file:///doc/missing.m4a', 'missing.m4a', 5000, 20000, 'audio/m4a', 'practice_speaking', 'verified', '2026-01-01');`
    );

    const mockFileExistsChecker = async (uri: string) => {
      return uri.includes('exists.m4a');
    };

    const res = await reconcileAudioAssets(db, mockFileExistsChecker);
    expect(res.checkedCount).toBe(2);
    expect(res.missingCount).toBe(1);

    const assetMissing = await db.getFirstAsync<AudioAsset>(
      `SELECT * FROM audio_assets WHERE id = 'aud_missing';`
    );
    expect(assetMissing?.state).toBe('missing');

    const assetExists = await db.getFirstAsync<AudioAsset>(
      `SELECT * FROM audio_assets WHERE id = 'aud_exists';`
    );
    expect(assetExists?.state).toBe('verified');
  });
});