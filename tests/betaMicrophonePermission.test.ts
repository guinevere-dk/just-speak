jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-file-system', () => ({ Paths: {}, File: jest.fn(), Directory: jest.fn() }));
jest.mock('../src/services/questionSpeechService', () => ({
  QuestionSpeechService: { stopQuestionSpeech: jest.fn().mockResolvedValue(undefined) },
}));
jest.mock('expo-audio', () => ({
  AudioModule: { AudioRecorder: jest.fn(() => ({
    prepareToRecordAsync: jest.fn().mockResolvedValue(undefined), record: jest.fn(), stop: jest.fn(),
  })) },
  getRecordingPermissionsAsync: jest.fn(), requestRecordingPermissionsAsync: jest.fn(),
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  RecordingPresets: { HIGH_QUALITY: { extension: '.m4a', android: { outputFormat: 'mpeg4', audioEncoder: 'aac' } } },
}));

import { AudioModule, getRecordingPermissionsAsync, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { AudioService } from '../src/services/audioService';

beforeEach(() => jest.clearAllMocks());

test('fresh permission grant starts the native recorder only after permission is granted', async () => {
  (getRecordingPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false, canAskAgain: true });
  (requestRecordingPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  await AudioService.startRecording();
  expect(requestRecordingPermissionsAsync).toHaveBeenCalledTimes(1);
  expect(AudioModule.AudioRecorder).toHaveBeenCalledTimes(1);
  const recorder = (AudioModule.AudioRecorder as unknown as jest.Mock).mock.results[0].value;
  expect(recorder.prepareToRecordAsync).toHaveBeenCalled();
  expect(recorder.record).toHaveBeenCalledTimes(1);
});

test.each([true, false])('denial (canAskAgain=%s) returns a controlled error without activating the microphone', async canAskAgain => {
  (getRecordingPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false, canAskAgain });
  (requestRecordingPermissionsAsync as jest.Mock).mockResolvedValue({ granted: false, canAskAgain });
  await expect(AudioService.startRecording()).rejects.toThrow('PERMISSION_DENIED');
  expect(AudioModule.AudioRecorder).not.toHaveBeenCalled();
  expect(setAudioModeAsync).not.toHaveBeenCalled();
});
