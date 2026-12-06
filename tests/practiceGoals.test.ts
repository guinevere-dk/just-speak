import { writeFileSync, readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { randomUUID } from 'crypto';
import { vaultFixture, accountA, accountB } from './accounts/fixture';
import { createVaultDatabase } from '../src/accounts/learningAccess';
import { getPracticeGoal, setPracticeClass, saveGoalSnapshot } from '../src/data/practiceGoals';
import { practiceGoal, isPracticeGoal, practiceGoalPrompt, estimateSpokenSentences, recordingDuration, shouldRecommendLevelUp } from '../src/domain/practiceGoal';
import { validateTransferShape } from '../src/accounts/learningTransfer';
import { FakeAiQualityProvider } from '../src/ai/adapters/fakeAiQualityProvider';

let fixture: Awaited<ReturnType<typeof vaultFixture>>;
beforeEach(async () => { fixture = await vaultFixture(); });
afterEach(() => { jest.restoreAllMocks(); fixture.close(); });

test('goals are explicit, account-scoped, durable and leave existing stories/scripts/practice/audio unchanged', async () => {
  const a = await fixture.claim(), port = createVaultDatabase(a), hash = fixture.hash();
  const before = await fixture.db.getAllAsync('SELECT * FROM practice_attempts'), scripts = await a.learning.getAnswerVersionsByNote(fixture.f.note.id);
  expect(await getPracticeGoal(port, a.snapshot.profileId)).toBeNull();
  await setPracticeClass(port, a.snapshot.profileId, 2);
  await fixture.coordinator.logout(); const b = await fixture.claim(accountB, 'separate');
  expect(await b.learning.getPracticeGoal()).toBeNull();
  await expect(a.learning.setPracticeClass(4)).rejects.toThrow('VAULT_SESSION_STALE');
  await expect(getPracticeGoal(createVaultDatabase(b), a.snapshot.profileId)).rejects.toThrow('VAULT_ACCESS_DENIED');
  const reopened = await fixture.reopen(), restored = await reopened.login(accountA);
  expect(await restored.learning.getPracticeGoal()).toEqual(practiceGoal(2));
  expect(await restored.learning.getAnswerVersionsByNote(fixture.f.note.id)).toEqual(scripts);
  expect(await fixture.db.getAllAsync('SELECT * FROM practice_attempts')).toEqual(before);
  expect(fixture.hash()).toBe(hash);
  await expect(restored.learning.setPracticeClass(9 as any)).rejects.toThrow('PRACTICE_GOAL_INVALID');
  expect(await fixture.db.getFirstAsync('PRAGMA user_version')).toEqual({ user_version: 8 });
});

test('historical script goals are immutable, survive class changes, and foreign reads are denied', async () => {
  const a = await fixture.claim();
  await saveGoalSnapshot(fixture.db, 'version', fixture.f.answer.id, practiceGoal(1));
  await a.learning.setPracticeClass(4);
  expect((await a.learning.getAnswerVersionsByNote(fixture.f.note.id))[0].practice_goal).toEqual(practiceGoal(1));
  await expect(saveGoalSnapshot(fixture.db, 'version', fixture.f.answer.id, practiceGoal(4))).rejects.toThrow('PRACTICE_GOAL_CONFLICT');
  const b = await fixture.claim(accountB, 'separate');
  await expect(b.learning.getAnswerPracticeGoal(fixture.f.answer.id)).rejects.toThrow('VAULT_ACCESS_DENIED');
  expect((await fixture.db.getAllAsync('SELECT * FROM practice_goal_snapshots')).length).toBe(1);
});

async function localAnswer() {
  const session = await fixture.claim(), asset = fixture.recording('goal-recording');
  const reservation = await session.learning.beginRecordingDraft(asset.file_uri), bytes = Buffer.from('synthetic-practice-goal-recording');
  writeFileSync(new URL(asset.file_uri), bytes, { flag: 'wx' }); asset.file_size_bytes = bytes.length;
  const recording = await session.learning.finishRecordingDraft(reservation, asset), variant = fixture.f.variant;
  await session.learning.setPracticeClass(2);
  const local = await session.learning.saveLocalSpokenAnswer({ familyId: variant.family_id, variantId: variant.id,
    promptSnapshot: variant.prompt_en, variantVersion: variant.variant_version, recording, practiceGoal: practiceGoal(2) });
  return { session, asset, local, bytes };
}

test('saved recording/restart/retry use the original goal, save one script, and never re-dispatch saved AI stages', async () => {
  const { session, local, asset, bytes } = await localAnswer();
  await session.learning.setPracticeClass(4); const job = await session.learning.prepareSavedAnswer(local.learningRecord.id);
  const fake = new FakeAiQualityProvider({ simulatedLatencyMs: 0, customTranscript: 'My home is close to work. I walk there.' });
  const generate = jest.fn((request: any) => { expect(request.practiceGoal).toEqual(practiceGoal(2)); return fake.generateAnswer(request); });
  await fixture.db.execAsync(`CREATE TRIGGER reject_goal_save BEFORE INSERT ON answer_versions BEGIN SELECT RAISE(ABORT,'SYNTHETIC_DISK_FULL'); END`);
  await expect(session.learning.resumeSubmission(job, { transcriptionProvider: fake, answerGenerationProvider: { providerName: 'explicit-fixture', generateAnswer: generate } })).rejects.toMatchObject({ stage: 'persistence_error' });
  await fixture.db.execAsync('DROP TRIGGER reject_goal_save');
  await fixture.reopen(); const restored = await fixture.coordinator.login(accountA);
  const forbidden = jest.fn(async (): Promise<never> => { throw Error('REDISPATCH_FORBIDDEN'); });
  const result = await restored.learning.resumeSubmission(job, { transcriptionProvider: { providerName: 'stored', transcribe: forbidden }, answerGenerationProvider: { providerName: 'stored', generateAnswer: forbidden } });
  expect(result.answerVersion.practice_goal).toEqual(practiceGoal(2));
  expect(await restored.learning.getAnswerPracticeGoal(result.answerVersion.id)).toEqual(practiceGoal(2));
  expect(await restored.learning.getPracticeGoal()).toEqual(practiceGoal(4));
  expect((await restored.learning.getFeedbackRevealAnswerData(local.learningRecord.id))).toMatchObject({ practiceGoal: practiceGoal(2), durationMs: asset.duration_ms });
  expect(forbidden).not.toHaveBeenCalled(); expect(generate).toHaveBeenCalledTimes(1);
  expect(readFileSync(new URL(asset.file_uri))).toEqual(bytes);
  const count = await fixture.db.getFirstAsync<{ n: number }>('SELECT COUNT(*) n FROM answer_versions WHERE id=?', [result.answerVersion.id]);
  expect(count?.n).toBe(1);
});

test('newly selected classes never retroactively label an unselected saved recording', async () => {
  const { session, local, asset } = await localAnswer();
  // A separate legacy recording has no snapshot; changing the preference must not supply one.
  expect(await session.learning.getAudioPracticeGoal(fixture.f.audio.id)).toBeNull();
  await session.learning.setPracticeClass(4);
  expect(await session.learning.getAudioPracticeGoal(asset.id)).toEqual(practiceGoal(2));
  expect((await session.learning.getLearningRecordById(local.learningRecord.id)).answer_version_id).toBeNull();
});

test('backups remap goal identities with the same owner and reject unowned goal references', async () => {
  const { session, asset } = await localAnswer();
  await saveGoalSnapshot(fixture.db, 'version', fixture.f.answer.id, practiceGoal(1));
  await fixture.db.runAsync('UPDATE audio_assets SET file_size_bytes=? WHERE id=?', [readFileSync(fixture.original).length, fixture.f.audio.id]);
  const snapshot = await session.learning.captureTransfer(), tampered = JSON.parse(JSON.stringify(snapshot.data));
  tampered.practiceGoals.snapshots[0].entityId = 'foreign-entity'; expect(() => validateTransferShape(tampered)).toThrow('TRANSFER_INVALID');
  const target = await vaultFixture();
  try {
    const account = await target.claim(accountA, 'separate');
    const files = snapshot.audio.map(audio => {
      const file = join(target.recordings, randomUUID() + '.m4a'), source = audio.id === asset.id ? new URL(asset.file_uri) : fixture.original;
      writeFileSync(file, readFileSync(source)); return { id: audio.id, fileUri: pathToFileURL(file).href, size: readFileSync(file).length };
    });
    await account.learning.restoreTransfer(snapshot.data, 'b'.repeat(64), files, randomUUID);
    expect(await account.learning.getPracticeGoal()).toEqual(practiceGoal(2));
    const rows = await account.learning.getAnswerItems(), local = rows.find(row => !row.answer_version_id)!;
    expect(await account.learning.getAudioPracticeGoal(local.audio_asset_id!)).toEqual(practiceGoal(2));
    const historical = rows.find(row => row.answer_version_id)!;
    expect(await account.learning.getAnswerPracticeGoal(historical.answer_version_id!)).toEqual(practiceGoal(1));
  } finally { target.close(); }
});

test('time and conservative sentence facts exclude fillers/repeats and never claim acoustic skill', () => {
  expect(recordingDuration(72500)).toBe('1분 12초'); expect(recordingDuration(null)).toBeNull();
  expect(estimateSpokenSentences('Um. I live here. I live here. It is quiet.')).toBe(2);
  expect(estimateSpokenSentences('한국어로만 이야기했어요.')).toBeNull();
  expect(estimateSpokenSentences('[inaudible]')).toBeNull();
  expect(isPracticeGoal({ ...practiceGoal(2), sentences: 99 })).toBe(false);
  for (const id of [1, 2, 3, 4] as const) {
    const prompt = practiceGoalPrompt(practiceGoal(id));
    expect(prompt).toContain('ONE concrete next action'); expect(prompt).toContain('Never invent events');
    expect(prompt).toContain('Do not repeat the goal');
  }
});

test('practiceGoalPrompt calibrates 5 pacing/sentence scenarios without fabricating personal episodes', () => {
  const g2 = practiceGoal(2); // 90s, 8 sentences
  expect(practiceGoalPrompt(g2, { durationMs: 45_000, spokenSentenceCount: 4 })).toContain('(<90s) with ~4/8');
  expect(practiceGoalPrompt(g2, { durationMs: 100_000, spokenSentenceCount: 5 })).toContain('reached 100s with ~5/8');
  expect(practiceGoalPrompt(g2, { durationMs: 92_000, spokenSentenceCount: 8 })).toContain('fits the 8-sentence target');
  const exceed = practiceGoalPrompt(g2, { durationMs: 95_000, spokenSentenceCount: 11 });
  expect(exceed).toContain('exceeding the 8-sentence target');
  expect(exceed).toContain('moving up a class');
  const overlongDense = practiceGoalPrompt(g2, { durationMs: 150_000, spokenSentenceCount: 14 });
  expect(overlongDense).toContain('over 120s');
  expect(overlongDense).toContain('trim and tighten spoken volume');
  const overlongSparse = practiceGoalPrompt(g2, { durationMs: 150_000, spokenSentenceCount: 4 });
  expect(overlongSparse).toContain('suggests long pauses');
});

test('shouldRecommendLevelUp triggers only on 3 recent <=120s exceedances below class 4', () => {
  const g2 = practiceGoal(2); // 8 sentences
  const tenSentences = 'One two. Three four. Five six. Seven eight. Nine ten. Eleven twelve. Thirteen fourteen. Fifteen sixteen. Seventeen eighteen.';
  const shortSentences = 'One two. Three four.';
  expect(shouldRecommendLevelUp(g2, [
    { durationMs: 80_000, transcript: tenSentences, practiceGoal: g2 },
    { durationMs: 85_000, transcript: tenSentences, practiceGoal: g2 },
  ])).toBeNull();
  expect(shouldRecommendLevelUp(g2, [
    { durationMs: 80_000, transcript: tenSentences, practiceGoal: g2 },
    { durationMs: 130_000, transcript: tenSentences, practiceGoal: g2 },
    { durationMs: 85_000, transcript: tenSentences, practiceGoal: g2 },
  ])).toBeNull();
  expect(shouldRecommendLevelUp(g2, [
    { durationMs: 80_000, transcript: tenSentences, practiceGoal: g2 },
    { durationMs: 85_000, transcript: shortSentences, practiceGoal: g2 },
    { durationMs: 90_000, transcript: tenSentences, practiceGoal: g2 },
  ])).toBeNull();
  expect(shouldRecommendLevelUp(g2, [
    { durationMs: 80_000, transcript: tenSentences, practiceGoal: g2 },
    { durationMs: 120_000, transcript: tenSentences, practiceGoal: g2 },
    { durationMs: 90_000, transcript: tenSentences, practiceGoal: g2 },
  ])).toEqual({ nextClassId: 3, nextClassName: '중급반', nextSentences: 10, streakCount: 3 });
  const g4 = practiceGoal(4);
  expect(shouldRecommendLevelUp(g4, [
    { durationMs: 80_000, transcript: tenSentences + ' Extra one. Extra two. Extra three. Extra four.', practiceGoal: g4 },
    { durationMs: 85_000, transcript: tenSentences + ' Extra one. Extra two. Extra three. Extra four.', practiceGoal: g4 },
    { durationMs: 90_000, transcript: tenSentences + ' Extra one. Extra two. Extra three. Extra four.', practiceGoal: g4 },
  ])).toBeNull();
});
