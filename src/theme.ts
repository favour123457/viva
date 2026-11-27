// Viva design tokens — dark purple theme (matches the design canvas).
export const colors = {
  bg: '#0B0812',
  surface: '#16111F',
  surface2: '#1E1729',
  border: '#2A2236',
  divider: '#221B2E',
  text: '#F4F1FA',
  textSoft: '#C9C0D9',
  muted: '#A69CB8',
  faint: '#7D7290',
  primary: '#7C3AED',
  primaryBright: '#8B5CF6',
  primarySoft: '#C4A8FF',
  primaryPale: '#D4BFFF',
  highlight: '#241640',
  highlightBorder: '#5B3BA8',
  gold: '#F5C451',
  goldBg: '#2A2112',
  goldBorder: '#5A4520',
  success: '#6EE7A8',
  successBg: '#101A16',
  successBorder: '#1F4A36',
  danger: '#FCA5B5',
  dangerBg: '#3A1420',
  dangerBorder: '#6B2333',
  white: '#FFFFFF',
} as const;

export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

export const radius = { sm: 12, md: 16, lg: 20, xl: 22, pill: 999 } as const;

export type Weight = keyof typeof fonts;
