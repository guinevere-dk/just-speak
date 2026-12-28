import { colors as designColors } from '../theme/tokens';

export const colors = {
  canvas: designColors.bgCanvas,
  surface: designColors.bgSurface,
  surfaceSubtle: designColors.bgSurfaceSubtle,
  ink: designColors.textPrimary,
  inkSubtle: designColors.textSecondary,
  muted: designColors.textMuted,
  line: designColors.border,
  lineSubtle: designColors.divider,
  primary: designColors.brandPrimary,
  primaryDark: designColors.brandPrimaryDark,
  accent: designColors.recordingCoral,
  accentButton: designColors.brandPrimary,
  accentSoft: designColors.brandPrimarySoft,
  soft: designColors.bgTrack,
  feedbackHighlight: '#FFF29A',
  softHover: designColors.border,
  danger: designColors.danger,
  dangerSoft: designColors.dangerSoft,
  success: designColors.success,
  successSoft: designColors.successSoft,
  warning: designColors.warning,
  disabled: designColors.disabledBg,
  disabledText: designColors.disabledText,
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 40 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 };

export const type = {
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '700' as const },
  subheading: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 26, color: colors.ink },
  small: { fontSize: 14, lineHeight: 22, color: colors.muted },
  caption: { fontSize: 13, lineHeight: 19, color: colors.muted },
};

/** Logical window dimensions, never a model name or physical pixel resolution. */
export function layoutForWindow(width: number, fontScale = 1) {
  return {
    gutter: width < 360 ? space.lg : space.xl,
    stack: width < 360 || fontScale >= 1.3,
    wide: width >= 600,
    readingMax: 680,
    focusMax: 560,
    questionSize: width < 360 ? 22 : 26,
    questionLine: width < 360 ? 32 : 36,
  };
}
