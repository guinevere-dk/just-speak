import React from 'react';
import fs from 'fs';
import path from 'path';
import { layoutForWindow } from '../src/ui/theme';
import { REPORTED_QUESTIONS } from '../src/data/questions/reported';
import { QuestionMetadata } from '../src/ui/QuestionMetadata';
import { ActionButton, PageScroll, SafeWindow, Screen } from '../src/ui/primitives';

let mockWidth = 320;
let mockFontScale = 1;
let mockKeyboard = false;
jest.mock('react', () => ({ ...jest.requireActual('react'), useState: (value: unknown) => [value, jest.fn()], useEffect: jest.fn() }));
jest.mock('react-native', () => ({
  useWindowDimensions: () => ({ width: mockWidth, height: 640, fontScale: mockFontScale }),
  Keyboard: { isVisible: () => mockKeyboard }, Platform: { OS: 'android' },
  KeyboardAvoidingView: 'KeyboardAvoidingView', View: 'View', ScrollView: 'ScrollView',
  Text: 'Text', TouchableOpacity: 'TouchableOpacity', ActivityIndicator: 'ActivityIndicator',
  StyleSheet: { create: (styles: unknown) => styles },
}));
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: 'SafeAreaView' }));
jest.mock('@expo/vector-icons/Feather', () => 'Feather');

test.each([320, 360, 412, 600, 840, 1200])('window %i keeps a bounded single column', width => {
  mockWidth = width;
  const layout = layoutForWindow(width);
  expect(layout.readingMax).toBeLessThanOrEqual(680);
  expect(layout.focusMax).toBeLessThanOrEqual(560);
  const screen = Screen({ children: null });
  expect(screen.props.style).toContainEqual({ maxWidth: 680 });
  expect(layout.wide).toBe(width >= 600);
  expect(width - layout.gutter * 2).toBeGreaterThanOrEqual(288);
});

test('narrow windows and enlarged text stack topic controls', () => {
  expect(layoutForWindow(320).stack).toBe(true);
  expect(layoutForWindow(412, 1.5).stack).toBe(true);
  expect(layoutForWindow(412, 1).stack).toBe(false);
});

test.each([320,360,600])('policy reading primitives at %idp and 180%% text retain scrolling and untruncated actions',width=>{
 mockWidth=width;mockFontScale=1.8;
 try{
  expect(layoutForWindow(width,1.8).stack).toBe(true);
  const scroll=PageScroll({children:null});expect(scroll.type).toBe('ScrollView');
  const action=ActionButton({label:'안내 확인 후 계속'});
  const nodes=(v:any):any[]=>Array.isArray(v)?v.flatMap(nodes):v?.props?[v,...nodes(v.props.children)]:[];
  const labels=nodes(action).filter(n=>n.type==='Text');expect(labels.length).toBeGreaterThan(0);
  for(const label of labels)expect(label.props.numberOfLines).toBeUndefined();
 }finally{mockFontScale=1;}
});

test('insets belong to the root, and IME does not get an extra bottom inset', () => {
  mockKeyboard = false;
  expect(SafeWindow({ children: null }).props.edges).toEqual(['top', 'left', 'right', 'bottom']);
  mockKeyboard = true;
  expect(SafeWindow({ children: null }).props.edges).toEqual(['top', 'left', 'right']);
  expect(SafeWindow({ children: null }).props.children.props.behavior).toBe('height');
  expect(Screen({ children: null }).type).toBe('View');
  expect(PageScroll({ children: null }).props.keyboardShouldPersistTaps).toBe('handled');
});

test('busy primary actions prevent press and communicate state', () => {
  const action = ActionButton({ label: '답변 제출', busy: true });
  expect(action.props.disabled).toBe(true);
  expect(action.props.accessibilityState).toMatchObject({ disabled: true, busy: true });
});

test('production screens have no decorative pictographic emoji or core safe-area imports', () => {
  const uiDir = path.resolve(__dirname, '../src/components/ui');
  const uiFiles = fs.readdirSync(uiDir).filter(f => f.endsWith('.tsx')).map(f => `src/components/ui/${f}`);
  const files = ['App.tsx', ...uiFiles, ...['home/HomeScreen', 'home/DailyRetentionStrip', 'story/InitialStoryScreen', 'notes/NotesListScreen',
    'notes/NoteDetailScreen', 'practice/TenReadScreen', 'practice/RecallSpeakingScreen',
    'settings/SettingsScreen', 'settings/AiDataDisclosure', 'expressions/ExpressionsScreen'].map(f => `src/features/${f}.tsx`)];
  for (const file of files) {
    const source = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
    expect(source).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(source).not.toMatch(/import\s*\{[^}]*SafeAreaView[^}]*\}\s*from\s*'react-native'/);
  }
});

test('QuestionMetadata keeps topic and task badges untruncated and tightens source link in compact mode', () => {
  const entry = REPORTED_QUESTIONS.find(e => e.type === 'change_over_time')!;
  const family = { id: `fam_${entry.key}`, topic: entry.topic, title_ko: '과거와 현재 교통수단의 차이', task_type: entry.type, version: 1 } as any;
  const variant = { id: `var_${entry.key}_1`, family_id: family.id, variant_version: 1, prompt_en: entry.prompt, meaning_ko: '...' } as any;
  const el = QuestionMetadata({ family, variant, title: family.title_ko, compact: true });
  const flatten = (v: any): any[] => {
    if (!v || typeof v !== 'object') return [];
    if (Array.isArray(v)) return v.flatMap(flatten);
    if (typeof v.type === 'function') return [v, ...flatten(v.type(v.props))];
    if (v.type && typeof v.type === 'object' && typeof v.type.render === 'function') {
      return [v, ...flatten(v.type.render(v.props, v.ref))];
    }
    return [v, ...flatten(v.props?.children)];
  };
  const all = flatten(el);
  const taskBadge = all.find(n => n.type === 'Text' && n.props?.children === '시간에 따른 변화');
  expect(taskBadge).toBeDefined();
  expect(taskBadge.props.style?.flexShrink).toBeUndefined();
  expect(taskBadge.props.numberOfLines).toBeUndefined();
  const titleBadge = all.find(n => n.type === 'Text' && n.props?.children === '과거와 현재 교통수단의 차이');
  expect(titleBadge.props.numberOfLines).toBe(1);
  expect(titleBadge.props.style).toContainEqual({ flexShrink: 1 });
  const sourceBtn = all.find(n => n.props?.accessibilityRole === 'link');
  expect(sourceBtn).toBeDefined();
  expect(sourceBtn.props.style).toContainEqual({ minHeight: 28 });
  expect(sourceBtn.props.hitSlop).toEqual({ top: 10, bottom: 10, left: 8, right: 8 });
});
