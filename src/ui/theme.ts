export const colors = {
  canvas: '#FAF6EF',
  surface: '#FFFFFF',
  surfaceSubtle: '#F3ECE1',
  ink: '#1F2A44',
  inkSubtle: '#3D4963',
  muted: '#5C6475',
  line: '#E6DFD3',
  lineSubtle: '#EFE9DF',
  primary: '#1F2A44',
  primaryDark: '#141C2E',
  accent: '#FF6B4A',
  accentButton: '#D94E30',
  accentSoft: '#FFF0EB',
  soft: '#EFE9DE',
  feedbackHighlight: '#FFF29A',
  softHover: '#E5DDD0',
  danger: '#C93B3B',
  dangerSoft: '#FDECEA',
  success: '#2E7D32',
  successSoft: '#E8F5E9',
  warning: '#B45309',
  disabled: '#DDD6CA',
  disabledText: '#8E887E',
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
