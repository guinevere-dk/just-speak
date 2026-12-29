import React, { useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { AlertCircle, Bookmark, ChevronLeft, ChevronRight, Lock, Mic, Volume2, VolumeX } from 'lucide-react-native';
import type { AccountExperienceHandle } from '../../accounts/accountExperience';
import {
  CRAM_BOOST_GUIDES,
  CRAM_BOOST_PRICE_KRW,
  CRAM_BOOST_PRODUCT_ID,
  CramBoostGuide,
  GuideExpression,
} from '../../data/cramBoostGuide';
import { getGuideQuestionTopics } from '../../data/cramBoostQuestions';
import { IDatabase } from '../../data/databaseInterface';
import { getSavedGuideExpressionIds, toggleSavedGuideExpression } from '../../data/guideVocabulary';
import { QuestionSpeechService } from '../../services/questionSpeechService';
import {
  getCachedCramUnlocked,
  hydrateCachedCramUnlocked,
  resolveCramAccountScopeKey,
  setCachedCramUnlocked,
  subscribeCramEntitlementCache,
} from '../../services/cramEntitlementCache';
import { AppButton, FilterChip, MetaTag, NavTrigger, SegmentedToggle, SurfaceCard, UnderlineTabs } from '../../components/ui';
import { colors, iconSpec, radius, spacing, typography } from '../../theme/tokens';
import { SpeechRateControl } from '../../ui/SpeechRateControl';
import { ModalSafeAreaProvider } from '../../ui/primitives';
import { getStorePlatformCopy } from '../../config/storePlatformCopy';
import { layoutForWindow } from '../../ui/theme';

let lastCramViewState: { userId: string; guideId: string; stepIdx: number } | null = null;

export function resetCramBoostViewCacheForTest(): void {
  lastCramViewState = null;
}

export function CramBoostGuideScreen({
  db,
  userId,
  active,
  unlocked = false,
  isAdmin = false,
  accountExperience,
  accountOwnerKey,
  onOpenStore,
  onSavedChange,
  onPracticeQuestion,
}: {
  db: IDatabase;
  userId: string;
  active: boolean;
  unlocked?: boolean;
  isAdmin?: boolean;
  accountExperience?: AccountExperienceHandle;
  accountOwnerKey?: string | null;
  onOpenStore?: () => void;
  onSavedChange?: () => void;
  onPracticeQuestion?: (familyId: string, variantId: string) => void;
}) {
  const initialGuideId = lastCramViewState?.userId === userId ? lastCramViewState.guideId : CRAM_BOOST_GUIDES[0].id;
  const initialStepIdx = lastCramViewState?.userId === userId ? lastCramViewState.stepIdx : 0;
  const [selectedId, setSelectedId] = useState(initialGuideId);
  const [selectedStepIdx, setSelectedStepIdx] = useState(initialStepIdx);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [buyOpen, setBuyOpen] = useState(false);
  const [adminPreviewUnlocked, setAdminPreviewUnlocked] = useState(false);
  const [expandedTranslations, setExpandedTranslations] = useState<Record<string, boolean>>({});
  const mounted = useRef(true);
  const lastUserId = useRef(userId);
  const lastStepIdxRef = useRef(initialStepIdx < 4 ? initialStepIdx : 0);
  const bodyScrollRef = useRef<ScrollView>(null);
  const { width, height } = useWindowDimensions();
  const gutter = layoutForWindow(width).gutter;

  const selected: CramBoostGuide = CRAM_BOOST_GUIDES.find(g => g.id === selectedId) ?? CRAM_BOOST_GUIDES[0];
  const accountScopeKey = resolveCramAccountScopeKey(accountExperience, accountOwnerKey);
  const [cachedUnlocked, setCachedUnlocked] = useState<boolean | undefined>(() =>
    accountScopeKey ? getCachedCramUnlocked(accountScopeKey) : undefined,
  );
  useEffect(() => {
    if (!accountScopeKey) {
      setCachedUnlocked(undefined);
      return;
    }
    setCachedUnlocked(getCachedCramUnlocked(accountScopeKey));
    const unsubscribe = subscribeCramEntitlementCache(() => {
      if (mounted.current) {
        setCachedUnlocked(getCachedCramUnlocked(accountScopeKey));
      }
    });
    void hydrateCachedCramUnlocked(accountScopeKey);
    return unsubscribe;
  }, [accountScopeKey]);

  const liveUnlocked =
    accountExperience?.state.creditBilling?.status?.entitlements?.cramBoostUnlocked ??
    accountExperience?.state.entitlements?.cramBoostUnlocked;
  useEffect(() => {
    if (accountScopeKey && typeof liveUnlocked === 'boolean') {
      setCachedUnlocked(liveUnlocked);
      setCachedCramUnlocked(accountScopeKey, liveUnlocked);
    }
  }, [accountScopeKey, liveUnlocked]);

  const [entitlementCheckSettled, setEntitlementCheckSettled] = useState(false);
  useEffect(() => {
    setEntitlementCheckSettled(false);
  }, [accountScopeKey]);
  useEffect(() => {
    if (!active || !accountExperience) return;
    if (
      typeof liveUnlocked === 'boolean' ||
      accountExperience.state.billingError ||
      accountExperience.state.phase === 'error'
    ) {
      setEntitlementCheckSettled(true);
      return;
    }
    if (accountExperience.state.phase !== 'ready') {
      const timer = setTimeout(() => {
        if (mounted.current) setEntitlementCheckSettled(true);
      }, 8000);
      return () => clearTimeout(timer);
    }
    if (typeof accountExperience.controller.loadEntitlements !== 'function') {
      setEntitlementCheckSettled(true);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!cancelled && mounted.current) setEntitlementCheckSettled(true);
    }, 8000);
    void accountExperience.controller.loadEntitlements()
      .catch(() => null)
      .finally(() => {
        clearTimeout(timer);
        if (!cancelled && mounted.current) setEntitlementCheckSettled(true);
      });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    active,
    accountExperience?.controller,
    accountExperience?.state.phase,
    accountExperience?.state.billingError,
    liveUnlocked,
  ]);

  const hasLiveResult = typeof liveUnlocked === 'boolean';
  const hasCachedResult = typeof cachedUnlocked === 'boolean';
  const isCheckingEntitlement = Boolean(
    !unlocked &&
    accountScopeKey &&
    !hasLiveResult &&
    !hasCachedResult &&
    !entitlementCheckSettled &&
    !accountExperience?.state.billingError &&
    accountExperience?.state.phase !== 'error',
  );
  const billingUnlocked =
    hasLiveResult
      ? liveUnlocked
      : Boolean(accountScopeKey && cachedUnlocked === true);
  const effectiveUnlocked = unlocked || billingUnlocked || (isAdmin && adminPreviewUnlocked);
  const canViewAll = selected.freePreview || effectiveUnlocked;
  const savedSet = new Set(savedIds);
  const questionTopics = getGuideQuestionTopics(selected.taskType);
  const allQuestions = questionTopics.flatMap(g => g.questions);
  const QUESTIONS_STEP_IDX = selected.steps.length;
  const activeStepIdx = canViewAll ? Math.max(0, Math.min(QUESTIONS_STEP_IDX, selectedStepIdx)) : 0;
  const statusLabel = effectiveUnlocked ? '전체 이용' : isCheckingEntitlement ? '이용권 확인 중...' : selected.freePreview ? '무료 맛보기' : '부스트팩';

  useEffect(() => {
    if (lastUserId.current !== userId) {
      lastUserId.current = userId;
      const cached = lastCramViewState?.userId === userId ? lastCramViewState : null;
      setSelectedId(cached?.guideId ?? CRAM_BOOST_GUIDES[0].id);
      setSelectedStepIdx(cached?.stepIdx ?? 0);
      bodyScrollRef.current?.scrollTo({ y: 0, animated: false });
      return;
    }
    lastCramViewState = { userId, guideId: selectedId, stepIdx: selectedStepIdx };
  }, [userId, selectedId, selectedStepIdx]);

  const selectStep = (nextIdx: number) => {
    if (nextIdx < selected.steps.length) {
      lastStepIdxRef.current = nextIdx;
    }
    setSelectedStepIdx(nextIdx);
    lastCramViewState = { userId, guideId: selectedId, stepIdx: nextIdx };
    bodyScrollRef.current?.scrollTo({ y: 0, animated: false });
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void QuestionSpeechService.stopQuestionSpeech();
    };
  }, []);

  useEffect(() => {
    if (!active) {
      setSpeakingId(null);
      void QuestionSpeechService.stopQuestionSpeech();
      return;
    }
    void getSavedGuideExpressionIds(db, userId).then(ids => {
      if (mounted.current) setSavedIds(ids);
    }).catch(() => {});
    const listener = QuestionSpeechService.addStateListener(event => {
      if (mounted.current && event.state !== 'speaking') setSpeakingId(null);
    });
    const bg = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        setSpeakingId(null);
        void QuestionSpeechService.stopQuestionSpeech();
      }
    });
    return () => {
      listener.remove();
      bg.remove();
    };
  }, [db, userId, active]);

  const speak = async (id: string, text: string) => {
    setSpeechError(null);
    try {
      if (speakingId === id) {
        setSpeakingId(null);
        await QuestionSpeechService.stopQuestionSpeech();
        return;
      }
      setSpeakingId(id);
      await QuestionSpeechService.speakQuestion(text);
    } catch {
      if (mounted.current) {
        setSpeakingId(null);
        setSpeechError('이 기기에서는 음성을 재생할 수 없어요.');
      }
    }
  };

  const toggleSave = async (expressionId: string) => {
    if (savingId) return;
    setSavingId(expressionId);
    try {
      const next = await toggleSavedGuideExpression(db, userId, expressionId);
      if (mounted.current) {
        setSavedIds(next);
        onSavedChange?.();
      }
    } finally {
      if (mounted.current) setSavingId(null);
    }
  };

  const renderExpression = (expr: GuideExpression) => {
    const saved = savedSet.has(expr.id);
    const isSpeakingExpr = speakingId === expr.id;
    const isSpeakingEx = speakingId === `${expr.id}_ex`;
    return (
      <SurfaceCard key={expr.id} testID={`cram-expr-${expr.id}`} style={styles.exprCard}>
        <View style={styles.exprTop}>
          <MetaTag label={expr.tag} tone="neutral" />
          <View style={styles.cardTopActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={isSpeakingExpr ? '표현 듣기 중지' : '표현 듣기'}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              onPress={() => void speak(expr.id, expr.expression)}
              style={styles.ttsBtn}
            >
              {isSpeakingExpr ? (
                <VolumeX size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />
              ) : (
                <Volume2 size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.textSecondary} />
              )}
            </TouchableOpacity>
            <TouchableOpacity
              testID={`cram-save-${expr.id}`}
              accessibilityRole="button"
              accessibilityLabel={saved ? '단어장에서 빼기' : '단어장에 담기'}
              accessibilityState={{ selected: saved }}
              disabled={savingId === expr.id}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              onPress={() => void toggleSave(expr.id)}
              style={[styles.saveIconBtn, saved && styles.saveIconBtnActive]}
            >
              <Bookmark
                size={iconSpec.size.sm}
                strokeWidth={iconSpec.strokeWidth}
                color={saved ? colors.brandPrimary : colors.textSecondary}
              />
            </TouchableOpacity>
          </View>
        </View>
        <Text style={styles.exprEn}>{expr.expression}</Text>
        <Text style={styles.exprKo}>{expr.meaningKo}</Text>
        <View style={styles.exampleBox}>
          <View style={styles.exprRow}>
            <Text style={styles.exampleEn}>{expr.exampleEn}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={isSpeakingEx ? '예문 듣기 중지' : '예문 듣기'}
              onPress={() => void speak(`${expr.id}_ex`, expr.exampleEn)}
              style={styles.ttsBtn}
            >
              {isSpeakingEx ? (
                <VolumeX size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />
              ) : (
                <Volume2 size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textMuted} />
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.exampleKo}>{expr.exampleKo}</Text>
        </View>
      </SurfaceCard>
    );
  };

  const questionsLocked = !canViewAll && !isCheckingEntitlement;
  const isQuestionsMode = canViewAll && activeStepIdx === QUESTIONS_STEP_IDX;
  const activeStepTabValue = activeStepIdx < selected.steps.length ? String(activeStepIdx) : '';

  return (
    <View testID="cram-boost-screen" style={styles.root}>
      {/* Layer 1: Header row */}
      <View testID="cram-header-row" style={[styles.headerRow, { paddingHorizontal: gutter }]}>
        <Text style={styles.pageTitle} accessibilityRole="header">벼락치기</Text>
        <SpeechRateControl compact testIDPrefix="cram-speech-rate" />
      </View>

      {/* Layer 2: Horizontal FilterChip category row with subtle right-edge fade */}
      <View testID="cram-category-bar" style={styles.categoryWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipBar}
          contentContainerStyle={[styles.chipBarContent, { paddingHorizontal: gutter, paddingRight: gutter + 28 }]}
        >
          {CRAM_BOOST_GUIDES.map(guide => {
            const isSelected = guide.id === selected.id;
            const isLocked = !guide.freePreview && !effectiveUnlocked && !isCheckingEntitlement;
            return (
              <FilterChip
                key={guide.id}
                role="tab"
                testID={`cram-type-${guide.taskType}`}
                label={guide.titleKo}
                selected={isSelected}
                leftIcon={
                  isLocked ? (
                    <Lock
                      size={12}
                      strokeWidth={iconSpec.strokeWidth}
                      color={isSelected ? colors.brandPrimary : colors.textMuted}
                    />
                  ) : undefined
                }
                onPress={() => {
                  setSelectedId(guide.id);
                  lastStepIdxRef.current = 0;
                  setSelectedStepIdx(0);
                  lastCramViewState = { userId, guideId: guide.id, stepIdx: 0 };
                  bodyScrollRef.current?.scrollTo({ y: 0, animated: false });
                  if (isLocked && !isCheckingEntitlement) setBuyOpen(true);
                }}
              />
            );
          })}
        </ScrollView>
        <View pointerEvents="none" testID="cram-category-fade" style={styles.fadeOverlay}>
          <Svg width="100%" height="100%" viewBox="0 0 32 48" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="cramChipFade" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor={colors.bgCanvas} stopOpacity={0} />
                <Stop offset="1" stopColor={colors.bgCanvas} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="32" height="48" fill="url(#cramChipFade)" />
          </Svg>
        </View>
      </View>

      {/* Layer 2.5: Full-width mode toggle [4단계 공략 | 기출 N문제] */}
      <View testID="cram-mode-bar" style={[styles.modeBar, { paddingHorizontal: gutter }]}>
        <SegmentedToggle
          testID="cram-mode-toggle"
          fullWidth
          role="tab"
          value={isQuestionsMode ? 'questions' : 'steps'}
          onChange={nextMode => {
            if (nextMode === 'questions') {
              if (isCheckingEntitlement && !canViewAll) return;
              if (questionsLocked) { setBuyOpen(true); return; }
              selectStep(QUESTIONS_STEP_IDX);
            } else {
              const targetIdx = lastStepIdxRef.current < selected.steps.length ? lastStepIdxRef.current : 0;
              selectStep(targetIdx);
            }
          }}
          options={[
            { value: 'steps', label: '4단계 공략', testID: 'cram-mode-steps' },
            {
              value: 'questions',
              label: `기출 ${allQuestions.length}문제`,
              testID: 'cram-flow-step-questions',
              accessibilityLabel: `기출 문제 ${allQuestions.length}개`,
            },
          ]}
        />
      </View>

      {/* Layer 3: Section title + status tag + conditional 1~4 UnderlineTabs */}
      <View testID="cram-flow-overview" style={[styles.stickyOverview, { paddingHorizontal: gutter }]}>
        <View style={styles.heroHeader}>
          <View style={styles.heroTitleGroup}>
            <Text numberOfLines={1} style={styles.heroTitle}>
              {isQuestionsMode ? `${selected.titleKo} 기출` : `${selected.titleKo} 공략`}
            </Text>
            <MetaTag
              label={statusLabel}
              tone={effectiveUnlocked || selected.freePreview ? 'sage' : 'neutral'}
            />
          </View>
        </View>

        {!isQuestionsMode ? (
          <UnderlineTabs
            testID="cram-step-tabs"
            equalWidth
            value={activeStepTabValue}
            onChange={val => {
              const idx = Number(val);
              const stepLocked = !canViewAll && !isCheckingEntitlement && idx > 0;
              if (isCheckingEntitlement && !canViewAll && idx > 0) return;
              if (stepLocked) { setBuyOpen(true); return; }
              selectStep(idx);
            }}
            tabs={selected.steps.map((step, idx) => {
              const stepLocked = !canViewAll && !isCheckingEntitlement && idx > 0;
              const shortTitle = step.shortLabel || step.label.replace(/^\d+\.\s*/, '');
              return {
                value: String(idx),
                label: `${idx + 1} ${shortTitle}`,
                testID: `cram-flow-step-${idx}`,
                accessibilityLabel: step.label,
                locked: stepLocked,
              };
            })}
          />
        ) : null}
      </View>

      <ScrollView ref={bodyScrollRef} style={styles.bodyScroll} contentContainerStyle={[styles.body, { paddingHorizontal: gutter }]}>
        {speechError ? <Text accessibilityRole="alert" style={styles.errorText}>{speechError}</Text> : null}

        {canViewAll ? (
          <>
            {activeStepIdx < selected.steps.length ? (() => {
              const step = selected.steps[activeStepIdx];
              const isLastStep = activeStepIdx === selected.steps.length - 1;
              return (
                <>
                  <View
                    key={step.label}
                    testID={activeStepIdx === 0 ? 'cram-steps-card' : `cram-steps-card-${activeStepIdx}`}
                    style={styles.sectionWrap}
                  >
                    <View style={styles.stepItem}>
                      <Text style={styles.stepLabel}>{step.label}</Text>
                      <Text style={styles.stepTip}>{step.tip}</Text>
                    </View>
                    <View style={styles.cardList}>
                      {step.expressions.map(renderExpression)}
                    </View>
                  </View>

                  {isLastStep ? (
                    <View style={styles.cautionBox}>
                      <AlertCircle size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />
                      <Text style={styles.cautionText}>{selected.cautionTip}</Text>
                    </View>
                  ) : null}

                  <View style={styles.stepNavRow}>
                    <TouchableOpacity
                      testID="cram-step-prev"
                      accessibilityRole="button"
                      disabled={activeStepIdx === 0}
                      onPress={() => selectStep(activeStepIdx - 1)}
                      style={[styles.stepNavBtn, activeStepIdx === 0 && styles.stepNavBtnDisabled]}
                    >
                      <ChevronLeft size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
                      <Text style={styles.stepNavText}>이전 단계</Text>
                    </TouchableOpacity>
                    <Text style={styles.stepCounter}>{activeStepIdx + 1} / {selected.steps.length}</Text>
                    <TouchableOpacity
                      testID="cram-step-next"
                      accessibilityRole="button"
                      onPress={() => selectStep(activeStepIdx + 1)}
                      style={styles.stepNavBtn}
                    >
                      <Text style={styles.stepNavText}>{isLastStep ? '기출 보기' : '다음 단계'}</Text>
                      <ChevronRight size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
                    </TouchableOpacity>
                  </View>
                </>
              );
            })() : (
              <>
                <View key="questions-card" testID="cram-questions-card" style={styles.sectionWrap}>
                  <View style={styles.stepItem}>
                    <Text style={styles.stepLabel}>어떤 문제가 나오나요?</Text>
                    <Text style={styles.stepTip}>주제별 대표 실제 질문 {allQuestions.length}개예요. 바로 듣거나 연습을 시작해 보세요.</Text>
                  </View>
                  <View style={styles.cardList}>
                    {allQuestions.map(q => {
                      const speechKey = `q_${q.variantId}`;
                      const isSpeakingQ = speakingId === speechKey;
                      const isTransExpanded = !!expandedTranslations[q.familyId];
                      return (
                        <SurfaceCard key={q.familyId} testID={`cram-question-${q.familyId}`} style={styles.exprCard}>
                          <View style={styles.questionHeaderRow}>
                            <View style={styles.questionMetaGroup}>
                              <MetaTag label={q.topicLabelKo} tone="neutral" />
                              <Text style={styles.questionTitleKo}>{q.titleKo}</Text>
                            </View>
                            <TouchableOpacity
                              testID={`cram-q-speak-${q.familyId}`}
                              accessibilityRole="button"
                              accessibilityLabel={isSpeakingQ ? '질문 듣기 중지' : '질문 듣기'}
                              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                              onPress={() => void speak(speechKey, q.promptEn)}
                              style={styles.ttsBtn}
                            >
                              {isSpeakingQ ? (
                                <VolumeX size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />
                              ) : (
                                <Volume2 size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.textSecondary} />
                              )}
                            </TouchableOpacity>
                          </View>
                          <Text style={styles.questionPromptEn}>{q.promptEn}</Text>
                          <View style={styles.questionFooterRow}>
                            <NavTrigger
                              testID={`cram-q-trans-${q.familyId}`}
                              kind="sheet"
                              expanded={isTransExpanded}
                              label={isTransExpanded ? '번역 숨기기' : '번역 보기'}
                              onPress={() => setExpandedTranslations(prev => ({ ...prev, [q.familyId]: !prev[q.familyId] }))}
                              textStyle={styles.translationTriggerText}
                            />
                            {onPracticeQuestion ? (
                              <NavTrigger
                                testID={`cram-q-practice-${q.familyId}`}
                                kind="push"
                                active
                                label="이 문제 연습하기"
                                accessibilityLabel={`${q.titleKo} 문제 바로 연습하기`}
                                leftIcon={<Mic size={14} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />}
                                onPress={() => {
                                  lastCramViewState = { userId, guideId: selectedId, stepIdx: QUESTIONS_STEP_IDX };
                                  setSpeakingId(null);
                                  void QuestionSpeechService.stopQuestionSpeech();
                                  onPracticeQuestion(q.familyId, q.variantId);
                                }}
                                textStyle={styles.practiceTriggerText}
                              />
                            ) : null}
                          </View>
                          {isTransExpanded ? <Text style={styles.questionMeaningKo}>{q.meaningKo}</Text> : null}
                        </SurfaceCard>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.stepNavRow}>
                  <TouchableOpacity
                    testID="cram-step-prev"
                    accessibilityRole="button"
                    onPress={() => selectStep(selected.steps.length - 1)}
                    style={styles.stepNavBtn}
                  >
                    <ChevronLeft size={iconSpec.size.sm} strokeWidth={iconSpec.strokeWidth} color={colors.textPrimary} />
                    <Text style={styles.stepNavText}>4단계 표현 보기</Text>
                  </TouchableOpacity>
                  <Text style={styles.stepCounter}>기출 {allQuestions.length}개</Text>
                </View>
              </>
            )}
          </>
        ) : (
          <>
            <View style={styles.sectionWrap}>
              <Text style={styles.sectionTitle}>뼈대 & 표현 맛보기</Text>
              <View style={styles.stepItem}>
                <Text style={styles.stepLabel}>{selected.steps[0].label}</Text>
                <Text style={styles.stepTip}>{selected.steps[0].tip}</Text>
              </View>
              <View testID="cram-sample-locked" style={styles.cardList}>
                {renderExpression(selected.steps[0].expressions[0])}
              </View>
            </View>

            <SurfaceCard testID="cram-boost-lock-card" style={styles.lockCard}>
              <View style={styles.lockHeader}>
                <Lock size={iconSpec.size.md} strokeWidth={iconSpec.strokeWidth} color={colors.brandPrimary} />
                <Text style={styles.lockTitle}>벼락치기 초보 가이드 전체 열기</Text>
              </View>
              <Text style={styles.lockBody}>
                나머지 7개 유형의 4단계 답변 뼈대와 단계별 쉬운 말하기 표현 전체를 한 번 구매로 평생 보고 단어장에 담아 복습할 수 있어요.
              </Text>
              <AppButton
                testID="cram-boost-buy-cta"
                variant="primary"
                fullWidth
                label={`${CRAM_BOOST_PRICE_KRW.toLocaleString('ko-KR')}원 · 전체 가이드 보기`}
                onPress={() => setBuyOpen(true)}
              />
            </SurfaceCard>
          </>
        )}
      </ScrollView>

      <Modal testID="cram-boost-buy-modal" visible={buyOpen} transparent animationType="slide" onRequestClose={() => setBuyOpen(false)}>
        <ModalSafeAreaProvider>
          <View style={styles.scrim}>
            <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.sheet, { maxHeight: height * 0.85 }]}>
              <ScrollView contentContainerStyle={styles.sheetBody}>
                <Text accessibilityRole="header" style={styles.sheetTitle}>벼락치기 초보 가이드 부스트팩</Text>
                <Text style={styles.sheetDescription}>
                  9개 모든 문제 유형의 답변 구조와 현지인 구어체·감정 표현·주제별 핵심 표현을 평생 소장하고 단어장으로 바로 복습할 수 있어요.
                </Text>
                <SurfaceCard compact style={styles.priceBox}>
                  <Text style={styles.priceLabel}>일회성 구매 · 자동 결제 없음 · 평생 소장</Text>
                  <Text style={styles.priceValue}>{CRAM_BOOST_PRICE_KRW.toLocaleString('ko-KR')}원</Text>
                </SurfaceCard>
                {onOpenStore ? (
                  <AppButton
                    testID="cram-boost-store-cta"
                    variant="primary"
                    fullWidth
                    label={getStorePlatformCopy().buyButtonLabel}
                    onPress={() => {
                      setBuyOpen(false);
                      onOpenStore();
                    }}
                  />
                ) : (
                  <Text testID="cram-boost-sku-notice" style={styles.priceLabel}>
                    내 정보 → 이용권 구매하기({CRAM_BOOST_PRODUCT_ID})에서 바로 구매할 수 있어요.
                  </Text>
                )}
                {isAdmin ? (
                  <AppButton
                    testID="cram-boost-admin-preview"
                    variant="secondary"
                    fullWidth
                    label={adminPreviewUnlocked ? '관리자 미리보기 잠그기' : '관리자 미리보기 잠금 해제'}
                    onPress={() => {
                      setAdminPreviewUnlocked(v => !v);
                      setBuyOpen(false);
                    }}
                  />
                ) : null}
                <AppButton
                  testID="cram-boost-modal-close"
                  variant="ghost"
                  fullWidth
                  label="닫기"
                  onPress={() => setBuyOpen(false)}
                />
              </ScrollView>
            </SafeAreaView>
          </View>
        </ModalSafeAreaProvider>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  pageTitle: {
    ...typography.pageTitle,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  categoryWrap: {
    position: 'relative',
    flexGrow: 0,
    flexShrink: 0,
  },
  chipBar: { flexGrow: 0, flexShrink: 0, minHeight: 48 },
  chipBarContent: {
    gap: spacing.sm,
    paddingVertical: spacing.xs + 2,
    alignItems: 'center',
  },
  fadeOverlay: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 32,
  },
  modeBar: {
    flexGrow: 0,
    flexShrink: 0,
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  stickyOverview: {
    flexGrow: 0,
    flexShrink: 0,
    backgroundColor: colors.bgCanvas,
    paddingTop: spacing.xs,
    gap: spacing.xs,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroTitleGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  heroTitle: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  bodyScroll: { flex: 1, minHeight: 0 },
  body: {
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  sectionWrap: {
    gap: spacing.md,
  },
  cardList: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  stepItem: {
    gap: 2,
  },
  stepLabel: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  stepTip: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  exprCard: {
    gap: spacing.xs + 2,
  },
  exprTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  cardTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  saveIconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 0,
    backgroundColor: colors.bgSurfaceSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveIconBtnActive: {
    backgroundColor: colors.brandPrimarySoft,
  },
  exprRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  exprEn: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  exprKo: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  ttsBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exampleBox: {
    backgroundColor: colors.bgSurfaceSubtle,
    borderRadius: radius.sm,
    padding: spacing.sm + 2,
    gap: 2,
    marginTop: 2,
  },
  exampleEn: {
    ...typography.caption,
    flex: 1,
    color: colors.textPrimary,
  },
  exampleKo: {
    ...typography.micro,
    fontWeight: '400',
    color: colors.textMuted,
  },
  questionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  questionMetaGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    flexWrap: 'wrap',
  },
  questionTitleKo: {
    ...typography.label,
    color: colors.textPrimary,
    flexShrink: 1,
  },
  questionPromptEn: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  questionFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  translationTriggerText: {
    ...typography.micro,
    color: colors.textMuted,
  },
  practiceTriggerText: {
    ...typography.micro,
    color: colors.brandPrimary,
    fontWeight: '700',
  },
  questionMeaningKo: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  cautionBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.xs + 2,
    backgroundColor: colors.bgSurfaceSubtle,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  cautionText: {
    ...typography.caption,
    flex: 1,
    color: colors.textSecondary,
  },
  stepNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  stepNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.sm,
    backgroundColor: colors.bgSurfaceSubtle,
    minHeight: 36,
  },
  stepNavBtnDisabled: {
    opacity: 0.45,
  },
  stepNavText: {
    ...typography.caption,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  stepCounter: {
    ...typography.caption,
    color: colors.textMuted,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  lockCard: {
    gap: spacing.sm,
    padding: spacing.xl,
  },
  lockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  lockTitle: {
    ...typography.cardTitle,
    color: colors.textPrimary,
  },
  lockBody: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  errorText: {
    ...typography.caption,
    color: colors.danger,
  },
  scrim: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bgCanvas,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  sheetBody: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  sheetTitle: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
  },
  sheetDescription: {
    ...typography.body,
    color: colors.textSecondary,
  },
  priceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  priceLabel: {
    ...typography.caption,
    color: colors.textMuted,
    flexShrink: 1,
  },
  priceValue: {
    ...typography.sectionTitle,
    color: colors.textPrimary,
  },
});
