import React, { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, ScrollViewProps,
  StyleSheet, Text, TouchableOpacity, TouchableOpacityProps, useWindowDimensions, View, ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Feather from '@expo/vector-icons/Feather';
import { BrandLoader } from '../components/ui/BrandLoader';
import { shadows } from '../theme/tokens';
import { colors, layoutForWindow, radius, space, type } from './theme';

export type IconName = React.ComponentProps<typeof Feather>['name'];
export function Icon({ name, size = 22, color = colors.muted }: { name: IconName; size?: number; color?: string }) {
  return <Feather name={name} size={size} color={color} accessible={false} importantForAccessibility="no-hide-descendants" />;
}

/** Optional SafeAreaProvider wrapper for native Modals that tolerates minimal test mocks. */
export function ModalSafeAreaProvider({ children }: React.PropsWithChildren) {
  try {
    const mod = require('react-native-safe-area-context') as {
      SafeAreaProvider?: React.ComponentType<React.PropsWithChildren & { initialMetrics?: unknown }>;
      initialWindowMetrics?: unknown;
    };
    if (typeof mod?.SafeAreaProvider === 'function') {
      const Provider = mod.SafeAreaProvider;
      return <Provider initialMetrics={mod.initialWindowMetrics}>{children}</Provider>;
    }
  } catch { /* Test mocks may omit SafeAreaProvider. */ }
  return <>{children}</>;
}

/** Only app and native-modal roots own system insets. Screens must not inset again. */
export function SafeWindow({ children }: React.PropsWithChildren) {
  const [keyboard, setKeyboard] = useState(Keyboard.isVisible());
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setKeyboard(true));
    const hide = Keyboard.addListener(hideEvent, () => setKeyboard(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return <SafeAreaView style={ui.fill} edges={keyboard ? ['top', 'left', 'right'] : ['top', 'left', 'right', 'bottom']}>
    <KeyboardAvoidingView style={ui.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      {children}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function Screen({ focus = false, style, ...props }: ViewProps & { focus?: boolean }) {
  const { width, fontScale } = useWindowDimensions();
  const layout = layoutForWindow(width, fontScale);
  return <View {...props} style={[ui.fill, ui.column, { maxWidth: focus ? layout.focusMax : layout.readingMax }, style]} />;
}

export function PageScroll({ contentContainerStyle, scrollRef, ...props }: ScrollViewProps & { scrollRef?: React.Ref<ScrollView> }) {
  const { width } = useWindowDimensions();
  return <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" {...props}
    contentContainerStyle={[ui.scroll, { paddingHorizontal: layoutForWindow(width).gutter }, contentContainerStyle]} />;
}

export function ScreenHeader({ title, onBack, backLabel = '돌아가기', disabled = false, testID, actions }: {
  title: string; onBack: () => void; backLabel?: string; disabled?: boolean; testID?: string; actions?: React.ReactNode;
}) {
  return <View style={ui.header}>
    <TouchableOpacity style={ui.iconButton} onPress={onBack} disabled={disabled} testID={testID}
      accessibilityRole="button" accessibilityLabel={backLabel} accessibilityState={{ disabled }}>
      <Icon name="arrow-left" size={24} color={disabled ? colors.muted : colors.ink} />
    </TouchableOpacity>
    <Text style={ui.headerTitle} accessibilityRole="header" numberOfLines={1}>{title}</Text>
    {actions}
  </View>;
}

export function ActionButton({ label, icon, variant = 'primary', busy = false, disabled, style, ...props }:
  TouchableOpacityProps & { label: string; icon?: IconName; variant?: 'primary' | 'accent' | 'secondary' | 'quiet'; busy?: boolean }) {
  const inactive = disabled || busy;
  const color = inactive ? colors.muted : (variant === 'primary' || variant === 'accent') ? colors.surface : colors.primary;
  return <TouchableOpacity accessibilityRole="button" accessibilityLabel={label} {...props}
    accessibilityState={{ ...props.accessibilityState, disabled: Boolean(inactive), busy }} disabled={inactive}
    style={[ui.action, variant === 'accent' ? ui.accent : variant === 'primary' ? ui.primary : variant === 'secondary' ? ui.secondary : ui.quiet,
      inactive && (variant === 'primary' || variant === 'accent') && ui.disabled, style]}>
    {busy ? <BrandLoader size="small" color={color} /> : icon ? <Icon name={icon} color={color} size={18} /> : null}
    <Text style={[ui.actionText, { color }]}>{label}</Text>
  </TouchableOpacity>;
}

export function RecordingControl({ recording, paused = false, ready = false, busy = false, seconds, onPress, testID }: {
  recording: boolean; paused?: boolean; ready?: boolean; busy?: boolean; seconds: number; onPress: () => void; testID?: string;
}) {
  const { height } = useWindowDimensions();
  const label = recording ? '녹음 마치기' : ready ? '다시 녹음' : '녹음 시작';
  const time = `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${Math.floor(seconds % 60).toString().padStart(2, '0')}`;
  return <View style={[ui.recordArea, height < 720 && ui.compactRecordArea]}>
    <Text style={[ui.recordStatus, recording && { color: colors.danger }]} accessibilityLiveRegion="polite">
      {busy ? recording ? '녹음을 저장하고 있어요...' : '녹음을 준비하고 있어요...' : paused ? '일시정지됨' : recording ? '녹음 중' : ready ? '녹음 완료' : '편하게 말해 보세요'}
    </Text>
    <Text style={ui.timer} accessibilityLabel={`녹음 시간 ${time}`}>{time}</Text>
    <TouchableOpacity onPress={onPress} disabled={busy} testID={testID} accessibilityRole="button"
      accessibilityLabel={label} accessibilityState={{ disabled: busy, busy }}
      style={[ui.recordButton, ready && ui.recordReady, recording && ui.recordActive, busy && ui.disabled]}>
      {busy ? <BrandLoader color={colors.primary} /> :
          <Icon name={recording ? 'square' : ready ? 'rotate-ccw' : 'mic'} size={32} color={recording ? colors.surface : ready ? colors.primary : colors.surface} />}
    </TouchableOpacity>
    <Text style={ui.recordLabel}>{label}</Text>
  </View>;
}

export const ui = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.canvas },
  column: { width: '100%', alignSelf: 'center' },
  scroll: { flexGrow: 1, paddingTop: space.md, paddingBottom: space.xxxl },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs, paddingVertical: space.sm, gap: space.xs },
  headerTitle: { ...type.heading, color: colors.ink, flex: 1, paddingRight: space.md },
  iconButton: { minWidth: 48, minHeight: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  action: { minHeight: 50, borderRadius: radius.md, paddingHorizontal: space.lg, paddingVertical: space.md, flexDirection: 'row', gap: space.sm, alignItems: 'center', justifyContent: 'center' },
  primary: { backgroundColor: colors.primary },
  accent: { backgroundColor: colors.accentButton },
  secondary: { backgroundColor: colors.soft },
  quiet: { backgroundColor: 'transparent' },
  disabled: { backgroundColor: colors.disabled },
  actionText: { fontSize: 15, lineHeight: 22, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
  section: { paddingVertical: space.lg, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, gap: space.sm },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 0, padding: space.lg, marginVertical: space.xs, gap: space.sm, ...shadows.card },
  heading: { ...type.heading, color: colors.ink },
  body: { ...type.body, color: colors.ink },
  muted: { ...type.small, color: colors.muted },
  recordArea: { alignItems: 'center', paddingVertical: space.lg, gap: space.md },
  compactRecordArea: { paddingVertical: space.md, gap: space.sm },
  recordStatus: { ...type.small, fontWeight: '600', color: colors.muted },
  timer: { fontSize: 34, lineHeight: 44, color: colors.ink, fontWeight: '700', fontVariant: ['tabular-nums'] },
  recordButton: { width: 84, height: 84, borderRadius: 42, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentButton },
  recordReady: { backgroundColor: colors.soft },
  recordActive: { backgroundColor: colors.danger },
  recordLabel: { ...type.small, color: colors.ink, fontWeight: '600' },
});
