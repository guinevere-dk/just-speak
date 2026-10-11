import { writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { vaultFixture } from './fixture';
import type { AccountVaultNativeBridge } from '../../src/accounts/nativeVaultStorage';

jest.mock('react-native', () => ({ Platform: { OS: 'android' }, NativeModules: {} }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('../../src/services/audioService', () => ({ AudioService: {
  setScopedRecordingBusy: jest.fn(), stopPlayback: jest.fn(), requestMicPermission: jest.fn(async () => true),
} }));
jest.mock('../../src/services/questionSpeechService', () => ({ QuestionSpeechService: { stopQuestionSpeech: jest.fn(async () => {}) } }));

import { createScopedRecordingPort } from '../../src/accounts/nativeVaultRecording';
import { createVaultDatabase, getScopedRecording } from '../../src/accounts/learningAccess';

/** Real DB8/registry/physical-identity facade, synthetic recorder bytes only. No microphone/device. */
it('accepts native file:/// outputs through the real reservation, finish and playback facade',async()=>{
  const f=await vaultFixture();
  try {
    const session=await f.coordinator.guest();
    const originalHash=f.hash();
    const output=f.recording('synthetic-native-uri');
    expect(output.file_uri.startsWith('file:///')).toBe(true);
    const bytes=Buffer.from('synthetic-native-recorder-output');
    const bridge={
      allocateRecordingUri:jest.fn(async()=>output.file_uri),
      startRecording:jest.fn(async(uri:string)=>{writeFileSync(fileURLToPath(uri),bytes,{flag:'wx'});}),
      recordingStatus:jest.fn(async()=>({durationMillis:900,isRecording:true,canRecord:true,hasError:false})),
      stopRecording:jest.fn(async()=>({fileUri:output.file_uri,durationMillis:900,sizeBytes:bytes.length})),
      cancelRecording:jest.fn(async()=>{}),
    } as unknown as AccountVaultNativeBridge;
    const port=createScopedRecordingPort(session,bridge);
    await port.startRecording();
    const asset=await port.stopRecordingAndVerify('initial_story');
    expect(asset.file_uri).toBe(output.file_uri);
    const draft=getScopedRecording(createVaultDatabase(session),asset);
    expect((await session.learning.getRecordingDraftAudio(draft)).file_uri).toBe(output.file_uri);
    expect((await port.authorizePlayback(asset)).file_uri).toBe(output.file_uri);
    expect(bridge.startRecording).toHaveBeenCalledWith(output.file_uri,expect.any(String));
    expect(f.hash()).toBe(originalHash);
  } finally { f.close(); }
});
