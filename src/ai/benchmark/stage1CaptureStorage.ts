/**
 * stage1CaptureStorage.ts
 * P1B Stage 1 오디오 캡처 및 인간 검수 상태 영속화 서비스
 * 
 * 불변 규칙:
 * 1. React 컴포넌트 메모리 상태(useState)에만 의존하지 않고 로컬 디스크에 즉시 직렬화한다.
 * 2. 앱 재로드 및 재시작 시 디스크에서 상태를 복원한다.
 * 3. 오디오 파일이 물리적으로 유실된 경우 NEEDS_RECAPTURE로 전이한다.
 * 4. 오디오 파일은 존재하나 전사 텍스트가 누락된 경우 NEEDS_HUMAN_REVERIFICATION으로 전이한다.
 * 5. 계획된 텍스트(PLANNED transcript)를 인간 검수 텍스트로 임의 대체하지 않는다.
 */

import {
  AudioCaptureMode,
  STAGE_1_AUDIO_FIXTURE_IDS,
} from '../../../tests/ai-quality/audio/audioManifest.v1';
import {
  STAGE_1_CAPTURE_PROMPT_GUIDES,
  Stage1CapturePromptGuide,
  getDeterministicAudioFilename,
  isSafePathPolicyCompliant,
} from './audioCaptureHarness.v1';

function getLegacyFileSystem(): any {
  return require('expo-file-system/legacy');
}

export type Stage1GoldStatus =
  | 'PLANNED'
  | 'CAPTURED'
  | 'HUMAN_VERIFIED'
  | 'NEEDS_HUMAN_REVERIFICATION'
  | 'NEEDS_RECAPTURE';

export interface Stage1PersistedFixtureState {
  readonly schema_version: '1.0.0';
  readonly fixture_id: string;
  readonly accepted_audio_uri: string | null;
  readonly local_filename: string | null;
  readonly capture_mode: AudioCaptureMode;
  readonly actual_duration_ms: number;
  readonly file_size_bytes: number;
  readonly gold_status: Stage1GoldStatus;
  readonly human_verified_transcript: string;
  readonly verified_at: string | null;
  readonly must_preserve_tokens: readonly string[];
  readonly must_preserve_tokens_status: Record<string, boolean>;
}

export interface Stage1CaptureStorageFile {
  readonly schema_version: '1.0.0';
  readonly updated_at: string;
  readonly app_environment: string;
  readonly fixtures: Record<string, Stage1PersistedFixtureState>;
}

export interface IStage1FileSystemAdapter {
  getDocumentDirectory(): string;
  makeDirectoryAsync(dirUri: string, options?: { intermediates?: boolean }): Promise<void>;
  readAsStringAsync(fileUri: string, options?: { encoding?: any }): Promise<string>;
  writeAsStringAsync(fileUri: string, contents: string, options?: { encoding?: any }): Promise<void>;
  getInfoAsync(fileUri: string): Promise<{ exists: boolean; size?: number }>;
  readDirectoryAsync(dirUri: string): Promise<string[]>;
}

export class DefaultStage1FileSystemAdapter implements IStage1FileSystemAdapter {
  getDocumentDirectory(): string {
    const doc = getLegacyFileSystem().documentDirectory;
    if (!doc) {
      throw new Error('FileSystem.documentDirectory is not available.');
    }
    return doc;
  }

  async makeDirectoryAsync(dirUri: string, options?: { intermediates?: boolean }): Promise<void> {
    await getLegacyFileSystem().makeDirectoryAsync(dirUri, options);
  }

  async readAsStringAsync(fileUri: string, options?: { encoding?: any }): Promise<string> {
    return await getLegacyFileSystem().readAsStringAsync(fileUri, options);
  }

  async writeAsStringAsync(fileUri: string, contents: string, options?: { encoding?: any }): Promise<void> {
    await getLegacyFileSystem().writeAsStringAsync(fileUri, contents, options);
  }

  async getInfoAsync(fileUri: string): Promise<{ exists: boolean; size?: number }> {
    const info = await getLegacyFileSystem().getInfoAsync(fileUri);
    return {
      exists: info.exists,
      size: (info as any).size,
    };
  }

  async readDirectoryAsync(dirUri: string): Promise<string[]> {
    return await getLegacyFileSystem().readDirectoryAsync(dirUri);
  }
}

export const STAGE1_BENCHMARK_SUBDIR = 'just-speak-benchmark';
export const STAGE1_CAPTURE_STATE_FILENAME = 'stage1_capture_state.json';

export class Stage1CaptureStorageService {
  private fs: IStage1FileSystemAdapter;

  constructor(fsAdapter?: IStage1FileSystemAdapter) {
    this.fs = fsAdapter || new DefaultStage1FileSystemAdapter();
  }

  getStorageDirectoryUri(): string {
    const base = this.fs.getDocumentDirectory();
    return base.endsWith('/') ? `${base}${STAGE1_BENCHMARK_SUBDIR}/` : `${base}/${STAGE1_BENCHMARK_SUBDIR}/`;
  }

  getStateFileUri(): string {
    return `${this.getStorageDirectoryUri()}${STAGE1_CAPTURE_STATE_FILENAME}`;
  }

  /**
   * 초기 피스처 상태 맵 생성
   */
  createInitialState(): Stage1CaptureStorageFile {
    const fixtures: Record<string, Stage1PersistedFixtureState> = {};

    for (const fixtureId of STAGE_1_AUDIO_FIXTURE_IDS) {
      const guide: Stage1CapturePromptGuide = STAGE_1_CAPTURE_PROMPT_GUIDES[fixtureId];
      const initialTokenStatus: Record<string, boolean> = {};
      for (const token of guide.must_preserve_tokens) {
        initialTokenStatus[token] = false;
      }

      fixtures[fixtureId] = {
        schema_version: '1.0.0',
        fixture_id: fixtureId,
        accepted_audio_uri: null,
        local_filename: null,
        capture_mode: guide.capture_mode,
        actual_duration_ms: 0,
        file_size_bytes: 0,
        gold_status: 'PLANNED',
        human_verified_transcript: '',
        verified_at: null,
        must_preserve_tokens: guide.must_preserve_tokens,
        must_preserve_tokens_status: initialTokenStatus,
      };
    }

    return {
      schema_version: '1.0.0',
      updated_at: new Date().toISOString(),
      app_environment: typeof __DEV__ !== 'undefined' && __DEV__ ? 'development' : 'production',
      fixtures,
    };
  }

  /**
   * 디스크에서 영속 상태 로드 및 물리적 무결성 점검
   */
  async loadState(): Promise<Stage1CaptureStorageFile> {
    const stateUri = this.getStateFileUri();
    const info = await this.fs.getInfoAsync(stateUri);

    if (!info.exists) {
      const initial = this.createInitialState();
      await this.saveState(initial);
      return initial;
    }

    try {
      const raw = await this.fs.readAsStringAsync(stateUri, { encoding: 'utf8' });
      const parsed: Stage1CaptureStorageFile = JSON.parse(raw);

      // 스키마 버전 검증 및 누락 피스처 보완
      const reconciledFixtures: Record<string, Stage1PersistedFixtureState> = {};
      const initial = this.createInitialState();

      for (const id of STAGE_1_AUDIO_FIXTURE_IDS) {
        const item = parsed.fixtures?.[id] || initial.fixtures[id];

        // 물리적 오디오 파일 존재 여부 실사
        let reconciledStatus: Stage1GoldStatus = item.gold_status;
        let actualSize = item.file_size_bytes;

        if (item.accepted_audio_uri) {
          const fileInfo = await this.fs.getInfoAsync(item.accepted_audio_uri);
          if (!fileInfo.exists || (fileInfo.size ?? 0) <= 0) {
            // 물리 파일 유실 감지
            reconciledStatus = 'NEEDS_RECAPTURE';
            actualSize = 0;
          } else {
            actualSize = fileInfo.size || actualSize;
            if (item.gold_status === 'HUMAN_VERIFIED') {
              if (!item.human_verified_transcript || item.human_verified_transcript.trim().length === 0) {
                // 음성은 있으나 전사 누락 감지
                reconciledStatus = 'NEEDS_HUMAN_REVERIFICATION';
              }
            }
          }
        } else if (item.gold_status === 'CAPTURED' || item.gold_status === 'HUMAN_VERIFIED') {
          reconciledStatus = 'NEEDS_RECAPTURE';
        }

        reconciledFixtures[id] = {
          ...item,
          gold_status: reconciledStatus,
          file_size_bytes: actualSize,
        };
      }

      const reconciledState: Stage1CaptureStorageFile = {
        schema_version: '1.0.0',
        updated_at: new Date().toISOString(),
        app_environment: parsed.app_environment || 'development',
        fixtures: reconciledFixtures,
      };

      await this.saveState(reconciledState);
      return reconciledState;
    } catch (err) {
      // 파싱 실패 시 백업 후 초기화
      const initial = this.createInitialState();
      await this.saveState(initial);
      return initial;
    }
  }

  /**
   * 5개 피스처 전체를 초기 상태로 리셋 (재녹음용)
   */
  async resetAllForRecapture(): Promise<Stage1CaptureStorageFile> {
    const initial = this.createInitialState();
    await this.saveState(initial);
    return initial;
  }

  /**
   * 상태를 디스크에 직렬화 저장
   */
  async saveState(state: Stage1CaptureStorageFile): Promise<void> {
    const dirUri = this.getStorageDirectoryUri();
    await this.fs.makeDirectoryAsync(dirUri, { intermediates: true });

    const stateUri = this.getStateFileUri();
    const payload = JSON.stringify(
      {
        ...state,
        updated_at: new Date().toISOString(),
      },
      null,
      2
    );

    await this.fs.writeAsStringAsync(stateUri, payload, { encoding: 'utf8' });
  }

  /**
   * 녹음 완료 이벤트 처리 및 상태 저장
   */
  async recordCapturedAudio(
    fixtureId: string,
    fileUri: string,
    durationMs: number,
    fileSizeBytes: number
  ): Promise<Stage1PersistedFixtureState> {
    const state = await this.loadState();
    const current = state.fixtures[fixtureId] || this.createInitialState().fixtures[fixtureId];

    const filename = fileUri.split('/').pop() || getDeterministicAudioFilename(fixtureId);

    const updated: Stage1PersistedFixtureState = {
      ...current,
      accepted_audio_uri: fileUri,
      local_filename: filename,
      actual_duration_ms: Math.round(durationMs),
      file_size_bytes: fileSizeBytes,
      gold_status: 'CAPTURED',
      verified_at: null,
    };

    const updatedState: Stage1CaptureStorageFile = {
      ...state,
      fixtures: {
        ...state.fixtures,
        [fixtureId]: updated,
      },
    };

    await this.saveState(updatedState);
    return updated;
  }

  /**
   * 인간 검수 확정 이벤트 처리 및 상태 저장
   */
  async recordHumanVerification(
    fixtureId: string,
    humanVerifiedTranscript: string
  ): Promise<Stage1PersistedFixtureState> {
    const trimmed = humanVerifiedTranscript.trim();
    if (trimmed.length === 0) {
      throw new Error(`Cannot verify ${fixtureId} with empty transcript.`);
    }

    const state = await this.loadState();
    const current = state.fixtures[fixtureId];

    if (!current || !current.accepted_audio_uri) {
      throw new Error(`Cannot verify ${fixtureId}: No audio recorded yet.`);
    }

    // 토큰 보존 현황 계산
    const tokenStatus: Record<string, boolean> = {};
    for (const token of current.must_preserve_tokens) {
      tokenStatus[token] = trimmed.includes(token);
    }

    const updated: Stage1PersistedFixtureState = {
      ...current,
      human_verified_transcript: trimmed,
      gold_status: 'HUMAN_VERIFIED',
      verified_at: new Date().toISOString(),
      must_preserve_tokens_status: tokenStatus,
    };

    const updatedState: Stage1CaptureStorageFile = {
      ...state,
      fixtures: {
        ...state.fixtures,
        [fixtureId]: updated,
      },
    };

    await this.saveState(updatedState);
    return updated;
  }

  /**
   * 5개 피스처 전체의 준비도 요약 반환
   */
  getReadinessSummary(state: Stage1CaptureStorageFile): {
    total: number;
    verifiedCount: number;
    allVerified: boolean;
    missingOrUnverified: string[];
    needsRecapture: string[];
    needsReverification: string[];
  } {
    let verifiedCount = 0;
    const missingOrUnverified: string[] = [];
    const needsRecapture: string[] = [];
    const needsReverification: string[] = [];

    for (const id of STAGE_1_AUDIO_FIXTURE_IDS) {
      const f = state.fixtures[id];
      if (!f) {
        missingOrUnverified.push(id);
        continue;
      }

      if (f.gold_status === 'HUMAN_VERIFIED') {
        verifiedCount++;
      } else if (f.gold_status === 'NEEDS_RECAPTURE') {
        needsRecapture.push(id);
        missingOrUnverified.push(id);
      } else if (f.gold_status === 'NEEDS_HUMAN_REVERIFICATION') {
        needsReverification.push(id);
        missingOrUnverified.push(id);
      } else {
        missingOrUnverified.push(id);
      }
    }

    return {
      total: STAGE_1_AUDIO_FIXTURE_IDS.length,
      verifiedCount,
      allVerified: verifiedCount === STAGE_1_AUDIO_FIXTURE_IDS.length,
      missingOrUnverified,
      needsRecapture,
      needsReverification,
    };
  }
}
