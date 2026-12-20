import { fonts, resolvePalette, themeColors, type Colors, type PaletteName, type Scheme, type Season, type SpouseRole } from '@noor-together/design-tokens';
import * as Haptics from 'expo-haptics';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

export interface Feedback {
  /** Selection change: tabs, chips, toggles. */
  select: () => void;
  /** A press that does something: primary buttons, placing furniture. */
  light: () => void;
  medium: () => void;
  /** Completed: paired, sent, saved. */
  success: () => void;
  /** Refused: invalid placement, validation error. */
  warning: () => void;
}

export interface Theme {
  colors: Colors;
  scheme: Scheme;
  palette: PaletteName;
  reduceMotion: boolean;
  /** Same as feedback.select; kept for existing call sites. */
  tap: () => void;
  feedback: Feedback;
  /** Identity colour for a spouse. Never the only signal: always pair it with a name or avatar. */
  spouseColor: (role: SpouseRole | null | undefined, soft?: boolean) => string;
}
const Context = createContext<Theme | null>(null);

const silent = () => {};
const run = (fn: () => Promise<unknown>) => () => void fn().catch(silent);

export function ThemeProvider({ children, appearance = 'system', season = 'default', palette = 'auto', role = null, reduceMotion = false, haptics = true }: {
  children: ReactNode;
  appearance?: 'system' | Scheme;
  season?: Season;
  palette?: PaletteName | 'auto';
  role?: SpouseRole | null;
  reduceMotion?: boolean;
  haptics?: boolean;
}) {
  const system = useColorScheme();
  const systemReduced = useReducedMotion();
  const scheme: Scheme = appearance === 'system' ? (system === 'dark' ? 'dark' : 'light') : appearance;
  const resolved = resolvePalette(palette, role);
  const value = useMemo<Theme>(() => {
    const colors = themeColors(scheme, season, resolved);
    const feedback: Feedback = haptics ? {
      select: run(() => Haptics.selectionAsync()),
      light: run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
      medium: run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
      success: run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
      warning: run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
    } : { select: silent, light: silent, medium: silent, success: silent, warning: silent };
    return {
      scheme,
      palette: resolved,
      colors,
      reduceMotion: reduceMotion || systemReduced,
      tap: feedback.select,
      feedback,
      spouseColor: (r, soft) => (r === 'wife' ? (soft ? colors.wifeSoft : colors.wife) : r === 'husband' ? (soft ? colors.husbandSoft : colors.husband) : soft ? colors.surfaceMuted : colors.textMuted),
    };
  }, [scheme, season, resolved, reduceMotion, systemReduced, haptics]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useTheme(): Theme {
  const theme = useContext(Context);
  if (!theme) throw new Error('ThemeProvider is missing');
  return theme;
}
export { fonts };
