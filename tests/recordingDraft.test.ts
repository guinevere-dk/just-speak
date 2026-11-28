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

test('180-second automatic stop preserves the original finalized asset without deleting or truncating it',async()=>{
  const {draft,audio,remove}=fixture();
  const original={...asset('full-original'),duration_ms:180_250};audio.stopRecordingAndVerify.mockResolvedValueOnce(original);
  await draft.start();expect(await draft.autoStop(179_999)).toBe(false);
  expect(audio.stopRecordingAndVerify).not.toHaveBeenCalled();
  expect(await draft.autoStop(180_000)).toBe(true);
  expect(draft.snapshot().asset).toBe(original);expect(draft.snapshot().committed).toBe(false);
  expect(audio.stopRecordingAndVerify).toHaveBeenCalledTimes(1);
  expect(audio.discardRecording).not.toHaveBeenCalled();expect(remove).not.toHaveBeenCalled();
  expect(await draft.autoStop(180_120)).toBe(false);
});
test('automatic stop invalidates an open confirmation so cancelling cannot resume the microphone',async()=>{
  const {draft,audio}=fixture();await draft.start();
  let cancel!:(answer:boolean)=>void;
  const pending=draft.requestStop(()=>new Promise<boolean>(resolve=>{cancel=resolve;}));
  while(!cancel)await Promise.resolve();
  expect(await draft.autoStop(180_001)).toBe(true);cancel(false);expect(await pending).toBe(false);
  expect(draft.snapshot().phase).toBe('recorded');expect(audio.resumeRecording).not.toHaveBeenCalled();
});
test('repeated automatic stop and manual stop share one finalization',async()=>{
  const {draft,audio}=fixture();await draft.start();
  await Promise.all([draft.autoStop(180_000),draft.autoStop(180_001),draft.stop()]);
  expect(audio.stopRecordingAndVerify).toHaveBeenCalledTimes(1);
});
test('practice ready is idle; visibility at Record starts a reading attempt without any earlier microphone work', async () => {
  const { draft, audio } = fixture();
  draft.showScript(true);
  expect(draft.snapshot()).toMatchObject({ phase: 'ready', asset: null, scriptWasVisibleDuringRecording: false });
  expect(audio.startRecording).not.toHaveBeenCalled();
  await draft.start(true);
  expect(audio.startRecording).toHaveBeenCalledTimes(1);
  expect(draft.snapshot()).toMatchObject({ phase: 'recording', scriptWasVisibleDuringRecording: true });
});
test('hidden Record stays speaking, while reveal during active recording makes the attempt reading', async () => {
  const { draft } = fixture();
  await draft.start(false);
  expect(draft.snapshot().scriptWasVisibleDuringRecording).toBe(false);
  draft.showScript(true);
  draft.showScript(false);
  await draft.requestStop(async () => true);
  expect(draft.snapshot()).toMatchObject({ phase: 'recorded', scriptWasVisibleDuringRecording: true });
});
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
test('repeat-ready reset and cancellation never remove the previously committed audio', async () => {
  const { draft, remove } = fixture();
  await draft.start(false); await draft.stop(); draft.markCommitted();
  await draft.discard();
  expect(draft.snapshot()).toMatchObject({ phase: 'ready', asset: null, committed: false });
  expect(remove).not.toHaveBeenCalled();
  await draft.requestLeave(async () => true);
  expect(remove).not.toHaveBeenCalled();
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

test('requestStop on active recording pauses native mic, prompts confirm, and resumes if canceled', async () => {
  const { draft, audio } = fixture();
  await draft.start(false);
  const confirm = jest.fn(async () => {
    expect(draft.snapshot().phase).toBe('paused');
    expect(audio.pauseRecording).toHaveBeenCalledTimes(1);
    return false;
  });
  const result = await draft.requestStop(confirm);
  expect(result).toBe(false);
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(audio.resumeRecording).toHaveBeenCalledTimes(1);
  expect(draft.snapshot().phase).toBe('recording');
});

test('requestStop on manually paused recording remains paused if canceled', async () => {
  const { draft, audio } = fixture();
  await draft.start(false);
  await draft.pause();
  audio.pauseRecording.mockClear();
  const confirm = jest.fn(async () => {
    expect(draft.snapshot().phase).toBe('paused');
    return false;
  });
  const result = await draft.requestStop(confirm);
  expect(result).toBe(false);
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(audio.pauseRecording).not.toHaveBeenCalled();
  expect(audio.resumeRecording).not.toHaveBeenCalled();
  expect(draft.snapshot().phase).toBe('paused');
});

test('stop cancellation uses the latest script visibility when recording resumes', async () => {
  const { draft } = fixture();
  await draft.start(false);
  let scriptVisible = false;
  await draft.requestStop(async () => { scriptVisible = true; return false; }, () => scriptVisible);
  expect(draft.snapshot()).toMatchObject({ phase: 'recording', scriptWasVisibleDuringRecording: true });
});

test('requestStop on confirm finalizes recording and records script exposure', async () => {
  const { draft, audio } = fixture();
  await draft.start(false);
  draft.showScript(true);
  const confirm = jest.fn(async () => true);
  const result = await draft.requestStop(confirm);
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(audio.stopRecordingAndVerify).toHaveBeenCalledTimes(1);
  expect(result).toBe(true);
  expect(draft.snapshot().asset?.id).toBe('one');
  expect(draft.snapshot()).toMatchObject({ phase: 'recorded', scriptWasVisibleDuringRecording: true });
});

test('stop confirmation canceled by background never resumes or finalizes a second time', async () => {
  const { draft, audio } = fixture();
  await draft.start();
  expect(await draft.requestStop(async () => { await draft.background(); return true; })).toBe(false);
  expect(audio.stopRecordingAndVerify).toHaveBeenCalledTimes(1);
  expect(audio.resumeRecording).not.toHaveBeenCalled();
  expect(draft.snapshot()).toMatchObject({ phase: 'recorded', committed: false });
});

test('simultaneous stop requests show only one confirmation and finalize once', async () => {
  const { draft, audio } = fixture();
  await draft.start();
  let decide!: (value: boolean) => void;
  const confirm = jest.fn(() => new Promise<boolean>(resolve => { decide = resolve; }));
  const first = draft.requestStop(confirm);
  for (let i = 0; i < 10 && !confirm.mock.calls.length; i++) await Promise.resolve();
  expect(confirm).toHaveBeenCalledTimes(1);
  const second = draft.requestStop(confirm);
  expect(await second).toBe(false);
  decide(true);
  expect(await first).toBe(true);
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(audio.stopRecordingAndVerify).toHaveBeenCalledTimes(1);
});

test('requestStop when not recording or paused returns false immediately without prompt', async () => {
  const { draft, audio } = fixture();
  const confirm = jest.fn(async () => true);
  const result = await draft.requestStop(confirm);
  expect(result).toBe(false);
  expect(confirm).not.toHaveBeenCalled();
  expect(audio.stopRecordingAndVerify).not.toHaveBeenCalled();
});
