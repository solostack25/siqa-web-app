// Android home-screen salah widget (react-native-android-widget).
// Same data and look as the iOS widget: next prayer, today's times, and
// checkmarks for prayers logged in the Salah Tracker. Tap a prayer whose time
// has come to check it off (or un-check it); tap the header to open Siqa.
import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

const NAVY = '#0A0F1C';
const SURFACE = '#141C30';
const GOLD = '#D4AC73';
const TEXT = '#EDF1F7';
const TEXT2 = '#9FACC4';

export type WidgetItem = { d: string; k: string; n: string; t: number };
export type WidgetData = { v: number; loc: string | null; items: WidgetItem[]; done?: Record<string, string[]> };

export function parseWidgetData(raw: string | null): WidgetData | null {
  if (!raw) return null;
  try { return JSON.parse(raw) as WidgetData; } catch { return null; }
}

function fmt(t: number) {
  const d = new Date(t * 1000);
  let h = d.getHours();
  const m = d.getMinutes();
  const ap = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ap}`;
}

const OPEN_PRAYER = { clickAction: 'OPEN_URI', clickActionData: { uri: 'siqa://prayer' } } as const;

export function SalahWidget({ data, width, height }: { data: WidgetData | null; width: number; height: number }) {
  const nowS = Date.now() / 1000;
  const items = data?.items ?? [];
  const next = items.find(i => i.t > nowS);

  if (!data || !data.loc || !next) {
    return (
      <FlexWidget {...OPEN_PRAYER} style={{ height: 'match_parent', width: 'match_parent', backgroundColor: NAVY, borderRadius: 22, padding: 14, justifyContent: 'center', alignItems: 'center' }}>
        <TextWidget text="ص" style={{ fontSize: 22, color: GOLD, fontWeight: 'bold' }} />
        <TextWidget text="Open Siqa to set your prayer location" style={{ fontSize: 13, color: TEXT2, textAlign: 'center', marginTop: 6 }} />
      </FlexWidget>
    );
  }

  const day = items.filter(i => i.d === next.d);
  const prayed = new Set(data.done?.[next.d] ?? []);
  const compact = height < 150 || width < 200;

  const header = (
    <FlexWidget {...OPEN_PRAYER} style={{ flexDirection: 'row', alignItems: 'center', width: 'match_parent' }}>
      <TextWidget text="ص" style={{ fontSize: compact ? 18 : 16, color: GOLD, fontWeight: 'bold', marginRight: 8 }} />
      <FlexWidget style={{ flex: 1 }}>
        <TextWidget text={`Next · ${next.n}`} style={{ fontSize: compact ? 15 : 14, color: TEXT, fontWeight: '700' }} />
        <TextWidget text={`${fmt(next.t)}${data.loc ? ` · ${data.loc}` : ''}`} maxLines={1} truncate="END" style={{ fontSize: 12, color: TEXT2 }} />
      </FlexWidget>
    </FlexWidget>
  );

  if (compact) {
    return (
      <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: NAVY, borderRadius: 22, padding: 14, justifyContent: 'center' }}>
        {header}
      </FlexWidget>
    );
  }

  return (
    <FlexWidget style={{ height: 'match_parent', width: 'match_parent', backgroundColor: NAVY, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 12 }}>
      {header}
      <FlexWidget style={{ marginTop: 8, width: 'match_parent', flex: 1, justifyContent: 'space-between' }}>
        {day.map(item => {
          const isNext = item.t === next.t;
          const isPrayed = prayed.has(item.k);
          const canMark = item.t <= nowS;
          const icon = isPrayed ? '✓' : '○';
          return (
            <FlexWidget
              key={item.k}
              clickAction={canMark ? 'MARK' : 'OPEN_URI'}
              clickActionData={canMark ? { d: item.d, k: item.k } : { uri: 'siqa://prayer' }}
              style={{
                flexDirection: 'row', alignItems: 'center', width: 'match_parent',
                paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10,
                backgroundColor: isNext ? GOLD : SURFACE,
              }}
            >
              <TextWidget
                text={icon}
                style={{ fontSize: 13, fontWeight: 'bold', marginRight: 8, color: isNext ? NAVY : isPrayed ? GOLD : '#5E6B85' }}
              />
              <FlexWidget style={{ flex: 1 }}>
                <TextWidget text={item.n} style={{ fontSize: 13, color: isNext ? NAVY : TEXT, fontWeight: isNext ? '700' : '500' }} />
              </FlexWidget>
              <TextWidget text={fmt(item.t)} style={{ fontSize: 13, color: isNext ? NAVY : TEXT2, fontWeight: isNext ? '700' : '400' }} />
            </FlexWidget>
          );
        })}
      </FlexWidget>
    </FlexWidget>
  );
}
