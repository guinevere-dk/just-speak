jest.mock('../src/features/settings/AppUpdateSection',()=>({useAppUpdates:()=>({state:{phase:'idle',notify:false},service:{update:jest.fn(async()=>{}),check:jest.fn(async()=>{})}}),AppUpdateNotice:'AppUpdateNotice'}));
jest.mock('../src/features/story/SubmissionRecoveryPanel',()=>({SubmissionRecoveryPanel:'SubmissionRecoveryPanel'}));
import React from 'react';
import { AppContent } from '../App';
import { createNodeTestDatabase, NodeDatabaseAdapter } from '../src/data/nodeDatabase';
import { getDatabase } from '../src/data/database';
import { getOrCreateLocalProfile } from '../src/data/repository';
import { QUESTION_CATALOG } from '../src/data/questions';
import { discoveryKey } from '../src/services/questionDiscoveryState';
import { loadTopicPreferences } from '../src/data/topicPreferences';
import { completeFeedbackReveal } from '../src/services/feedbackRevealService';

jest.mock('react', () => ({ ...jest.requireActual('react'), useState: jest.fn(), useRef: jest.fn(), useEffect: jest.fn(), useCallback: (fn: unknown) => fn }));
jest.mock('react-native', () => ({ Platform:{OS:'web'},NativeModules:{}, StyleSheet: { create: (styles: unknown) => styles }, useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1 }), ActivityIndicator: 'ActivityIndicator', StatusBar: 'StatusBar', Text: 'Text', TouchableOpacity: 'TouchableOpacity', View: 'View', BackHandler: { addEventListener: jest.fn(() => ({ remove() {} })), exitApp: jest.fn() } }));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaProvider: 'SafeAreaProvider' }));
jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('@expo/vector-icons/Feather', () => ({ font: {} }));
jest.mock('../src/ui/primitives', () => ({ Screen: 'Screen', ScreenHeader: 'ScreenHeader', PageScroll: 'PageScroll', Icon: 'Icon', SafeWindow: 'SafeWindow', ui: {} }));
jest.mock('../src/data/database', () => ({ getDatabase: jest.fn() }));
jest.mock('../src/data/repository', () => ({ ...jest.requireActual('../src/data/repository'), reconcileAudioAssets: jest.fn(async () => undefined) }));
jest.mock('../src/services/fileStorage', () => ({ FileStorageService: { checkFileExists: jest.fn(async () => true) } }));
jest.mock('../src/services/questionSpeechService', () => ({ QuestionSpeechService: { stopQuestionSpeech: jest.fn(async () => undefined) } }));
jest.mock('../src/services/audioService', () => ({ AudioService: { stopPlayback: jest.fn() } }));
jest.mock('../src/services/betaParticipationService', () => ({ syncBetaCompletions: jest.fn(async () => undefined) }));
jest.mock('../src/features/settings/useBetaActivation', () => ({ useBetaActivation: () => null }));
jest.mock('../src/features/story/InitialStoryScreen', () => ({ InitialStoryScreen: 'InitialStoryScreen' }));
jest.mock('../src/features/story/SpeakingFeedbackRevealModal', () => ({ SpeakingFeedbackRevealModal: 'SpeakingFeedbackRevealModal' }));
jest.mock('../src/features/notes/NotesListScreen', () => ({ NotesListScreen: 'NotesListScreen' }));
jest.mock('../src/features/notes/NoteDetailScreen', () => ({ NoteDetailScreen: 'NoteDetailScreen' }));
jest.mock('../src/features/expressions/ExpressionsScreen', () => ({ ExpressionsScreen: 'ExpressionsScreen' }));
jest.mock('../src/features/profile/ProfileScreen',()=>({ProfileScreen:'ProfileScreen'}));
jest.mock('../src/features/settings/SettingsScreen', () => ({ SettingsScreen: 'SettingsScreen' }));
jest.mock('../src/features/settings/BetaParticipationSection', () => ({ BetaParticipationSection: 'BetaParticipationSection' }));
jest.mock('../src/features/settings/BetaAccessSection', () => ({ BetaAccessSection: 'BetaAccessSection' }));
jest.mock('../src/features/settings/QualityImprovementSection', () => ({ QualityImprovementSection: 'QualityImprovementSection' }));
jest.mock('../src/features/settings/AiDataDisclosure', () => ({ useAiDisclosure: () => ({ notice: null }) }));
jest.mock('../src/services/aiDataDisclosure', () => ({ aiDataDisclosure: { readVersion: jest.fn(async () => null) } }));
const RealSettingsScreen = jest.requireActual('../src/features/settings/SettingsScreen').SettingsScreen;
jest.mock('expo-sqlite/kv-store', () => ({ __esModule: true, default: { getItemAsync: jest.fn(), setItemAsync: jest.fn() } }));
const kv = require('expo-sqlite/kv-store').default;

/** Executes AppContent and its handlers/effects with deterministic hook slots; native child screens are stubbed. */
class AppHarness {
  private slots: any[] = [];
  private dependencies: any[][] = [];
  private effects: (() => void)[] = [];
  private cursor = 0;
  private effectCursor = 0;
  tree: React.ReactNode;
  constructor(private component: () => React.ReactNode = AppContent) {}
  render() {
    this.cursor = 0; this.effectCursor = 0;
    (React.useState as jest.Mock).mockImplementation((initial: any) => {
      const i = this.cursor++; if (!(i in this.slots)) this.slots[i] = initial;
      return [this.slots[i], (next: any) => { this.slots[i] = typeof next === 'function' ? next(this.slots[i]) : next; }];
    });
    (React.useRef as jest.Mock).mockImplementation((initial: any) => {
      const i = this.cursor++; if (!(i in this.slots)) this.slots[i] = { current: initial }; return this.slots[i];
    });
    (React.useEffect as jest.Mock).mockImplementation((fn: () => void, deps: any[]) => {
      const i = this.effectCursor++, previous = this.dependencies[i];
      if (!previous || deps.some((v, j) => !Object.is(v, previous[j]))) { this.dependencies[i] = deps; this.effects.push(fn); }
    });
    this.tree = this.component();
    const effects = this.effects.splice(0); effects.forEach(fn => fn());
    return this;
  }
  async settle() {
    for (let i = 0; i < 15; i++) { await new Promise(done => setImmediate(done)); this.render(); }
    return this;
  }
  all(node: React.ReactNode = this.tree): React.ReactElement<any>[] {
    if (!React.isValidElement(node)) return [];
    const element = node as React.ReactElement<any>;
    return [element, ...React.Children.toArray(element.props.children).flatMap(n => this.all(n))];
  }
  find(type: string) { return this.all().find(n => n.type === type)!; }
  id(id: string) { return this.all().find(n => n.props.testID === id); }
}
let db: NodeDatabaseAdapter, values: Map<string, string>;
beforeEach(async () => {
  db = await createNodeTestDatabase() as NodeDatabaseAdapter; values = new Map();
  (getDatabase as jest.Mock).mockResolvedValue(db);
  kv.getItemAsync.mockReset().mockImplementation(async (key: string) => values.get(key) ?? null);
  kv.setItemAsync.mockReset().mockImplementation(async (key: string, value: string) => { values.set(key, value); });
});
afterEach(() => db.db.close());
async function submit(userId: string, variantId: string, recordId = 'submitted') {
  const variant = QUESTION_CATALOG.variants.find(v => v.id === variantId)!;
  const noteId = 'note_' + recordId;
  await db.runAsync('INSERT INTO user_question_notes VALUES(?,?,?,?,?)', [noteId, userId, variant.family_id, 't', 't']);
  await db.runAsync('INSERT INTO question_learning_records VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', [recordId, noteId, variant.id, null, null, null, null, 'committed', '{}', '{}', 't', 't']);
  return noteId;
}
test('App boot uses starter once and real next handler persists diverse Family before display; tab return is not a visit', async () => {
  const app = await new AppHarness().render().settle();
  expect(app.find('InitialStoryScreen').props.variant.id).toBe('var_travel_desc_1');
  const initialFamily = app.find('InitialStoryScreen').props.family.id;
  app.find('InitialStoryScreen').props.onNextQuestion(); await app.settle();
  expect(app.find('InitialStoryScreen').props.family.id).not.toBe(initialFamily);
  const state = [...values.values()][0];
  app.id('tab-notes')!.props.onPress(); await app.settle();
  app.id('tab-speaking')!.props.onPress(); await app.settle();
  expect([...values.values()][0]).toBe(state);
  const restart = await new AppHarness().render().settle();
  expect(restart.find('InitialStoryScreen').props.variant.id).toBe(app.find('InitialStoryScreen').props.variant.id);
});
test('App persistence failure retains old screen, disables recording and offers retry', async () => {
  const app = await new AppHarness().render().settle(); const id = app.find('InitialStoryScreen').props.variant.id;
  kv.setItemAsync.mockRejectedValueOnce(Error('disk full'));
  app.find('InitialStoryScreen').props.onNextQuestion(); await app.settle();
  expect(app.find('InitialStoryScreen').props.variant.id).toBe(id);
  expect(app.find('InitialStoryScreen').props.discoveryBusy).toBe(true);
  expect(app.id('discovery-retry')).toBeDefined();
  app.id('discovery-retry')!.props.onPress(); await app.settle();
  expect(app.find('InitialStoryScreen').props.discoveryBusy).toBe(false);
  expect(app.find('InitialStoryScreen').props.variant.id).not.toBe(id);
});
test('App pending reveal cold boot does not allocate behind modal; completion routes exact Answer Note, discovery resumes on return', async () => {
  const user = await getOrCreateLocalProfile(db);
  const noteId = await submit(user.id, 'var_travel_desc_1');
  await db.runAsync('INSERT INTO feedback_reveal_state VALUES(?,?,NULL,NULL,?,?)', ['submitted', 0, 't', 't']);
  const app = await new AppHarness().render().settle();
  expect(app.find('SpeakingFeedbackRevealModal').props.pending).toEqual({ noteId, recordId: 'submitted' });
  expect(app.find('InitialStoryScreen')).toBeUndefined(); expect(kv.setItemAsync).not.toHaveBeenCalled();
  await completeFeedbackReveal(db, 'submitted', 0);
  app.find('SpeakingFeedbackRevealModal').props.onCompleted(noteId, 'submitted'); await app.settle();
  expect(app.find('NoteDetailScreen').props.learningRecordId).toBe('submitted'); expect(kv.setItemAsync).not.toHaveBeenCalled();
  app.id('tab-speaking')!.props.onPress(); await app.settle();
  expect(app.find('InitialStoryScreen').props.family.id).not.toBe('fam_travel_desc');
});
test('App submit handler retains current host throughout coaching and before-record revalidation excludes committed Family', async () => {
  const app = await new AppHarness().render().settle();
  const user = await getOrCreateLocalProfile(db); const speaking = app.find('InitialStoryScreen');
  const noteId = await submit(user.id, speaking.props.variant.id);
  await expect(speaking.props.beforeRecord()).rejects.toThrow('QUESTION_NO_LONGER_DISCOVERABLE'); await app.settle();
  expect(app.find('InitialStoryScreen').props.family.id).not.toBe(speaking.props.family.id);
  const current = app.find('InitialStoryScreen');
  const nextNote = await submit(user.id, current.props.variant.id, 'second');
  await db.runAsync('INSERT INTO feedback_reveal_state VALUES(?,?,NULL,NULL,?,?)', ['second', 0, 't', 't']);
  const state = values.get(discoveryKey(user.id));
  current.props.onStorySaved(nextNote, 'second'); await app.settle();
  expect(app.find('InitialStoryScreen').props.variant.id).toBe(current.props.variant.id);
  expect(app.find('InitialStoryScreen').props.active).toBe(false); expect(values.get(discoveryKey(user.id))).toBe(state);
  expect(app.find('SpeakingFeedbackRevealModal').props.pending.recordId).toBe('second');
  expect(noteId).toBe('note_submitted');
});
test('App exhausted pool renders explicit topic/review actions and no question fallback', async () => {
  const user = await getOrCreateLocalProfile(db);
  const families = QUESTION_CATALOG.families.filter(f => f.selection_status === 'active');
  for (const family of families) await submit(user.id, QUESTION_CATALOG.variants.find(v => v.family_id === family.id)!.id, family.id);
  const app = await new AppHarness().render().settle();
  expect(app.find('InitialStoryScreen')).toBeUndefined(); expect(app.id('discovery-exhausted')).toBeDefined();
  app.id('discovery-review')!.props.onPress(); await app.settle(); expect(app.find('NotesListScreen').props.active).toBe(true);
  app.id('tab-speaking')!.props.onPress(); await app.settle();
  app.id('discovery-topics')!.props.onPress(); await app.settle(); expect(app.find('SettingsScreen').props.active).toBe(true);
});
test('App topic preference handler selects only requested topics, one remaining Family disables alternatives', async () => {
  const app = await new AppHarness().render().settle();
  app.id('tab-profile')!.props.onPress();await app.settle();app.find('ProfileScreen').props.onSettings();await app.settle();
  await app.find('SettingsScreen').props.onPreferenceChange({ mode: 'CUSTOM', selectedTopicIds: ['music'] }); await app.settle();
  expect(app.find('InitialStoryScreen').props.family.topic).toBe('music');
  const user = await getOrCreateLocalProfile(db);
  const music = QUESTION_CATALOG.families.filter(f => f.topic === 'music');
  const currentFamily = app.find('InitialStoryScreen').props.family.id;
  for (const f of music.filter(f => f.id !== currentFamily)) await submit(user.id, QUESTION_CATALOG.variants.find(v => v.family_id === f.id)!.id, f.id);
  app.id('tab-notes')!.props.onPress(); await app.settle(); app.id('tab-speaking')!.props.onPress(); await app.settle();
  expect(app.find('InitialStoryScreen').props.hasAlternative).toBe(false);
});

test('wordbook source opens exact owned record; screen and Android Back return to mounted wordbook', async () => {
  const user = await getOrCreateLocalProfile(db);
  const noteId = await submit(user.id, 'var_travel_desc_1', 'older');
  await db.runAsync('INSERT INTO question_learning_records SELECT ?,note_id,question_variant_id,audio_asset_id,answer_version_id,practice_session_id,practice_attempt_id,transcript_raw,answer_generation_json,practice_analysis_json,created_at,completed_at FROM question_learning_records WHERE id=?', ['newer', 'older']);
  const app = await new AppHarness().render().settle();
  app.id('tab-vocabulary')!.props.onPress(); await app.settle();
  const wordbook = app.find('ExpressionsScreen');
  const source = { noteId, recordId: 'older' };
  wordbook.props.onOpenSource(source); await app.settle();
  expect(app.find('NoteDetailScreen').props.learningRecordId).toBe('older');
  app.find('NoteDetailScreen').props.onBack(); await app.settle();
  expect(app.find('ExpressionsScreen').props.active).toBe(true);
  expect(app.find('ExpressionsScreen').key).toBe(wordbook.key);
  app.find('ExpressionsScreen').props.onOpenSource(source); await app.settle();
  const back = require('react-native').BackHandler.addEventListener.mock.calls.at(-1)[1];
  expect(back()).toBe(true); await app.settle();
  expect(app.find('ExpressionsScreen').props.active).toBe(true);
  expect(app.find('NoteDetailScreen')).toBeUndefined();
  expect(require('react-native').BackHandler.exitApp).not.toHaveBeenCalled();
  expect(await db.getFirstAsync('SELECT COUNT(*) count FROM practice_attempts')).toEqual({ count: 0 });
});
test('wordbook missing, mismatched and foreign source stay on wordbook without latest-record fallback', async () => {
  const user = await getOrCreateLocalProfile(db);
  const noteId = await submit(user.id, 'var_travel_desc_1', 'owned');
  const app = await new AppHarness().render().settle();
  app.id('tab-vocabulary')!.props.onPress(); await app.settle();
  for (const source of [{ noteId, recordId: 'gone' }, { noteId: 'wrong-note', recordId: 'owned' }]) {
    app.find('ExpressionsScreen').props.onOpenSource(source); await app.settle();
    expect(app.find('ExpressionsScreen').props.active).toBe(true);
    expect(app.find('ExpressionsScreen').props.sourceError).toContain('찾을 수 없어요');
    expect(app.find('NoteDetailScreen')).toBeUndefined();
  }
  // Current-user ownership is part of getAnswerItems' join, even when an ID still exists.
  await db.runAsync('INSERT INTO local_profiles VALUES(?,?,?,?)', [user.id + '_other', 'Other user', 't', 't']);
  await db.runAsync('UPDATE user_question_notes SET user_id=? WHERE id=?', [user.id + '_other', noteId]);
  app.find('ExpressionsScreen').props.onOpenSource({ noteId, recordId: 'owned' }); await app.settle();
  expect(app.find('ExpressionsScreen').props.active).toBe(true);
  expect(app.find('ExpressionsScreen').props.sourceError).toContain('찾을 수 없어요');
});
test('wordbook source pending reveal routes through Speaking before the exact answer, then Back returns', async () => {
  const user = await getOrCreateLocalProfile(db);
  const noteId = await submit(user.id, 'var_travel_desc_1', 'pending-source');
  const app = await new AppHarness().render().settle();
  app.id('tab-vocabulary')!.props.onPress(); await app.settle();
  await db.runAsync('INSERT INTO feedback_reveal_state VALUES(?,?,NULL,NULL,?,?)', ['pending-source', 0, 't', 't']);
  app.find('ExpressionsScreen').props.onOpenSource({ noteId, recordId: 'pending-source' }); await app.settle();
  expect(app.find('SpeakingFeedbackRevealModal').props.pending).toEqual({ noteId, recordId: 'pending-source' });
  expect(app.find('NoteDetailScreen')).toBeUndefined();
  app.id('tab-notes')!.props.onPress(); await app.settle();
  expect(app.find('NoteDetailScreen')).toBeUndefined();
  await completeFeedbackReveal(db, 'pending-source', 0);
  app.find('SpeakingFeedbackRevealModal').props.onCompleted(noteId, 'pending-source'); await app.settle();
  expect(app.find('NoteDetailScreen').props.learningRecordId).toBe('pending-source');
  app.find('NoteDetailScreen').props.onBack(); await app.settle();
  expect(app.find('ExpressionsScreen').props.active).toBe(true);
});

test.each(['preferences', 'discovery'] as const)('Settings receives %s persistence failure and retry preserves discovery history', async failure => {
  const app = await new AppHarness().render().settle();
  const user = await getOrCreateLocalProfile(db);
  app.id('tab-profile')!.props.onPress(); await app.settle();app.find('ProfileScreen').props.onSettings();await app.settle();
  const oldVariant = app.find('InitialStoryScreen').props.variant.id;
  const oldHistory = values.get(discoveryKey(user.id));
  const previous = app.find('SettingsScreen').props.preferences;
  const next = { mode: 'CUSTOM', selectedTopicIds: ['music'] };
  const error = Error('disk full');
  if (failure === 'preferences') jest.spyOn(db, 'runAsync').mockRejectedValueOnce(error);
  else kv.setItemAsync.mockRejectedValueOnce(error);
  await expect(app.find('SettingsScreen').props.onPreferenceChange(next)).rejects.toBe(error);
  await app.settle();
  expect(app.find('SettingsScreen').props.active).toBe(true);
  expect(app.find('InitialStoryScreen').props.variant.id).toBe(oldVariant);
  expect(values.get(discoveryKey(user.id))).toBe(oldHistory);
  expect(app.find('InitialStoryScreen').props.discoveryBusy).toBe(true);
  expect(await loadTopicPreferences(db, user.id)).toEqual(failure === 'preferences' ? previous : next);
  if (failure === 'discovery') {
    kv.setItemAsync.mockRejectedValueOnce(error);
    app.id('discovery-retry')!.props.onPress(); await app.settle();
    expect(values.get(discoveryKey(user.id))).toBe(oldHistory);
    expect(app.find('InitialStoryScreen').props.discoveryBusy).toBe(true);
  }
  await app.find('SettingsScreen').props.onPreferenceChange(next); await app.settle();
  expect(app.find('InitialStoryScreen').props.family.topic).toBe('music');
  expect(app.find('InitialStoryScreen').props.discoveryBusy).toBe(false);
  const restart = await new AppHarness().render().settle();
  expect(restart.find('InitialStoryScreen').props.variant.id).toBe(app.find('InitialStoryScreen').props.variant.id);
});

test('Settings displays failed topic application, enables explicit retry and clears error after success', async () => {
  const onPreferenceChange = jest.fn().mockRejectedValueOnce(Error('disk full')).mockResolvedValueOnce(undefined);
  const settings = new AppHarness(() => RealSettingsScreen({
    db, userId: 'test', onBack() {}, active: true,
    preferences: { mode: 'ALL_TOPICS', selectedTopicIds: [] },
    activeFamilies: QUESTION_CATALOG.families, onPreferenceChange,
  })).render();
  settings.id('settings-section-topics')!.props.onPress(); await settings.settle();
  settings.id('settings-topic-music')!.props.onPress(); await settings.settle();
  expect(settings.all().some(node => node.props.children === '주제 선택을 적용하지 못했어요. 다시 시도해 주세요.')).toBe(true);
  expect(settings.id('settings-topic-music')!.props.disabled).toBe(false);
  expect(onPreferenceChange).toHaveBeenCalledTimes(1);
  settings.id('settings-topic-music')!.props.onPress(); await settings.settle();
  expect(onPreferenceChange).toHaveBeenCalledTimes(2);
  expect(settings.all().some(node => node.props.children === '주제 선택을 적용하지 못했어요. 다시 시도해 주세요.')).toBe(false);
});

test('Android startup with unavailable ownership probe fails before any legacy database read',async()=>{
  const platform=require('react-native').Platform;platform.OS='android';
  try{
    (getDatabase as jest.Mock).mockClear();await new AppHarness().render().settle();
    expect(getDatabase).not.toHaveBeenCalled();
  }finally{platform.OS='web';}
});
