/**
 * audioRecordingOptions.test.ts
 * Tests for AudioService recording options resolution and platform flattening (Root cause fix for AMR-NB bug)
 */

jest.mock('react-native', () => ({
  Platform: {
    OS: 'android',
  },
}));

jest.mock('expo-file-system', () => ({
  Paths: {
    documentDirectory: 'file:///document/',
  },
  File: jest.fn(),
  Directory: jest.fn(),
}));

jest.mock('expo-audio', () => ({
  AudioModule: {
    AudioRecorder: jest.fn(() => ({
      prepareToRecordAsync: jest.fn().mockResolvedValue(undefined),
      record: jest.fn(),
    })),
  },
  getRecordingPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  requestRecordingPermissionsAsync: jest.fn().mockResolvedValue({ granted: true }),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  RecordingPresets: {
    HIGH_QUALITY: {
      extension: '.m4a',
      sampleRate: 44100,
      numberOfChannels: 2,
      bitRate: 128000,
      android: {
        outputFormat: 'mpeg4',
        audioEncoder: 'aac',
      },
      ios: {
        outputFormat: 'aac ',
        audioQuality: 127,
        linearPCMBitDepth: 16,
        linearPCMIsBigEndian: false,
        linearPCMIsFloat: false,
      },
      web: {
        mimeType: 'audio/webm',
        bitsPerSecond: 128000,
      },
    },
  },
}));

import { Platform } from 'react-native';
import { getRecordingPermissionsAsync } from 'expo-audio';
import {
  AudioService,
  DOCUMENT_RECORDING_OPTIONS,
  resolvePlatformRecordingOptions,
} from '../../src/services/audioService';
import { QuestionSpeechService } from '../../src/services/questionSpeechService';

describe('AudioService Platform Recording Options Resolution', () => {
  const originalPlatform = Platform.OS;

  afterEach(() => {
    (Platform as any).OS = originalPlatform;
    jest.restoreAllMocks();
  });

  test('recording entry waits for question TTS cancellation before checking microphone permission', async () => {
    const order: string[] = [];
    jest.spyOn(QuestionSpeechService, 'stopQuestionSpeech').mockImplementation(async () => {
      order.push('speech-stop');
    });
    (getRecordingPermissionsAsync as jest.Mock).mockImplementationOnce(async () => {
      order.push('permission-check');
      return { granted: true };
    });

    await AudioService.startRecording();

    expect(order).toEqual(['speech-stop', 'permission-check']);
  });

  test('Android platform flattens outputFormat mpeg4 and audioEncoder aac to root level', () => {
    (Platform as any).OS = 'android';

    const resolved = resolvePlatformRecordingOptions(DOCUMENT_RECORDING_OPTIONS);

    // Common options preserved
    expect(resolved.extension).toBe('.m4a');
    expect(resolved.sampleRate).toBe(44100);
    expect(resolved.numberOfChannels).toBe(2);
    expect(resolved.bitRate).toBe(128000);
    expect(resolved.directory).toBe('document');
    expect(resolved.isMeteringEnabled).toBe(false);

    // Platform-specific fields MUST be hoisted to root for Kotlin MediaRecorder
    expect(resolved.outputFormat).toBe('mpeg4');
    expect(resolved.audioEncoder).toBe('aac');

    // android nested key should not override or be missing
    expect(resolved.outputFormat).not.toBeUndefined();
    expect(resolved.audioEncoder).not.toBeUndefined();
  });

  test('iOS platform flattens iOS-specific options to root level', () => {
    (Platform as any).OS = 'ios';

    const resolved = resolvePlatformRecordingOptions(DOCUMENT_RECORDING_OPTIONS);

    expect(resolved.extension).toBe('.m4a');
    expect(resolved.sampleRate).toBe(44100);
    expect(resolved.numberOfChannels).toBe(2);
    expect(resolved.bitRate).toBe(128000);
    expect(resolved.directory).toBe('document');

    // iOS options hoisted
    expect(resolved.outputFormat).toBe('aac ');
    expect(resolved.audioQuality).toBe(127);
    expect(resolved.linearPCMBitDepth).toBe(16);
  });

  test('Web/Other platform flattens web options to root level', () => {
    (Platform as any).OS = 'web';

    const resolved = resolvePlatformRecordingOptions(DOCUMENT_RECORDING_OPTIONS);

    expect(resolved.extension).toBe('.m4a');
    expect(resolved.mimeType).toBe('audio/webm');
    expect(resolved.bitsPerSecond).toBe(128000);
  });
});
