/**
 * DevAudioCaptureScreen.tsx
 * 개발자 전용 P1B Stage 1 오디오 캡처 및 인간 검수(HUMAN_VERIFIED) 화면
 * 
 * 중요:
 * - 본 화면은 __DEV__ 환경 전용이며 프로덕션 빌드에는 노출되지 않습니다.
 * - 자연발화(SPONTANEOUS/PROMPTED) 피스처에서는 사전 정답 문장을 숨기고 상황 프롬프트만 제공합니다.
 * - 스크립트 하드케이스(AUD-HARD-01)만 지정 스크립트를 제공합니다.
 * - 녹음 완료(CAPTURED) 후 사람이 직접 청취하여 실제 발화를 전사하고 HUMAN_VERIFIED로 확정합니다.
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

interface Props {
  onExit: () => void;
}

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

  const timerRef = useRef<NodeJS.Timeout | null>(null);

  const currentItem = manifestItems.find(item => item.audio_fixture_id === selectedFixtureId) || manifestItems[0];
  const guide: Stage1CapturePromptGuide = STAGE_1_CAPTURE_PROMPT_GUIDES[selectedFixtureId];

  // 피스처 전환 시 상태 동기화
  useEffect(() => {
    AudioService.stopPlayback();
    setIsPlaying(false);
    setTranscriptInput(
      currentItem.gold_status === 'HUMAN_VERIFIED' ? currentItem.expected_gold_transcript : ''
    );
    setLastRecordedUri(null);
    setRecordedDurationMs(0);
  }, [selectedFixtureId]);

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

  // 컴포넌트 언마운트 시 오디오 정지
  useEffect(() => {
    return () => {
      AudioService.stopPlayback();
    };
  }, []);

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

      // CAPTURED 상태로 업데이트
      const updated = transitionFixtureToCaptured(
        currentItem,
        result.file_uri,
        result.duration_ms / 1000
      );

      setManifestItems(prev =>
        prev.map(item => (item.audio_fixture_id === selectedFixtureId ? updated : item))
      );

      Alert.alert(
        '녹음 완료 (CAPTURED)',
        `파일이 로컬에 저장되었습니다.\n길이: ${(result.duration_ms / 1000).toFixed(1)}초\n크기: ${(result.file_size_bytes / 1024).toFixed(1)} KB\n\n하단의 인간 검수 영역에서 발화를 직접 청취하고 전사해주세요.`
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
        const uriToPlay = lastRecordedUri || currentItem.local_filename;
        if (!uriToPlay) {
          Alert.alert('재생 불가', '재생할 녹음 파일이 없습니다.');
          return;
        }
        setIsPlaying(true);
        const player = await AudioService.playAudio(uriToPlay);
        // 플레이어 종료 이벤트는 기본 서비스에 위임
      }
    } catch (err: any) {
      setIsPlaying(false);
      Alert.alert('재생 오류', err.message || '오디오 파일을 재생할 수 없습니다.');
    }
  };

  const handleConfirmHumanVerification = () => {
    try {
      if (transcriptInput.trim().length === 0) {
        Alert.alert('전사 텍스트 누락', '실제 발화 내용을 입력해야 HUMAN_VERIFIED로 확정할 수 있습니다.');
        return;
      }

      const updated = transitionFixtureToHumanVerified(currentItem, transcriptInput);

      setManifestItems(prev =>
        prev.map(item => (item.audio_fixture_id === selectedFixtureId ? updated : item))
      );

      Alert.alert(
        '검수 완료 (HUMAN_VERIFIED)',
        `${selectedFixtureId} 피스처가 인간 검수 완료(HUMAN_VERIFIED) 상태로 확정되었습니다.`
      );
    } catch (err: any) {
      Alert.alert('검수 확정 실패', err.message);
    }
  };

  const validationResult = validateStage1AudioCaptureState(manifestItems);

  return (
    <SafeAreaView style={styles.container}>
      {/* Dev Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>🛠️ DEV: P1B Audio Capture Harness</Text>
          <Text style={styles.headerSubtitle}>
            검수 현황: {validationResult.verifiedCount} / {validationResult.totalCount} 완료
            {validationResult.allVerified ? ' ✅ READY' : ' ⏳ WAITING'}
          </Text>
        </View>
        <TouchableOpacity style={styles.exitButton} onPress={onExit}>
          <Text style={styles.exitButtonText}>닫기</Text>
        </TouchableOpacity>
      </View>

      {/* Fixture Selector Tabs */}
      <View style={styles.tabContainer}>
        {manifestItems.map(item => {
          const isSelected = item.audio_fixture_id === selectedFixtureId;
          const isVerified = item.gold_status === 'HUMAN_VERIFIED';
          const isCaptured = item.gold_status === 'CAPTURED';

          return (
            <TouchableOpacity
              key={item.audio_fixture_id}
              style={[
                styles.tabItem,
                isSelected && styles.tabItemSelected,
                isVerified && styles.tabItemVerified,
              ]}
              onPress={() => setSelectedFixtureId(item.audio_fixture_id)}
            >
              <Text style={[styles.tabText, isSelected && styles.tabTextSelected]}>
                {item.audio_fixture_id}
              </Text>
              <Text style={styles.tabBadge}>
                {isVerified ? '✅ 검수' : isCaptured ? '🎙️ 캡처' : '📋 계획'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView style={styles.contentScroll} contentContainerStyle={styles.scrollContent}>
        {/* Guide Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.fixtureTitle}>{guide.prompt_title}</Text>
            <View style={[styles.statusTag, currentItem.gold_status === 'HUMAN_VERIFIED' ? styles.statusTagVerified : styles.statusTagPlanned]}>
              <Text style={styles.statusTagText}>{currentItem.gold_status}</Text>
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
              {guide.is_scripted ? '📜 지정 스크립트 (그대로 읽으세요)' : '💡 발화 시나리오 (상황을 보고 자연스럽게 말하세요)'}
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
                {lastRecordedUri ? `녹음됨 (${(recordedDurationMs / 1000).toFixed(1)}s)` : '녹음 대기'}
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
                  (!lastRecordedUri && currentItem.gold_status === 'PLANNED') && styles.buttonDisabled,
                ]}
                onPress={handleTogglePlayback}
                disabled={!lastRecordedUri && currentItem.gold_status === 'PLANNED'}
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
            editable={currentItem.gold_status !== 'PLANNED'}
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
                    <Text style={[styles.tokenChipText, included ? styles.tokenChipTextFound : styles.tokenChipTextMissing]}>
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
              (currentItem.gold_status === 'PLANNED' || transcriptInput.trim().length === 0) &&
                styles.buttonDisabled,
            ]}
            onPress={handleConfirmHumanVerification}
            disabled={currentItem.gold_status === 'PLANNED' || transcriptInput.trim().length === 0}
          >
            <Text style={styles.verifyConfirmButtonText}>
              {currentItem.gold_status === 'HUMAN_VERIFIED'
                ? '✅ 인간 검수 갱신 완료'
                : '✍️ HUMAN_VERIFIED로 확정'}
            </Text>
          </TouchableOpacity>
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
});
