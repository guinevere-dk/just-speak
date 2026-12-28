export const palette = {
  cream50: '#FAF6EE',
  white: '#FFFFFF',
  sand100: '#F4EFE5',
  sand200: '#EFEAE0',
  sand300: '#EDE8DD',
  sand400: '#E6E0D4',
  sage50: '#E7F1EC',
  sage600: '#2F6652',
  sage700: '#245040',
  sage400: '#5B8776',
  coral50: '#FBECEB',
  coral500: '#C95149',
  amber50: '#FDF3E7',
  amber600: '#B86B21',
  ink900: '#1C2320',
  ink600: '#525B56',
  ink500: '#6E7571',
  ink300: '#9CA39F',
  scrim: 'rgba(28, 35, 32, 0.42)',
} as const;

export const colors = {
  bgCanvas: palette.cream50,
  bgSurface: palette.white,
  bgSurfaceSubtle: palette.sand100,
  bgTrack: palette.sand200,
  brandPrimary: palette.sage600,
  brandPrimaryDark: palette.sage700,
  brandPrimarySoft: palette.sage50,
  brandMuted: palette.sage400,
  recordingCoral: palette.coral500,
  danger: palette.coral500,
  dangerSoft: palette.coral50,
  success: palette.sage600,
  successSoft: palette.sage50,
  warning: palette.amber600,
  warningSoft: palette.amber50,
  textPrimary: palette.ink900,
  textSecondary: palette.ink600,
  textMuted: palette.ink500,
  textInverse: palette.white,
  border: palette.sand400,
  divider: palette.sand300,
  disabledBg: palette.sand400,
  disabledText: palette.ink300,
  tabActive: palette.sage600,
  tabInactive: palette.ink500,
  scrim: palette.scrim,
} as const;

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  xs: 6,
  sm: 8,
  md: 12,
  lg: 18,
  xl: 24,
  full: 999,
} as const;

export const typography = {
  pageTitle: { fontSize: 22, lineHeight: 30, fontWeight: '700' as const, letterSpacing: -0.4 },
  sectionTitle: { fontSize: 18, lineHeight: 26, fontWeight: '700' as const, letterSpacing: -0.2 },
  cardTitle: { fontSize: 16, lineHeight: 24, fontWeight: '600' as const },
  questionEn: { fontSize: 21, lineHeight: 30, fontWeight: '600' as const, letterSpacing: -0.3 },
  body: { fontSize: 15, lineHeight: 24, fontWeight: '400' as const },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' as const },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' as const },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '500' as const },
  micro: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const },
  timer: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700' as const,
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
} as const;

export const iconSpec = {
  strokeWidth: 1.75,
  size: {
    xs: 14,
    sm: 16,
    md: 18,
    lg: 20,
    tab: 22,
    xl: 24,
  },
} as const;

export const shadows = {
  card: {
    shadowColor: '#1C2320',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  pill: {
    shadowColor: '#1C2320',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  sheet: {
    shadowColor: '#1C2320',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 8,
  },
} as const;

export const layout = {
  maxContentWidth: 680,
  focusMaxWidth: 560,
  headerHeight: 56,
  tabBarMinHeight: 62,
  recordingZoneMinHeight: 168,
  touchTargetMin: 44,
  screenPadding: 20,
} as const;
