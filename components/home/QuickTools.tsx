// Home: one row of everyday tools right under the next-prayer strip, so Learn Quran,
// Travel mode, the Qibla compass and the Salah Tracker are one tap from Home
// (they used to be reachable only from inside Prayer times).
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Icon, type SiqaIconName } from '../Icon';
import { radius, space, type, useDS } from '../../lib/ds';
import { guardTabSwipe } from '../useTabSwipe';

export type QuickTool = { key: string; label: string; sub: string; icon: SiqaIconName; path: string };

/** The same list feeds Home, the desktop sidebar and the profile menu. */
export const QUICK_TOOLS: QuickTool[] = [
  { key: 'quran', label: 'Learn Quran', sub: 'Read, tajweed, memorize', icon: 'book-outline', path: '/quran' },
  { key: 'travel', label: 'Travel', sub: 'Masjids and halal food on your drive', icon: 'car-outline', path: '/travel' },
  { key: 'qibla', label: 'Qibla', sub: 'Find the direction', icon: 'compass-outline', path: '/qibla' },
  { key: 'tracker', label: 'Salah Tracker', sub: 'Check off today’s prayers', icon: 'checkmark-done-outline', path: '/salah-tracker' },
];

export function QuickTools({ pad = space[4], wide = false }: { pad?: number; wide?: boolean }) {
  const { c, shadow } = useDS();
  return (
    <View
      style={{ paddingHorizontal: pad, marginTop: -space[2], marginBottom: space[5], flexDirection: 'row', gap: wide ? space[3] : space[2] }}
      accessibilityRole="toolbar"
      accessibilityLabel="Everyday tools"
    >
      {QUICK_TOOLS.map((t) => (
        <Pressable
          key={t.key}
          onPress={guardTabSwipe(() => router.push(t.path as any))}
          accessibilityRole="button"
          accessibilityLabel={`${t.label}. ${t.sub}`}
          {...({ dataSet: { hover: 'card' } } as any)}
          style={({ pressed }) => [{
            flex: 1, minWidth: 0,
            flexDirection: wide ? 'row' : 'column', alignItems: 'center', gap: wide ? space[3] : 6,
            backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line,
            paddingVertical: wide ? space[3] : space[3], paddingHorizontal: wide ? space[4] : 4,
            opacity: pressed ? 0.8 : 1,
          }, shadow('hairline')]}
        >
          <View style={{ width: 38, height: 38, borderRadius: radius.pill, backgroundColor: c.brandTint, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={t.icon} size={19} color={c.brand} />
          </View>
          {wide ? (
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={[type.headline, { color: c.ink }]} numberOfLines={1}>{t.label}</Text>
              <Text style={[type.caption, { color: c.ink2 }]} numberOfLines={1}>{t.sub}</Text>
            </View>
          ) : (
            <Text style={[type.micro, { color: c.ink, textAlign: 'center' }]} numberOfLines={2}>{t.label}</Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}
