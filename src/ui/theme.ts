export const colors = {
  canvas: '#FBFBFB',
  surface: '#FFFFFF',
  surfaceSubtle: '#F4F4F5',
  ink: '#1A1A1A',
  inkSubtle: '#4A4A4A',
  muted: '#737373',
  line: '#E5E5E7',
  lineSubtle: '#EFEFEF',
  primary: '#1A1A1A',
  primaryDark: '#000000',
  soft: '#F0F0F2',
  feedbackHighlight: '#FFF29A',
  softHover: '#E4E4E7',
  danger: '#D32F2F',
  dangerSoft: '#FDECEA',
  success: '#2E7D32',
  successSoft: '#E8F5E9',
  disabled: '#E0E0E0',
  disabledText: '#9E9E9E',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 40 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, full: 999 };

export const type = {
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '700' as const },
  subheading: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 26, color: colors.ink },
  small: { fontSize: 14, lineHeight: 22, color: colors.muted },
  caption: { fontSize: 12, lineHeight: 18, color: colors.muted },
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
