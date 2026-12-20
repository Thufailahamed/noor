import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import {
  elevation,
  motion,
  nutritionColors,
  radii,
  spacing,
  themes,
  typography,
  type ThemeColors,
} from '@sunnahfit/design-tokens';
import { useAppStore } from '@/stores/useAppStore';

export interface AppTheme {
  colors: ThemeColors;
  nutrition: typeof nutritionColors;
  isDark: boolean;
  isRamadan: boolean;
  scheme: 'light' | 'dark' | 'ramadan';
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
  elevation: typeof elevation;
  motion: typeof motion;
}

const ThemeContext = createContext<AppTheme | null>(null);

export function ThemeProvider({
  children,
  forceScheme,
}: {
  children: React.ReactNode;
  /** Forces a theme for a subtree (used by the dedicated Ramadan hub). */
  forceScheme?: AppTheme['scheme'];
}) {
  const systemScheme = useColorScheme();
  const themeMode = useAppStore((state) => state.preferences.theme);
  const ramadanMode = useAppStore((state) => state.preferences.ramadanModeEnabled);

  const value = useMemo<AppTheme>(() => {
    const baseScheme: 'light' | 'dark' =
      themeMode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : themeMode;
    const scheme: AppTheme['scheme'] = forceScheme ?? (ramadanMode ? 'ramadan' : baseScheme);
    return {
      colors: themes[scheme],
      nutrition: nutritionColors,
      isDark: scheme !== 'light',
      isRamadan: scheme === 'ramadan' || ramadanMode,
      scheme,
      spacing,
      radii,
      typography,
      elevation,
      motion,
    };
  }, [forceScheme, systemScheme, themeMode, ramadanMode]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): AppTheme {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}

export function useThemeColors(): ThemeColors {
  return useTheme().colors;
}
