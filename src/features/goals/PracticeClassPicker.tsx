import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, findNodeHandle, Modal, PanResponder, ScrollView, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRACTICE_CLASSES, PracticeClassId } from '../../domain/practiceGoal';
import { ActionButton, Icon } from '../../ui/primitives';
import { colors, radius, space, type } from '../../ui/theme';
import { usePracticeGoal } from './PracticeGoalContext';

export function PracticeClassPicker() {
  const context = usePracticeGoal();
  const [open, setOpen] = useState(false), [index, setIndex] = useState(0), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [reducedMotion, setReducedMotion] = useState(true);
  const offset = useRef(new Animated.Value(0)).current, animating = useRef(false), saveLock = useRef(false), epoch = useRef(0);
  const visible=useRef(false),mounted=useRef(true);
  const trigger = useRef<React.ElementRef<typeof TouchableOpacity>>(null), title = useRef<Text>(null);
  const { width, height, fontScale } = useWindowDimensions(), insets = useSafeAreaInsets();
  const cardWidth = Math.max(200, Math.min(344, width - insets.left - insets.right - 72));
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
  const gestures = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, state) => !busy && !animating.current && Math.abs(state.dx) > 12 && Math.abs(state.dx) > Math.abs(state.dy) * 1.5,
    onPanResponderRelease: (_event, state) => { if (Math.abs(state.dx) > 48 || Math.abs(state.vx) > 0.6) move(state.dx < 0 ? 1 : -1); },
  }), [open, busy, reducedMotion, cardWidth]);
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
    <TouchableOpacity ref={trigger} testID="practice-class-open" accessibilityRole="button"
      accessibilityLabel={context.goal ? `${PRACTICE_CLASSES[context.goal.classId - 1].name}, 반 변경` : '연습 목표 선택'}
      accessibilityState={{ expanded: open, disabled: !context.ready }} disabled={!context.ready}
      onPress={() => { if(!context.ready||saveLock.current)return;visible.current=true;epoch.current++; offset.setValue(0); setIndex((context.goal?.classId ?? 1) - 1); setMessage(''); setOpen(true); }}
      style={{ minWidth: 52, minHeight: 52, alignItems: 'center', justifyContent: 'center' }}>
      <View accessible={false} style={{ width: 31, height: 37 }}>
        <View style={[styles.miniCard, { transform: [{ translateX: 5 }, { translateY: -3 }, { rotate: '10deg' }], backgroundColor: colors.soft }]} />
        <View style={[styles.miniCard, { alignItems: 'center', justifyContent: 'center' }]}><Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>{context.goal?.classId ?? '—'}</Text></View>
      </View>
    </TouchableOpacity>
    <Modal visible={open} transparent animationType="none" onRequestClose={close} onShow={() => focus(title.current)} onDismiss={() => focus(trigger.current)}>
      <View testID="practice-class-modal" accessibilityViewIsModal style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.28)', justifyContent: 'flex-end', paddingTop: insets.top + 16 }}>
        <View style={{ backgroundColor: colors.canvas, borderTopLeftRadius: 28, borderTopRightRadius: 28, width: '100%', maxWidth: 560, alignSelf: 'center', maxHeight: height - insets.top - 16, flexShrink: 1 }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.line, marginTop: 12 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 24, paddingRight: 12, paddingTop: 8 }}>
            <Text ref={title} accessibilityRole="header" style={{ ...type.heading, color: colors.ink, flex: 1 }}>연습할 반</Text>
            <TouchableOpacity testID="practice-class-close" accessibilityRole="button" accessibilityLabel="반 선택 닫기" disabled={busy} onPress={close} style={styles.nav}><Icon name="x" size={20} color={colors.ink} /></TouchableOpacity>
          </View>
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 34, paddingBottom: 16, alignItems: 'center', gap: 20 }}>
            <View testID="practice-class-deck" style={{ width: cardWidth, marginRight: 14 }} {...gestures.panHandlers}>
              {[3, 2, 1].map(depth => <View key={depth} testID={`practice-class-back-${depth}`} accessible={false} importantForAccessibility="no-hide-descendants"
                style={[styles.card, { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: depth === 2 ? colors.soft : colors.surfaceSubtle,
                  transform: [{ translateX: depth * 6 }, { translateY: -depth * 8 }, { rotate: `${depth * 1.1}deg` }] }]} />)}
              <Animated.View testID="practice-class-front" style={[styles.card, { minHeight: fontScale > 1.3 ? undefined : 344, padding: 26, gap: 28, transform: [{ translateX: offset }, { rotate: offset.interpolate({ inputRange: [-400, 0, 400], outputRange: ['-5deg', '0deg', '5deg'] }) }] }]}>
                <View style={{ gap: 8 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text testID="practice-class-name" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 42, fontWeight: '700', letterSpacing: -1, color: colors.ink }}>{item.name}</Text>
                    <Text style={{ ...type.caption, color: colors.muted }}>{context.goal?.classId===item.id?'선택한 반':String(item.id).padStart(2, '0')}</Text>
                  </View>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24, paddingVertical: 18, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.lineSubtle }}>
                  <View style={{ gap: 5 }}><Text style={type.caption}>녹음 시간</Text><Text style={styles.metric}>1분 30초</Text></View>
                  <View style={{ gap: 5 }}><Text style={type.caption}>목표 문장</Text><Text style={styles.metric}>{item.sentences}문장</Text></View>
                </View>
                <Text testID="practice-class-description" style={{ ...type.body, color: colors.inkSubtle }}>{item.description}</Text>
              </Animated.View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: cardWidth }}>
              <TouchableOpacity testID="practice-class-prev" accessibilityRole="button" accessibilityLabel="이전 반" disabled={busy} onPress={() => move(-1)} style={styles.nav}><Icon name="chevron-left" size={20} color={colors.ink} /></TouchableOpacity>
              <View accessible accessibilityLabel={`${item.name}, ${index + 1} / 4`} accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 7 }}>{PRACTICE_CLASSES.map((value, position) => <View key={value.id} style={{ width: position === index ? 20 : 6, height: 6, borderRadius: 3, backgroundColor: position === index ? colors.ink : colors.line }} />)}</View>
              <TouchableOpacity testID="practice-class-next" accessibilityRole="button" accessibilityLabel="다음 반" disabled={busy} onPress={() => move(1)} style={styles.nav}><Icon name="chevron-right" size={20} color={colors.ink} /></TouchableOpacity>
            </View>
          </ScrollView>
          <View style={{ paddingHorizontal: 24, paddingTop: 8, paddingBottom: Math.max(20, insets.bottom + 12), gap: 8 }}>
            {message ? <Text accessibilityRole="alert" style={{ ...type.small, color: colors.danger }}>{message}</Text> : null}
            <ActionButton testID="practice-class-save" label="이 반으로 선택" busy={busy} disabled={!context.ready} onPress={() => void save()} />
          </View>
        </View>
      </View>
    </Modal>
  </>;
}
const styles = {
  miniCard: { position: 'absolute' as const, width: 27, height: 35, borderRadius: 6, borderWidth: 1, borderColor: colors.inkSubtle, backgroundColor: colors.surface },
  nav: { minWidth: 48, minHeight: 48, alignItems: 'center' as const, justifyContent: 'center' as const },
  card: { borderRadius: radius.xl, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.05, shadowRadius: 18, elevation: 2 },
  metric: { fontSize: 23, lineHeight: 32, fontWeight: '600' as const, letterSpacing: -0.6, color: colors.ink },
};
