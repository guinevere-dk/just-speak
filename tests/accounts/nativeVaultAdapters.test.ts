import type { IDatabase } from '../../src/data/databaseInterface';
import type { VaultSession } from '../../src/accounts/localVaultCoordinator';
import type { AudioAsset } from '../../src/domain/types';
import type { AccountVaultNativeBridge } from '../../src/accounts/nativeVaultStorage';

jest.mock('react-native', () => ({ Platform: { OS: 'android' }, NativeModules: {} }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn() }));
jest.mock('../../src/accounts/localVaultRegistry', () => ({ LocalVaultRegistry: { open: jest.fn() } }));
jest.mock('../../src/services/audioService', () => ({ AudioService: {
  setScopedRecordingBusy: jest.fn(), stopPlayback: jest.fn(), requestMicPermission: jest.fn(async () => true),
} }));
jest.mock('../../src/services/questionSpeechService', () => ({ QuestionSpeechService: { stopQuestionSpeech: jest.fn(async () => {}) } }));

import { NativeModules, Platform } from 'react-native';
import * as SQLite from 'expo-sqlite';
import { AudioService } from '../../src/services/audioService';
import { LocalVaultRegistry } from '../../src/accounts/localVaultRegistry';
import { NativeLocalAudioIdentity, NativeVaultMarker, openNativeVaultRegistry, getNativeAccountVault, hasNativeVaultOwnershipMetadata } from '../../src/accounts/nativeVaultStorage';
import { createScopedRecordingPort } from '../../src/accounts/nativeVaultRecording';
import { createVaultDatabase, getScopedRecording } from '../../src/accounts/learningAccess';

const uri = 'file:///private/Audio/new.m4a';
const paths = { directory: '/private/no_backup/verory_local_vaults', databaseName: 'verory_local_vaults_v1.db', registryPath: '/private/no_backup/verory_local_vaults/verory_local_vaults_v1.db' };
const state = { durationMillis: 1200, isRecording: true, canRecord: true, hasError: false };
const deferred = <T>() => { let resolve!: (value:T)=>void; const promise = new Promise<T>(r=>{resolve=r;}); return { promise, resolve }; };
const tick = async () => { for (let i=0;i<15;i++) await Promise.resolve(); };
function native(): jest.Mocked<AccountVaultNativeBridge> {
  return {
    hasOwnershipMetadata: jest.fn(async () => false),
    storagePaths: jest.fn(async () => paths), validateStorage: jest.fn(async () => {}), readMarker: jest.fn(async ():Promise<string|null> => null), writeMarkerOnce: jest.fn(async (_id:string) => {}),
    audioIdentity: jest.fn(async (_uri:string) => ({ identity: 'inode:1:2', recorded: true })),
    allocateRecordingUri: jest.fn(async (_owner:string) => uri), startRecording: jest.fn(async (_uri:string,_owner:string) => {}),
    recordingStatus: jest.fn(async (_owner:string) => state), pauseRecording: jest.fn(async (_owner:string) => ({...state,isRecording:false})), resumeRecording: jest.fn(async (_owner:string) => state),
    stopRecording: jest.fn(async (_owner:string) => ({fileUri:uri,durationMillis:1200,sizeBytes:256})), cancelRecording: jest.fn(async (_owner:string) => {}),
  };
}
function session() {
  let active=true; const cancellations=new Set<()=>void|Promise<void>>(); const reservation={kind:'vault_recording_reservation'};
  const draft={kind:'vault_recording_draft'}; let asset:AudioAsset;
  const value={
    snapshot:{profileId:'synthetic',ownerKey:'guest',revision:1},
    assertActive: jest.fn(()=>{if(!active)throw Error('VAULT_SESSION_STALE');}),
    onInvalidate: jest.fn((fn:()=>void|Promise<void>)=>{cancellations.add(fn);return()=>{cancellations.delete(fn);};}),
    learning:{ beginRecordingDraft:jest.fn(async()=>reservation), finishRecordingDraft:jest.fn(async(_r:unknown,a:AudioAsset)=>{asset=a;return draft;}), getRecordingDraftAudio:jest.fn(async()=>asset) },
  };
  return {value:value as unknown as VaultSession,raw:value,draft,invalidate(){active=false;for(const fn of cancellations)void fn();cancellations.clear();}};
}

describe('native vault adapter contract',()=>{
  beforeEach(()=>{jest.clearAllMocks();(Platform as {OS:string}).OS='android';});
  it('fails closed without complete Android module and has no fallback',()=>{
    NativeModules.AccountVault=undefined; expect(()=>getNativeAccountVault()).toThrow('VAULT_NATIVE_ADAPTER_UNAVAILABLE');
    NativeModules.AccountVault=native(); expect(getNativeAccountVault()).toBe(NativeModules.AccountVault);
    (Platform as {OS:string}).OS='ios';expect(()=>getNativeAccountVault()).toThrow('VAULT_NATIVE_ADAPTER_UNAVAILABLE');
  });
  it('rejects malformed physical identity and marker values',async()=>{
    const bridge=native();bridge.audioIdentity.mockResolvedValue({identity:'account-label',recorded:true});
    await expect(new NativeLocalAudioIdentity(bridge).identity(uri)).rejects.toThrow('VAULT_NATIVE_AUDIO_IDENTITY_INVALID');
    bridge.audioIdentity.mockResolvedValue({identity:'absent:/private/Audio/fresh.m4a',recorded:false});
    expect(await new NativeLocalAudioIdentity(bridge).isRecorded(uri)).toBe(false);
    bridge.readMarker.mockResolvedValue('../bad');await expect(new NativeVaultMarker(bridge).read()).rejects.toThrow('VAULT_MARKER_INVALID');
    await expect(new NativeVaultMarker(bridge).writeOnce('')).rejects.toThrow('VAULT_MARKER_INVALID');expect(bridge.writeMarkerOnce).not.toHaveBeenCalled();
  });
  it('probes previous ownership without opening storage or SQLite and fails closed on corrupt probe',async()=>{
    const bridge=native();NativeModules.AccountVault=bridge;
    expect(await hasNativeVaultOwnershipMetadata()).toBe(false);
    bridge.hasOwnershipMetadata.mockResolvedValue(true);expect(await hasNativeVaultOwnershipMetadata()).toBe(true);
    expect(bridge.storagePaths).not.toHaveBeenCalled();expect(bridge.readMarker).not.toHaveBeenCalled();expect(SQLite.openDatabaseAsync).not.toHaveBeenCalled();
    bridge.hasOwnershipMetadata.mockRejectedValue(Error('VAULT_STORAGE_PATH_UNSAFE'));
    await expect(hasNativeVaultOwnershipMetadata()).rejects.toThrow('VAULT_STORAGE_PATH_UNSAFE');
    bridge.hasOwnershipMetadata.mockResolvedValue('false' as unknown as boolean);
    await expect(hasNativeVaultOwnershipMetadata()).rejects.toThrow('VAULT_NATIVE_OWNERSHIP_PROBE_INVALID');
  });
  it('opens isolated explicit directory and verifies native file paths before initialization',async()=>{
    const bridge=native();NativeModules.AccountVault=bridge;
    const connection={databasePath:paths.registryPath,closeAsync:jest.fn(async()=>{}),getAllAsync:jest.fn(async()=>[{name:'main',file:paths.registryPath}])};
    (SQLite.openDatabaseAsync as jest.Mock).mockResolvedValue(connection);
    (LocalVaultRegistry.open as jest.Mock).mockResolvedValue('synthetic-registry');
    const learning={getAllAsync:jest.fn(async()=>[{file:'/private/SQLite/just_speak_v1.db'}])} as unknown as IDatabase;
    const opened=await openNativeVaultRegistry(learning,()=> 'installation');
    expect(SQLite.openDatabaseAsync).toHaveBeenCalledWith(paths.databaseName,{useNewConnection:true},paths.directory);
    expect(opened.registry).toBe('synthetic-registry');expect(bridge.validateStorage).toHaveBeenCalledTimes(2);
    await opened.close();expect(connection.closeAsync).toHaveBeenCalledTimes(1);
  });
  it('does not open a registry that overlaps learning DB; closes mismatched SQLite handle',async()=>{
    const bridge=native();NativeModules.AccountVault=bridge;
    const learning={getAllAsync:jest.fn(async()=>[{file:paths.registryPath}])} as unknown as IDatabase;
    await expect(openNativeVaultRegistry(learning,()=> 'id')).rejects.toThrow('VAULT_REGISTRY_NOT_ISOLATED');expect(SQLite.openDatabaseAsync).not.toHaveBeenCalled();
    (learning.getAllAsync as jest.Mock).mockResolvedValue([{file:'/private/SQLite/just_speak_v1.db'}]);
    const connection={databasePath:'/wrong/file.db',closeAsync:jest.fn(async()=>{})};(SQLite.openDatabaseAsync as jest.Mock).mockResolvedValue(connection);
    await expect(openNativeVaultRegistry(learning,()=> 'id')).rejects.toThrow('VAULT_REGISTRY_NOT_ISOLATED');expect(connection.closeAsync).toHaveBeenCalledTimes(1);
  });
});

describe('owned native recorder session lifecycle',()=>{
  beforeEach(()=>{jest.clearAllMocks();jest.useFakeTimers();});afterEach(()=>jest.useRealTimers());
  it('reserves fresh URI before native creation and registers only a verified opaque draft',async()=>{
    const bridge=native(),s=session();const order:string[]=[];
    s.raw.learning.beginRecordingDraft.mockImplementation(async()=>{order.push('reserve');return{kind:'vault_recording_reservation'};});
    bridge.startRecording.mockImplementation(async()=>{order.push('native-start');});
    const port=createScopedRecordingPort(s.value,bridge);await port.startRecording();expect(order).toEqual(['reserve','native-start']);
    const owner=bridge.startRecording.mock.calls[0][1];const asset=await port.stopRecordingAndVerify('initial_story');
    expect(bridge.stopRecording).toHaveBeenCalledWith(owner);expect(getScopedRecording(createVaultDatabase(s.value),asset)).toBe(s.draft);
    expect(await port.authorizePlayback(asset)).toBe(asset);expect(s.raw.learning.getRecordingDraftAudio).toHaveBeenCalledWith(s.draft);
    await expect(port.authorizePlayback({...asset})).rejects.toThrow('VAULT_ACCESS_DENIED');
    expect(AudioService.setScopedRecordingBusy).toHaveBeenLastCalledWith(expect.any(Object),false);
  });
  it('never starts native recorder if durable reservation fails',async()=>{
    const bridge=native(),s=session();s.raw.learning.beginRecordingDraft.mockRejectedValue(Error('VAULT_ACCESS_DENIED'));
    await expect(createScopedRecordingPort(s.value,bridge).startRecording()).rejects.toThrow('VAULT_ACCESS_DENIED');
    expect(bridge.startRecording).not.toHaveBeenCalled();expect(bridge.cancelRecording).toHaveBeenCalled();expect(s.raw.learning.finishRecordingDraft).not.toHaveBeenCalled();
  });
  it('rejects Java file:/ output before reservation and native file creation',async()=>{
    const bridge=native(),s=session();bridge.allocateRecordingUri.mockResolvedValue('file:/private/Audio/new.m4a');
    await expect(createScopedRecordingPort(s.value,bridge).startRecording()).rejects.toThrow('VAULT_RECORDING_URI_INVALID');
    expect(s.raw.learning.beginRecordingDraft).not.toHaveBeenCalled();expect(bridge.startRecording).not.toHaveBeenCalled();
  });
  it('logout while allocation is pending cancels its token and prevents late start',async()=>{
    const bridge=native(),s=session(),pending=deferred<string>();bridge.allocateRecordingUri.mockReturnValue(pending.promise);
    const port=createScopedRecordingPort(s.value,bridge);const start=port.startRecording();const rejected=expect(start).rejects.toThrow('VAULT_SESSION_STALE');await tick();
    const owner=bridge.allocateRecordingUri.mock.calls[0][0];s.invalidate();pending.resolve(uri);await rejected;
    expect(bridge.cancelRecording).toHaveBeenCalledWith(owner);expect(bridge.startRecording).not.toHaveBeenCalled();expect(s.raw.learning.beginRecordingDraft).not.toHaveBeenCalled();
    expect(port.getRecordingState()).toEqual({durationMillis:0,isRecording:false,canRecord:false,hasError:false});
  });
  it('logout while native start is pending suppresses success and never affects another owner',async()=>{
    const bridge=native(),s=session(),pending=deferred<void>();bridge.startRecording.mockReturnValueOnce(pending.promise);
    const oldPort=createScopedRecordingPort(s.value,bridge);const start=oldPort.startRecording();const rejected=expect(start).rejects.toThrow('VAULT_SESSION_STALE');await tick();
    const oldOwner=bridge.startRecording.mock.calls[0][1];s.invalidate();pending.resolve();await rejected;
    const next=session(),nextPort=createScopedRecordingPort(next.value,bridge);await nextPort.startRecording();const newOwner=bridge.startRecording.mock.calls[1][1];
    const stops=(AudioService.stopPlayback as jest.Mock).mock.calls.length;oldPort.stopPlayback();await oldPort.discardRecording();
    expect((AudioService.stopPlayback as jest.Mock).mock.calls.length).toBe(stops);expect(bridge.cancelRecording).not.toHaveBeenCalledWith(newOwner);expect(oldOwner).not.toBe(newOwner);
    await nextPort.discardRecording();
  });
  it('logout while stop is pending cannot mint or publish a draft',async()=>{
    const bridge=native(),s=session(),pending=deferred<{fileUri:string;durationMillis:number;sizeBytes:number}>();
    const port=createScopedRecordingPort(s.value,bridge);await port.startRecording();bridge.stopRecording.mockReturnValue(pending.promise);
    const stop=port.stopRecordingAndVerify('practice_speaking');const rejected=expect(stop).rejects.toThrow('VAULT_SESSION_STALE');s.invalidate();
    pending.resolve({fileUri:uri,durationMillis:1000,sizeBytes:256});await rejected;expect(s.raw.learning.finishRecordingDraft).not.toHaveBeenCalled();
  });
  it('rejects changed URI and invalid output before minting a scoped draft',async()=>{
    const bridge=native(),s=session();const port=createScopedRecordingPort(s.value,bridge);await port.startRecording();
    bridge.stopRecording.mockResolvedValue({fileUri:'file:/private/Audio/other.m4a',durationMillis:1000,sizeBytes:1});
    await expect(port.stopRecordingAndVerify('initial_story')).rejects.toThrow('VAULT_RECORDING_INVALID');expect(s.raw.learning.finishRecordingDraft).not.toHaveBeenCalled();
  });
  it('ignores a delayed old-owner status after logout and keeps files through cancellation',async()=>{
    const bridge=native(),s=session(),pending=deferred<typeof state>();bridge.recordingStatus.mockReturnValue(pending.promise);
    const port=createScopedRecordingPort(s.value,bridge);await port.startRecording();s.invalidate();pending.resolve(state);await tick();
    expect(port.getRecordingState().isRecording).toBe(false);expect(bridge.cancelRecording).toHaveBeenCalled();expect(s.raw.learning.finishRecordingDraft).not.toHaveBeenCalled();
    expect(Object.keys(bridge).some(key=>/delete|removeFile/i.test(key))).toBe(false);
  });
  it('reflects native background pause and never automatically resumes on a foreground status',async()=>{
    const bridge=native(),s=session();const port=createScopedRecordingPort(s.value,bridge);await port.startRecording();await tick();
    bridge.recordingStatus.mockResolvedValue({...state,isRecording:false,canRecord:false});jest.advanceTimersByTime(100);await tick();
    expect(port.getRecordingState().isRecording).toBe(false);
    bridge.recordingStatus.mockResolvedValue({...state,isRecording:false,canRecord:true});jest.advanceTimersByTime(100);await tick();
    expect(port.getRecordingState().isRecording).toBe(false);expect(bridge.resumeRecording).not.toHaveBeenCalled();
    await port.resumeRecording();expect(bridge.resumeRecording).toHaveBeenCalledWith(bridge.startRecording.mock.calls[0][1]);
    await port.discardRecording();
  });
});
