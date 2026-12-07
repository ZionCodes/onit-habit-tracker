import { useColorScheme, type TextStyle } from 'react-native';
import { cubicBezier, Easing } from 'react-native-reanimated';

import { useStore } from './store';

export { currentHabitColor, HABIT_COLORS } from './habitColors';

/**
 * Colour schemes, each with a dark and a light side. `accent` fills buttons and pills
 * (with `onAccent` text on top); `accentInk` is the accent where it has to read as an
 * icon or text on the background, so light themes darken it.
 */
type Colors = {
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  muted: string;
  faint: string;
  empty: string;
  accent: string;
  accentInk: string;
  onAccent: string;
  danger: string;
};

export const PALETTES = {
  // The default: warm graphite (dark) and paper (light) with the Onit lime accent.
  // Calm premium: one warm-neutral family, soft contrast between surfaces, lime used sparingly.
  lime: {
    label: 'Lime',
    dark: {
      bg: '#0E0F11',
      card: '#17181B',
      cardAlt: '#212226',
      border: '#2A2B30',
      text: '#F2F1EC',
      muted: '#A3A29B',
      faint: '#6C6B66',
      empty: '#24252A',
      accent: '#C8F04A',
      accentInk: '#C8F04A',
      onAccent: '#121212',
      danger: '#FF6B6B',
    },
    light: {
      bg: '#F3F2EE',
      card: '#FFFFFF',
      cardAlt: '#EAE9E3',
      border: '#E0DED6',
      text: '#141416',
      muted: '#5F5E58',
      faint: '#9B9A93',
      empty: '#E6E4DD',
      accent: '#C8F04A',
      accentInk: '#4D7C0F',
      onAccent: '#141416',
      danger: '#C93C3C',
    },
  },
  // "Dusk": deep indigo night, days lighting up in sunflower. The v1.1-1.4 look.
  dusk: {
    label: 'Dusk',
    dark: {
      bg: '#171B36',
      card: '#20254A',
      cardAlt: '#2A3060',
      border: '#343B6C',
      text: '#F3F1FF',
      muted: '#A5A8CC',
      faint: '#72769F',
      empty: '#2C3263',
      accent: '#F5B82E',
      accentInk: '#F5B82E',
      onAccent: '#1C1F3D',
      danger: '#FF7A7A',
    },
    light: {
      bg: '#F5F4FB',
      card: '#FFFFFF',
      cardAlt: '#ECEBF7',
      border: '#DEDCF0',
      text: '#1C1F3D',
      muted: '#5E6189',
      faint: '#9597B8',
      empty: '#E6E5F3',
      accent: '#F5B82E',
      accentInk: '#A16207',
      onAccent: '#1C1F3D',
      danger: '#C93C3C',
    },
  },
  forest: {
    label: 'Forest',
    dark: {
      bg: '#0E1714',
      card: '#16231F',
      cardAlt: '#1F302A',
      border: '#29403A',
      text: '#EEF5F1',
      muted: '#9DB5AB',
      faint: '#6B8479',
      empty: '#1F2F29',
      accent: '#4ADE9A',
      accentInk: '#4ADE9A',
      onAccent: '#0B1A13',
      danger: '#FF7A7A',
    },
    light: {
      bg: '#F3F7F4',
      card: '#FFFFFF',
      cardAlt: '#E6EFE9',
      border: '#D6E3DB',
      text: '#0F1D18',
      muted: '#4F6A5E',
      faint: '#8EA59A',
      empty: '#E1EBE5',
      accent: '#4ADE9A',
      accentInk: '#15803D',
      onAccent: '#0B1A13',
      danger: '#C93C3C',
    },
  },
  ember: {
    label: 'Ember',
    dark: {
      bg: '#171312',
      card: '#221C1A',
      cardAlt: '#2E2623',
      border: '#3B312D',
      text: '#FBF3EE',
      muted: '#BFAEA6',
      faint: '#85756E',
      empty: '#2D2522',
      accent: '#FF7A45',
      accentInk: '#FF7A45',
      onAccent: '#1F1210',
      // Pinker than the coral accent, so "over the limit" never looks like a highlight.
      danger: '#FF5C8A',
    },
    light: {
      bg: '#FBF7F4',
      card: '#FFFFFF',
      cardAlt: '#F3ECE7',
      border: '#E8DDD6',
      text: '#1F1512',
      muted: '#6E5A52',
      faint: '#A8968E',
      empty: '#EFE6E0',
      accent: '#FF7A45',
      accentInk: '#C2410C',
      onAccent: '#1F1210',
      danger: '#BE123C',
    },
  },
  ocean: {
    label: 'Ocean',
    dark: {
      bg: '#0A1420',
      card: '#111E2D',
      cardAlt: '#1A2A3D',
      border: '#24364C',
      text: '#EEF4FA',
      muted: '#9FB3C8',
      faint: '#6A7F95',
      empty: '#1A293B',
      accent: '#38BDF8',
      accentInk: '#38BDF8',
      onAccent: '#04121C',
      danger: '#FF7A7A',
    },
    light: {
      bg: '#F2F6FA',
      card: '#FFFFFF',
      cardAlt: '#E5EDF5',
      border: '#D5E1EC',
      text: '#0B1724',
      muted: '#4E6377',
      faint: '#8DA0B3',
      empty: '#E1E9F1',
      accent: '#38BDF8',
      accentInk: '#0369A1',
      onAccent: '#04121C',
      danger: '#C93C3C',
    },
  },
  // Soft lavender on a violet-black night, the calm premium look.
  iris: {
    label: 'Iris',
    dark: {
      bg: '#110E17',
      card: '#1B1724',
      cardAlt: '#262031',
      border: '#322A40',
      text: '#F5F2FB',
      muted: '#ADA5BF',
      faint: '#766E88',
      empty: '#251F30',
      accent: '#B79CFF',
      accentInk: '#B79CFF',
      onAccent: '#160F26',
      danger: '#FF8A6B',
    },
    light: {
      bg: '#F7F5FC',
      card: '#FFFFFF',
      cardAlt: '#EEEAF8',
      border: '#E1DBF0',
      text: '#18122A',
      muted: '#5F5675',
      faint: '#9A92AE',
      empty: '#E9E4F5',
      accent: '#B79CFF',
      accentInk: '#6D28D9',
      onAccent: '#160F26',
      danger: '#C93C3C',
    },
  },
  // Pure black for OLED screens, white as the only accent; habit colours carry the rest.
  mono: {
    label: 'Mono',
    dark: {
      bg: '#000000',
      card: '#111111',
      cardAlt: '#1C1C1E',
      border: '#2A2A2D',
      text: '#FAFAFA',
      muted: '#A1A1A6',
      faint: '#6E6E73',
      empty: '#1F1F22',
      accent: '#FAFAFA',
      accentInk: '#FAFAFA',
      onAccent: '#000000',
      danger: '#FF6B6B',
    },
    light: {
      bg: '#F5F5F5',
      card: '#FFFFFF',
      cardAlt: '#EBEBEB',
      border: '#DEDEDE',
      text: '#0A0A0A',
      muted: '#5C5C61',
      faint: '#9C9CA1',
      empty: '#E6E6E6',
      accent: '#0A0A0A',
      accentInk: '#0A0A0A',
      onAccent: '#FFFFFF',
      danger: '#C93C3C',
    },
  },
} satisfies Record<string, { label: string; dark: Colors; light: Colors }>;

export type PaletteKey = keyof typeof PALETTES;
export const DEFAULT_PALETTE: PaletteKey = 'lime';

export function paletteFor(key: string | undefined): (typeof PALETTES)[PaletteKey] {
  return PALETTES[key as PaletteKey] ?? PALETTES[DEFAULT_PALETTE];
}

export type { Colors };

export function useTheme() {
  const pref = useStore((s) => s.settings.theme);
  const palette = useStore((s) => s.settings.palette);
  const system = useColorScheme();
  const scheme: 'dark' | 'light' = pref === 'system' ? (system === 'light' ? 'light' : 'dark') : pref;
  return { scheme, c: paletteFor(palette)[scheme] };
}

export function withAlpha(hex: string, alpha: number) {
  return hex + Math.round(alpha * 255).toString(16).padStart(2, '0');
}

/** Corner radius: pills for controls, a soft card, a tighter input. Pair with borderCurve: 'continuous'. */
export const R = { pill: 999, card: 24, input: 16 } as const;

/**
 * Card depth. Light mode lifts cards off the paper with a soft, wide shadow; dark mode
 * relies on the lighter card colour (shadows don't read on near-black).
 */
export function surface(scheme: 'dark' | 'light') {
  return scheme === 'light' ? { boxShadow: '0 1px 2px rgba(20, 20, 22, 0.04), 0 6px 20px rgba(20, 20, 22, 0.05)' } : null;
}

/** Spacing on a 4-point grid: rows < groups < sections. */
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 28 } as const;

/**
 * Two faces, loaded at start-up (see FONT_ASSETS): Plus Jakarta Sans for titles and numbers,
 * Inter for everything you read. Each weight is its own file, so styles name the family
 * directly instead of setting fontWeight (Android would fake the weight).
 */
export const font = {
  regular: { fontFamily: 'Inter_400Regular' },
  medium: { fontFamily: 'Inter_500Medium' },
  semibold: { fontFamily: 'Inter_600SemiBold' },
  bold: { fontFamily: 'Inter_700Bold' },
} as const satisfies Record<string, TextStyle>;

/** Display face, one step heavier than the text weight it stands in for. */
export const displayFont = {
  regular: { fontFamily: 'PlusJakartaSans_600SemiBold' },
  medium: { fontFamily: 'PlusJakartaSans_600SemiBold' },
  semibold: { fontFamily: 'PlusJakartaSans_700Bold' },
  bold: { fontFamily: 'PlusJakartaSans_800ExtraBold' },
} as const satisfies Record<string, TextStyle>;

export type FontWeight = keyof typeof font;

export const TYPE = {
  largeTitle: { size: 34, weight: 'bold', tracking: -1, display: true },
  title: { size: 22, weight: 'bold', tracking: -0.5, display: true },
  headline: { size: 17, weight: 'semibold', tracking: -0.2, display: false },
  body: { size: 16, weight: 'regular', tracking: -0.1, display: false },
  callout: { size: 15, weight: 'regular', tracking: -0.1, display: false },
  footnote: { size: 13, weight: 'regular', tracking: 0, display: false },
  caption: { size: 12, weight: 'medium', tracking: 0.1, display: false },
  /** Chart and legend labels. */
  micro: { size: 11, weight: 'medium', tracking: 0.2, display: false },
  /** The hero number on a stat tile. */
  number: { size: 30, weight: 'bold', tracking: -0.8, display: true },
} as const satisfies Record<string, { size: number; weight: FontWeight; tracking: number; display: boolean }>;
export type TypeVariant = keyof typeof TYPE;

/** Motion vocabulary: one set of springs and curves for the whole app. */
/**
 * Motion, from the expo-animation skill. Durations stay under 300ms; frequent actions get
 * near-imperceptible feedback, and anything with no finger on it uses timing, not springs.
 */
export const MOTION = {
  pressMs: 120,
  stateMs: 180,
  enterMs: 250,
  /** Settle with no overshoot. */
  snap: { duration: 400, dampingRatio: 1 },
  /** A small, satisfying overshoot, only for completing something. */
  pop: { duration: 400, dampingRatio: 0.7 },
} as const;

/** Strong ease-out for anything entering, leaving or responding (never ease-in on UI). */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
/** For things moving across the screen, like a sliding selection pill. */
export const EASE_IN_OUT = Easing.bezier(0.77, 0, 0.175, 1);
/** The same ease-out for Reanimated CSS transitions. */
export const CSS_EASE_OUT = cubicBezier(0.23, 1, 0.32, 1);
