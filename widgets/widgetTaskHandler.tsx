// Runs when Android asks the Siqa widget to draw itself (added, resized,
// periodic update) or when a prayer row is tapped.
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { SalahWidget, parseWidgetData } from './SalahWidget';

export const WIDGET_KEY = 'siqa_widget_salah_v1';

// Works out prayer times from the saved location every time it draws, so the
// widget never depends on the app having pushed data first. Falls back to the
// last data the app saved if that fails.
async function freshPayload(): Promise<string | null> {
  try {
    const { loadPrayerSettings } = require('../lib/prayer');
    const { loadSalahLog } = require('../lib/salahLog');
    const { buildWidgetPayload } = require('../lib/salahWidgetPayload');
    const s = await loadPrayerSettings();
    if (!s?.location) return null;
    await Promise.race([loadSalahLog(), new Promise(r => setTimeout(r, 4000))]);
    const payload = buildWidgetPayload(s, new Date());
    await AsyncStorage.setItem(WIDGET_KEY, payload);
    return payload;
  } catch {
    return null;
  }
}

async function render(props: WidgetTaskHandlerProps) {
  const raw = (await freshPayload()) ?? (await AsyncStorage.getItem(WIDGET_KEY));
  props.renderWidget(<SalahWidget data={parseWidgetData(raw)} width={props.widgetInfo.width} height={props.widgetInfo.height} />);
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED':
      await render(props);
      break;
    case 'WIDGET_CLICK':
      if (props.clickAction === 'MARK') {
        const { d, k } = (props.clickActionData ?? {}) as { d?: string; k?: string };
        if (d && k) {
          try {
            // Loaded lazily: the widget may run without the app open.
            const { loadSalahLog, getSalahLog, setSalah } = require('../lib/salahLog');
            const { loadPrayerSettings, parseDayKey, statusIfPrayedNow } = require('../lib/prayer');
            await loadSalahLog();
            const s = await loadPrayerSettings();
            const cur = getSalahLog()[d]?.[k];
            const done = cur && (cur.status === 'on_time' || cur.status === 'late');
            if (done) await setSalah(d, k, null);
            else {
              const now = new Date();
              await setSalah(d, k, { status: statusIfPrayedNow(parseDayKey(d), k, now, s), jamaah: false, prayed_at: now.toISOString() });
            }
          } catch {}
        }
        await render(props);
      }
      break;
    default:
      break;
  }
}
