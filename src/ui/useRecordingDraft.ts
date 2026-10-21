import { getVaultSession } from '../accounts/learningAccess';
import type { IDatabase } from '../data/databaseInterface';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Alert, AppState } from 'react-native';
import { AudioAsset } from '../domain/types';
import { AudioService } from '../services/audioService';
import { FileStorageService } from '../services/fileStorage';
import { RecordingDraft, RegisterLeaveGuard } from '../services/recordingDraft';
import {trackUpdateRecording} from '../services/updateRecordingGuard';

export function confirmRecordingLeave(): Promise<boolean> {
  return new Promise(resolve => Alert.alert('녹음을 멈추고 이동할까요?', '이동하면 저장하지 않은 녹음은 기록에 추가되지 않아요.', [
    { text: '머무르기', style: 'cancel', onPress: () => resolve(false) },
    { text: '이동', style: 'destructive', onPress: () => resolve(true) },
  ], { cancelable: false }));
}
export function useRecordingDraft(category: AudioAsset['category'], active: boolean, register: RegisterLeaveGuard,
  blocked: () => boolean, scriptVisible = false, db?:IDatabase) {
  const draftRef = useRef<RecordingDraft | null>(null);
  if (!draftRef.current) {
    const session=db?getVaultSession(db):null;
    const port=session?require('../accounts/nativeVaultRecording').createScopedRecordingPort(session):AudioService;
    draftRef.current = new RecordingDraft(port,session?async()=>{}:FileStorageService.deleteFileSafe,category);
  }
  const draft = draftRef.current;
  useEffect(()=>trackUpdateRecording(draft),[draft]);
  const state = useSyncExternalStore(draft.subscribe, draft.snapshot);
  const current = useRef({ blocked, scriptVisible }); current.current = { blocked, scriptVisible };
  useEffect(() => {
    if (!active) return;
    register(async () => {
      if (current.current.blocked()) return false;
      try { return await draft.requestLeave(confirmRecordingLeave, current.current.scriptVisible); }
      catch { Alert.alert('녹음을 확인해 주세요', '일시정지된 녹음을 확인한 뒤 다시 시도해 주세요.'); return false; }
    });
    return () => register(null);
  }, [active, draft, register]);
  useEffect(() => {
    const listener = AppState.addEventListener('change', next => {
      if (next !== 'active') { AudioService.stopPlayback(); void draft.background(() => AppState.currentState !== 'active'); }
    });
    return () => { listener.remove(); void draft.discard(); };
  }, [draft]);
  return { draft, state };
}
