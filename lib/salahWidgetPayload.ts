// Salah widget data, shared by the iOS widget (prayerWidget.ios.ts) and the
// Android widget (prayerWidget.android.tsx / widgets/). The app works out the
// next 30 days of prayer times so the widget can move from prayer to prayer
// without the app open, plus which prayers were checked off in the tracker.

import { PRAYERS, addDays, dayKey, prayerName, timesFor, type PrayerSettings } from './prayer';
import { getSalahLog } from './salahLog';

const DAYS = 30;

export type Item = { d: string; k: string; n: string; t: number };

export function buildWidgetPayload(s: PrayerSettings, now: Date): string {
  if (!s.location) return JSON.stringify({ v: 1, loc: null, items: [], done: {} });
  const items: Item[] = [];
  // Start at yesterday so the widget always has the full prayer day it's in.
  for (let i = -1; i < DAYS; i++) {
    const day = addDays(now, i);
    const t = timesFor(day, s);
    if (!t) break;
    for (const p of PRAYERS) {
      items.push({ d: dayKey(day), k: p, n: prayerName(p, day), t: Math.floor(t[p].getTime() / 1000) });
    }
  }
  // Prayers checked off in the Salah Tracker, for yesterday through tomorrow.
  const log = getSalahLog();
  const done: Record<string, string[]> = {};
  for (let i = -1; i <= 1; i++) {
    const k = dayKey(addDays(now, i));
    const prayed = PRAYERS.filter(p => {
      const st = log[k]?.[p]?.status;
      return st === 'on_time' || st === 'late';
    });
    if (prayed.length) done[k] = prayed;
  }
  return JSON.stringify({ v: 1, loc: s.location.label ?? null, items, done });
}
