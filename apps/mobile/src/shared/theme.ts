import { Platform, type ViewStyle } from 'react-native';

const palette = {
  brand: '#B71234',
  brandStrong: '#8F102C',
  brandSoft: '#FCF0F3',
  primary: '#1557B0',
  primarySoft: '#E8F0FE',
  ink: '#202124',
  muted: '#5F6368',
  canvas: '#F6F8FB',
  surface: '#FFFFFF',
  surfaceAlt: '#F8F9FA',
  divider: '#E5E9F0',
  controlBorder: '#667085',
  focusRing: '#1557B0',
  successText: '#166534',
  successSoft: '#E8F5EE',
  dangerText: '#9B1C31',
  dangerSoft: '#FCE8EC',
  warningText: '#92400E',
  warningSoft: '#FEF3C7',
} as const;

export const colors = {
  ...palette,
  universityRed: palette.brand,
  universityRedDark: palette.brandStrong,
  googleBlue: palette.primary,
  googleBlueDark: '#0F438A',
  googleBlueSoft: palette.primarySoft,
  border: '#DADCE0',
  hairline: '#E8EAED',
  mapMarker: palette.primary,
  focus: palette.focusRing,
  success: '#137333',
  error: '#B91C1C',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  section: 32,
} as const;
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 } as const;
export const typography = {
  caption: { fontSize: 12, lineHeight: 18, fontWeight: '400' },
  secondary: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  action: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  heading: { fontSize: 18, lineHeight: 26, fontWeight: '600' },
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700' },
} as const;

function shadow(height: number, blur: number, opacity: number): ViewStyle {
  if (Platform.OS === 'web' && opacity === 0) return { boxShadow: 'none' };
  if (Platform.OS === 'web')
    return { boxShadow: `0 ${height}px ${blur}px rgba(0,0,0,${opacity})` };
  return {
    elevation: height,
    shadowColor: '#000000',
    shadowOpacity: opacity,
    shadowRadius: blur,
    shadowOffset: { width: 0, height },
  };
}
export const elevation = {
  flat: shadow(0, 0, 0),
  raised: shadow(2, 6, 0.08),
  floating: shadow(4, 12, 0.12),
};
