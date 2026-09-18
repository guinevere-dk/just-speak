/**
 * stage1BundleExporter.ts
 * Android Storage Access Framework (SAF) 기반 P1B Stage 1 오디오 번들 내보내기 서비스
 * 
 * 불변 규칙:
 * 1. 5개 모든 피스처가 HUMAN_VERIFIED 상태이며 오디오 바이너리가 물리적으로 유효할 때만 내보내기가 활성화된다.
 * 2. 내보내기 대상 디렉터리에 결정론적 파일명(AUD-KO-01.m4a 등)과 stage1_gold_manifest.json을 생성한다.
 * 3. 오디오를 재인코딩하지 않고 원본 바이트 그대로(byte-for-byte) 복사한다.
 * 4. manifest에 절대 경로, 개인 식별 정보, API 키가 절대 포함되지 않는다.
 */

import { STAGE_1_AUDIO_FIXTURE_IDS } from '../../../tests/ai-quality/audio/audioManifest.v1';
import {
  Stage1CaptureStorageFile,
  Stage1PersistedFixtureState,
  IStage1FileSystemAdapter,
  DefaultStage1FileSystemAdapter,
} from './stage1CaptureStorage';

function getLegacyFileSystem(): any {
  return require('expo-file-system/legacy');
}

export interface Stage1ExportManifestFixtureItem {
  readonly fixture_id: string;
  readonly filename: string;
  readonly gold_status: 'HUMAN_VERIFIED';
  readonly human_verified_transcript: string;
  readonly duration_ms: number;
  readonly capture_mode: string;
  readonly file_size_bytes: number;
}

export interface Stage1ExportManifest {
  readonly schema_version: '1.0.0';
  readonly exported_at: string;
  readonly export_device: string;
  readonly total_fixtures: 5;
  readonly fixtures: Stage1ExportManifestFixtureItem[];
}

export interface Stage1ExportEligibilityResult {
  readonly eligible: boolean;
  readonly errors: string[];
  readonly missingFixtures: string[];
}

export interface ISafExporterAdapter {
  requestDirectoryPermissionsAsync(initialUri?: string | null): Promise<{ granted: boolean; directoryUri?: string }>;
  createFileAsync(parentUri: string, fileName: string, mimeType: string): Promise<string>;
  writeAsStringAsync(safUri: string, contents: string, options?: { encoding?: any }): Promise<void>;
}

export class DefaultSafExporterAdapter implements ISafExporterAdapter {
  async requestDirectoryPermissionsAsync(initialUri?: string | null): Promise<{ granted: boolean; directoryUri?: string }> {
    const saf = getLegacyFileSystem().StorageAccessFramework;
    if (!saf) {
      throw new Error('StorageAccessFramework is not available on this platform/device.');
    }
    const result = await saf.requestDirectoryPermissionsAsync(initialUri);
    if (result.granted) {
      return {
        granted: true,
        directoryUri: result.directoryUri,
      };
    }
    return {
      granted: false,
    };
  }

  async createFileAsync(parentUri: string, fileName: string, mimeType: string): Promise<string> {
    const saf = getLegacyFileSystem().StorageAccessFramework;
    if (!saf) {
      throw new Error('StorageAccessFramework is not available.');
    }
    return await saf.createFileAsync(parentUri, fileName, mimeType);
  }

  async writeAsStringAsync(safUri: string, contents: string, options?: { encoding?: any }): Promise<void> {
    const saf = getLegacyFileSystem().StorageAccessFramework;
    if (!saf) {
      throw new Error('StorageAccessFramework is not available.');
    }
    await saf.writeAsStringAsync(safUri, contents, options);
  }
}

export class Stage1BundleExporterService {
  private fs: IStage1FileSystemAdapter;
  private saf: ISafExporterAdapter;

  constructor(fsAdapter?: IStage1FileSystemAdapter, safAdapter?: ISafExporterAdapter) {
    this.fs = fsAdapter || new DefaultStage1FileSystemAdapter();
    this.saf = safAdapter || new DefaultSafExporterAdapter();
  }

  /**
   * 번들 내보내기 하드 게이트 적격성 검증
   */
  async checkExportEligibility(state: Stage1CaptureStorageFile): Promise<Stage1ExportEligibilityResult> {
    const errors: string[] = [];
    const missingFixtures: string[] = [];

    for (const fixtureId of STAGE_1_AUDIO_FIXTURE_IDS) {
      const item = state.fixtures[fixtureId];
      if (!item) {
        errors.push(`Missing fixture entry: ${fixtureId}`);
        missingFixtures.push(fixtureId);
        continue;
      }

      if (item.gold_status !== 'HUMAN_VERIFIED') {
        errors.push(`Fixture ${fixtureId} status is '${item.gold_status}', must be 'HUMAN_VERIFIED'`);
        missingFixtures.push(fixtureId);
        continue;
      }

      if (!item.human_verified_transcript || item.human_verified_transcript.trim().length === 0) {
        errors.push(`Fixture ${fixtureId} has empty transcript`);
        missingFixtures.push(fixtureId);
        continue;
      }

      if (!item.accepted_audio_uri) {
        errors.push(`Fixture ${fixtureId} has no audio URI`);
        missingFixtures.push(fixtureId);
        continue;
      }

      const fileInfo = await this.fs.getInfoAsync(item.accepted_audio_uri);
      if (!fileInfo.exists || (fileInfo.size ?? 0) <= 0) {
        errors.push(`Fixture ${fixtureId} physical audio file is missing or empty`);
        missingFixtures.push(fixtureId);
      }
    }

    return {
      eligible: errors.length === 0,
      errors,
      missingFixtures,
    };
  }

  /**
   * 표준 SAF 디렉터리로 5개 오디오 및 stage1_gold_manifest.json 내보내기 실행
   */
  async exportBundleToSaf(
    state: Stage1CaptureStorageFile,
    targetDirectoryUri?: string
  ): Promise<{
    success: boolean;
    directoryUri: string;
    exportedFiles: string[];
    manifest: Stage1ExportManifest;
  }> {
    const eligibility = await this.checkExportEligibility(state);
    if (!eligibility.eligible) {
      throw new Error(`EXPORT_NOT_READY: ${eligibility.errors.join('; ')}`);
    }

    let dirUri = targetDirectoryUri;
    if (!dirUri) {
      const perm = await this.saf.requestDirectoryPermissionsAsync(null);
      if (!perm.granted || !perm.directoryUri) {
        throw new Error('EXPORT_CANCELLED: Directory permission was not granted by user.');
      }
      dirUri = perm.directoryUri;
    }

    const exportedFiles: string[] = [];
    const manifestFixtures: Stage1ExportManifestFixtureItem[] = [];

    // 1. 5개 오디오 바이너리 내보내기 (Base64 원본 복사)
    for (const fixtureId of STAGE_1_AUDIO_FIXTURE_IDS) {
      const item = state.fixtures[fixtureId];
      const deterministicFilename = `${fixtureId}.m4a`;

      const audioBase64 = await this.fs.readAsStringAsync(item.accepted_audio_uri!, {
        encoding: 'base64',
      });

      const safAudioFileUri = await this.saf.createFileAsync(
        dirUri,
        deterministicFilename,
        'audio/m4a'
      );

      await this.saf.writeAsStringAsync(safAudioFileUri, audioBase64, {
        encoding: 'base64',
      });

      exportedFiles.push(deterministicFilename);

      manifestFixtures.push({
        fixture_id: fixtureId,
        filename: deterministicFilename,
        gold_status: 'HUMAN_VERIFIED',
        human_verified_transcript: item.human_verified_transcript,
        duration_ms: item.actual_duration_ms,
        capture_mode: item.capture_mode,
        file_size_bytes: item.file_size_bytes,
      });
    }

    // 2. stage1_gold_manifest.json 생성 및 내보내기
    const manifest: Stage1ExportManifest = {
      schema_version: '1.0.0',
      exported_at: new Date().toISOString(),
      export_device: 'Android Physical Device',
      total_fixtures: 5,
      fixtures: manifestFixtures,
    };

    const manifestJsonString = JSON.stringify(manifest, null, 2);
    const safManifestUri = await this.saf.createFileAsync(
      dirUri,
      'stage1_gold_manifest.json',
      'application/json'
    );

    await this.saf.writeAsStringAsync(safManifestUri, manifestJsonString, {
      encoding: 'utf8',
    });

    exportedFiles.push('stage1_gold_manifest.json');

    return {
      success: true,
      directoryUri: dirUri,
      exportedFiles,
      manifest,
    };
  }
}
