import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, findNodeHandle, GestureResponderEvent, Modal, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Layers, X } from 'lucide-react-native';
import { PRACTICE_CLASSES, PracticeClassId } from '../../domain/practiceGoal';
import { ActionButton } from '../../ui/primitives';
import { colors as designColors, iconSpec, radius as designRadius, shadows, spacing } from '../../theme/tokens';
import { colors, type } from '../../ui/theme';
import { usePracticeGoal } from './PracticeGoalContext';

export function PracticeClassPicker({ autoOpenWhenUnset = false, blocked = false, triggerStyle = 'card', openRequest = 0, promptText }: { autoOpenWhenUnset?: boolean; blocked?: boolean; triggerStyle?: 'card' | 'chip' | 'none'; openRequest?: number; promptText?: string } = {}) {
  const context = usePracticeGoal();
  const [open, setOpen] = useState(false), [index, setIndex] = useState(0), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [reducedMotion, setReducedMotion] = useState(true);
  const offset = useRef(new Animated.Value(0)).current, animating = useRef(false), saveLock = useRef(false), epoch = useRef(0);
  const visible=useRef(false),mounted=useRef(true),autoOpenedRef=useRef(false),handledOpenRequest=useRef(0);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const trigger = useRef<React.ElementRef<typeof TouchableOpacity>>(null), title = useRef<Text>(null);
  const { width, height, fontScale } = useWindowDimensions(), insets = useSafeAreaInsets();
  const cardWidth = Math.max(160, Math.min(248, width - insets.left - insets.right - 88));
  const cardHeight = Math.min(fontScale > 1.3 ? 520 : Math.round(cardWidth * 1.65), height - insets.top - insets.bottom - 48);
  const openModal = () => { if (!context.ready || saveLock.current) return; visible.current = true; epoch.current++; offset.setValue(0); setIndex((context.goal?.classId ?? 1) - 1); setMessage(''); setOpen(true); };
  useEffect(() => {
    if (openRequest > handledOpenRequest.current) {
      handledOpenRequest.current = openRequest;
      if (context.available && context.ready && !saveLock.current) {
        visible.current = true;
        epoch.current++;
        offset.setValue(0);
        setIndex((context.goal?.classId ?? 1) - 1);
        setMessage('');
        setOpen(true);
      }
    }
  }, [openRequest, context.available, context.ready, context.goal, offset]);
  useEffect(() => {
    if (!context.available) { autoOpenedRef.current = false; return; }
    if (autoOpenWhenUnset && !blocked && context.ready && !context.goal && !autoOpenedRef.current && !open && !saveLock.current) {
      autoOpenedRef.current = true;
      visible.current = true;
      epoch.current++;
      offset.setValue(0);
      setIndex(0);
      setMessage('');
      setOpen(true);
    }
  }, [autoOpenWhenUnset, blocked, context.available, context.ready, context.goal, open, offset]);
  const close = () => { if (saveLock.current) return; visible.current=false;epoch.current++; offset.stopAnimation(); animating.current = false; setOpen(false); };
  useEffect(() => {
    let alive = true;mounted.current=true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (alive) setReducedMotion(value); }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', setReducedMotion);
    const app = AppState.addEventListener('change', state => { if (state !== 'active' && !saveLock.current) { visible.current=false;epoch.current++; offset.stopAnimation(); animating.current = false; setOpen(false); } });
    return () => { alive = false; mounted.current=false;visible.current=false;epoch.current++; offset.stopAnimation(); motion.remove(); app.remove(); };
  }, [offset]);
  const move = (direction: number) => {
    if (!visible.current || saveLock.current || animating.current) return;
    if (reducedMotion) { setIndex(value => (value + direction + 4) % 4); return; }
    animating.current = true; const ticket = epoch.current;
    Animated.timing(offset, { toValue: -direction * (cardWidth + 32), duration: 150, useNativeDriver: true }).start(({ finished }) => {
      if (!finished || ticket !== epoch.current) return;
      setIndex(value => (value + direction + 4) % 4); offset.setValue(direction * 56);
      Animated.spring(offset, { toValue: 0, damping: 24, stiffness: 240, mass: 0.8, useNativeDriver: true }).start(() => { if (ticket === epoch.current) animating.current = false; });
    });
  };
  const gestures = {
    onTouchStart: (event: GestureResponderEvent) => {
      const { pageX, pageY, touches } = event.nativeEvent;
      swipeStart.current = touches.length === 1 ? { x: pageX, y: pageY } : null;
    },
    onTouchEnd: (event: GestureResponderEvent) => {
      const start = swipeStart.current; swipeStart.current = null;
      if (!start) return;
      const dx = event.nativeEvent.pageX - start.x, dy = event.nativeEvent.pageY - start.y;
      if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
    },
    onTouchCancel: () => { swipeStart.current = null; },
  };
  const focus = (target: Parameters<typeof findNodeHandle>[0]) => { const node = target && findNodeHandle(target); if (node) AccessibilityInfo.setAccessibilityFocus(node); };
  const save = async () => {
    if (!visible.current || saveLock.current || animating.current) return;
    saveLock.current = true; setBusy(true); setMessage(''); const ticket = epoch.current;
    try { await context.save((index + 1) as PracticeClassId); if (ticket === epoch.current&&mounted.current) { visible.current=false;setOpen(false); epoch.current++; } }
    catch { if (ticket === epoch.current) setMessage('반을 저장하지 못했어요. 다시 선택해 주세요.'); }
    finally { saveLock.current = false; if (mounted.current&&(ticket === epoch.current || ticket + 1 === epoch.current)) setBusy(false); }
  };
  const item = PRACTICE_CLASSES[index];
  if (!context.available) return null;
  return <>
    {triggerStyle === 'card' ? <TouchableOpacity ref={trigger} testID="practice-class-open" accessibilityRole="button"
      accessibilityLabel={context.goal ? `${PRACTICE_CLASSES[context.goal.classId - 1].name}, 반 변경` : '연습 목표 선택'}
      accessibilityState={{ expanded: open, disabled: !context.ready }} disabled={!context.ready}
      onPress={openModal}
      style={styles.triggerPill}>
      <Text testID="practice-class-current" style={styles.triggerLabel}>{context.goal ? PRACTICE_CLASSES[context.goal.classId - 1].name : '반 선택'}</Text>
      <ChevronRight size={15} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false} />
    </TouchableOpacity> : triggerStyle === 'chip' ? <TouchableOpacity ref={trigger} testID="practice-class-chip" accessibilityRole="button"
      accessibilityLabel={context.goal ? `${PRACTICE_CLASSES[context.goal.classId - 1].name}, 반 변경` : '목표 반 선택하기'}
      accessibilityState={{ expanded: open, disabled: !context.ready }} disabled={!context.ready}
      onPress={openModal}
      style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: designColors.brandPrimarySoft, borderWidth: 1, borderColor: designColors.brandPrimary }}>
      <Layers size={14} strokeWidth={iconSpec.strokeWidth} color={designColors.brandPrimary} accessible={false} />
      <Text style={{ fontSize: 13, lineHeight: 18, fontWeight: '600', color: designColors.brandPrimary }}>{context.goal ? `${PRACTICE_CLASSES[context.goal.classId - 1].name} · ${context.goal.sentences}문장` : '목표 반 선택하기'}</Text>
    </TouchableOpacity> : null}
    <Modal visible={open} transparent animationType="none" onRequestClose={close} onShow={() => focus(title.current)} onDismiss={() => focus(trigger.current)}>
      <View testID="practice-class-modal" accessibilityViewIsModal style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24, paddingHorizontal: 16 }}>
        <TouchableOpacity testID="practice-class-dismiss" accessible={false} importantForAccessibility="no" disabled={busy} onPress={close}
          style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} />
        <View testID="practice-class-deck" style={{ width: cardWidth, height: cardHeight, marginLeft: 16 }} {...gestures}>
          {[3, 2, 1].map(depth => <View key={depth} testID={`practice-class-back-${depth}`} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
            style={[styles.card, { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: depth === 2 ? designColors.brandPrimarySoft : designColors.bgSurfaceSubtle,
              transform: [{ translateX: -depth * 7 }, { translateY: depth * 5 }, { rotate: `${-depth * (fontScale > 1.3 ? 1.5 : 3)}deg` }, { scale: 1 - depth * 0.015 }] }]}>
            <View style={{ flex: 1, margin: 9, borderRadius: 11, backgroundColor: designColors.bgSurfaceSubtle, alignItems: 'center', justifyContent: 'center' }}>
              <Layers size={34} strokeWidth={iconSpec.strokeWidth} color={designColors.border} accessible={false} />
            </View>
          </View>)}
          <Animated.View testID="practice-class-front" style={[styles.card, { height: cardHeight, transform: [{ translateX: offset }, { rotate: offset.interpolate({ inputRange: [-400, 0, 400], outputRange: ['-5deg', '0deg', '5deg'] }) }] }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, paddingTop: 8 }}>
              <Text ref={title} testID="practice-class-name" accessibilityRole="header" style={{ fontSize: 26, lineHeight: 34, fontWeight: '700', letterSpacing: -1, color: colors.ink, flex: 1 }}>{item.name}</Text>
              <TouchableOpacity testID="practice-class-close" accessibilityRole="button" accessibilityLabel="반 선택 닫기" disabled={busy} onPress={close} style={styles.nav}><X size={18} strokeWidth={iconSpec.strokeWidth} color={designColors.textMuted} accessible={false} /></TouchableOpacity>
            </View>
            {promptText && !context.goal ? <Text testID="practice-class-prompt" style={{ paddingHorizontal: 18, paddingTop: 2, paddingBottom: 6, fontSize: 13, lineHeight: 19, color: colors.primary, fontWeight: '600' }}>{promptText}</Text> : null}
            <ScrollView {...gestures} style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ paddingHorizontal: 18, paddingTop: 12, paddingBottom: 12, gap: 18 }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, paddingVertical: 15, borderTopWidth: 1, borderBottomWidth: 1, borderColor: designColors.divider }}>
                <View style={{ gap: 4 }}><Text style={type.caption}>녹음 시간</Text><Text style={styles.metric}>1분 30초</Text></View>
                <View style={{ gap: 4 }}><Text style={type.caption}>목표 문장</Text><Text style={styles.metric}>{item.sentences}문장</Text></View>
              </View>
              <Text testID="practice-class-description" style={{ fontSize: 14, lineHeight: 22, color: colors.inkSubtle }}>{item.description}</Text>
            </ScrollView>
            <View style={{ paddingHorizontal: 16, paddingBottom: 16, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <TouchableOpacity testID="practice-class-prev" accessibilityRole="button" accessibilityLabel="이전 반" disabled={busy} onPress={() => move(-1)} style={styles.nav}><ChevronLeft size={20} strokeWidth={iconSpec.strokeWidth} color={designColors.textPrimary} accessible={false} /></TouchableOpacity>
                <View accessible accessibilityLabel={`${item.name}, ${index + 1} / 4`} accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 7 }}>{PRACTICE_CLASSES.map((value, position) => <View key={value.id} style={{ width: position === index ? 20 : 6, height: 6, borderRadius: 3, backgroundColor: position === index ? designColors.brandPrimary : designColors.border }} />)}</View>
                <TouchableOpacity testID="practice-class-next" accessibilityRole="button" accessibilityLabel="다음 반" disabled={busy} onPress={() => move(1)} style={styles.nav}><ChevronRight size={20} strokeWidth={iconSpec.strokeWidth} color={designColors.textPrimary} accessible={false} /></TouchableOpacity>
              </View>
              {message ? <Text accessibilityRole="alert" style={{ ...type.small, color: colors.danger }}>{message}</Text> : null}
              <ActionButton testID="practice-class-save" label="이 반으로 선택" busy={busy} disabled={!context.ready} onPress={() => void save()} />
            </View>
          </Animated.View>
        </View>
      </View>
    </Modal>
  </>;
}
const styles = {
  triggerPill: { minHeight: 44, flexShrink: 0, marginLeft: 'auto' as const, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 2, paddingHorizontal: spacing.md, borderRadius: designRadius.full, backgroundColor: designColors.bgSurfaceSubtle },
  triggerLabel: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const, color: designColors.textPrimary },
  nav: { minWidth: 48, minHeight: 48, alignItems: 'center' as const, justifyContent: 'center' as const },
  card: { borderRadius: designRadius.lg, borderWidth: 0, backgroundColor: designColors.bgSurface, ...shadows.card, shadowOpacity: 0.12, shadowRadius: 22, elevation: 8 },
  metric: { fontSize: 21, lineHeight: 28, fontWeight: '600' as const, letterSpacing: -0.6, color: designColors.textPrimary },
};
