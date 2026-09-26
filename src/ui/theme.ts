export const colors = {
  canvas: '#FAF6EF', surface: '#FFFCF7', ink: '#302B27', muted: '#71645A',
  line: '#E4D9CC', primary: '#A4402C', soft: '#F8E4D7', danger: '#AA382E',
  dangerSoft: '#FCE8DE', success: '#386A50', disabled: '#E8DED3',
};
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = 12;
export const type = {
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700' as const },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '700' as const },
  body: { fontSize: 16, lineHeight: 26 },
  small: { fontSize: 14, lineHeight: 22 },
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
