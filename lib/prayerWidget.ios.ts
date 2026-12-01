// iOS home/lock screen salah widget (targets/salah-widget).
//
// The widget can't run JS or adhan, so the app works out the next 30 days of
// prayer times here and hands them over through the shared App Group. The
// widget then flips from prayer to prayer on its own, even if Siqa isn't
// opened for weeks. Re-written whenever the app opens, prayer settings change,
// or a prayer is checked off in the Salah Tracker (shown as checkmarks).

import { useEffect } from 'react';
import { AppState } from 'react-native';
import { loadPrayerSettings, onPrayerSettingsChange } from './prayer';
import { loadSalahLog, onSalahLogChange } from './salahLog';
import { buildWidgetPayload } from './salahWidgetPayload';

const APP_GROUP = 'group.com.solostack.siqa';
const KEY = 'salah_times';
const WIDGET_KIND = 'SalahWidget';

// Builds from before the widget shipped don't have the native module; never crash on them.
let Storage: typeof import('@bacons/apple-targets').ExtensionStorage | null = null;
try {
  if ((globalThis as any).expo?.modules?.ExtensionStorage) {
    Storage = require('@bacons/apple-targets').ExtensionStorage;
  }
} catch { Storage = null; }

let last: string | null = null;
let storage: InstanceType<NonNullable<typeof Storage>> | null = null;

export async function syncPrayerWidget() {
  if (!Storage) return;
  try {
    const s = await loadPrayerSettings();
    await loadSalahLog();
    const payload = buildWidgetPayload(s, new Date());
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
