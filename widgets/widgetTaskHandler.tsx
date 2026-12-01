// Runs when Android asks the Siqa widget to draw itself (added, resized,
// periodic update) or when a prayer row is tapped.
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';
import { SalahWidget, parseWidgetData } from './SalahWidget';

export const WIDGET_KEY = 'siqa_widget_salah_v1';

async function render(props: WidgetTaskHandlerProps) {
  const data = parseWidgetData(await AsyncStorage.getItem(WIDGET_KEY));
  props.renderWidget(<SalahWidget data={data} width={props.widgetInfo.width} height={props.widgetInfo.height} />);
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
            const { buildWidgetPayload } = require('../lib/salahWidgetPayload');
            await loadSalahLog();
            const s = await loadPrayerSettings();
            const cur = getSalahLog()[d]?.[k];
            const done = cur && (cur.status === 'on_time' || cur.status === 'late');
            if (done) await setSalah(d, k, null);
            else {
              const now = new Date();
              await setSalah(d, k, { status: statusIfPrayedNow(parseDayKey(d), k, now, s), jamaah: false, prayed_at: now.toISOString() });
            }
            await AsyncStorage.setItem(WIDGET_KEY, buildWidgetPayload(s, new Date()));
          } catch {}
        }
        await render(props);
      }
      break;
    default:
      break;
  }
}
