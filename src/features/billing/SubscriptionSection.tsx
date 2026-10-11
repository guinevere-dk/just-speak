import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, Text, View } from 'react-native';
import { SubscriptionClient, SubscriptionClientState, SubscriptionOffer } from '../../commerce/billing/subscriptionClient';
import { notifyBetaChange } from '../../services/betaParticipationService';

const initial: SubscriptionClientState = { status: null, offers: [], pending: false };
const stateCopy = {
  pending: '결제를 기다리고 있어요.', active: '구독을 이용 중이에요.', canceled: '취소한 구독을 만료일까지 이용할 수 있어요.',
  grace: '결제 정보를 확인해 주세요. 현재 구독은 이용할 수 있어요.', hold: '결제 문제로 구독이 일시 중지되었어요.',
  paused: '구독이 일시 중지되었어요.', expired: '구독이 만료되었어요.', revoked: '구독을 이용할 수 없어요.', unknown: '구독 상태를 확인해 주세요.',
};
const periodCopy = (period: string) => {
  const match = /^P(\d+)([DWMY])$/.exec(period);
  if (!match) return '정기 결제';
  const count = Number(match[1]), unit = ({ D: '일', W: '주', M: '개월', Y: '년' } as Record<string, string>)[match[2]];
  return count === 1 ? ({ D: '매일', W: '매주', M: '매월', Y: '매년' } as Record<string, string>)[match[2]] : `${count}${unit}마다`;
};
const errorCopy = (error: unknown) => {
  const code = (error as any)?.code ?? (error instanceof Error ? error.message : '');
  if (code === 'PURCHASE_CANCELED') return '결제를 취소했어요.';
  if (code === 'PURCHASE_ACCOUNT_MISMATCH') return '이 구독을 구매한 VERORY 계정으로 로그인해 주세요.';
  if (code === 'PURCHASE_RESTORE_REQUIRED') return '구매 복원으로 결제 상태를 확인해 주세요.';
  if (code === 'OFFER_UNAVAILABLE') return '구독 가격이 변경되었거나 이용할 수 없어요. 다시 확인해 주세요.';
  return '구독을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.';
};

/** Parent mounts with its real account session key and transport; no learning data, navigation or auth mutation here. */
export function SubscriptionSection({ client, accountSessionKey }: { client: SubscriptionClient | null; accountSessionKey: string | null }) {
  const [state, setState] = useState<SubscriptionClientState>(initial), [busy, setBusy] = useState(false), [message, setMessage] = useState<string | null>(null);
  const epoch = useRef(0), running = useRef(false);
  const run = async (action: () => Promise<SubscriptionClientState>) => {
    if (running.current) return;
    const generation = epoch.current; running.current = true; setBusy(true); setMessage(null);
    try { const value = await action(); if (epoch.current === generation) setState(value); }
    catch (error) { if (epoch.current === generation) { setState(initial); setMessage(errorCopy(error)); } }
    finally { if (epoch.current === generation) { running.current = false; setBusy(false); notifyBetaChange(); } }
  };
  useEffect(() => {
    epoch.current++; running.current = false; setState(initial); setBusy(false); setMessage(null);
    client?.clearAccount();
    if (!client || !accountSessionKey) return;
    void run(() => client.restore());
    const generation = epoch.current;
    const updates = client.subscribe(value => { if (epoch.current === generation) setState(value); }, error => {
      if (epoch.current === generation) { setState(initial); setMessage(errorCopy(error)); }
    });
    const foreground = AppState.addEventListener('change', value => { if (value === 'active') void run(() => client.restore()); });
    return () => { epoch.current++; foreground.remove(); updates.remove(); client.clearAccount(); };
  }, [client, accountSessionKey]);
  const status = state.status, current = status?.subscriptions.find(s => s.eligible) ?? status?.subscriptions[0];
  const canPurchase = !status?.subscriptions.some(s => s.eligible || ['pending','hold','paused'].includes(s.state));
  const purchase = (offer: SubscriptionOffer) => { if (client) void run(() => client.purchase(offer)); };
  return <View accessibilityLabel="구독" style={{ gap: 12 }}>
    <Text style={{ fontSize: 18, fontWeight: '600' }}>구독</Text>
    {!accountSessionKey ? <Text>로그인하면 구독을 확인하고 구매를 복원할 수 있어요.</Text>
      : !client || status?.available === false ? <Text>구독을 준비 중이에요. 현재는 구매할 수 없어요.</Text>
      : <>
        {current ? <Text>{!current.eligible && ['active','canceled','grace'].includes(current.state) ? '구독 상태를 다시 확인해 주세요.' : stateCopy[current.state]}</Text> : <Text>{busy ? '구독을 확인하고 있어요.' : '이용 가능한 구독을 확인해 주세요.'}</Text>}
        {current && current.expiresAtMs > 0 ? <Text>만료일: {new Date(current.expiresAtMs).toLocaleDateString('ko-KR')}</Text> : null}
        {current?.acknowledgementPending && current.eligible ? <Text>구매 확인을 마무리하고 있어요. 다시 확인하면 이어서 처리돼요.</Text> : null}
        {canPurchase && state.offers.map(offer => <View key={`${offer.productId}:${offer.basePlanId}`} style={{ gap: 6 }}>
          <Text>{periodCopy(offer.billingPeriod)} {offer.formattedPrice}</Text>
          <Text>자동으로 갱신되며 Google Play에서 취소할 수 있어요.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="구독 구매" accessibilityState={{ disabled: busy }} disabled={busy}
            onPress={() => purchase(offer)} style={{ paddingVertical: 12 }}><Text>구독하기</Text></Pressable>
        </View>)}
        {status?.available && canPurchase && !state.offers.length && !busy ? <Text>현재 이용 가능한 구매 상품이 없어요.</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="구독 구매 복원" accessibilityState={{ disabled: busy }} disabled={busy}
          onPress={() => { if (client) void run(() => client.restore()); }} style={{ paddingVertical: 12 }}><Text>구매 복원 · 상태 확인</Text></Pressable>
        {current ? <Pressable accessibilityRole="link" onPress={() => {
          void Linking.openURL(`https://play.google.com/store/account/subscriptions?package=com.justspeak.app&sku=${encodeURIComponent(current.productId)}`)
            .catch(() => setMessage('Google Play에서 구독을 관리해 주세요.'));
        }} style={{ paddingVertical: 12 }}><Text>Google Play에서 구독 관리</Text></Pressable> : null}
      </>}
    {message ? <Text accessibilityLiveRegion="polite">{message}</Text> : null}
  </View>;
}
