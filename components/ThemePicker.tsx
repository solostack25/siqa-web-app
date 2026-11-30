// Settings › Appearance › Theme: pick one of the Siqa color themes.
// A live preview (a small Home and the salah widget) recolors as you tap,
// and the choice applies to the whole app straight away.

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useTheme } from '../lib/theme';
import { useDS, themedDS, font, type, radius, space } from '../lib/ds';
import { THEMES, THEME_ORDER, type ThemeId } from '../lib/themes';

function Mark({ size, bg, fg }: { size: number; bg: string; fg: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.28), backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: Math.round(size * 0.58), lineHeight: Math.round(size * 0.8), color: fg, fontWeight: '700' }}>ص</Text>
    </View>
  );
}

function Dots({ done, next, line, size = 9 }: { done: string; next: string; line: string; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3 }} accessibilityLabel="2 of 5 prayers checked">
      {[0, 1, 2, 3, 4].map((i) => (
        <View
          key={i}
          style={{
            width: size, height: size, borderRadius: size,
            backgroundColor: i < 2 ? done : 'transparent',
            borderWidth: i < 2 ? 0 : 2,
            borderColor: i === 2 ? next : line,
          }}
        />
      ))}
    </View>
  );
}

/** Small Home + small salah widget, in the chosen theme. Decorative. */
function Preview() {
  const { c, shadow } = useDS();
  return (
    <View style={[s.preview, { backgroundColor: c.bgSunk }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[s.mini, { backgroundColor: c.bg }, shadow('card')]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Mark size={22} bg={c.mark} fg={c.markText} />
          <Text style={{ fontSize: 14, color: c.brand, fontWeight: '700' }}>صِقا</Text>
        </View>
        <View style={{ backgroundColor: c.hero, borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, gap: 1 }}>
          <Text style={[{ fontSize: 8, letterSpacing: 0.4, color: c.markText }, font(700)]}>NEXT SALAH</Text>
          <Text style={[{ fontSize: 13, color: '#ffffff' }, font(800, 'display')]}>Asr in 28 min</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[{ fontSize: 11, color: c.brand }, font(600)]}>See all</Text>
          <View style={{ height: 22, paddingHorizontal: 10, borderRadius: 99, backgroundColor: c.gold, justifyContent: 'center' }}>
            <Text style={[{ fontSize: 10, color: c.onGold }, font(700)]}>Donate</Text>
          </View>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-around', borderTopWidth: 1, borderTopColor: c.line, paddingTop: 6 }}>
          <View style={{ width: 16, height: 4, borderRadius: 4, backgroundColor: c.brand }} />
          <View style={{ width: 16, height: 4, borderRadius: 4, backgroundColor: c.line }} />
          <View style={{ width: 16, height: 4, borderRadius: 4, backgroundColor: c.line }} />
          <View style={{ width: 16, height: 4, borderRadius: 4, backgroundColor: c.line }} />
        </View>
      </View>
      <View style={[s.widget, { backgroundColor: c.surface }, shadow('card')]}>
        <Mark size={20} bg={c.mark} fg={c.markText} />
        <View>
          <Text style={[{ fontSize: 22, lineHeight: 24, letterSpacing: -0.5, color: c.ink }, font(800, 'display')]}>Asr</Text>
          <Text style={[{ fontSize: 11, color: c.brand, marginTop: 2 }, font(600)]}>in 28 min</Text>
        </View>
        <Dots done={c.gold} next={c.brand} line={c.line} />
      </View>
    </View>
  );
}

export function ThemePicker() {
  const { themeId, setThemeId, isDark } = useTheme();
  const { c } = useDS();
  return (
    <View style={{ gap: space[4] }}>
      <Preview />
      <View style={{ gap: space[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <Text style={[type.headline, { color: c.ink }]}>Theme</Text>
          <Text style={[type.caption, { color: c.ink2 }]}>Gold always means giving</Text>
        </View>
        <View style={s.grid} accessibilityRole="radiogroup" accessibilityLabel="Theme">
          {THEME_ORDER.map((id: ThemeId) => {
            const t = THEMES[id];
            const tc = themedDS(id, isDark);
            const on = id === themeId;
            return (
              <TouchableOpacity
                key={id}
                style={s.opt}
                onPress={() => setThemeId(id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={t.name}
              >
                <View style={[s.ring, { borderColor: on ? c.brand : 'transparent' }]}>
                  <View style={[s.swatch, { backgroundColor: tc.mark }]}>
                    <Text style={{ fontSize: 22, lineHeight: 30, color: tc.markText, fontWeight: '700' }}>ص</Text>
                    <View style={[s.dot, { backgroundColor: tc.brand, borderColor: c.bg }]} />
                  </View>
                </View>
                <Text style={[type.caption, { color: on ? c.ink : c.ink2 }, on ? font(700) : null]}>{t.name}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  preview: { borderRadius: radius.xl, padding: 14, flexDirection: 'row', gap: 12, alignItems: 'stretch', maxWidth: 420 },
  mini: { flex: 1, minWidth: 0, borderRadius: 14, padding: 10, gap: 8 },
  widget: { width: 118, borderRadius: 18, padding: 11, justifyContent: 'space-between' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, columnGap: 8, maxWidth: 420 },
  opt: { width: 72, alignItems: 'center', gap: 6, minHeight: 44 },
  ring: { width: 62, height: 62, borderRadius: 18, borderWidth: 3, padding: 3 },
  swatch: { flex: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', right: 4, bottom: 4, width: 11, height: 11, borderRadius: 11, borderWidth: 1.5 },
});
