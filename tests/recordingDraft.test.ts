import { RecordingDraft, RecordingPort } from '../src/services/recordingDraft';
import { AudioAsset } from '../src/domain/types';
const asset = (id: string): AudioAsset => ({ id, file_uri: 'file:///document/' + id + '.m4a', relative_path: id + '.m4a',
  duration_ms: 2400, file_size_bytes: 2048, mime_type: 'audio/m4a', category: 'practice_speaking', state: 'verified', created_at: '2026-09-26' });
function fixture() {
  const audio = { startRecording: jest.fn(async () => {}), pauseRecording: jest.fn(async () => {}),
    resumeRecording: jest.fn(async () => {}), discardRecording: jest.fn(async () => {}),
    stopRecordingAndVerify: jest.fn(async () => asset('one')), stopPlayback: jest.fn() } satisfies RecordingPort;
  const remove = jest.fn(async () => {});
  const draft = new RecordingDraft(audio, remove, 'practice_speaking');
  return { audio, remove, draft };
}
test('ready / start / pause / resume / stop retains one recording and active script exposure', async () => {
  const { draft, audio } = fixture();
  await Promise.all([draft.start(false), draft.start(false)]);
  expect(audio.startRecording).toHaveBeenCalledTimes(1);
  expect(draft.snapshot().phase).toBe('recording');
  await draft.pause(); expect(draft.snapshot().phase).toBe('paused');
  draft.showScript(true); expect(draft.snapshot().scriptWasVisibleDuringRecording).toBe(false);
  await draft.resume(true); draft.showScript(false);
  await Promise.all([draft.stop(), draft.stop()]);
  expect(audio.stopRecordingAndVerify).toHaveBeenCalledTimes(1);
  expect(draft.snapshot()).toMatchObject({ phase: 'recorded', scriptWasVisibleDuringRecording: true });
});
test.each([false, true])('tab cancel resumes only when previously active: manually paused=%s', async manuallyPaused => {
  const { draft, audio } = fixture(); await draft.start(); if (manuallyPaused) await draft.pause();
  const confirm = jest.fn(async () => { expect(draft.snapshot().phase).toBe('paused'); expect(audio.pauseRecording).toHaveBeenCalledTimes(1); return false; });
  expect(await draft.requestLeave(confirm)).toBe(false);
  expect(audio.resumeRecording).toHaveBeenCalledTimes(manuallyPaused ? 0 : 1);
  expect(draft.snapshot().phase).toBe(manuallyPaused ? 'paused' : 'recording');
});
test('confirm move clears active native recording and the unsaved draft', async () => {
  const { draft, audio, remove } = fixture(); await draft.start(); await draft.stop(); await draft.start();
  expect(await draft.requestLeave(async () => true)).toBe(true);
  expect(audio.discardRecording).toHaveBeenCalled(); expect(remove).toHaveBeenCalledWith(asset('one').file_uri);
  expect(draft.snapshot()).toMatchObject({ phase: 'ready', asset: null });
});
test('failed start/failed replacement/cancel never delete an earlier usable recording', async () => {
  const { draft, audio, remove } = fixture(); await draft.start(); await draft.stop();
  audio.startRecording.mockRejectedValueOnce(new Error('permission'));
  await expect(draft.start()).rejects.toThrow('permission'); expect(draft.snapshot().asset?.id).toBe('one');
  await draft.start(); audio.stopRecordingAndVerify.mockRejectedValueOnce(new Error('disk'));
  await expect(draft.stop()).rejects.toThrow('disk'); expect(draft.snapshot().asset?.id).toBe('one');
  await draft.start(); await draft.cancelReplacement(); expect(draft.snapshot().asset?.id).toBe('one');
  expect(remove).not.toHaveBeenCalled();
});
test('successful replacement cleans only the old unsaved draft; saved audio survives replacement/disposal', async () => {
  const { draft, audio, remove } = fixture(); await draft.start(); await draft.stop();
  audio.stopRecordingAndVerify.mockResolvedValueOnce(asset('two')); await draft.start(); await draft.stop();
  expect(remove).toHaveBeenCalledWith(asset('one').file_uri); draft.markCommitted(); remove.mockClear();
  await draft.start(); await draft.stop(); await draft.discard();
  expect(remove).not.toHaveBeenCalledWith(asset('two').file_uri);
});
test('backgrounding the dialog prevents its cancel from resuming the microphone', async () => {
  const { draft, audio } = fixture(); await draft.start();
  expect(await draft.requestLeave(async () => { await draft.interrupt(); return false; })).toBe(false);
  expect(draft.snapshot().phase).toBe('paused'); expect(audio.resumeRecording).not.toHaveBeenCalled();
});
test('navigation waits for pending native start then pauses before confirmation', async () => {
  const { draft, audio } = fixture(); let finish!: () => void;
  audio.startRecording.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const start = draft.start(); const confirm = jest.fn(async () => false);
  const leave = draft.requestLeave(confirm); expect(confirm).not.toHaveBeenCalled(); await Promise.resolve(); finish(); await start; await leave;
  expect(audio.pauseRecording).toHaveBeenCalledTimes(1);
});
test('background finalizes native audio to prevent Android auto-resume without committing a practice count', async () => {
  const { draft, audio } = fixture(); await draft.start(false); await draft.pause(); await draft.background();
  expect(draft.snapshot()).toMatchObject({ phase: 'recorded', committed: false, scriptWasVisibleDuringRecording: false });
  expect(audio.stopRecordingAndVerify).toHaveBeenCalledTimes(1); expect(audio.resumeRecording).not.toHaveBeenCalled();
});
test('canceling a replacement restores original practice classification and idle cleanup never stops another owner', async () => {
  const { draft, audio } = fixture(); await draft.start(false); await draft.stop();
  await draft.start(true); await draft.cancelReplacement();
  expect(draft.snapshot().scriptWasVisibleDuringRecording).toBe(false);
  audio.discardRecording.mockClear(); await draft.discard(); expect(audio.discardRecording).not.toHaveBeenCalled();
});
test('permission dialog during start does not complete the recording once the app is active again', async () => {
  const { draft, audio } = fixture(); let finish!: () => void;
  audio.startRecording.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const start = draft.start(); await Promise.resolve();
  const background = draft.background(() => false); finish(); await start; await background;
  expect(draft.snapshot().phase).toBe('recording'); expect(audio.stopRecordingAndVerify).not.toHaveBeenCalled();
});
