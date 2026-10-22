import { ACTIVE_QUESTION_FAMILIES, ACTIVE_QUESTION_VARIANTS, QUESTION_CATALOG } from '../src/data/questions';
import { createNodeTestDatabase, NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { getOrCreateLocalProfile } from '../src/data/repository';
import { getEligibleQuestionCatalog } from '../src/domain/topicPreferences';
import { QuestionSpeechController } from '../src/services/questionSpeechService';
import { playOrStopCurrentQuestion, stopSpeechForHomeExit, stopSpeechThenChangeQuestion,
  stopSpeechThenStartSpeaking } from '../src/features/home/questionSpeechFlow';

function speechMock(log: string[]) {
  return {
    isAvailable: jest.fn().mockResolvedValue(true),
    speakQuestion: jest.fn(async (text: string) => { log.push(`speak:${text}`); }),
    stopQuestionSpeech: jest.fn(async () => { log.push('stop'); }),
    addStateListener: jest.fn(() => ({ remove: jest.fn() })),
  } satisfies QuestionSpeechController;
}

test('audio always receives the exact currently displayed Variant prompt, including after selection changes', async () => {
  const log: string[] = [];
  const speech = speechMock(log);
  const first = ACTIVE_QUESTION_VARIANTS[0];
  const second = ACTIVE_QUESTION_VARIANTS[1];
  await playOrStopCurrentQuestion(speech, first.prompt_en, false);
  await stopSpeechThenChangeQuestion(speech, () => undefined);
  await playOrStopCurrentQuestion(speech, second.prompt_en, false);
  expect(speech.speakQuestion).toHaveBeenNthCalledWith(1, first.prompt_en);
  expect(speech.speakQuestion).toHaveBeenNthCalledWith(2, second.prompt_en);
  expect(speech.speakQuestion).not.toHaveBeenLastCalledWith(first.prompt_en);
});

test('changing a question stops old speech and never auto-speaks the next question', async () => {
  const log: string[] = [];
  const speech = speechMock(log);
  const change = jest.fn(() => log.push('change'));
  await stopSpeechThenChangeQuestion(speech, change);
  expect(log).toEqual(['stop', 'change']);
  expect(speech.speakQuestion).not.toHaveBeenCalled();
});

test('a repeated tap while speaking is deterministic Stop and creates no overlapping utterance', async () => {
  const log: string[] = [];
  const speech = speechMock(log);
  const prompt = ACTIVE_QUESTION_VARIANTS[0].prompt_en;
  expect(await playOrStopCurrentQuestion(speech, prompt, false)).toBe('speaking');
  expect(await playOrStopCurrentQuestion(speech, prompt, true)).toBe('idle');
  expect(speech.speakQuestion).toHaveBeenCalledTimes(1);
  expect(log).toEqual([`speak:${prompt}`, 'stop']);
});

test('Start Speaking waits for TTS stop and preserves exact Family/Variant identity', async () => {
  const log: string[] = [];
  const speech = speechMock(log);
  const variant = ACTIVE_QUESTION_VARIANTS.find(item => item.id === 'var_home_current_description_2')!;
  const family = ACTIVE_QUESTION_FAMILIES.find(item => item.id === variant.family_id)!;
  const start = jest.fn(async (receivedFamily, receivedVariant) => {
    log.push(`start:${receivedFamily.id}:${receivedVariant.id}`);
  });
  await stopSpeechThenStartSpeaking(speech, family, variant, start);
  expect(log).toEqual(['stop', `start:${family.id}:${variant.id}`]);
  expect(start).toHaveBeenCalledWith(family, variant);
});

test('Home exit/background cleanup stops speech', async () => {
  const log: string[] = [];
  const speech = speechMock(log);
  await stopSpeechForHomeExit(speech);
  expect(log).toEqual(['stop']);
});

test('CUSTOM-filtered and future questions use prompt_en directly without a parallel audio catalog', async () => {
  const log: string[] = [];
  const speech = speechMock(log);
  const eligible = getEligibleQuestionCatalog(QUESTION_CATALOG, { mode: 'CUSTOM', selectedTopicIds: ['music'] });
  expect(eligible.variants.every(variant => eligible.families.some(
    family => family.id === variant.family_id && family.topic === 'music'))).toBe(true);
  const selected = eligible.variants.find(variant => variant.id === 'var_music_outdoor_events_opinion_1')!;
  await playOrStopCurrentQuestion(speech, selected.prompt_en, false);
  const futurePrompt = 'Describe a future catalog question exactly as written.';
  await playOrStopCurrentQuestion(speech, futurePrompt, false);
  expect(speech.speakQuestion).toHaveBeenNthCalledWith(1, selected.prompt_en);
  expect(speech.speakQuestion).toHaveBeenNthCalledWith(2, futurePrompt);
});

test('question listening creates no local learning rows and calls no Gateway', async () => {
  const db = await createNodeTestDatabase() as NodeDatabaseAdapter;
  const fetchSpy = jest.spyOn(global, 'fetch');
  try {
    await getOrCreateLocalProfile(db);
    const count = async (table: string) => db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) AS count FROM ${table};`);
    const tables = ['user_question_notes', 'practice_attempts', 'audio_assets', 'question_learning_records', 'practice_attempt_analyses'];
    const before = await Promise.all(tables.map(count));
    const speech = speechMock([]);
    await playOrStopCurrentQuestion(speech, ACTIVE_QUESTION_VARIANTS[0].prompt_en, false);
    await playOrStopCurrentQuestion(speech, ACTIVE_QUESTION_VARIANTS[0].prompt_en, true);
    expect(await Promise.all(tables.map(count))).toEqual(before);
    expect(fetchSpy).not.toHaveBeenCalled();
  } finally {
    fetchSpy.mockRestore();
    db.db.close();
  }
});
