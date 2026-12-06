import React from 'react';
import { PracticeClassPicker } from '../src/features/goals/PracticeClassPicker';
import { practiceGoal } from '../src/domain/practiceGoal';

let mockSlots: any[] = [], mockCursor = 0, mockEffects: (() => void)[] = [], mockDeps: any[][] = [], mockEffectCursor = 0;
let mockBackground: (value: string) => void;
const mockContext = { goal: practiceGoal(2) as ReturnType<typeof practiceGoal> | null, ready: true, available: true, error: false, save: jest.fn(), reload: jest.fn() };
jest.mock('../src/features/goals/PracticeGoalContext', () => ({ usePracticeGoal: () => mockContext }));
jest.mock('react', () => ({ ...jest.requireActual('react'),
  useState: (value: any) => { const i = mockCursor++; if (!(i in mockSlots)) mockSlots[i] = value; return [mockSlots[i], (next: any) => { mockSlots[i] = typeof next === 'function' ? next(mockSlots[i]) : next; }]; },
  useRef: (value: any) => { const i = mockCursor++; return mockSlots[i] ?? (mockSlots[i] = { current: value }); },
  useMemo: (fn: () => any) => fn(),
  useEffect: (fn: () => void, deps: any[]) => { const i = mockEffectCursor++; if (!mockDeps[i] || deps.some((v, j) => !Object.is(v, mockDeps[i][j]))) { mockDeps[i] = deps; mockEffects.push(fn); } },
}));
jest.mock('react-native', () => ({ Text: 'Text', View: 'View', TouchableOpacity: 'TouchableOpacity', Modal: 'Modal', ScrollView: 'ScrollView',
  useWindowDimensions: () => ({ width: 320, height: 640, fontScale: 1.8 }), findNodeHandle: () => null,
  AccessibilityInfo: { isReduceMotionEnabled: async () => true, addEventListener: () => ({ remove() {} }), setAccessibilityFocus: jest.fn() },
  AppState: { addEventListener: (_: string, fn: any) => { mockBackground = fn; return { remove() {} }; } },
  Animated: { View: 'AnimatedView', Value: class { setValue() {} stopAnimation() {} interpolate() { return 0; } }, timing: () => ({ start: (fn: any) => fn({ finished: true }) }), spring: () => ({ start: (fn: any) => fn({ finished: true }) }) },
  PanResponder: { create: (handlers: any) => ({ panHandlers: handlers }) },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 24, bottom: 24, left: 0, right: 0 }) }));
jest.mock('../src/ui/primitives', () => ({ ActionButton: 'ActionButton', Icon: 'Icon' }));
const nodes = (v: any): any[] => !v || typeof v !== 'object' ? [] : Array.isArray(v) ? v.flatMap(nodes) : [v, ...(v.type === 'Modal' && !v.props.visible ? [] : nodes(v.props?.children))];
let tree: any;
const draw = (props?: Parameters<typeof PracticeClassPicker>[0]) => { mockCursor = mockEffectCursor = 0; tree = PracticeClassPicker(props); mockEffects.splice(0).forEach(fn => fn()); };
const id = (name: string) => nodes(tree).find(node => node.props?.testID === name);
const open = () => { draw(); id('practice-class-open').props.onPress(); draw(); };
beforeEach(() => { mockSlots = []; mockDeps = []; mockEffects = []; mockCursor = mockEffectCursor = 0; mockContext.goal = practiceGoal(2); mockContext.ready = mockContext.available = true; mockContext.save.mockReset().mockResolvedValue(undefined); });

test.each([[1, '기초반'], [2, '초급반'], [3, '중급반'], [4, '고급반']] as const)('the profile shows the full selected class name for class %s', (classId, name) => {
  mockContext.goal = practiceGoal(classId); draw();
  expect(id('practice-class-current').props.children).toBe(name);
  expect(id('practice-class-open').props.accessibilityLabel).toBe(`${name}, 반 변경`);
});

test('the deck opens on the saved class, shows three back cards, and browsing/closing never saves', () => {
  open(); expect(id('practice-class-name').props.children).toBe('초급반');
  expect(id('practice-class-current').props.children).toBe('초급반');
  for (const depth of [1, 2, 3]) expect(id(`practice-class-back-${depth}`)).toBeDefined();
  id('practice-class-next').props.onPress(); draw(); expect(id('practice-class-name').props.children).toBe('중급반');
  expect(id('practice-class-current').props.children).toBe('초급반');
  id('practice-class-close').props.onPress(); draw(); expect(id('practice-class-modal')).toBeUndefined();
  expect(mockContext.save).not.toHaveBeenCalled(); open(); expect(id('practice-class-name').props.children).toBe('초급반');
});
test('horizontal swipe changes one card, vertical movement belongs to scrolling, and all four classes are available', () => {
  open(); const deck = id('practice-class-deck').props;
  const touch = (pageX: number, pageY: number) => ({ nativeEvent: { pageX, pageY, touches: [{}] } });
  deck.onTouchStart(touch(100, 100)); deck.onTouchEnd(touch(115, 150)); draw(); expect(id('practice-class-name').props.children).toBe('초급반');
  deck.onTouchStart(touch(100, 100)); deck.onTouchEnd(touch(25, 105)); deck.onTouchEnd(touch(25, 105)); draw(); expect(id('practice-class-name').props.children).toBe('중급반');
  id('practice-class-next').props.onPress(); draw(); expect(id('practice-class-name').props.children).toBe('고급반');
  id('practice-class-next').props.onPress(); draw(); expect(id('practice-class-name').props.children).toBe('기초반');
});
test('tapping outside cancels without saving and invalidates a cached save callback',()=>{
  open();const save=id('practice-class-save').props.onPress;id('practice-class-dismiss').props.onPress();save();draw();
  expect(mockContext.save).not.toHaveBeenCalled();expect(id('practice-class-modal')).toBeUndefined();
});
test('save is explicit and single-flight; the modal cannot close or change class during its write', async () => {
  let finish!: () => void; mockContext.save.mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  open(); id('practice-class-next').props.onPress(); draw();
  const save = id('practice-class-save').props.onPress; save(); save(); draw();
  expect(mockContext.save).toHaveBeenCalledTimes(1); expect(mockContext.save).toHaveBeenCalledWith(3);
  id('practice-class-close').props.onPress(); id('practice-class-dismiss').props.onPress(); id('practice-class-next').props.onPress(); draw(); expect(id('practice-class-name').props.children).toBe('중급반');
  finish(); await Promise.resolve(); await Promise.resolve(); draw(); expect(id('practice-class-modal')).toBeUndefined();
});
test('a failed save keeps the selected preview for retry and background closes an unsaved deck', async () => {
  mockContext.save.mockRejectedValueOnce(Error('synthetic write failure')); open(); id('practice-class-save').props.onPress();
  await Promise.resolve(); await Promise.resolve(); draw(); expect(id('practice-class-modal')).toBeDefined();
  expect(nodes(tree).some(node => node.props?.accessibilityRole === 'alert')).toBe(true);
  mockBackground('background'); draw(); expect(id('practice-class-modal')).toBeUndefined();
});
test('unselected goals stay unassigned; large text scrolls inside the card while its save action stays outside that scroll', () => {
  mockContext.goal = null; open(); expect(mockContext.save).not.toHaveBeenCalled();
  expect(id('practice-class-current').props.children).toBe('반 선택');
  const scroll = nodes(tree).find(node => node.type === 'ScrollView');
  expect(scroll).toBeDefined(); expect(nodes(scroll).some(node => node.props?.testID === 'practice-class-save')).toBe(false);
  expect(nodes(id('practice-class-front')).some(node => node.props?.testID === 'practice-class-save')).toBe(true);
  expect(id('practice-class-open').props.accessibilityLabel).toBe('연습 목표 선택');
});

test('autoOpenWhenUnset opens once when goal is null and stays closed after dismiss; chip trigger opens modal', () => {
  mockContext.goal = null;
  draw({ autoOpenWhenUnset: true, triggerStyle: 'none' });
  draw({ autoOpenWhenUnset: true, triggerStyle: 'none' });
  expect(id('practice-class-modal')).toBeDefined();
  id('practice-class-close').props.onPress();
  draw({ autoOpenWhenUnset: true, triggerStyle: 'none' });
  draw({ autoOpenWhenUnset: true, triggerStyle: 'none' });
  expect(id('practice-class-modal')).toBeUndefined();

  mockSlots = []; mockDeps = []; mockEffects = [];
  draw({ triggerStyle: 'chip' });
  expect(id('practice-class-chip')).toBeDefined();
  id('practice-class-chip').props.onPress();
  draw({ triggerStyle: 'chip' });
  expect(id('practice-class-modal')).toBeDefined();
});

test('openRequest increments open the modal and show promptText when goal is unselected', () => {
  mockContext.goal = null;
  const prompt = '목표 반을 먼저 선택하면 문장 수와 시간에 맞춰 코칭해 드려요.';
  draw({ triggerStyle: 'none', openRequest: 0, promptText: prompt });
  expect(id('practice-class-modal')).toBeUndefined();
  draw({ triggerStyle: 'none', openRequest: 1, promptText: prompt });
  draw({ triggerStyle: 'none', openRequest: 1, promptText: prompt });
  expect(id('practice-class-modal')).toBeDefined();
  expect(id('practice-class-prompt').props.children).toBe(prompt);
});
