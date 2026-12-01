// Android home-screen salah widget (widgets/). The app writes the next 30 days
// of prayer times and today's checkmarks to storage the widget reads, and asks
// the widget to redraw whenever they change.
import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadPrayerSettings, onPrayerSettingsChange } from './prayer';
import { loadSalahLog, onSalahLogChange } from './salahLog';
import { buildWidgetPayload } from './salahWidgetPayload';
import { WIDGET_KEY } from '../widgets/widgetTaskHandler';
import { SalahWidget, parseWidgetData } from '../widgets/SalahWidget';

// Builds from before the widget shipped don't have the native module.
let requestWidgetUpdate: typeof import('react-native-android-widget').requestWidgetUpdate | null = null;
try {
  const { NativeModules, TurboModuleRegistry } = require('react-native');
  const has = !!(TurboModuleRegistry?.get?.('AndroidWidget') || NativeModules?.AndroidWidget);
  if (has) requestWidgetUpdate = require('react-native-android-widget').requestWidgetUpdate;
} catch { requestWidgetUpdate = null; }

let last: string | null = null;

export async function syncPrayerWidget() {
  try {
    const s = await loadPrayerSettings();
    await loadSalahLog();
    const payload = buildWidgetPayload(s, new Date());
    if (payload === last) return;
    await AsyncStorage.setItem(WIDGET_KEY, payload);
    last = payload;
    const data = parseWidgetData(payload);
    await requestWidgetUpdate?.({
      widgetName: 'SalahWidget',
      renderWidget: info => <SalahWidget data={data} width={info.width} height={info.height} />,
      widgetNotFound: () => {},
    });
  } catch {}
}

/** Mount once at the app root. */
export function usePrayerWidget() {
  useEffect(() => {
    syncPrayerWidget();
    const app = AppState.addEventListener('change', st => { if (st === 'active') syncPrayerWidget(); });
    let t: any;
    const later = () => { clearTimeout(t); t = setTimeout(syncPrayerWidget, 300); };
    const off = onPrayerSettingsChange(later);
    const offLog = onSalahLogChange(later);
    return () => { app.remove(); off(); offLog(); clearTimeout(t); };
  }, []);
}
