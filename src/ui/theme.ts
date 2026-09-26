export const colors = {
  canvas: '#FAF6EF',
  surface: '#FFFCF7',
  surfaceSubtle: '#F4ECE1',
  ink: '#2D2723',
  inkSubtle: '#594F46',
  muted: '#786C62',
  line: '#E5DBD0',
  lineSubtle: '#EFE7DE',
  primary: '#A4402C',
  primaryDark: '#8C3321',
  soft: '#F8E4D7',
  softHover: '#F2D8C7',
  danger: '#AA382E',
  dangerSoft: '#FCE8DE',
  success: '#386A50',
  successSoft: '#EBF3ED',
  disabled: '#E8DED3',
  disabledText: '#A89D92',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 40 };
export const radius = { sm: 8, md: 12, lg: 16, full: 999 };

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
