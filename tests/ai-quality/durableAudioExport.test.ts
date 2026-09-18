/**
 * durableAudioExport.test.ts
 * P1B Stage 1 오디오 캡처 영속화, SAF 번들 내보내기, PC 가져오기 무결성 단위 테스트
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  Stage1CaptureStorageService,
  IStage1FileSystemAdapter,
  Stage1CaptureStorageFile,
} from '../../src/ai/benchmark/stage1CaptureStorage';
import {
  Stage1BundleExporterService,
  ISafExporterAdapter,
} from '../../src/ai/benchmark/stage1BundleExporter';
import {
  validateAndImportStage1AudioBundle,
  computeSha256,
} from '../../scripts/importStage1AudioBundle';
import {
  checkStage1RunnerPreflight,
  Stage1RunnerOptions,
} from '../../src/ai/benchmark/stage1Runner.v1';
import { STAGE_1_AUDIO_FIXTURE_IDS } from './audio/audioManifest.v1';

class InMemoryStage1FileSystemAdapter implements IStage1FileSystemAdapter {
  private files = new Map<string, string>();
  private directories = new Set<string>();

  getDocumentDirectory(): string {
    return 'file:///test-sandbox/documents/';
  }

  async makeDirectoryAsync(dirUri: string): Promise<void> {
    this.directories.add(dirUri);
  }

  async readAsStringAsync(fileUri: string): Promise<string> {
    const val = this.files.get(fileUri);
    if (val === undefined) {
      throw new Error(`File not found: ${fileUri}`);
    }
    return val;
  }

  async writeAsStringAsync(fileUri: string, contents: string): Promise<void> {
    this.files.set(fileUri, contents);
  }

  async getInfoAsync(fileUri: string): Promise<{ exists: boolean; size?: number }> {
    const content = this.files.get(fileUri);
    if (content !== undefined) {
      return { exists: true, size: Buffer.byteLength(content, 'utf8') };
    }
    return { exists: false, size: 0 };
  }

  async readDirectoryAsync(dirUri: string): Promise<string[]> {
    const results: string[] = [];
    for (const [key] of this.files.entries()) {
      if (key.startsWith(dirUri)) {
        results.push(key.replace(dirUri, ''));
      }
    }
    return results;
  }
}

class InMemorySafExporterAdapter implements ISafExporterAdapter {
  public createdFiles = new Map<string, string>();

  async requestDirectoryPermissionsAsync(): Promise<{ granted: boolean; directoryUri?: string }> {
    return { granted: true, directoryUri: 'content://com.android.externalstorage.documents/tree/primary%3ADownload%2Fjust-speak-stage1' };
  }

  async createFileAsync(parentUri: string, fileName: string): Promise<string> {
    const uri = `${parentUri}/${fileName}`;
    this.createdFiles.set(uri, '');
    return uri;
  }

  async writeAsStringAsync(safUri: string, contents: string): Promise<void> {
    this.createdFiles.set(safUri, contents);
  }
}

describe('P1B Stage 1 Durable Audio & SAF Export Tests', () => {
  let inMemoryFs: InMemoryStage1FileSystemAdapter;
  let inMemorySaf: InMemorySafExporterAdapter;
  let storageService: Stage1CaptureStorageService;
  let exporterService: Stage1BundleExporterService;

  beforeEach(() => {
    inMemoryFs = new InMemoryStage1FileSystemAdapter();
    inMemorySaf = new InMemorySafExporterAdapter();
    storageService = new Stage1CaptureStorageService(inMemoryFs);
    exporterService = new Stage1BundleExporterService(inMemoryFs, inMemorySaf);
  });

  test('T1: Capture state survives initialization, serialization and deserialization', async () => {
    const initial = await storageService.loadState();
    expect(initial.schema_version).toBe('1.0.0');
    expect(Object.keys(initial.fixtures)).toHaveLength(5);
    expect(initial.fixtures['AUD-KO-01'].gold_status).toBe('PLANNED');

    // 오디오 파일 모의 생성 및 기록
    const fakeUri = 'file:///test-sandbox/documents/aud_ko_01.m4a';
    await inMemoryFs.writeAsStringAsync(fakeUri, 'FAKE_AUDIO_BYTES_KO');

    await storageService.recordCapturedAudio('AUD-KO-01', fakeUri, 14500, 10240);

    // 다시 로드하여 보존 확인
    const reloaded = await storageService.loadState();
    expect(reloaded.fixtures['AUD-KO-01'].gold_status).toBe('CAPTURED');
    expect(reloaded.fixtures['AUD-KO-01'].actual_duration_ms).toBe(14500);
    expect(reloaded.fixtures['AUD-KO-01'].accepted_audio_uri).toBe(fakeUri);
  });

  test('T2: HUMAN_VERIFIED transcript persists across state reloads', async () => {
    const fakeUri = 'file:///test-sandbox/documents/aud_en_01.m4a';
    await inMemoryFs.writeAsStringAsync(fakeUri, 'FAKE_AUDIO_BYTES_EN');

    await storageService.recordCapturedAudio('AUD-EN-01', fakeUri, 11000, 8000);
    await storageService.recordHumanVerification('AUD-EN-01', 'It was raining heavily this morning so I took the subway.');

    const reloaded = await storageService.loadState();
    expect(reloaded.fixtures['AUD-EN-01'].gold_status).toBe('HUMAN_VERIFIED');
    expect(reloaded.fixtures['AUD-EN-01'].human_verified_transcript).toBe(
      'It was raining heavily this morning so I took the subway.'
    );
    expect(reloaded.fixtures['AUD-EN-01'].verified_at).toBeDefined();
    expect(reloaded.fixtures['AUD-EN-01'].must_preserve_tokens_status['raining heavily']).toBe(true);
  });

  test('T3: Missing physical audio triggers NEEDS_RECAPTURE status', async () => {
    const fakeUri = 'file:///test-sandbox/documents/deleted_audio.m4a';
    await inMemoryFs.writeAsStringAsync(fakeUri, 'WILL_BE_DELETED');

    await storageService.recordCapturedAudio('AUD-MIX-01', fakeUri, 14000, 9000);
    await storageService.recordHumanVerification('AUD-MIX-01', 'Starbucks meeting at Gangnam station.');

    // 물리 파일 삭제 시뮬레이션
    (inMemoryFs as any).files.delete(fakeUri);

    const reloaded = await storageService.loadState();
    expect(reloaded.fixtures['AUD-MIX-01'].gold_status).toBe('NEEDS_RECAPTURE');
  });

  test('T4: Physical audio present but empty transcript triggers NEEDS_HUMAN_REVERIFICATION', async () => {
    const fakeUri = 'file:///test-sandbox/documents/aud_mix_02.m4a';
    await inMemoryFs.writeAsStringAsync(fakeUri, 'EXISTING_BYTES');

    const state = await storageService.loadState();
    state.fixtures['AUD-MIX-02'] = {
      ...state.fixtures['AUD-MIX-02'],
      accepted_audio_uri: fakeUri,
      gold_status: 'HUMAN_VERIFIED',
      human_verified_transcript: '', // 누락됨
    };
    await storageService.saveState(state);

    const reloaded = await storageService.loadState();
    expect(reloaded.fixtures['AUD-MIX-02'].gold_status).toBe('NEEDS_HUMAN_REVERIFICATION');
  });

  test('T5: Export eligibility hard gate refuses unverified or incomplete fixtures', async () => {
    const state = await storageService.loadState();
    // 0/5 verified 상태
    const eligibility = await exporterService.checkExportEligibility(state);
    expect(eligibility.eligible).toBe(false);
    expect(eligibility.missingFixtures).toHaveLength(5);

    // 내보내기 시도 시 예외 발생 확인
    await expect(exporterService.exportBundleToSaf(state)).rejects.toThrow('EXPORT_NOT_READY');
  });

  test('T6: Export bundle creates exact deterministic filenames and valid manifest without path leakage', async () => {
    const state = await storageService.loadState();

    // 5개 모두 정상 검수 모의 생성
    for (const id of STAGE_1_AUDIO_FIXTURE_IDS) {
      const uri = `file:///test-sandbox/documents/${id}.m4a`;
      await inMemoryFs.writeAsStringAsync(uri, `AUDIO_CONTENT_FOR_${id}`);
      state.fixtures[id] = {
        ...state.fixtures[id],
        accepted_audio_uri: uri,
        local_filename: `${id}.m4a`,
        gold_status: 'HUMAN_VERIFIED',
        human_verified_transcript: `Verified text for ${id}`,
        actual_duration_ms: 12000,
        file_size_bytes: 12000,
        verified_at: new Date().toISOString(),
      };
    }

    const eligibility = await exporterService.checkExportEligibility(state);
    expect(eligibility.eligible).toBe(true);

    const exportResult = await exporterService.exportBundleToSaf(state);
    expect(exportResult.success).toBe(true);
    expect(exportResult.exportedFiles).toEqual([
      'AUD-KO-01.m4a',
      'AUD-EN-01.m4a',
      'AUD-MIX-01.m4a',
      'AUD-MIX-02.m4a',
      'AUD-HARD-01.m4a',
      'stage1_gold_manifest.json',
    ]);

    // Manifest 확인: 절대 개인 경로 누출 없음
    const manifestJson = JSON.stringify(exportResult.manifest);
    expect(manifestJson).not.toContain('C:\\Users');
    expect(manifestJson).not.toContain('/data/user/0');
    expect(manifestJson).not.toContain('test-sandbox');
    expect(exportResult.manifest.fixtures).toHaveLength(5);
  });

  test('T7: PC Import helper validates bundle, computes SHA-256 and copies to target', () => {
    const tempSourceDir = path.resolve('scratch', 'test-export-source');
    const tempTargetDir = path.resolve('scratch', 'test-benchmark-target');

    if (!fs.existsSync(tempSourceDir)) fs.mkdirSync(tempSourceDir, { recursive: true });

    // 5개 오디오 파일 및 manifest 생성
    const fixturesData = STAGE_1_AUDIO_FIXTURE_IDS.map(id => {
      const filename = `${id}.m4a`;
      fs.writeFileSync(path.join(tempSourceDir, filename), `AUDIO_TEST_BYTES_${id}`);
      return {
        fixture_id: id,
        filename,
        gold_status: 'HUMAN_VERIFIED',
        human_verified_transcript: `Test transcript ${id}`,
        duration_ms: 13000,
        capture_mode: 'PROMPTED',
        file_size_bytes: 20,
      };
    });

    const manifestObj = {
      schema_version: '1.0.0',
      exported_at: new Date().toISOString(),
      export_device: 'Android Physical Device Test',
      total_fixtures: 5,
      fixtures: fixturesData,
    };

    fs.writeFileSync(
      path.join(tempSourceDir, 'stage1_gold_manifest.json'),
      JSON.stringify(manifestObj, null, 2),
      'utf8'
    );

    // Import 실행
    const importResult = validateAndImportStage1AudioBundle(tempSourceDir, tempTargetDir);
    expect(importResult.success).toBe(true);
    expect(importResult.fixtures).toHaveLength(5);
    expect(importResult.fixtures[0].sha256).toHaveLength(64); // SHA-256 64자리 hex

    // Target 디렉터리 내 파일 존재 확인
    for (const id of STAGE_1_AUDIO_FIXTURE_IDS) {
      expect(fs.existsSync(path.join(tempTargetDir, `${id}.m4a`))).toBe(true);
    }
    expect(fs.existsSync(path.join(tempTargetDir, 'stage1_gold_manifest.json'))).toBe(true);

    // Stage 1 Runner Preflight 검증: 오디오 접근성 PASS 파생 확인
    const runnerOptions: Stage1RunnerOptions = {
      dryRun: true,
      userBudgetApproved: true,
      dataHandlingApproved: true,
      audioDir: tempTargetDir,
    };

    const { preflight, loadedAudioFixtures } = checkStage1RunnerPreflight(runnerOptions);
    expect(preflight.audio_accessible).toBe(true);
    expect(preflight.audio_verified_count).toBe(5);
    expect(loadedAudioFixtures).toHaveLength(5);

    // Clean up
    fs.rmSync(tempSourceDir, { recursive: true, force: true });
    fs.rmSync(tempTargetDir, { recursive: true, force: true });
  });

  test('T8: Gitignore check - .local-ai-benchmark-audio is ignored by Git', () => {
    const gitignoreContent = fs.readFileSync('.gitignore', 'utf8');
    expect(gitignoreContent).toContain('.local-ai-benchmark-audio/');
  });
});
