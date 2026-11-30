export let currentIsDark = true;
/** The color theme in use, for code outside React (dsStatic, StyleSheet factories). */
export let currentThemeId: ThemeId = DEFAULT_THEME;

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { Colors } from '../constants/colors';
import { THEMES, DEFAULT_THEME, isThemeId, type ThemeId, type SiqaTheme } from './themes';

// Brand keys every palette has. Classic values = the original Siqa look.
const CLASSIC_DARK_BRAND = {
  /** Active tab, links, the wordmark. Use gold only for giving. */
  accent: '#D4AC73',
  accentBg: 'rgba(212,172,115,0.10)',
  onAccent: '#0A0F1C',
  hero: '#141C30',
  mark: '#D4AC73',
  markText: '#0A0F1C',
};
const CLASSIC_LIGHT_BRAND = {
  accent: '#A8843F',
  accentBg: 'rgba(168,132,63,0.10)',
  onAccent: '#111111',
  hero: '#0A0F1C',
  mark: '#0A0F1C',
  markText: '#D4AC73',
};

export const DarkColors = { ...Colors, ...CLASSIC_DARK_BRAND };

export const LightColors = {
  // Was '#B8860B' (CSS "darkgoldenrod"): very saturated, read as dated.
  // A calmer antique gold; black text on it is ~6:1 contrast.
  gold: '#A8843F',
  goldLight: '#C4A266',
  goldDim: '#7E6330',
  goldBg: 'rgba(168,132,63,0.10)',
  goldSoft: 'rgba(168,132,63,0.14)',
  emerald: '#1B6B4A',
  emeraldLight: '#2D9B6E',
  emeraldBg: 'rgba(27,107,74,0.1)',
  emeraldSoft: 'rgba(27,107,74,0.14)',
  live: '#D9755F',
  danger: '#D9755F',
  // Neutrals below were previously warm/tan-tinted (bg #F5F3EE, border
  // rgba(139,107,40,...) — literally brown) which cast a beige tone over
  // every card and divider in the app. Swapped for true neutral gray,
  // closer to how YouTube/most modern apps do a light theme.
  bg: '#FFFFFF',
  bg2: '#F2F2F0',
  bg3: '#EAEAE8',
  surface: '#FFFFFF',
  surface2: '#F5F5F4',
  surface3: '#EAEAE8',
  border: 'rgba(20,20,20,0.12)',
  border2: 'rgba(20,20,20,0.08)',
  borderSoft: 'rgba(20,20,20,0.05)',
  text: '#141414',
  text2: '#5B5B5B',
  text3: '#8E8E8E',
  ink: '#141414',
  inkMuted: '#5B5B5B',
  inkSoft: '#8E8E8E',
  white: '#ffffff',
  black: '#000000',
  transparent: 'transparent',
  ...CLASSIC_LIGHT_BRAND,
};

export type AppColors = typeof DarkColors;

/** The older AppColors palette, recolored for a theme. */
export function themedColors(theme: SiqaTheme, isDark: boolean): AppColors {
  const base = isDark ? DarkColors : LightColors;
  if (theme.id === 'classic') return base;
  const b = isDark ? theme.night : theme.light;
  const g = isDark ? theme.nightGround : theme.lightGround;
  const out: AppColors = {
    ...base,
    accent: b.brand,
    accentBg: b.brandTint,
    onAccent: b.onBrand,
    hero: b.hero,
    mark: b.mark,
    markText: b.markText,
  };
  if (g.bg) { out.bg = g.bg; out.bg2 = g.bgSunk ?? g.bg; }
  if (g.surface) { out.bg3 = g.surface; out.surface = g.surface; }
  if (g.surfaceSoft) out.surface2 = g.surfaceSoft;
  if (g.surfaceStrong) out.surface3 = g.surfaceStrong;
  if (g.ink) { out.text = g.ink; out.ink = g.ink; }
  if (g.ink2) { out.text2 = g.ink2; out.inkMuted = g.ink2; }
  if (g.ink3) { out.text3 = g.ink3; out.inkSoft = g.ink3; }
  if (g.seed) { out.emerald = g.seed; out.emeraldLight = g.seed; out.emeraldBg = g.seedTint ?? out.emeraldBg; out.emeraldSoft = g.seedTint ?? out.emeraldSoft; }
  return out;
}

type ThemeMode = 'light' | 'dark' | 'system';

type ThemeContextType = {
  mode: ThemeMode;
  isDark: boolean;
  colors: AppColors;
  setMode: (mode: ThemeMode) => void;
  /** Color theme (Settings › Appearance › Theme). */
  themeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
};

const ThemeContext = createContext<ThemeContextType>({
  mode: 'light',
  isDark: false,
  colors: LightColors,
  setMode: () => {},
  themeId: DEFAULT_THEME,
  setThemeId: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [themeId, setThemeIdState] = useState<ThemeId>(DEFAULT_THEME);

  useEffect(() => {
    AsyncStorage.getItem('siqa_theme').then(saved => {
      if (saved) setModeState(saved as ThemeMode);
    });
    AsyncStorage.getItem('siqa_color_theme').then(saved => {
      if (isThemeId(saved)) setThemeIdState(saved);
    });
  }, []);

  function setMode(newMode: ThemeMode) {
    setModeState(newMode);
    AsyncStorage.setItem('siqa_theme', newMode);
  }

  function setThemeId(id: ThemeId) {
    setThemeIdState(id);
    AsyncStorage.setItem('siqa_color_theme', id);
  }

  const isDark =
    mode === 'dark' ? true :
    mode === 'light' ? false :
    systemScheme === 'dark';
  currentIsDark = isDark;
  currentThemeId = themeId;

  const colors = useMemo(() => themedColors(THEMES[themeId], isDark), [themeId, isDark]);

  // The root app/+html.tsx document has no way to know the in-app theme
  // choice at static-render time — it can only guess via the OS-level
  // prefers-color-scheme, which is a *different* setting from this
  // toggle and often won't match it. That mismatch left html/body a
  // fixed color regardless of what the person actually picked here, so
  // any area taller than the app's own content (or a browser overscroll
  // bounce) revealed the wrong one. Set the real DOM background directly
  // from the resolved theme instead, every time it changes.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.documentElement.style.backgroundColor = colors.bg;
    document.body.style.backgroundColor = colors.bg;
  }, [colors.bg]);

  return (
    <ThemeContext.Provider value={{ mode, isDark, colors, setMode, themeId, setThemeId }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
