/**
 * DevAudioCaptureScreen.tsx
 * 개발자 전용 P1B Stage 1 오디오 캡처, 영속화 및 인간 검수(HUMAN_VERIFIED), SAF 번들 내보내기 화면
 * 
 * 중요:
 * - 본 화면은 __DEV__ 환경 전용이며 프로덕션 빌드에는 노출되지 않습니다.
 * - 자연발화(SPONTANEOUS/PROMPTED) 피스처에서는 사전 정답 문장을 숨기고 상황 프롬프트만 제공합니다.
 * - 스크립트 하드케이스(AUD-HARD-01)만 지정 스크립트를 제공합니다.
 * - 녹음 완료(CAPTURED) 후 사람이 직접 청취하여 실제 발화를 전사하고 HUMAN_VERIFIED로 확정합니다.
 * - 모든 상태는 앱 로컬 디렉터리(stage1_capture_state.json)에 영속 저장되어 재시작 후에도 보존됩니다.
 * - 5개 피스처가 모두 검수 완료되면 Storage Access Framework(SAF)를 통해 기기 외부 폴더로 번들을 내보냅니다.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
  SafeAreaView,
} from 'react-native';
import { AudioService } from '../../services/audioService';
import {
  STAGE_1_CAPTURE_PROMPT_GUIDES,
  Stage1CapturePromptGuide,
  getDeterministicAudioFilename,
  transitionFixtureToCaptured,
  transitionFixtureToHumanVerified,
  validateStage1AudioCaptureState,
} from '../../ai/benchmark/audioCaptureHarness.v1';
import {
  AUDIO_GOLD_CORPUS_V1,
  AudioManifestItem,
  STAGE_1_AUDIO_FIXTURE_IDS,
} from '../../../tests/ai-quality/audio/audioManifest.v1';
import {
  Stage1CaptureStorageService,
  Stage1CaptureStorageFile,
  Stage1PersistedFixtureState,
  Stage1GoldStatus,
} from '../../ai/benchmark/stage1CaptureStorage';
import { Stage1BundleExporterService } from '../../ai/benchmark/stage1BundleExporter';

interface Props {
  onExit: () => void;
}

const storageService = new Stage1CaptureStorageService();
const exporterService = new Stage1BundleExporterService();

export function DevAudioCaptureScreen({ onExit }: Props) {
  // 로컬 매니페스트 상태 관리
  const [manifestItems, setManifestItems] = useState<AudioManifestItem[]>(() => {
    return AUDIO_GOLD_CORPUS_V1.filter(item =>
      (STAGE_1_AUDIO_FIXTURE_IDS as readonly string[]).includes(item.audio_fixture_id)
    );
  });

  const [selectedFixtureId, setSelectedFixtureId] = useState<string>(STAGE_1_AUDIO_FIXTURE_IDS[0]);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [lastRecordedUri, setLastRecordedUri] = useState<string | null>(null);
  const [recordedDurationMs, setRecordedDurationMs] = useState<number>(0);

  // Human Verification Form State
  const [transcriptInput, setTranscriptInput] = useState<string>('');

  // Diagnostic recording state
  const [isDiagRecording, setIsDiagRecording] = useState(false);
  const [diagSeconds, setDiagSeconds] = useState(0);
  const [diagUri, setDiagUri] = useState<string | null>(null);
  const [diagDurationMs, setDiagDurationMs] = useState<number>(0);
  const [isDiagPlaying, setIsDiagPlaying] = useState(false);
  const diagTimerRef = useRef<NodeJS.Timeout | null>(null);

  // 영속 스토리지 상태 관리
  const [storageState, setStorageState] = useState<Stage1CaptureStorageFile | null>(null);
  const [isStorageLoaded, setIsStorageLoaded] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const currentItem = manifestItems.find(item => item.audio_fixture_id === selectedFixtureId) || manifestItems[0];
  const guide: Stage1CapturePromptGuide = STAGE_1_CAPTURE_PROMPT_GUIDES[selectedFixtureId];
  const currentPersisted: Stage1PersistedFixtureState | undefined = storageState?.fixtures[selectedFixtureId];

  // 컴포넌트 마운트 시 영속 상태 로드 및 동기화
  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const loaded = await storageService.loadState();
        if (!isMounted) return;
        setStorageState(loaded);
        setIsStorageLoaded(true);

        // manifestItems와 영속 스토리지 동기화
        setManifestItems(prev => {
          return prev.map(item => {
            const p = loaded.fixtures[item.audio_fixture_id];
            if (!p) return item;
            return {
              ...item,
              local_filename: p.local_filename || p.accepted_audio_uri || item.local_filename,
              gold_status:
                p.gold_status === 'NEEDS_HUMAN_REVERIFICATION' || p.gold_status === 'NEEDS_RECAPTURE'
                  ? 'CAPTURED'
                  : (p.gold_status as any),
              expected_gold_transcript: p.human_verified_transcript || item.expected_gold_transcript,
            };
          });
        });
      } catch (err) {
        console.error('Failed to load persisted stage1 storage:', err);
      }
    })();

    return () => {
      isMounted = false;
      AudioService.stopPlayback();
      if (diagTimerRef.current) {
        clearInterval(diagTimerRef.current);
      }
    };
  }, []);

  // 피스처 전환 시 상태 동기화
  useEffect(() => {
    AudioService.stopPlayback();
    setIsPlaying(false);

    const persisted = storageState?.fixtures[selectedFixtureId];
    const initialTranscript =
      persisted?.human_verified_transcript ||
      (currentItem.gold_status === 'HUMAN_VERIFIED' ? currentItem.expected_gold_transcript : '');

    setTranscriptInput(initialTranscript);
    setLastRecordedUri(persisted?.accepted_audio_uri || null);
    setRecordedDurationMs(persisted?.actual_duration_ms || 0);
  }, [selectedFixtureId, storageState]);

  // 녹음 타이머 관리
  useEffect(() => {
    if (isRecording) {
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [isRecording]);

  const handleStartRecording = async () => {
    try {
      AudioService.stopPlayback();
      setIsPlaying(false);
      await AudioService.startRecording();
      setIsRecording(true);
    } catch (err: any) {
      Alert.alert('녹음 시작 실패', err.message || '마이크 권한 및 녹음기 상태를 확인하세요.');
    }
  };

  const handleStopRecording = async () => {
    try {
      setIsRecording(false);
      const result = await AudioService.stopBenchmarkRecordingAndVerify(selectedFixtureId);
      setLastRecordedUri(result.file_uri);
      setRecordedDurationMs(result.duration_ms);

      // 1. 디스크에 영속 저장
      const updatedPersisted = await storageService.recordCapturedAudio(
        selectedFixtureId,
        result.file_uri,
        result.duration_ms,
        result.file_size_bytes
      );

      // 2. 메모리 상태 동기화
      const updated = transitionFixtureToCaptured(
        currentItem,
        result.file_uri,
        result.duration_ms / 1000
      );

      setManifestItems(prev =>
        prev.map(item => (item.audio_fixture_id === selectedFixtureId ? updated : item))
      );

      setStorageState(prev => {
        if (!prev) return null;
        return {
          ...prev,
          fixtures: {
            ...prev.fixtures,
            [selectedFixtureId]: updatedPersisted,
          },
        };
      });

      Alert.alert(
        '녹음 완료 및 영속 저장됨 (CAPTURED)',
        `파일이 앱 로컬 영속 스토리지에 저장되었습니다.\n길이: ${(result.duration_ms / 1000).toFixed(1)}초\n크기: ${(result.file_size_bytes / 1024).toFixed(1)} KB\n\n하단의 인간 검수 영역에서 발화를 직접 청취하고 전사해주세요.`
      );
    } catch (err: any) {
      Alert.alert('녹음 중지 실패', err.message || '녹음 파일 검증에 실패했습니다.');
    }
  };

  const handleTogglePlayback = async () => {
    try {
      if (isPlaying) {
        AudioService.stopPlayback();
        setIsPlaying(false);
      } else {
        const persisted = storageState?.fixtures[selectedFixtureId];
        const uriToPlay = lastRecordedUri || persisted?.accepted_audio_uri || currentItem.local_filename;
        if (!uriToPlay) {
          Alert.alert('재생 불가', '재생할 녹음 파일이 없습니다.');
          return;
        }
        setIsPlaying(true);
        const player = await AudioService.playAudio(uriToPlay);
      }
    } catch (err: any) {
      setIsPlaying(false);
      Alert.alert('재생 오류', err.message || '오디오 파일을 재생할 수 없습니다.');
    }
  };

  const handleConfirmHumanVerification = async () => {
    try {
      if (transcriptInput.trim().length === 0) {
        Alert.alert('전사 텍스트 누락', '실제 발화 내용을 입력해야 HUMAN_VERIFIED로 확정할 수 있습니다.');
        return;
      }

      // 1. 디스크에 영속 저장
      const updatedPersisted = await storageService.recordHumanVerification(
        selectedFixtureId,
        transcriptInput
      );

      // 2. 메모리 상태 동기화
      const updated = transitionFixtureToHumanVerified(currentItem, transcriptInput);

      setManifestItems(prev =>
        prev.map(item => (item.audio_fixture_id === selectedFixtureId ? updated : item))
      );

      setStorageState(prev => {
        if (!prev) return null;
        return {
          ...prev,
          fixtures: {
            ...prev.fixtures,
            [selectedFixtureId]: updatedPersisted,
          },
        };
      });

      Alert.alert(
        '검수 완료 및 영속 저장됨 (HUMAN_VERIFIED)',
        `${selectedFixtureId} 피스처가 인간 검수 완료(HUMAN_VERIFIED) 상태로 로컬 파일에 영속화되었습니다.`
      );
    } catch (err: any) {
      Alert.alert('검수 확정 실패', err.message);
    }
  };

  const handleStartDiagRecording = async () => {
    try {
      AudioService.stopPlayback();
      setIsPlaying(false);
      setIsDiagPlaying(false);
      await AudioService.startRecording();
      setIsDiagRecording(true);
      setDiagSeconds(0);
      diagTimerRef.current = setInterval(() => {
        setDiagSeconds(prev => prev + 1);
      }, 1000);
    } catch (err: any) {
      Alert.alert('진단 녹음 시작 실패', err.message || '마이크 권한 및 녹음기 상태를 확인하세요.');
    }
  };

  const handleStopDiagRecording = async () => {
    try {
      if (diagTimerRef.current) {
        clearInterval(diagTimerRef.current);
        diagTimerRef.current = null;
      }
      setIsDiagRecording(false);
      const result = await AudioService.stopBenchmarkRecordingAndVerify('diagnostic-aac-high-quality');
      setDiagUri(result.file_uri);
      setDiagDurationMs(result.duration_ms);

      Alert.alert(
        '진단 녹음 완료',
        `3~5초 진단 녹음이 완료되었습니다.\n길이: ${(result.duration_ms / 1000).toFixed(1)}초\n크기: ${(result.file_size_bytes / 1024).toFixed(1)} KB\n\nPC 터미널에서 다음 명령을 실행하여 ffprobe 물리 검증을 수행하세요:\nnpx ts-node scripts/verifyAudioDiagnostic.ts --pull-adb`
      );
    } catch (err: any) {
      if (diagTimerRef.current) {
        clearInterval(diagTimerRef.current);
        diagTimerRef.current = null;
      }
      setIsDiagRecording(false);
      Alert.alert('진단 녹음 중지 실패', err.message || '진단 녹음 검증 실패');
    }
  };

  const handleToggleDiagPlayback = async () => {
    try {
      if (isDiagPlaying) {
        AudioService.stopPlayback();
        setIsDiagPlaying(false);
      } else {
        if (!diagUri) {
          Alert.alert('재생 불가', '재생할 진단 녹음 파일이 없습니다.');
          return;
        }
        setIsDiagPlaying(true);
        await AudioService.playAudio(diagUri);
      }
    } catch (err: any) {
      setIsDiagPlaying(false);
      Alert.alert('재생 오류', err.message || '진단 녹음 파일을 재생할 수 없습니다.');
    }
  };

  const handleResetForRecapture = async () => {
    Alert.alert(
      '전체 재녹음 초기화',
      '기존 5개 녹음 데이터를 모두 초기화하고 고음질 AAC로 새로 녹음하시겠습니까?\n\n(이전 AMR-NB 8kHz 데이터는 PC에 이미 안전하게 백업되었습니다.)',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '초기화 실행',
          style: 'destructive',
          onPress: async () => {
            try {
              const freshState = await storageService.resetAllForRecapture();
              setStorageState(freshState);
              setManifestItems(
                AUDIO_GOLD_CORPUS_V1.filter(item =>
                  (STAGE_1_AUDIO_FIXTURE_IDS as readonly string[]).includes(item.audio_fixture_id)
                )
              );
              setTranscriptInput('');
              setLastRecordedUri(null);
              setRecordedDurationMs(0);
              Alert.alert(
                '초기화 완료',
                '모든 피스처가 재녹음 대기(PLANNED) 상태로 초기화되었습니다. 1번 피스처부터 순서대로 고음질 녹음을 진행하세요.'
              );
            } catch (err: any) {
              Alert.alert('초기화 실패', err.message);
            }
          },
        },
      ]
    );
  };

  const handleExportStage1Bundle = async () => {
    if (!storageState) {
      Alert.alert('오류', '스토리지 상태가 로드되지 않았습니다.');
      return;
    }

    const readiness = storageService.getReadinessSummary(storageState);
    if (!readiness.allVerified) {
      Alert.alert(
        '내보내기 불가 (EXPORT_NOT_READY)',
        `Stage 1 번들은 5개 피스처가 모두 HUMAN_VERIFIED 상태여야 합니다.\n\n현재 완료: ${readiness.verifiedCount}/5\n미완료: ${readiness.missingOrUnverified.join(', ')}`
      );
      return;
    }

    try {
      setIsExporting(true);
      const result = await exporterService.exportBundleToSaf(storageState);
      setIsExporting(false);

      Alert.alert(
        '🎉 Stage 1 번들 내보내기 완료 (SAF Export)',
        `선택하신 폴더로 6개 파일이 안전하게 복사되었습니다.\n\n내보낸 파일:\n${result.exportedFiles.join('\n')}\n\nPC에서 다음 명령으로 가져올 수 있습니다:\nnpx ts-node scripts/importStage1AudioBundle.ts --pull-adb`
      );
    } catch (err: any) {
      setIsExporting(false);
      Alert.alert('내보내기 실패', err.message || '번들 내보내기 도중 오류가 발생했습니다.');
    }
  };

  const readinessSummary = storageState
    ? storageService.getReadinessSummary(storageState)
    : { total: 5, verifiedCount: 0, allVerified: false };

  const activeGoldStatus = currentPersisted?.gold_status || currentItem.gold_status;
  const canPlay = Boolean(lastRecordedUri || currentPersisted?.accepted_audio_uri || currentItem.local_filename);
  const canVerify = Boolean(lastRecordedUri || currentPersisted?.accepted_audio_uri);

  return (
    <SafeAreaView style={styles.container}>
      {/* Dev Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>🛠️ DEV: P1B Audio Capture Harness</Text>
          <Text style={styles.headerSubtitle}>
            검수 현황: {readinessSummary.verifiedCount} / {readinessSummary.total} 완료
            {readinessSummary.allVerified ? ' ✅ READY' : ' ⏳ WAITING'}
          </Text>
        </View>
        <View style={styles.headerButtons}>
          <TouchableOpacity style={styles.resetButton} onPress={handleResetForRecapture}>
            <Text style={styles.resetButtonText}>🔄 재녹음 초기화</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.exitButton} onPress={onExit}>
            <Text style={styles.exitButtonText}>닫기</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Fixture Selector Tabs */}
      <View style={styles.tabContainer}>
        {manifestItems.map(item => {
          const isSelected = item.audio_fixture_id === selectedFixtureId;
          const persisted = storageState?.fixtures[item.audio_fixture_id];
          const goldStatus = persisted?.gold_status || item.gold_status;
          const isVerified = goldStatus === 'HUMAN_VERIFIED';
          const isNeedsReverification = goldStatus === 'NEEDS_HUMAN_REVERIFICATION';
          const isNeedsRecapture = goldStatus === 'NEEDS_RECAPTURE';
          const isCaptured = goldStatus === 'CAPTURED';

          let badgeText = '📋 계획';
          if (isVerified) badgeText = '✅ 검수';
          else if (isNeedsReverification) badgeText = '⚠️ 재검수';
          else if (isNeedsRecapture) badgeText = '🔴 재녹음';
          else if (isCaptured) badgeText = '🎙️ 캡처';

          return (
            <TouchableOpacity
              key={item.audio_fixture_id}
              style={[
                styles.tabItem,
                isSelected && styles.tabItemSelected,
                isVerified && styles.tabItemVerified,
                isNeedsReverification && styles.tabItemWarning,
                isNeedsRecapture && styles.tabItemDanger,
              ]}
              onPress={() => setSelectedFixtureId(item.audio_fixture_id)}
            >
              <Text style={[styles.tabText, isSelected && styles.tabTextSelected]}>
                {item.audio_fixture_id}
              </Text>
              <Text style={styles.tabBadge}>{badgeText}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView style={styles.contentScroll} contentContainerStyle={styles.scrollContent}>
        {/* Step 0: Diagnostic Card */}
        <View style={[styles.card, styles.diagCard]}>
          <View style={styles.cardHeader}>
            <Text style={styles.diagTitle}>0. AAC 인코더 물리 검증 (Diagnostic)</Text>
            <View
              style={[
                styles.statusTag,
                diagUri ? styles.statusTagVerified : styles.statusTagPlanned,
              ]}
            >
              <Text style={styles.statusTagText}>
                {diagUri ? 'DIAG_RECORDED' : 'PENDING'}
              </Text>
            </View>
          </View>

          <Text style={styles.metaText}>
            새로 적용된 AAC/44.1kHz 인코더가 실제 기기에서 작동하는지 3~5초간 녹음하여 검증합니다.
          </Text>

          <View style={styles.recordingCenter}>
            {isDiagRecording ? (
              <View style={styles.recordingActiveContainer}>
                <ActivityIndicator size="small" color="#DC2626" />
                <Text style={styles.recordingTimerText}>진단 녹음 중... {diagSeconds}s (3~5초 권장)</Text>
              </View>
            ) : (
              <Text style={styles.idleStatusText}>
                {diagUri
                  ? `진단 녹음 완료 (${(diagDurationMs / 1000).toFixed(1)}s)`
                  : '진단 녹음 대기'}
              </Text>
            )}

            <View style={styles.buttonRow}>
              {!isDiagRecording ? (
                <TouchableOpacity
                  style={[styles.actionButton, styles.recordButton]}
                  onPress={handleStartDiagRecording}
                >
                  <Text style={styles.buttonText}>🎙️ 진단 녹음 시작</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.actionButton, styles.stopButton]}
                  onPress={handleStopDiagRecording}
                >
                  <Text style={styles.buttonText}>⏹️ 진단 녹음 중지</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[
                  styles.actionButton,
                  styles.playButton,
                  !diagUri && styles.buttonDisabled,
                ]}
                onPress={handleToggleDiagPlayback}
                disabled={!diagUri}
              >
                <Text style={styles.buttonText}>
                  {isDiagPlaying ? '⏸️ 재생 중지' : '▶️ 진단 청취'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.diagNoticeBox}>
            <Text style={styles.diagNoticeText}>
              💡 녹음 후 PC 터미널에서 다음 명령으로 하드웨어 코덱 검증을 수행하세요:
            </Text>
            <Text style={styles.diagCmdText}>
              npx ts-node scripts/verifyAudioDiagnostic.ts --pull-adb
            </Text>
          </View>
        </View>
        {/* Guide Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.fixtureTitle}>{guide.prompt_title}</Text>
            <View
              style={[
                styles.statusTag,
                activeGoldStatus === 'HUMAN_VERIFIED'
                  ? styles.statusTagVerified
                  : activeGoldStatus === 'NEEDS_HUMAN_REVERIFICATION'
                  ? styles.statusTagWarning
                  : activeGoldStatus === 'NEEDS_RECAPTURE'
                  ? styles.statusTagDanger
                  : styles.statusTagPlanned,
              ]}
            >
              <Text style={styles.statusTagText}>{activeGoldStatus}</Text>
            </View>
          </View>

          <Text style={styles.metaText}>
            언어: {guide.language_profile} | 모드: {guide.capture_mode} | 목표 길이: ~{guide.target_duration_sec}초
          </Text>

          {/* Privacy Note */}
          <View style={styles.privacyBox}>
            <Text style={styles.privacyText}>🔒 {guide.privacy_notes}</Text>
          </View>

          {/* Prompt Section: Spontaneous vs Scripted */}
          <View style={styles.promptBox}>
            <Text style={styles.promptLabel}>
              {guide.is_scripted
                ? '📜 지정 스크립트 (그대로 읽으세요)'
                : '💡 발화 시나리오 (상황을 보고 자연스럽게 말하세요)'}
            </Text>
            <Text style={styles.promptContent}>
              {guide.is_scripted ? guide.script_text : guide.scenario_prompt}
            </Text>
          </View>

          {/* Required Elements */}
          <View style={styles.elementsBox}>
            <Text style={styles.elementsLabel}>포함 권장 키워드/요소:</Text>
            <Text style={styles.elementsContent}>
              {guide.required_semantic_elements.join(' • ')}
            </Text>
          </View>
        </View>

        {/* Recording Controls Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>1. 음성 녹음 (Audio Recording)</Text>

          <View style={styles.recordingCenter}>
            {isRecording ? (
              <View style={styles.recordingActiveContainer}>
                <ActivityIndicator size="small" color="#DC2626" />
                <Text style={styles.recordingTimerText}>녹음 중... {recordingSeconds}s</Text>
              </View>
            ) : (
              <Text style={styles.idleStatusText}>
                {canPlay
                  ? `녹음됨 (${((recordedDurationMs || currentPersisted?.actual_duration_ms || 0) / 1000).toFixed(1)}s)`
                  : '녹음 대기'}
              </Text>
            )}

            <View style={styles.buttonRow}>
              {!isRecording ? (
                <TouchableOpacity
                  style={[styles.actionButton, styles.recordButton]}
                  onPress={handleStartRecording}
                >
                  <Text style={styles.buttonText}>🎙️ 녹음 시작</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.actionButton, styles.stopButton]}
                  onPress={handleStopRecording}
                >
                  <Text style={styles.buttonText}>⏹️ 녹음 중지 및 저장</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[
                  styles.actionButton,
                  styles.playButton,
                  !canPlay && styles.buttonDisabled,
                ]}
                onPress={handleTogglePlayback}
                disabled={!canPlay}
              >
                <Text style={styles.buttonText}>
                  {isPlaying ? '⏸️ 재생 중지' : '▶️ 발화 청취'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Human Verification Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>2. 인간 검수 (Human Gold Verification)</Text>
          <Text style={styles.sectionDescription}>
            위 발화를 직접 재생하여 듣고, 말한 단어/망설임/자기정정을 교정 없이 있는 그대로 전사하세요.
          </Text>

          <TextInput
            style={styles.transcriptInput}
            multiline
            numberOfLines={4}
            placeholder="실제 발화된 음성을 청취한 후 그대로 전사하세요..."
            value={transcriptInput}
            onChangeText={setTranscriptInput}
            editable={canVerify}
          />

          {/* Token Check Helper */}
          <View style={styles.tokenCheckContainer}>
            <Text style={styles.tokenCheckTitle}>필수 보존 토큰 점검:</Text>
            <View style={styles.tokenChipContainer}>
              {guide.must_preserve_tokens.map(token => {
                const included = transcriptInput.includes(token);
                return (
                  <View
                    key={token}
                    style={[styles.tokenChip, included ? styles.tokenChipFound : styles.tokenChipMissing]}
                  >
                    <Text
                      style={[
                        styles.tokenChipText,
                        included ? styles.tokenChipTextFound : styles.tokenChipTextMissing,
                      ]}
                    >
                      {included ? '✓ ' : '✗ '} {token}
                    </Text>
                  </View>
                );
              })}
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.verifyConfirmButton,
              (!canVerify || transcriptInput.trim().length === 0) && styles.buttonDisabled,
            ]}
            onPress={handleConfirmHumanVerification}
            disabled={!canVerify || transcriptInput.trim().length === 0}
          >
            <Text style={styles.verifyConfirmButtonText}>
              {activeGoldStatus === 'HUMAN_VERIFIED'
                ? '✅ 인간 검수 갱신 완료'
                : '✍️ HUMAN_VERIFIED로 확정'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Export Stage 1 Bundle Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.sectionTitle}>3. 번들 내보내기 (Export Stage 1 Bundle)</Text>
            <View
              style={[
                styles.statusTag,
                readinessSummary.allVerified ? styles.statusTagVerified : styles.statusTagPlanned,
              ]}
            >
              <Text style={styles.statusTagText}>
                {readinessSummary.allVerified
                  ? 'READY (5/5 완료)'
                  : `WAITING (${readinessSummary.verifiedCount}/5)`}
              </Text>
            </View>
          </View>
          <Text style={styles.sectionDescription}>
            5개 음성 및 인간 검수가 모두 완료되면 Android Storage Access Framework(SAF)를 통해 기기의
            Download/just-speak-stage1/ 폴더로 6개 파일(5 m4a + stage1_gold_manifest.json)을 내보냅니다.
          </Text>

          <TouchableOpacity
            style={[
              styles.exportButton,
              (!readinessSummary.allVerified || isExporting) && styles.buttonDisabled,
            ]}
            onPress={handleExportStage1Bundle}
            disabled={!readinessSummary.allVerified || isExporting}
          >
            {isExporting ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Text style={styles.exportButtonText}>📦 Stage 1 번들 내보내기 (SAF Export)</Text>
            )}
          </TouchableOpacity>

          <View style={styles.exportInfoBox}>
            <Text style={styles.exportInfoText}>
              • 영속 스토리지: {isStorageLoaded ? '✅ 연결됨 (stage1_capture_state.json)' : '⏳ 로딩 중...'}
            </Text>
            <Text style={styles.exportInfoText}>• 대상 폴더 권장: Download/just-speak-stage1/</Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#1F2937',
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F9FAFB',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 2,
  },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  resetButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#DC2626',
    borderRadius: 6,
  },
  resetButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  exitButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#374151',
    borderRadius: 6,
  },
  exitButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 13,
  },
  tabContainer: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  tabItem: {
    flex: 1,
    paddingVertical: 10,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabItemSelected: {
    borderBottomColor: '#4F46E5',
    backgroundColor: '#EEF2FF',
  },
  tabItemVerified: {
    borderBottomColor: '#10B981',
  },
  tabItemWarning: {
    borderBottomColor: '#F59E0B',
  },
  tabItemDanger: {
    borderBottomColor: '#EF4444',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
  },
  tabTextSelected: {
    color: '#4F46E5',
    fontWeight: '700',
  },
  tabBadge: {
    fontSize: 10,
    marginTop: 2,
    color: '#4B5563',
  },
  contentScroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  fixtureTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    flex: 1,
  },
  statusTag: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  statusTagPlanned: {
    backgroundColor: '#F3F4F6',
  },
  statusTagVerified: {
    backgroundColor: '#D1FAE5',
  },
  statusTagWarning: {
    backgroundColor: '#FEF3C7',
  },
  statusTagDanger: {
    backgroundColor: '#FEE2E2',
  },
  statusTagText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#374151',
  },
  metaText: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 10,
  },
  privacyBox: {
    backgroundColor: '#FEF3C7',
    padding: 8,
    borderRadius: 6,
    marginBottom: 12,
  },
  privacyText: {
    fontSize: 11,
    color: '#92400E',
  },
  promptBox: {
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#4F46E5',
    marginBottom: 12,
  },
  promptLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4338CA',
    marginBottom: 4,
  },
  promptContent: {
    fontSize: 14,
    color: '#1F2937',
    lineHeight: 20,
  },
  elementsBox: {
    marginTop: 4,
  },
  elementsLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
    marginBottom: 4,
  },
  elementsContent: {
    fontSize: 13,
    color: '#374151',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 4,
  },
  sectionDescription: {
    fontSize: 12,
    color: '#6B7280',
    marginBottom: 12,
    lineHeight: 16,
  },
  recordingCenter: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  recordingActiveContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  recordingTimerText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#DC2626',
    marginLeft: 8,
  },
  idleStatusText: {
    fontSize: 14,
    color: '#6B7280',
    marginBottom: 12,
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  actionButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 8,
  },
  recordButton: {
    backgroundColor: '#DC2626',
  },
  stopButton: {
    backgroundColor: '#1F2937',
  },
  playButton: {
    backgroundColor: '#4F46E5',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  transcriptInput: {
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#111827',
    minHeight: 90,
    textAlignVertical: 'top',
    marginBottom: 12,
    backgroundColor: '#FAFAFA',
  },
  tokenCheckContainer: {
    marginBottom: 16,
  },
  tokenCheckTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#4B5563',
    marginBottom: 6,
  },
  tokenChipContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tokenChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  tokenChipFound: {
    backgroundColor: '#D1FAE5',
  },
  tokenChipMissing: {
    backgroundColor: '#FEE2E2',
  },
  tokenChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  tokenChipTextFound: {
    color: '#065F46',
  },
  tokenChipTextMissing: {
    color: '#991B1B',
  },
  verifyConfirmButton: {
    backgroundColor: '#059669',
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  verifyConfirmButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  exportButton: {
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 12,
  },
  exportButtonText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 14,
  },
  exportInfoBox: {
    backgroundColor: '#F3F4F6',
    padding: 10,
    borderRadius: 8,
  },
  exportInfoText: {
    fontSize: 12,
    color: '#4B5563',
    lineHeight: 18,
  },
  diagCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#059669',
    backgroundColor: '#F0FDF4',
  },
  diagTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#065F46',
    flex: 1,
  },
  diagNoticeBox: {
    marginTop: 12,
    padding: 10,
    backgroundColor: '#ECFDF5',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  diagNoticeText: {
    fontSize: 12,
    color: '#047857',
    marginBottom: 4,
  },
  diagCmdText: {
    fontSize: 11,
    fontFamily: 'monospace',
    color: '#064E3B',
    fontWeight: '700',
    backgroundColor: '#D1FAE5',
    padding: 4,
    borderRadius: 4,
  },
});
