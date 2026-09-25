import { SpeakingSubmission } from '../src/features/story/speakingSubmission';

test('repeated submit uses one in-flight answer and navigates only after persistence completes', async () => {
  const gate = new SpeakingSubmission();
  let finish!: (value: { noteId: string; recordId: string }) => void;
  const work = jest.fn(() => new Promise<{ noteId: string; recordId: string }>(resolve => { finish = resolve; }));
  const openNote = jest.fn();
  const first = gate.submit(work, openNote);
  expect(gate.isBusy).toBe(true);
  expect(await gate.submit(work, openNote)).toBe(false);
  expect(openNote).not.toHaveBeenCalled();
  finish({ noteId: 'note_current', recordId: 'record_current' });
  expect(await first).toBe(true);
  expect(openNote).toHaveBeenCalledTimes(1);
  expect(openNote).toHaveBeenCalledWith({ noteId: 'note_current', recordId: 'record_current' });
  expect(await gate.submit(work, openNote)).toBe(false);
  expect(work).toHaveBeenCalledTimes(1);
});

test('AI failure does not open a note and the same answer can retry once successfully', async () => {
  const gate = new SpeakingSubmission();
  const openNote = jest.fn();
  const work = jest.fn().mockRejectedValueOnce(new Error('AI unavailable'))
    .mockResolvedValueOnce({ noteId: 'note_retry', recordId: 'record_retry' });
  await expect(gate.submit(work, openNote)).rejects.toThrow('AI unavailable');
  expect(gate.isBusy).toBe(false);
  expect(gate.isCompleted).toBe(false);
  expect(openNote).not.toHaveBeenCalled();
  expect(await gate.submit(work, openNote)).toBe(true);
  expect(openNote).toHaveBeenCalledTimes(1);
  expect(work).toHaveBeenCalledTimes(2);
});
