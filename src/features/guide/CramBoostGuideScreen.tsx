import React, { useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
import { SpeechRateControl } from '../../ui/SpeechRateControl';
import { ActionButton, Icon, ui } from '../../ui/primitives';
import { colors, layoutForWindow, radius, space, type } from '../../ui/theme';

export function CramBoostGuideScreen({
  db,
  userId,
  active,
  unlocked = false,
  isAdmin = false,
  accountExperience,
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
  onOpenStore?: () => void;
  onSavedChange?: () => void;
  onPracticeQuestion?: (familyId: string, variantId: string) => void;
}) {
  const [selectedId, setSelectedId] = useState(CRAM_BOOST_GUIDES[0].id);
  const [selectedStepIdx, setSelectedStepIdx] = useState(0);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [buyOpen, setBuyOpen] = useState(false);
  const [adminPreviewUnlocked, setAdminPreviewUnlocked] = useState(false);
  const [anchorHintVisible, setAnchorHintVisible] = useState(true);
  const [expandedTranslations, setExpandedTranslations] = useState<Record<string, boolean>>({});
  const mounted = useRef(true);
  const bodyScrollRef = useRef<ScrollView>(null);
  const sectionOffsets = useRef<Record<number, number>>({});
  const { width, height } = useWindowDimensions();
  const gutter = layoutForWindow(width).gutter;

  const selected: CramBoostGuide = CRAM_BOOST_GUIDES.find(g => g.id === selectedId) ?? CRAM_BOOST_GUIDES[0];
  const billingUnlocked = !!accountExperience?.state.creditBilling?.status?.entitlements?.cramBoostUnlocked;
  const effectiveUnlocked = unlocked || billingUnlocked || (isAdmin && adminPreviewUnlocked);
  const canViewAll = selected.freePreview || effectiveUnlocked;
  const savedSet = new Set(savedIds);
  const questionTopics = getGuideQuestionTopics(selected.taskType);
  const allQuestions = questionTopics.flatMap(g => g.questions);
  const QUESTIONS_STEP_IDX = selected.steps.length;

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
      <View key={expr.id} testID={`cram-expr-${expr.id}`} style={styles.exprCard}>
        <View style={styles.exprTop}>
          <View style={styles.tagChip}>
            <Text style={styles.tagText}>{expr.tag}</Text>
          </View>
          <View style={styles.cardTopActions}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={isSpeakingExpr ? '표현 듣기 중지' : '표현 듣기'}
              hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
              onPress={() => void speak(expr.id, expr.expression)}
              style={styles.ttsBtn}
            >
              <Icon name={isSpeakingExpr ? 'volume-x' : 'volume-2'} size={17} color={colors.ink} />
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
              <Icon name="bookmark" size={16} color={saved ? colors.surface : colors.ink} />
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
              <Icon name={isSpeakingEx ? 'volume-x' : 'volume-2'} size={16} color={colors.muted} />
            </TouchableOpacity>
          </View>
          <Text style={styles.exampleKo}>{expr.exampleKo}</Text>
        </View>
      </View>
    );
  };

  return (
    <View testID="cram-boost-screen" style={{ flex: 1 }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipBar}
        contentContainerStyle={[styles.chipBarContent, { paddingHorizontal: gutter }]}
      >
        {CRAM_BOOST_GUIDES.map(guide => {
          const isSelected = guide.id === selected.id;
          const isLocked = !guide.freePreview && !effectiveUnlocked;
          return (
            <TouchableOpacity
              key={guide.id}
              testID={`cram-type-${guide.taskType}`}
              accessibilityRole="tab"
              accessibilityState={{ selected: isSelected }}
              onPress={() => {
                sectionOffsets.current = {};
                setSelectedId(guide.id);
                setSelectedStepIdx(0);
                bodyScrollRef.current?.scrollTo({ y: 0, animated: false });
                if (isLocked) setBuyOpen(true);
              }}
              style={[styles.typeChip, isSelected && styles.typeChipActive]}
            >
              {isLocked ? <Icon name="lock" size={12} color={isSelected ? colors.surface : colors.muted} /> : null}
              <Text style={[styles.typeChipText, isSelected && styles.typeChipTextActive]}>
                {guide.titleKo}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <ScrollView ref={bodyScrollRef} contentContainerStyle={[styles.body, { paddingHorizontal: gutter }]}>
        <View testID="cram-flow-overview" style={styles.heroCard}>
          <View style={styles.heroHeader}>
            <Text style={styles.heroTitle}>{selected.titleKo} 공략</Text>
            <Text style={styles.badgeText}>
              {selected.freePreview ? '무료 맛보기' : effectiveUnlocked ? '전체 이용 가능' : '부스트팩'}
            </Text>
          </View>
          <Text style={styles.heroSubtitle}>{selected.subtitleKo}</Text>
          <View style={styles.speedRow}>
            <Text style={styles.speedLabel}>듣기 배속</Text>
            <SpeechRateControl testIDPrefix="cram-speech-rate" />
          </View>
          <View style={styles.flowDivider} />
          <Text style={styles.flowHint}>답변 4단계 흐름 · 아래로 내리며 모두 외울 수 있어요</Text>
          <View style={styles.flowGrid}>
            {selected.steps.map((step, idx) => {
              const activeIdx = canViewAll ? selectedStepIdx : 0;
              const isStepActive = activeIdx === idx;
              const stepLocked = !canViewAll && idx > 0;
              const shortTitle = step.label.replace(/^\d+\.\s*/, '');
              return (
                <TouchableOpacity
                  key={step.label}
                  testID={`cram-flow-step-${idx}`}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isStepActive }}
                  onPress={() => {
                    if (stepLocked) { setBuyOpen(true); return; }
                    setSelectedStepIdx(idx);
                    setAnchorHintVisible(false);
                    bodyScrollRef.current?.scrollTo({ y: Math.max(0, (sectionOffsets.current[idx] ?? 0) - 8), animated: true });
                  }}
                  style={[styles.flowStepChip, isStepActive && styles.flowStepChipActive, stepLocked && styles.flowStepChipLocked]}
                >
                  <View style={[styles.flowNum, isStepActive && styles.flowNumActive]}>
                    <Text style={[styles.flowNumText, isStepActive && styles.flowNumTextActive]}>{idx + 1}</Text>
                  </View>
                  <Text
                    style={[styles.flowStepText, isStepActive && styles.flowStepTextActive]}
                    numberOfLines={1}
                  >
                    {shortTitle}
                  </Text>
                  {stepLocked ? <Icon name="lock" size={12} color={colors.muted} /> : null}
                </TouchableOpacity>
              );
            })}
            {(() => {
              const isQActive = canViewAll && selectedStepIdx === QUESTIONS_STEP_IDX;
              const qLocked = !canViewAll;
              return (
                <TouchableOpacity
                  key="questions"
                  testID="cram-flow-step-questions"
                  accessibilityRole="tab"
                  accessibilityState={{ selected: isQActive }}
                  onPress={() => {
                    if (qLocked) { setBuyOpen(true); return; }
                    setSelectedStepIdx(QUESTIONS_STEP_IDX);
                    setAnchorHintVisible(false);
                    bodyScrollRef.current?.scrollTo({ y: Math.max(0, (sectionOffsets.current[QUESTIONS_STEP_IDX] ?? 0) - 8), animated: true });
                  }}
                  style={[styles.flowQuestionChip, isQActive && styles.flowStepChipActive, qLocked && styles.flowStepChipLocked]}
                >
                  <View style={[styles.flowNum, isQActive && styles.flowNumActive]}>
                    <Text style={[styles.flowNumText, isQActive && styles.flowNumTextActive]}>?</Text>
                  </View>
                  <Text style={[styles.flowStepText, isQActive && styles.flowStepTextActive]} numberOfLines={1}>
                    어떤 문제가 나오나요?
                  </Text>
                  <Text style={[styles.flowMetaText, isQActive && styles.flowMetaTextActive]}>{questionTopics.length}개 주제 · {allQuestions.length}개</Text>
                  {qLocked ? <Icon name="lock" size={12} color={colors.muted} /> : null}
                </TouchableOpacity>
              );
            })()}
          </View>
          {anchorHintVisible && canViewAll ? (
            <View testID="cram-anchor-hint" style={styles.anchorHintRow}>
              <Text style={styles.anchorHintText}>단계를 눌러 해당 위치로 이동하거나 아래로 내려 보세요.</Text>
              <TouchableOpacity
                testID="cram-anchor-hint-close"
                accessibilityRole="button"
                accessibilityLabel="단계 이동 안내 닫기"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                onPress={() => setAnchorHintVisible(false)}
                style={styles.anchorHintClose}
              >
                <Icon name="x" size={14} color={colors.muted} />
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {speechError ? <Text accessibilityRole="alert" style={styles.errorText}>{speechError}</Text> : null}

        {canViewAll ? (
          <>
            {selected.steps.map((step, idx) => (
              <View
                key={step.label}
                testID={idx === 0 ? 'cram-steps-card' : `cram-steps-card-${idx}`}
                onLayout={e => { sectionOffsets.current[idx] = e.nativeEvent.layout.y; }}
                style={styles.card}
              >
                <View style={styles.stepItem}>
                  <Text style={styles.stepLabel}>{step.label}</Text>
                  <Text style={styles.stepTip}>{step.tip}</Text>
                </View>
                <View style={{ gap: space.sm }}>
                  {step.expressions.map(renderExpression)}
                </View>
              </View>
            ))}

            <View
              key="questions-card"
              testID="cram-questions-card"
              onLayout={e => { sectionOffsets.current[QUESTIONS_STEP_IDX] = e.nativeEvent.layout.y; }}
              style={styles.card}
            >
              <View style={styles.stepItem}>
                <Text style={styles.stepLabel}>어떤 문제가 나오나요?</Text>
                <Text style={styles.stepTip}>주제별 대표 실제 질문 {allQuestions.length}개예요. 아래로 내리며 바로 확인하고 들어보세요.</Text>
              </View>
              <View style={{ gap: space.sm }}>
                {allQuestions.map(q => {
                  const speechKey = `q_${q.variantId}`;
                  const isSpeakingQ = speakingId === speechKey;
                  const isTransExpanded = !!expandedTranslations[q.familyId];
                  return (
                    <View key={q.familyId} testID={`cram-question-${q.familyId}`} style={styles.exprCard}>
                      <View style={styles.questionHeaderRow}>
                        <View style={styles.questionMetaGroup}>
                          <View style={styles.tagChip}>
                            <Text style={styles.tagText}>{q.topicLabelKo}</Text>
                          </View>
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
                          <Icon name={isSpeakingQ ? 'volume-x' : 'volume-2'} size={17} color={colors.ink} />
                        </TouchableOpacity>
                      </View>
                      <Text style={styles.questionPromptEn}>{q.promptEn}</Text>
                      <View style={styles.questionFooterRow}>
                        <TouchableOpacity
                          testID={`cram-q-trans-${q.familyId}`}
                          accessibilityRole="button"
                          accessibilityState={{ expanded: isTransExpanded }}
                          hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                          onPress={() => setExpandedTranslations(prev => ({ ...prev, [q.familyId]: !prev[q.familyId] }))}
                          style={styles.translationToggle}
                        >
                          <Text style={styles.translationToggleText}>{isTransExpanded ? '번역 숨기기' : '번역 보기'}</Text>
                          <Icon name={isTransExpanded ? 'chevron-up' : 'chevron-down'} size={14} color={colors.muted} />
                        </TouchableOpacity>
                        {onPracticeQuestion ? (
                          <TouchableOpacity
                            testID={`cram-q-practice-${q.familyId}`}
                            accessibilityRole="button"
                            accessibilityLabel={`${q.titleKo} 문제 바로 연습하기`}
                            hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                            onPress={() => {
                              setSpeakingId(null);
                              void QuestionSpeechService.stopQuestionSpeech();
                              onPracticeQuestion(q.familyId, q.variantId);
                            }}
                            style={styles.practiceJumpBtn}
                          >
                            <Icon name="mic" size={13} color={colors.accentButton} />
                            <Text style={styles.practiceJumpText}>이 문제 연습하기</Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                      {isTransExpanded ? <Text style={styles.questionMeaningKo}>{q.meaningKo}</Text> : null}
                    </View>
                  );
                })}
              </View>
            </View>

            <View style={styles.cautionBox}>
              <Icon name="alert-circle" size={15} color={colors.primary} />
              <Text style={styles.cautionText}>{selected.cautionTip}</Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>뼈대 & 표현 맛보기</Text>
              <View style={styles.stepItem}>
                <Text style={styles.stepLabel}>{selected.steps[0].label}</Text>
                <Text style={styles.stepTip}>{selected.steps[0].tip}</Text>
              </View>
              <View testID="cram-sample-locked" style={{ gap: space.sm }}>
                {renderExpression(selected.steps[0].expressions[0])}
              </View>
            </View>

            <View testID="cram-boost-lock-card" style={styles.lockCard}>
              <View style={styles.lockHeader}>
                <Icon name="lock" size={18} color={colors.primary} />
                <Text style={styles.lockTitle}>벼락치기 초보 가이드 전체 열기</Text>
              </View>
              <Text style={styles.lockBody}>
                나머지 7개 유형의 4단계 답변 뼈대와 단계별 쉬운 말하기 표현 전체를 한 번 구매로 평생 보고 단어장에 담아 복습할 수 있어요.
              </Text>
              <ActionButton
                testID="cram-boost-buy-cta"
                label={`${CRAM_BOOST_PRICE_KRW.toLocaleString('ko-KR')}원 · 전체 가이드 보기`}
                onPress={() => setBuyOpen(true)}
              />
            </View>
          </>
        )}
      </ScrollView>

      <Modal testID="cram-boost-buy-modal" visible={buyOpen} transparent animationType="slide" onRequestClose={() => setBuyOpen(false)}>
        <View style={styles.scrim}>
          <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.sheet, { maxHeight: height * 0.85 }]}>
            <ScrollView contentContainerStyle={styles.sheetBody}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>벼락치기 초보 가이드 부스트팩</Text>
              <Text style={ui.body}>
                9개 모든 문제 유형의 답변 구조와 현지인 구어체·감정 표현·주제별 핵심 표현을 평생 소장하고 단어장으로 바로 복습할 수 있어요.
              </Text>
              <View style={styles.priceBox}>
                <Text style={styles.priceLabel}>일회성 구매 · 자동 결제 없음 · 평생 소장</Text>
                <Text style={styles.priceValue}>{CRAM_BOOST_PRICE_KRW.toLocaleString('ko-KR')}원</Text>
              </View>
              {onOpenStore ? (
                <ActionButton
                  testID="cram-boost-store-cta"
                  label="Google Play에서 구매하기"
                  onPress={() => {
                    setBuyOpen(false);
                    onOpenStore();
                  }}
                />
              ) : (
                <Text testID="cram-boost-sku-notice" style={ui.muted}>
                  내 정보 → 이용권 구매하기({CRAM_BOOST_PRODUCT_ID})에서 바로 구매할 수 있어요.
                </Text>
              )}
              {isAdmin ? (
                <ActionButton
                  testID="cram-boost-admin-preview"
                  label={adminPreviewUnlocked ? '관리자 미리보기 잠그기' : '관리자 미리보기 잠금 해제'}
                  variant="secondary"
                  onPress={() => {
                    setAdminPreviewUnlocked(v => !v);
                    setBuyOpen(false);
                  }}
                />
              ) : null}
              <ActionButton testID="cram-boost-modal-close" label="닫기" variant="quiet" onPress={() => setBuyOpen(false)} />
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  chipBar: { flexGrow: 0, borderBottomWidth: 1, borderBottomColor: colors.lineSubtle },
  chipBarContent: { gap: space.xs, paddingVertical: space.xs, alignItems: 'center' },
  typeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.line,
  },
  typeChipActive: { backgroundColor: colors.ink, borderColor: colors.ink },
  typeChipText: { fontSize: 13, lineHeight: 18, fontWeight: '600', color: colors.ink },
  typeChipTextActive: { color: colors.surface },
  body: { paddingTop: space.md, paddingBottom: space.xxxl, gap: space.md },
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    gap: 4,
  },
  heroHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  heroTitle: { ...type.heading, fontSize: 18, color: colors.ink },
  badgeText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.soft,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    overflow: 'hidden',
  },
  heroSubtitle: { ...type.small, color: colors.muted },
  speedRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, flexWrap: 'wrap' },
  speedLabel: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.inkSubtle },
  flowDivider: { height: 1, backgroundColor: colors.lineSubtle, marginVertical: space.xs },
  flowHint: { fontSize: 12, lineHeight: 17, fontWeight: '600', color: colors.muted },
  flowGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginTop: 2 },
  flowStepChip: {
    width: '48.8%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  flowStepChipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  flowStepChipLocked: { opacity: 0.72 },
  flowQuestionChip: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  flowMetaText: { fontSize: 11, lineHeight: 15, fontWeight: '600', color: colors.muted, includeFontPadding: false },
  flowMetaTextActive: { color: colors.surface },
  anchorHintRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
    marginTop: space.xs,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSubtle,
  },
  anchorHintText: { flex: 1, fontSize: 12, lineHeight: 17, color: colors.inkSubtle },
  anchorHintClose: { minWidth: 28, minHeight: 28, alignItems: 'center', justifyContent: 'center' },
  questionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  questionMetaGroup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.xs, flexWrap: 'wrap' },
  questionTitleKo: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  questionPromptEn: { fontSize: 16, lineHeight: 24, fontWeight: '700', color: colors.ink },
  questionFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.sm,
    flexWrap: 'wrap',
  },
  translationToggle: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 4, minHeight: 36, paddingVertical: 4 },
  translationToggleText: { fontSize: 12, lineHeight: 17, fontWeight: '600', color: colors.muted },
  practiceJumpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  practiceJumpText: { fontSize: 12, lineHeight: 16, fontWeight: '700', color: colors.accentButton, includeFontPadding: false },
  questionMeaningKo: { fontSize: 13, lineHeight: 19, color: colors.muted },
  flowNum: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flowNumActive: { backgroundColor: colors.surface },
  flowNumText: { fontSize: 11, lineHeight: 14, fontWeight: '700', color: colors.ink, includeFontPadding: false },
  flowNumTextActive: { color: colors.primary },
  flowStepText: { flex: 1, fontSize: 12, lineHeight: 17, fontWeight: '600', color: colors.inkSubtle, includeFontPadding: false },
  flowStepTextActive: { color: colors.surface, fontWeight: '700' },
  stepNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space.xs,
    borderTopWidth: 1,
    borderTopColor: colors.lineSubtle,
  },
  stepNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSubtle,
  },
  stepNavBtnDisabled: { opacity: 0.45 },
  stepNavText: { fontSize: 12, lineHeight: 17, fontWeight: '600', color: colors.ink, includeFontPadding: false },
  stepCounter: { fontSize: 12, lineHeight: 17, fontWeight: '700', color: colors.muted, fontVariant: ['tabular-nums'] },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    gap: space.sm,
  },
  sectionTitle: { ...type.subheading, fontSize: 15, color: colors.ink },
  stepItem: { gap: 2 },
  stepLabel: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: colors.ink },
  stepTip: { fontSize: 13, lineHeight: 19, color: colors.inkSubtle },
  cautionBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.xs,
    backgroundColor: colors.soft,
    borderRadius: radius.sm,
    padding: space.sm,
    marginTop: 2,
  },
  cautionText: { flex: 1, fontSize: 12, lineHeight: 18, color: colors.inkSubtle },
  groupHeading: { ...type.subheading, fontSize: 15, color: colors.ink, marginTop: space.xs },
  exprCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
    gap: space.xs,
  },
  exprTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  tagChip: { backgroundColor: colors.soft, paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.sm, flexShrink: 0 },
  tagText: { fontSize: 11, lineHeight: 16, fontWeight: '600', color: colors.ink, includeFontPadding: false },
  cardTopActions: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  saveIconBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveIconBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  exprRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  exprEn: { flex: 1, fontSize: 16, lineHeight: 23, fontWeight: '700', color: colors.ink },
  exprKo: { fontSize: 13, lineHeight: 19, color: colors.inkSubtle },
  ttsBtn: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  exampleBox: { backgroundColor: colors.surfaceSubtle, borderRadius: radius.sm, padding: space.sm, gap: 2, marginTop: 2 },
  exampleEn: { flex: 1, fontSize: 13, lineHeight: 19, color: colors.ink },
  exampleKo: { fontSize: 12, lineHeight: 18, color: colors.muted },
  lockCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primary,
    padding: space.lg,
    gap: space.sm,
  },
  lockHeader: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  lockTitle: { ...type.subheading, fontSize: 16, color: colors.ink },
  lockBody: { fontSize: 13, lineHeight: 20, color: colors.inkSubtle },
  errorText: { fontSize: 13, lineHeight: 19, color: colors.danger },
  scrim: { flex: 1, backgroundColor: '#00000055', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.canvas, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, width: '100%', maxWidth: 560, alignSelf: 'center' },
  sheetBody: { padding: space.xl, gap: space.md },
  sheetTitle: { ...type.heading, fontSize: 20, color: colors.ink },
  priceBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.md,
  },
  priceLabel: { fontSize: 13, lineHeight: 18, color: colors.muted },
  priceValue: { fontSize: 18, lineHeight: 24, fontWeight: '700', color: colors.ink },
});
