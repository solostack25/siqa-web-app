// iOS home/lock screen salah widget (targets/salah-widget).
//
// The widget can't run JS or adhan, so the app works out the next 30 days of
// prayer times here and hands them over through the shared App Group. The
// widget then flips from prayer to prayer on its own, even if Siqa isn't
// opened for weeks. Re-written whenever the app opens, prayer settings change,
// or a prayer is checked off in the Salah Tracker (shown as checkmarks).

import { useEffect } from 'react';
import { AppState } from 'react-native';
import {
  PRAYERS, addDays, dayKey, loadPrayerSettings, onPrayerSettingsChange, prayerName, timesFor,
  type PrayerSettings,
} from './prayer';
import { getSalahLog, loadSalahLog, onSalahLogChange } from './salahLog';

const APP_GROUP = 'group.com.solostack.siqa';
const KEY = 'salah_times';
const WIDGET_KIND = 'SalahWidget';
const DAYS = 30;

// Builds from before the widget shipped don't have the native module; never crash on them.
let Storage: typeof import('@bacons/apple-targets').ExtensionStorage | null = null;
try {
  if ((globalThis as any).expo?.modules?.ExtensionStorage) {
    Storage = require('@bacons/apple-targets').ExtensionStorage;
  }
} catch { Storage = null; }

type Item = { d: string; k: string; n: string; t: number };

function build(s: PrayerSettings, now: Date): string {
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

let last: string | null = null;
let storage: InstanceType<NonNullable<typeof Storage>> | null = null;

export async function syncPrayerWidget() {
  if (!Storage) return;
  try {
    const s = await loadPrayerSettings();
    await loadSalahLog();
    const payload = build(s, new Date());
    if (payload === last) return;
    storage ??= new Storage(APP_GROUP);
    storage.set(KEY, payload);
    last = payload;
    Storage.reloadWidget(WIDGET_KIND);
  } catch {}
}

/** Mount once at the app root. */
export function usePrayerWidget() {
  useEffect(() => {
    if (!Storage) return;
    syncPrayerWidget();
    const app = AppState.addEventListener('change', st => { if (st === 'active') syncPrayerWidget(); });
    let t: any;
    const later = () => { clearTimeout(t); t = setTimeout(syncPrayerWidget, 300); };
    const off = onPrayerSettingsChange(later);
    // Checking off a prayer (tracker screen or the notification's "Mark as prayed").
    const offLog = onSalahLogChange(later);
    return () => { app.remove(); off(); offLog(); clearTimeout(t); };
  }, []);
}
