import React from 'react';
import { AccountStatusHeader } from '../../src/features/profile/AccountStatusHeader';

jest.mock('react-native', () => ({
  Text: 'Text',
  View: 'View',
  Image: 'Image',
  TouchableOpacity: 'TouchableOpacity',
  ActivityIndicator: 'Spinner',
  StyleSheet: { create: (s: any) => s },
  useWindowDimensions: () => ({ width: 320, fontScale: 1.4 }),
}));
jest.mock('../../src/components/ui', () => ({ AppButton: 'AppButton' }));

const nodes = (v: any): any[] =>
  !v || typeof v !== 'object' ? [] : Array.isArray(v) ? v.flatMap(nodes) : [v, ...nodes(v.props?.children)];
const id = (tree: any, name: string) => nodes(tree).find(v => v.props?.testID === name);

test('header distinguishes known zero, loading dash, unknown and explicit retry without inventing a grant', () => {
  const retry = jest.fn();
  const identity = { displayName: 'Synthetic long learner name', email: 'synthetic-long-address@example.invalid' };
  let tree = AccountStatusHeader({
    identity,
    allowance: { plan: 'free', total: 3, remaining: 0, exhausted: true, renewsAtMs: 1 },
  });
  expect(id(tree, 'learning-feedback-count').props.children[0]).toBe(0);
  expect(id(tree, 'learning-account-name').props.numberOfLines).toBe(1);
  expect(id(tree, 'learning-account-name').props.children).toBe('매일 오픽');
  expect(nodes(tree).some(n => n.props?.children === identity.email || n.props?.children === identity.displayName)).toBe(false);
  expect(id(tree, 'learning-account-email')).toBeUndefined();
  expect(id(tree, 'learning-login')).toBeUndefined();

  tree = AccountStatusHeader({ identity, loading: true });
  expect(id(tree, 'learning-feedback-loading')).toBeUndefined();
  expect(id(tree, 'learning-feedback-count').props.children[0]).toBe('—');
  expect(id(tree, 'learning-account-allowance').props.accessibilityLabel).toBe('AI 코칭 횟수 확인 중');

  tree = AccountStatusHeader({ identity, error: true, onRetry: retry });
  expect(id(tree, 'learning-feedback-count').props.children[0]).toBe('—');
  expect(retry).not.toHaveBeenCalled();
  id(tree, 'learning-feedback-retry').props.onPress();
  expect(retry).toHaveBeenCalledTimes(1);
});

test('unaccepted service notice is explicit and never accepts consent by rendering the header', () => {
  const open = jest.fn();
  let tree = AccountStatusHeader({ identity: { email: null }, needsConsent: true, onOpenProfile: open });
  expect(open).not.toHaveBeenCalled();
  expect(id(tree, 'learning-feedback-count').props.children[0]).toBe('—');
  id(tree, 'learning-feedback-open-profile').props.onPress();
  expect(open).toHaveBeenCalledTimes(1);

  tree = AccountStatusHeader({ identity: null });
  expect(id(tree, 'learning-account-name').props.children).toBe('매일 오픽');
  expect(id(tree, 'learning-feedback-count').props.children[0]).toBe('—');
});

test('loading/hydrating hides stale numbers and renders dash placeholder instead of flashing old counts', () => {
  const tree = AccountStatusHeader({
    loading: true,
    allowance: { plan: 'free', total: 3, remaining: 8, exhausted: false, renewsAtMs: 1 },
  });
  expect(id(tree, 'learning-feedback-loading')).toBeUndefined();
  expect(id(tree, 'learning-feedback-count').props.children[0]).toBe('—');
  expect(id(tree, 'learning-account-allowance').props.accessibilityLabel).toBe('AI 코칭 횟수 확인 중');
});

test('showAllowanceBadge=false hides the AI coaching badge while preserving brand header', () => {
  const tree = AccountStatusHeader({
    showAllowanceBadge: false,
    allowance: { plan: 'free', total: 3, remaining: 3, exhausted: false, renewsAtMs: 1 },
  });
  expect(id(tree, 'learning-account-name').props.children).toBe('매일 오픽');
  expect(id(tree, 'learning-account-allowance')).toBeUndefined();
});

test('credit packs show a persistent remaining count and announce free/purchased split and holds without a monthly denominator', () => {
  const tree = AccountStatusHeader({
    allowance: {
      model: 'credit-packs',
      plan: 'paid',
      total: 33,
      remaining: 7,
      freeRemaining: 2,
      purchasedRemaining: 5,
      reserved: 1,
      available: 6,
      refundDebt: 0,
      exhausted: false,
      renewsAtMs: 1,
    },
  });
  expect(id(tree, 'learning-account-allowance').props.accessibilityLabel).toBe('AI 코칭 7회 남음, 무료 2회, 구매 5회, 1회 처리 중');
  expect(id(tree, 'learning-feedback-count').props.children[0]).toBe(7);
  expect(id(tree, 'learning-feedback-count').props.children[1].props.children).toBe('회');
});
