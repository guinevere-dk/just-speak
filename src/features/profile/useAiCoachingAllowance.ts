import { useEffect, useState } from 'react';
import type { AccountExperienceHandle } from '../../accounts/accountExperience';
import type { AllowanceView } from '../../commerce/billing/allowancePolicy';
import { onBetaChange } from '../../services/betaParticipationService';
import { getSpeakingAllowance } from '../../services/speakingAllowanceService';

export interface AiCoachingAllowanceState {
  allowance: AllowanceView | null;
  remaining: number | null;
  loading: boolean;
  isHydrating: boolean;
  error: boolean;
  needsConsent: boolean;
}

export function resolveAccountAllowanceState(
  accountExperience: AccountExperienceHandle,
  authenticated: boolean,
): AiCoachingAllowanceState {
  const state = accountExperience.state;
  const isHydrating = Boolean(
    authenticated &&
      (state.phase === 'idle' ||
        state.phase === 'connecting' ||
        state.operation === 'connect' ||
        state.operation === 'refresh' ||
        state.operation === 'resume'),
  );
  if (isHydrating) {
    return {
      allowance: null,
      remaining: null,
      loading: true,
      isHydrating: true,
      error: false,
      needsConsent: false,
    };
  }
  const allowance = state.allowance ?? null;
  return {
    allowance,
    remaining: allowance?.remaining ?? null,
    loading: false,
    isHydrating: false,
    error: state.phase === 'error',
    needsConsent: state.phase === 'consent',
  };
}

/** Single source of truth for AI coaching remaining count across header and speaking screens. */
export function useAiCoachingAllowance({
  accountExperience,
  authenticated,
  localOnly = false,
  active = true,
}: {
  accountExperience?: AccountExperienceHandle;
  authenticated: boolean;
  localOnly?: boolean;
  active?: boolean;
}): AiCoachingAllowanceState {
  const [legacyState, setLegacyState] = useState<{
    remaining: number | null;
    allowance: AllowanceView | null;
    loading: boolean;
  }>({ remaining: null, allowance: null, loading: !localOnly && !accountExperience });

  useEffect(() => {
    if (localOnly || accountExperience) return;
    let mounted = true;
    const refresh = () => {
      void getSpeakingAllowance()
        .then(s => {
          if (mounted) {
            setLegacyState({ remaining: s.remaining, allowance: s.account, loading: false });
          }
        })
        .catch(() => {
          if (mounted) {
            setLegacyState({ remaining: null, allowance: null, loading: false });
          }
        });
    };
    if (active) refresh();
    const remove = onBetaChange(refresh);
    return () => {
      mounted = false;
      remove();
    };
  }, [active, localOnly, accountExperience]);

  if (accountExperience) {
    return resolveAccountAllowanceState(accountExperience, authenticated);
  }
  if (localOnly) {
    return {
      allowance: null,
      remaining: null,
      loading: false,
      isHydrating: false,
      error: false,
      needsConsent: false,
    };
  }
  return {
    allowance: legacyState.allowance,
    remaining: legacyState.remaining,
    loading: legacyState.loading,
    isHydrating: legacyState.loading,
    error: false,
    needsConsent: false,
  };
}
