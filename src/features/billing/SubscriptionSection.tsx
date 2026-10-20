import {SubscriptionSupport} from './SubscriptionTerms';
import {currentSubscription,subscriptionStateCopy} from '../../commerce/billing/billingPresentation';
import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';
import { SubscriptionClient, SubscriptionClientState } from '../../commerce/billing/subscriptionClient';
import { notifyBetaChange } from '../../services/betaParticipationService';
import {ActionButton,ui} from '../../ui/primitives';
import {space} from '../../ui/theme';

const initial: SubscriptionClientState = { status: null, offers: [], pending: false };
export const subscriptionErrorCopy = (error: unknown) => {
  const code = (error as any)?.code ?? (error instanceof Error ? error.message : '');
  if (code === 'PURCHASE_CANCELED') return '결제를 취소했어요.';
  if (code === 'PURCHASE_ACCOUNT_MISMATCH') return '이 구독을 구매한 매일 오픽 계정으로 로그인해 주세요.';
  if (code === 'PURCHASE_RESTORE_REQUIRED') return '구매 복원으로 결제 상태를 확인해 주세요.';
  if (code === 'OFFER_UNAVAILABLE') return '구독 가격이 변경되었거나 이용할 수 없어요. 다시 확인해 주세요.';
  if (code === 'ACCOUNT_CHANGED' || code === 'ACCOUNT_REQUIRED') return '로그인 상태가 바뀌었어요. 현재 계정으로 다시 확인해 주세요.';
  if (code === 'PURCHASE_IN_PROGRESS') return '구매 상태를 확인하고 있어요. 잠시 기다려 주세요.';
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
    catch (error) { if (epoch.current === generation) { setState(initial); setMessage(subscriptionErrorCopy(error)); } }
    finally { if (epoch.current === generation) { running.current = false; setBusy(false); notifyBetaChange(); } }
  };
  useEffect(() => {
    epoch.current++; running.current = false; setState(initial); setBusy(false); setMessage(null);
    client?.clearAccount();
    if (!client || !accountSessionKey) return;
    void run(() => client.restore());
    const generation = epoch.current;
    const updates = client.subscribe(value => { if (epoch.current === generation) setState(value); }, error => {
      if (epoch.current === generation) { setState(initial); setMessage(subscriptionErrorCopy(error)); }
    });
    const foreground = AppState.addEventListener('change', value => { if (value === 'active') void run(() => client.restore()); });
    return () => { epoch.current++; foreground.remove(); updates.remove(); client.clearAccount(); };
  }, [client, accountSessionKey]);
  const status = state.status, current = currentSubscription(status?.subscriptions);
  const canPurchase = !status?.subscriptions.some(s => s.eligible || ['pending','hold','paused'].includes(s.state));

  return <View testID="subscription-section" accessibilityLabel="구독" style={{ gap: space.md }}>
    <Text style={ui.heading}>구독</Text>
    {!accountSessionKey ? <Text style={ui.body}>로그인하면 구독을 확인하고 구매를 복원할 수 있어요.</Text>
      : !client || status?.available === false ? <Text style={ui.body}>구독을 준비 중이에요. 현재는 구매할 수 없어요.</Text>
      : <>
        {current ? <Text style={ui.body}>{subscriptionStateCopy(current)}</Text> : <Text style={ui.body} accessibilityLiveRegion="polite">{busy ? '구독을 확인하고 있어요.' : '이용 가능한 구독을 확인해 주세요.'}</Text>}
        {current && current.expiresAtMs > 0 ? <Text style={ui.body}>만료일: {new Date(current.expiresAtMs).toLocaleDateString('ko-KR')}</Text> : null}
        {current?.acknowledgementPending && current.eligible ? <Text style={ui.muted}>구매 확인을 마무리하고 있어요. 다시 확인하면 이어서 처리돼요.</Text> : null}
        {canPurchase?<Text testID="subscription-profile-purchase-only" style={ui.body}>새 구독은 내 정보에서 연령과 거래조건을 확인한 뒤 진행해 주세요.</Text>:null}
        {status?.available && canPurchase && !state.offers.length && !busy ? <Text style={ui.body}>현재 이용 가능한 구매 상품이 없어요.</Text> : null}
        <ActionButton testID="subscription-restore" label="구매 복원 · 상태 확인" accessibilityLabel="구독 구매 복원" variant="secondary" busy={busy} onPress={() => { if (client) void run(() => client.restore()); }}/>
        {current ? <ActionButton testID="subscription-manage" label="Google Play 구독 관리" accessibilityRole="link" variant="quiet" disabled={busy} onPress={() => {
          const generation=epoch.current;
          void Linking.openURL(`https://play.google.com/store/account/subscriptions?package=com.justspeak.app&sku=${encodeURIComponent(current.productId)}`)
            .catch(() => {if(epoch.current===generation)setMessage('Google Play에서 구독을 관리해 주세요.');});
        }}/> : null}
      </>}
    <SubscriptionSupport/>
    {message ? <Text style={ui.body} accessibilityRole="alert" accessibilityLiveRegion="polite">{message}</Text> : null}
  </View>;
}
