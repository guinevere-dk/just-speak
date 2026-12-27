import {
  PLAY_ORDERS_URL,
  PLAY_REFUND_URL,
  PLAY_SUBSCRIPTIONS_URL,
} from './subscriptionContract';

export const APP_STORE_ORDERS_URL = 'https://apps.apple.com/account/billing';
export const APP_STORE_REFUND_URL = 'https://reportaproblem.apple.com';
export const APP_STORE_SUBSCRIPTIONS_URL = 'https://apps.apple.com/account/subscriptions';

/** Safe check that tolerates Jest mocks omitting React Native's Platform module. */
export function isIosPlatform(): boolean {
  try {
    const rn = require('react-native') as { Platform?: { OS?: string } };
    return rn?.Platform?.OS === 'ios';
  } catch {
    return false;
  }
}

export const IOS_APP_STORE_APP_ID = '6852697944';
export const IOS_APP_STORE_URL = `https://apps.apple.com/app/id${IOS_APP_STORE_APP_ID}`;

export function getIosAppStoreUrl(ascAppId?: string): string {
  const id = (ascAppId ?? IOS_APP_STORE_APP_ID).trim();
  if (/^\d{6,15}$/.test(id)) {
    return `https://apps.apple.com/app/id${id}`;
  }
  return IOS_APP_STORE_URL;
}

export interface StorePlatformCopy {
  readonly storeName: string;
  readonly buyButtonLabel: string;
  readonly openStoreLabel: string;
  readonly updateInStoreLabel: string;
  readonly checkStoreLabel: string;
  readonly updateStartFailedLabel: string;
  readonly openStoreFailedLabel: string;
  readonly ordersUrl: string;
  readonly refundUrl: string;
  readonly subscriptionsUrl: string;
  readonly orderIdHint: string;
  readonly socialLoginHint: string;
  readonly authCancelledCopy: string;
}

const IOS_COPY: StorePlatformCopy = Object.freeze({
  storeName: 'App Store',
  buyButtonLabel: 'App Store에서 구매하기',
  openStoreLabel: 'App Store 열기',
  updateInStoreLabel: 'App Store에서 업데이트',
  checkStoreLabel: 'App Store에서 확인해 주세요.',
  updateStartFailedLabel: '업데이트를 시작하지 못했어요. App Store에서 확인해 주세요.',
  openStoreFailedLabel: 'App Store를 열지 못했어요.',
  ordersUrl: APP_STORE_ORDERS_URL,
  refundUrl: APP_STORE_REFUND_URL,
  subscriptionsUrl: APP_STORE_SUBSCRIPTIONS_URL,
  orderIdHint: 'App Store 주문번호',
  socialLoginHint: 'Apple 로그인',
  authCancelledCopy: '로그인을 취소했어요.',
});

const ANDROID_COPY: StorePlatformCopy = Object.freeze({
  storeName: 'Google Play',
  buyButtonLabel: 'Google Play에서 구매하기',
  openStoreLabel: 'Play 스토어 열기',
  updateInStoreLabel: 'Play 스토어에서 업데이트',
  checkStoreLabel: 'Play 스토어에서 확인해 주세요.',
  updateStartFailedLabel: '업데이트를 시작하지 못했어요. Play 스토어에서 확인해 주세요.',
  openStoreFailedLabel: 'Play 스토어를 열지 못했어요.',
  ordersUrl: PLAY_ORDERS_URL,
  refundUrl: PLAY_REFUND_URL,
  subscriptionsUrl: PLAY_SUBSCRIPTIONS_URL,
  orderIdHint: 'Google Play 주문번호(GPA)',
  socialLoginHint: 'Google 로그인',
  authCancelledCopy: 'Google 로그인을 취소했어요.',
});

export function getStorePlatformCopy(ios: boolean = isIosPlatform()): StorePlatformCopy {
  return ios ? IOS_COPY : ANDROID_COPY;
}
