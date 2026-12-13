import { existsSync, writeFileSync } from 'fs';
import { accountA, vaultFixture } from './accounts/fixture';
import { createVaultDatabase } from '../src/accounts/learningAccess';
import { discardUncoachedAnswerRecord, getAnswerItems } from '../src/data/answerLearning';
import { groupAnswerFamilies, mergePendingSubmissions } from '../src/data/answerFamilyGroups';
import { getUnreadCoachedRecordIds, markAnswerSeen, markAnswerUnread } from '../src/data/noteIndicators';
import type { SubmissionSummary } from '../src/services/submissionJournal';

let fixture: Awaited<ReturnType<typeof vaultFixture>> | null = null;
afterEach(() => {
  fixture?.close();
  fixture = null;
});

async function createUncoachedSavedRecord(f: NonNullable<typeof fixture>, vault: Awaited<ReturnType<typeof f.claim>>, familyIndex: number, assetId: string) {
  const families = await vault.learning.getQuestionFamilies();
  const family = families[familyIndex] ?? families[0];
  const variants = await vault.learning.getQuestionVariantsByFamily(family.id);
  const variant = variants[0];
  const asset = f.recording(assetId);
  const reservation = await vault.learning.beginRecordingDraft(asset.file_uri);
  writeFileSync(new URL(asset.file_uri), 'synthetic-uncoached-audio-' + assetId, { flag: 'wx' });
  asset.file_size_bytes = Buffer.byteLength('synthetic-uncoached-audio-' + assetId);
  const draft = await vault.learning.finishRecordingDraft(reservation, asset);
  const saved = await vault.learning.saveLocalSpokenAnswer({
    familyId: family.id,
    variantId: variant.id,
    promptSnapshot: variant.prompt_en,
    variantVersion: variant.variant_version,
    recording: draft,
  });
  return { family, variant, asset, saved };
}

test('discardSubmission with sourceRecordId deletes both vault_submissions and uncoached note record without leaving legacy ghost or deleting disk audio', async () => {
  fixture = await vaultFixture();
  const f = fixture;
  const vault = await f.claim(accountA);
  const { family, asset, saved } = await createUncoachedSavedRecord(f, vault, 1, 'uncoached-1');

  const jobId = await vault.learning.prepareSavedAnswer(saved.learningRecord.id);
  expect((await vault.learning.listSubmissions(true)).map(s => s.jobId)).toContain(jobId);

  await vault.learning.discardSubmission(jobId);

  expect((await vault.learning.listSubmissions(true)).some(s => s.jobId === jobId)).toBe(false);
  const itemsAfter = await vault.learning.getAnswerItems();
  expect(itemsAfter.some(item => item.id === saved.learningRecord.id)).toBe(false);
  const legacyAfter = await vault.learning.getLegacyNotes();
  expect(legacyAfter.some(note => note.family_id === family.id)).toBe(false);
  expect(existsSync(new URL(asset.file_uri))).toBe(true);
});

test('discardUncoachedAnswerRecord deletes both question_learning_records and linked vault_submissions', async () => {
  fixture = await vaultFixture();
  const f = fixture;
  const vault = await f.claim(accountA);
  const vaultDb = createVaultDatabase(vault);
  const { family, asset, saved } = await createUncoachedSavedRecord(f, vault, 1, 'uncoached-2');

  const profileId = (await vault.learning.getLocalProfile())!.id;
  const jobId = await vault.learning.prepareSavedAnswer(saved.learningRecord.id);
  await discardUncoachedAnswerRecord(vaultDb, profileId, saved.learningRecord.id);

  expect((await vault.learning.listSubmissions(true)).some(s => s.jobId === jobId)).toBe(false);
  const itemsAfter = await getAnswerItems(vaultDb, profileId);
  expect(itemsAfter.some(item => item.id === saved.learningRecord.id)).toBe(false);
  const legacyAfter = await vault.learning.getLegacyNotes();
  expect(legacyAfter.some(note => note.family_id === family.id)).toBe(false);
  expect(existsSync(new URL(asset.file_uri))).toBe(true);
});

test('unread AI coaching indicator toggles cleanly via markAnswerUnread -> getUnreadCoachedRecordIds -> markAnswerSeen', async () => {
  fixture = await vaultFixture();
  const f = fixture;
  const vault = await f.claim(accountA);
  const vaultDb = createVaultDatabase(vault);
  const profileId = (await vault.learning.getLocalProfile())!.id;

  expect(await getUnreadCoachedRecordIds(vaultDb, profileId)).toEqual([]);
  await markAnswerUnread(vaultDb, profileId, 'baseline');
  expect(await getUnreadCoachedRecordIds(vaultDb, profileId)).toEqual(['baseline']);

  expect(await markAnswerSeen(vaultDb, profileId, 'baseline')).toBe(true);
  expect(await getUnreadCoachedRecordIds(vaultDb, profileId)).toEqual([]);
  expect(await markAnswerSeen(vaultDb, profileId, 'baseline')).toBe(false);
});

test('mergePendingSubmissions deduplicates sourceRecordId entries and merges standalone submissions into family groups', async () => {
  fixture = await vaultFixture();
  const f = fixture;
  const vault = await f.claim(accountA);
  const { saved } = await createUncoachedSavedRecord(f, vault, 0, 'uncoached-merge');

  const items = await vault.learning.getAnswerItems();
  const baseGroups = groupAnswerFamilies(items);
  const submissions: SubmissionSummary[] = [
    {
      jobId: 'learning_uncoached-merge',
      question: 'Duplicate prompt',
      topic: 'Same topic',
      familyId: saved.note.family_id,
      topicId: 'hobbies',
      sourceRecordId: saved.learningRecord.id,
      createdAt: '2026-12-13T10:00:00Z',
      archived: true,
      readyToSave: false,
      stage: 'asr_pending',
    },
    {
      jobId: 'learning_standalone-new',
      question: 'Describe your favorite coffee shop',
      topic: '좋아하는 카페 묘사',
      familyId: 'standalone_family',
      topicId: 'hobbies',
      createdAt: '2026-12-13T11:00:00Z',
      archived: true,
      readyToSave: false,
      stage: 'prepared',
    },
  ];

  const merged = mergePendingSubmissions(baseGroups, submissions);
  const originalGroup = merged.find(g => g.familyId === saved.note.family_id);
  expect(originalGroup?.pendingSubmissions).toEqual([]);

  const standaloneGroup = merged.find(g => g.familyId === 'standalone_family');
  expect(standaloneGroup).toBeDefined();
  expect(standaloneGroup?.titleKo).toBe('좋아하는 카페 묘사');
  expect(standaloneGroup?.pendingSubmissions).toHaveLength(1);
  expect(standaloneGroup?.pendingSubmissions?.[0].jobId).toBe('learning_standalone-new');
});
