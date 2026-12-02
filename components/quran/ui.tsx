// Shared look for Learn Quran: big, calm, high-contrast, one clear action per screen.
// Built for the Siqa tablet and TV box (touch or remote), works in any browser too.

import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { View, Text, Pressable, Platform, ScrollView, useWindowDimensions } from 'react-native';
import { font } from '../../lib/ds';
import { tvTile } from '../masjid/useTVFocus';
import { CLASS_COLOR } from '../../lib/quran/curriculum';

export const C = {
  bg: '#0a0f1c', panel: '#141c30', panel2: '#1b2438', line: '#26304a', ink: '#edf1f7', ink2: '#a3afc6',
  gold: '#d4ac73', goldInk: '#e6c290', goldTint: '#2b2618', good: '#4cc38a', goodTint: '#12301f', bad: '#e0664f', badTint: '#361a16',
  paper: '#fbf6ea', paperInk: '#1d1a14', paperInk2: '#6b6250',
};
export const sans = (w: 400 | 500 | 600 | 700 = 500) => font(w);
export const disp = (w: 700 | 800 = 800) => font(w, 'display');
export const AR_FONT = Platform.OS === 'web' ? '"Amiri Quran", "Scheherazade New", "Noto Naskh Arabic", serif' : undefined;

/** Loads the Quran fonts once on the web. */
export function useQuranFonts() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined' || document.getElementById('siqa-quran-fonts')) return;
    const l = document.createElement('link');
    l.id = 'siqa-quran-fonts'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Amiri+Quran&family=Scheherazade+New:wght@400;700&display=swap';
    document.head.appendChild(l);
  }, []);
}

export function useWide() { const { width } = useWindowDimensions(); return width >= 900; }
/** Phones: tighter spacing and smaller type. */
export function useCompact() { const { width } = useWindowDimensions(); return width < 700; }
/** Scales a tablet-sized number down for phones. */
export function useFit() { const compact = useCompact(); return (n: number) => (compact ? Math.round(n * 0.74) : n); }

/** The screen's scroll view, so a component can bring something into view (phone app). */
export const ScrollCtx = createContext<React.RefObject<ScrollView | null> | null>(null);
export const useScreenScroll = () => useContext(ScrollCtx);

export function Screen({ children, scroll = true }: { children: React.ReactNode; scroll?: boolean }) {
  const compact = useCompact();
  const ref = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();
  const inner = <View style={{ width: '100%', maxWidth: 1120, alignSelf: 'center', paddingHorizontal: compact ? 16 : 28, paddingTop: (compact ? 12 : 24) + insets.top, paddingBottom: 60 + insets.bottom, gap: compact ? 16 : 22 }}>{children}</View>;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg, minHeight: '100%' as any }}>
      {scroll ? <ScrollCtx.Provider value={ref}><ScrollView ref={ref} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }}>{inner}</ScrollView></ScrollCtx.Provider> : inner}
    </View>
  );
}

export function Btn({ label, onPress, kind = 'primary', big, isDefault, icon, disabled, flex, iconOnly }: {
  iconOnly?: boolean; label: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'good' | 'bad' | 'quiet'; big?: boolean; isDefault?: boolean; icon?: string; disabled?: boolean; flex?: boolean;
}) {
  const compact = useCompact();
  if (compact) big = false;
  const bg = { primary: C.gold, ghost: C.panel2, good: C.good, bad: C.bad, quiet: 'transparent' }[kind];
  const ink = kind === 'primary' || kind === 'good' ? '#141109' : kind === 'bad' ? '#fff' : C.ink;
  return (
    <Pressable onPress={disabled ? undefined : onPress} accessibilityRole="button" accessibilityLabel={label} {...tvTile(isDefault)}
      style={({ focused, hovered, pressed }: any) => ({
        minHeight: big ? 76 : compact ? 50 : 60, paddingHorizontal: big ? 34 : compact ? 18 : 24, borderRadius: 999, backgroundColor: bg,
        alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 10, opacity: disabled ? 0.4 : pressed ? 0.85 : 1,
        borderWidth: 3, borderColor: focused || hovered ? C.ink : kind === 'quiet' ? C.line : 'transparent',
        flex: flex ? 1 : undefined, outlineStyle: 'none',
      } as any)}>
      {icon ? <Text style={{ fontSize: big ? 26 : 22, color: ink }}>{icon}</Text> : null}
      {iconOnly ? null : <Text style={[sans(700), { fontSize: big ? 24 : compact ? 17 : 20, color: ink }]}>{label}</Text>}
    </Pressable>
  );
}

export function Card({ children, onPress, label, isDefault, tint, style }: { children: React.ReactNode; onPress?: () => void; label?: string; isDefault?: boolean; tint?: string; style?: any }) {
  const pad = useCompact() ? 18 : 26;
  if (!onPress) return <View style={[{ backgroundColor: tint ?? C.panel, borderRadius: 22, padding: pad, gap: 10 }, style]}>{children}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} {...tvTile(isDefault)}
      style={({ focused, hovered, pressed }: any) => [{
        backgroundColor: tint ?? C.panel, borderRadius: 22, padding: pad, gap: 10,
        borderWidth: 3, borderColor: focused || hovered ? C.gold : 'transparent', opacity: pressed ? 0.9 : 1, outlineStyle: 'none',
      } as any, style]}>
      {children}
    </Pressable>
  );
}

export function TopBar({ title, onBack, right }: { title: string; onBack?: () => void; right?: React.ReactNode }) {
  const compact = useCompact();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 10 : 16 }}>
      {onBack ? <Btn label="Back" iconOnly={compact} icon="‹" kind="ghost" onPress={onBack} /> : null}
      <Text style={[disp(), { flex: 1, fontSize: compact ? 24 : 34, color: C.ink, letterSpacing: -0.5 }]} numberOfLines={compact ? 2 : 1}>{title}</Text>
      {right}
    </View>
  );
}

export function H({ children, size: s0 = 26 }: { children: React.ReactNode; size?: number }) {
  const size = useCompact() ? Math.max(18, Math.round(s0 * 0.8)) : s0;
  return <Text style={[sans(700), { fontSize: size, color: C.ink }]}>{children}</Text>;
}
export function P({ children, size: s0 = 20, color = C.ink2 }: { children: React.ReactNode; size?: number; color?: string }) {
  const size = useCompact() ? Math.max(14, Math.round(s0 * 0.85)) : s0;
  return <Text style={[sans(500), { fontSize: size, lineHeight: size * 1.45, color }]}>{children}</Text>;
}

export function Arabic({ children, size: s0 = 44, color = C.paperInk, center = true, style }: { children: React.ReactNode; size?: number; color?: string; center?: boolean; style?: any }) {
  const size = useFit()(s0);
  return (
    <Text style={[{ fontFamily: AR_FONT, fontSize: size, lineHeight: size * 1.9, color, textAlign: center ? 'center' : 'right', writingDirection: 'rtl' } as any, style]}>
      {children}
    </Text>
  );
}

/** Renders Quran.com tajweed markup with colors (or plain if colors are off). */
export function Tajweed({ markup, size = 44, colors = true, only }: { markup: string; size?: number; colors?: boolean; only?: string[] }) {
  const parts: { t: string; cls?: string }[] = [];
  const re = /<tajweed class=([a-z_\-]+)>([^<]*)<\/tajweed>|<span class=end>([^<]*)<\/span>|([^<]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markup))) {
    if (m[1]) parts.push({ t: m[2], cls: m[1] });
    else if (m[3] != null) parts.push({ t: ' ۝' + m[3] });
    else if (m[4]) parts.push({ t: m[4] });
  }
  return (
    <Arabic size={size}>
      {parts.map((p, i) => {
        const show = colors && p.cls && (!only || only.includes(p.cls));
        return <Text key={i} style={show ? { color: CLASS_COLOR[p.cls!] ?? C.paperInk } : undefined}>{p.t}</Text>;
      })}
    </Arabic>
  );
}

export function Paper({ children, style }: { children: React.ReactNode; style?: any }) {
  const compact = useCompact();
  return <View style={[{ backgroundColor: C.paper, borderRadius: 22, paddingHorizontal: compact ? 16 : 28, paddingVertical: compact ? 14 : 22 }, style]}>{children}</View>;
}

export function Bar({ value, color = C.gold, height = 10 }: { value: number; color?: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: 999, backgroundColor: C.line, overflow: 'hidden' }}>
      <View style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` as any, height, backgroundColor: color }} />
    </View>
  );
}

export function Pill({ label, color = C.goldInk, bg = C.goldTint }: { label: string; color?: string; bg?: string }) {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: bg, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6 }}>
      <Text style={[sans(700), { fontSize: 16, color }]}>{label}</Text>
    </View>
  );
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return <View style={{ padding: 60, alignItems: 'center' }}><P>{label}</P></View>;
}

export const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
export const pick = <T,>(a: T[], n: number) => shuffle(a).slice(0, n);
