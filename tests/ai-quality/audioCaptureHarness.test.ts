/**
 * audioCaptureHarness.test.ts
 * P1B Stage 1 오디오 캡처 및 인간 검수(HUMAN_VERIFIED) 하네스 검증 테스트 (v1.0)
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  BENCHMARK_AUDIO_LOCAL_ROOT,
  getDeterministicAudioFilename,
  getStage1CapturePromptGuide,
  isSafePathPolicyCompliant,
  isStage1AudioReady,
  STAGE_1_CAPTURE_PROMPT_GUIDES,
  transitionFixtureToCaptured,
  transitionFixtureToHumanVerified,
  validateStage1AudioCaptureState,
} from '../../src/ai/benchmark/audioCaptureHarness.v1';
import {
  AUDIO_GOLD_CORPUS_V1,
  AudioManifestItem,
  getStage1AudioFixtures,
  STAGE_1_AUDIO_FIXTURE_IDS,
} from './audio/audioManifest.v1';

describe('JM-P1B Audio Capture Harness & Human Gold Verification Suite', () => {
  // =========================================================================
  // 1. Stage 1 Capture Targets & Deterministic IDs
  // =========================================================================
  describe('Stage 1 Capture Targets & Deterministic IDs', () => {
    test('Contains exactly 5 Stage 1 capture targets', () => {
      expect(STAGE_1_AUDIO_FIXTURE_IDS.length).toBe(5);
      const stage1Fixtures = getStage1AudioFixtures();
      expect(stage1Fixtures.length).toBe(5);
    });

    test('Fixture IDs strictly match the locked Stage 1 set', () => {
      expect(STAGE_1_AUDIO_FIXTURE_IDS).toEqual([
        'AUD-KO-01',
        'AUD-EN-01',
        'AUD-MIX-01',
        'AUD-MIX-02',
        'AUD-HARD-01',
      ]);
    });

    test('Every Stage 1 fixture has a prompt guide registered', () => {
      for (const id of STAGE_1_AUDIO_FIXTURE_IDS) {
        const guide = getStage1CapturePromptGuide(id);
        expect(guide).toBeDefined();
        expect(guide.fixture_id).toBe(id);
        expect(guide.prompt_title.trim().length).toBeGreaterThan(0);
        expect(guide.scenario_prompt.trim().length).toBeGreaterThan(0);
        expect(guide.required_semantic_elements.length).toBeGreaterThan(0);
        expect(guide.must_preserve_tokens.length).toBeGreaterThan(0);
      }
    });
  });

  // =========================================================================
  // 2. Spontaneous/Prompted vs Scripted Exposure Rules
  // =========================================================================
  describe('Spontaneous/Prompted vs Scripted Exposure Rules', () => {
    test('Spontaneous and Prompted fixtures do not expose scripted text or full expected transcript', () => {
      const nonScriptedIds = ['AUD-KO-01', 'AUD-EN-01', 'AUD-MIX-01', 'AUD-MIX-02'];

      for (const id of nonScriptedIds) {
        const guide = STAGE_1_CAPTURE_PROMPT_GUIDES[id];
        const manifestItem = AUDIO_GOLD_CORPUS_V1.find(item => item.audio_fixture_id === id)!;

        expect(guide.is_scripted).toBe(false);
        expect(guide.script_text).toBeNull();
        // 시나리오 프롬프트가 정답 전문과 동일하게 복사되지 않고 상황 안내 형식이어야 함
        expect(guide.scenario_prompt).not.toBe(manifestItem.expected_gold_transcript);
      }
    });

    test('AUD-HARD-01 is explicitly scripted and provides the required script text', () => {
      const hardGuide = STAGE_1_CAPTURE_PROMPT_GUIDES['AUD-HARD-01'];
      expect(hardGuide.is_scripted).toBe(true);
      expect(hardGuide.script_text).toBe(
        'I went to Italy... 아니, 가려고 했는데 코로나 때문에 못 갔어요. 그래서 대신 제주도로 갔습니다.'
      );
      expect(hardGuide.must_preserve_tokens).toContain('못 갔어요');
      expect(hardGuide.must_preserve_tokens).toContain('제주도');
    });
  });

  // =========================================================================
  // 3. Audio File Storage, Filename Policy, & Git Isolation
  // =========================================================================
  describe('Storage, Filename Policy, & Git Isolation', () => {
    test('Deterministic audio filenames follow predictable format', () => {
      expect(getDeterministicAudioFilename('AUD-KO-01')).toBe('AUD-KO-01.m4a');
      expect(getDeterministicAudioFilename('AUD-EN-01', 'm4a', 1710000000000)).toBe('AUD-EN-01__1710000000000.m4a');
    });

    test('isSafePathPolicyCompliant rejects absolute personal paths', () => {
      expect(isSafePathPolicyCompliant('C:\\Users\\Guiny\\audio.m4a')).toBe(false);
      expect(isSafePathPolicyCompliant('/Users/john/audio.m4a')).toBe(false);
      expect(isSafePathPolicyCompliant('AUD-KO-01.m4a')).toBe(true);
      expect(isSafePathPolicyCompliant('.local-ai-benchmark-audio/AUD-KO-01.m4a')).toBe(true);
      expect(isSafePathPolicyCompliant('file:///data/user/0/host.exp.exponent/files/just_speak_recordings/aud_123.m4a')).toBe(true);
    });

    test('.gitignore excludes local benchmark audio directory (.local-ai-benchmark-audio/)', () => {
      const gitignorePath = path.resolve(__dirname, '../../.gitignore');
      const gitignoreContent = fs.readFileSync(gitignorePath, 'utf8');

      expect(gitignoreContent).toContain(BENCHMARK_AUDIO_LOCAL_ROOT);
      expect(gitignoreContent).toContain('just_speak_recordings/');
    });
  });

  // =========================================================================
  // 4. State Transitions (PLANNED -> CAPTURED -> HUMAN_VERIFIED)
  // =========================================================================
  describe('State Transitions & Integrity', () => {
    const plannedItem = AUDIO_GOLD_CORPUS_V1.find(item => item.audio_fixture_id === 'AUD-KO-01')!;

    test('transitionFixtureToCaptured succeeds with valid audio URI and sets CAPTURED', () => {
      const captured = transitionFixtureToCaptured(plannedItem, 'AUD-KO-01.m4a', 14.2);
      expect(captured.gold_status).toBe('CAPTURED');
      expect(captured.local_filename).toBe('AUD-KO-01.m4a');
      expect(captured.duration_target_sec).toBe(14);
    });

    test('transitionFixtureToCaptured throws on empty audio reference', () => {
      expect(() => {
        transitionFixtureToCaptured(plannedItem, '');
      }).toThrow('Cannot transition AUD-KO-01 to CAPTURED without audio reference.');
    });

    test('transitionFixtureToHumanVerified succeeds from CAPTURED with non-empty transcript', () => {
      const captured = transitionFixtureToCaptured(plannedItem, 'AUD-KO-01.m4a', 14);
      const verifiedTranscript = '작년에 여름 휴가로 제주도에 3박 4일 다녀왔는데, 렌터카를 빌려서 서귀포 쪽 바다를 계속 드라이브했어요.';
      const verified = transitionFixtureToHumanVerified(captured, verifiedTranscript);

      expect(verified.gold_status).toBe('HUMAN_VERIFIED');
      expect(verified.expected_gold_transcript).toBe(verifiedTranscript);
    });

    test('transitionFixtureToHumanVerified throws if fixture is still PLANNED', () => {
      expect(() => {
        transitionFixtureToHumanVerified(plannedItem, 'Some text');
      }).toThrow(/Must be 'CAPTURED' first/);
    });

    test('transitionFixtureToHumanVerified throws on empty human transcript', () => {
      const captured = transitionFixtureToCaptured(plannedItem, 'AUD-KO-01.m4a', 14);
      expect(() => {
        transitionFixtureToHumanVerified(captured, '   ');
      }).toThrow(/with empty gold transcript/);
    });
  });

  // =========================================================================
  // 5. Stage 1 Audio Readiness Gate (isStage1AudioReady)
  // =========================================================================
  describe('Stage 1 Audio Readiness Gate (isStage1AudioReady)', () => {
    test('isStage1AudioReady returns false for unrecorded/PLANNED fixtures', () => {
      const fixtures = getStage1AudioFixtures();
      expect(isStage1AudioReady(fixtures)).toBe(false);

      const validation = validateStage1AudioCaptureState(fixtures);
      expect(validation.isValid).toBe(true);
      expect(validation.allVerified).toBe(false);
      expect(validation.verifiedCount).toBe(0);
      expect(validation.totalCount).toBe(5);
    });

    test('isStage1AudioReady returns false if only some fixtures are verified (e.g. 4/5)', () => {
      const fixtures = getStage1AudioFixtures().map((item, idx) => {
        if (idx < 4) {
          const cap = transitionFixtureToCaptured(item, `${item.audio_fixture_id}.m4a`, item.duration_target_sec);
          return transitionFixtureToHumanVerified(cap, item.expected_gold_transcript);
        }
        return item; // 5th item remains PLANNED
      });

      expect(isStage1AudioReady(fixtures)).toBe(false);
      const validation = validateStage1AudioCaptureState(fixtures);
      expect(validation.allVerified).toBe(false);
      expect(validation.verifiedCount).toBe(4);
    });

    test('isStage1AudioReady returns true only after all 5 fixtures are HUMAN_VERIFIED with distinct local files', () => {
      const fixtures = getStage1AudioFixtures().map(item => {
        const cap = transitionFixtureToCaptured(item, `${item.audio_fixture_id}.m4a`, item.duration_target_sec);
        return transitionFixtureToHumanVerified(cap, item.expected_gold_transcript);
      });

      expect(isStage1AudioReady(fixtures)).toBe(true);
      const validation = validateStage1AudioCaptureState(fixtures);
      expect(validation.isValid).toBe(true);
      expect(validation.allVerified).toBe(true);
      expect(validation.verifiedCount).toBe(5);
      expect(validation.errors.length).toBe(0);
    });

    test('validateStage1AudioCaptureState detects duplicate filenames', () => {
      const fixtures = getStage1AudioFixtures().map(item => {
        // 모든 피스처에 동일한 파일명 부여
        const cap = transitionFixtureToCaptured(item, 'duplicate_audio.m4a', item.duration_target_sec);
        return transitionFixtureToHumanVerified(cap, item.expected_gold_transcript);
      });

      const validation = validateStage1AudioCaptureState(fixtures);
      expect(validation.allVerified).toBe(false);
      expect(validation.errors.some(err => err.includes('duplicate local_filename'))).toBe(true);
    });
  });
});
