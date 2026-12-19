// Learn Quran — free, for every level, built for the Siqa tablet and TV box.
// Three paths (Learn to Read, Read Better, Memorize). Everyone starts at the beginning
// and can test out of anything they already know. Progress never resets: a long break
// brings a short refresher, and reviews come back right before something is forgotten.

import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Platform } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { C, Screen, TopBar, Btn, P, H, Arabic, Card, Bar, Pill, Loading, useQuranFonts, useCompact, sans, disp } from './ui';
import { Check } from './Check';
import { SpeechBridge } from './SpeechBridge';
import { Lesson, Reader } from './Lessons';
import { HifzList, HifzSession, HifzPicker, useChapters } from './Hifz';
import { useTVFocus } from '../masjid/useTVFocus';
import { PATHS, LEVELS, levelsOf, levelById, HIFZ_ORDER, PASS, type PathId, type Level } from '../../lib/quran/curriculum';
import { buildCheck, hifzCheck } from '../../lib/quran/checks';
import { RECITERS } from '../../lib/quran/api';
import { stop } from '../../lib/quran/audio';
import {
  useProgress, update, passLevel, reopenLevel, reviewResult, dueReviews, setAyahStrength, addSeconds,
  streak, daysAway, dayKey, daysToRamadan, inRamadan, type State,
} from '../../lib/quran/progress';
import { loadSurah } from '../../lib/quran/checks';

type V =
  | { name: 'home' }
  | { name: 'path'; path: PathId }
  | { name: 'lesson'; id: string }
  | { name: 'check'; id: string; mode: 'testout' | 'final' }
  | { name: 'queue'; kind: 'review' | 'refresher'; items: string[]; idx: number; failed: number }
  | { name: 'hifz' }
  | { name: 'pickHifz' }
  | { name: 'surah'; n: number }
  | { name: 'know'; n: number }
  | { name: 'read'; n?: number }
  | { name: 'settings' };

const nextLevel = (s: State, p: PathId) => levelsOf(p).find((l) => !s.levels[l.id]?.done);

export function QuranApp() {
  useQuranFonts();
  const router = useRouter();
  const { device } = useLocalSearchParams<{ device?: string }>();
  const { s, ready } = useProgress();
  const [stack, setStack] = useState<V[]>([{ name: 'home' }]);
  const v = stack[stack.length - 1];
  const push = (x: V) => { stop(); setStack((st) => [...st, x]); };
  const replace = (x: V) => { stop(); setStack((st) => [...st.slice(0, -1), x]); };
  const back = () => {
    stop();
    if (stack.length > 1) setStack((st) => st.slice(0, -1));
    else if (device) router.replace('/screen' as any);
    else if (router.canGoBack()) router.back();
    else router.replace('/' as any);
  };
  const home = () => { stop(); setStack([{ name: 'home' }]); };
  useTVFocus(back, [stack.length, v.name]);

  // Count practice time while learning (not while sitting on the home screen).
  useEffect(() => {
    if (v.name === 'home' || v.name === 'settings') return;
    const t = setInterval(() => { if (Platform.OS !== 'web' || document.visibilityState === 'visible') addSeconds(15); }, 15000);
    return () => clearInterval(t);
  }, [v.name]);

  useEffect(() => { if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = 'Learn Quran · Siqa'; }, []);

  if (!ready) return <Screen><Loading /></Screen>;
  return <View style={{ flex: 1 }}>{renderView()}<SpeechBridge /></View>;

  function renderView() {
  switch (v.name) {
    case 'home': return <Home s={s} go={push} onBack={back} />;
    case 'path': return v.path === 'hifz'
      ? <HifzList onBack={back} onOpen={(n) => push({ name: 'surah', n })} onPick={() => push({ name: 'pickHifz' })} />
      : <PathScreen s={s} path={v.path} onBack={back} go={push} />;
    case 'lesson': {
      const l = levelById(v.id)!;
      return <Lesson level={l} onBack={back} onCheck={() => replace({ name: 'check', id: l.id, mode: 'final' })} />;
    }
    case 'check': {
      const l = levelById(v.id)!;
      const testout = v.mode === 'testout';
      return (
        <Check key={v.id + v.mode} title={testout ? `Test out: ${l.title}` : `Check: ${l.title}`}
          intro={testout ? 'Already know this? Get 80% or more and you skip ahead.' : undefined}
          load={() => buildCheck(l, l.kind === 'ayat' ? 4 : 8, s.reciter)}
          passLabel="Next level"
          onBack={back}
          onDone={(score) => {
            if (score >= PASS) {
              passLevel(l.id, score);
              const nxt = levelsOf(l.path).find((x) => x.id !== l.id && !getDone(x.id));
              if (nxt) replace({ name: 'lesson', id: nxt.id }); else back();
            } else replace({ name: 'lesson', id: l.id });
          }} />
      );
    }
    case 'queue': return <Queue v={v} s={s} replace={replace} home={home} />;
    case 'hifz': return <HifzList onBack={back} onOpen={(n) => push({ name: 'surah', n })} onPick={() => push({ name: 'pickHifz' })} />;
    case 'pickHifz': return <HifzPicker onBack={back} />;
    case 'surah': return <HifzSession key={v.n} n={v.n} onBack={back} onKnowIt={() => replace({ name: 'know', n: v.n })} />;
    case 'know': return (
      <Check key={'know' + v.n} title="Show what you know" intro="Recite each ayah from memory, then check yourself honestly."
        load={() => hifzCheck(v.n, s.reciter, 6)} onBack={back} passLabel="Mark as memorized"
        onDone={async (score) => {
          if (score >= PASS) {
            const ayat = await loadSurah(v.n);
            ayat.forEach((a) => setAyahStrength(v.n, a.number, 2, ayat.length));
            back();
          } else replace({ name: 'surah', n: v.n });
        }} />
    );
    case 'read': return v.n ? <Screen><TopBar title="Read and listen" onBack={back} /><Reader surahs={[v.n]} /></Screen> : <SurahPicker onBack={back} onPick={(n) => push({ name: 'read', n })} />;
    case 'settings': return <Settings s={s} onBack={back} />;
  }
  return null;
  }

  function getDone(id: string) { return !!s.levels[id]?.done; }
}

// ── Home ───────────────────────────────────────────────────────────────
function Home({ s, go, onBack }: { s: State; go: (v: V) => void; onBack?: () => void }) {
  const todayMin = Math.floor((s.days[dayKey()] ?? 0) / 60);
  const due = dueReviews(s);
  const away = daysAway(s);
  const anyDone = Object.values(s.levels).some((l) => l.done) || Object.values(s.hifz).some((h) => h.done);
  const welcomeBack = anyDone && away >= 21 && s.refresherDoneFor !== s.lastActive;
  const toRamadan = useMemo(() => daysToRamadan(), []);
  const ramadan = useMemo(() => inRamadan(), []);
  const str = streak(s);
  const started = anyDone || Object.keys(s.hifz).length > 0 || Object.keys(s.days).length > 0;
  const compact = useCompact();

  // One clear next step at the top. New: straight into the first lesson of Learn to Read
  // (no path to choose first). Returning: straight back into the next level of the path
  // they were on, or their memorizing list.
  const onPath = (p: PathId) => levelsOf(p).some((l) => s.levels[l.id]?.done);
  const contPath: PathId | null = onPath('tajweed') && nextLevel(s, 'tajweed') ? 'tajweed'
    : onPath('read') && nextLevel(s, 'read') ? 'read'
    : Object.keys(s.hifz).length ? 'hifz'
    : !started ? 'read' : null;
  const contLevel = contPath && contPath !== 'hifz' ? nextLevel(s, contPath) : undefined;
  const startNow = () => {
    if (contPath === 'hifz') go({ name: 'hifz' });
    else if (contLevel) go({ name: 'lesson', id: contLevel.id });
  };

  const refresherItems = () => {
    const items: string[] = [];
    for (const p of ['read', 'tajweed'] as PathId[]) {
      const done = levelsOf(p).filter((l) => s.levels[l.id]?.done);
      if (done.length) items.push('lvl:' + done[done.length - 1].id);
    }
    // The most recently memorized surah, whichever one it is.
    const memorized = Object.entries(s.hifz).filter(([, h]) => h.done).sort((a, b) => (a[1].at ?? '').localeCompare(b[1].at ?? ''));
    if (memorized.length) items.push('hifz:' + memorized[memorized.length - 1][0]);
    return items;
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 10 : 18 }}>
        {onBack ? <Btn label="Back" iconOnly={compact} icon="‹" kind="ghost" onPress={onBack} /> : null}
        <Text style={[disp(), { flex: 1, fontSize: compact ? 28 : 44, color: C.ink, letterSpacing: -1 }]}>Learn Quran</Text>
        <Arabic size={compact ? 40 : 52} color={C.gold} style={{ width: compact ? 120 : 140 }}>القرآن</Arabic>
      </View>
      <Text style={[sans(500), { fontSize: compact ? 16 : 20, color: C.ink2, marginTop: compact ? -8 : -12 }]}>{started ? 'A little every day. It adds up.' : 'Start from the beginning. Skip anything you already know.'}</Text>

      {started ? <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <H>Today: {Math.min(todayMin, 999)} of {s.goalMin} min</H>
          <Text style={[sans(700), { fontSize: 20, color: str ? C.goldInk : C.ink2 }]}>{str ? `🔥 ${str} day${str === 1 ? '' : 's'}` : 'Start a streak today'}</Text>
        </View>
        <Bar value={todayMin / s.goalMin} color={todayMin >= s.goalMin ? C.good : C.gold} height={14} />
        {todayMin >= s.goalMin ? <P color={C.good}>Goal done for today, MashaAllah. Anything more is a bonus.</P> : null}
      </Card> : null}

      {welcomeBack ? (
        <Card tint={C.goldTint}>
          <H>Welcome back</H>
          <P color={C.ink}>It's been {away} days. Take a 2-minute refresher and Siqa will put you right where you are. Nothing starts over.</P>
          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
            <Btn big label="Start refresher" isDefault onPress={() => {
              update((x) => { x.refresherDoneFor = x.lastActive; });
              const items = refresherItems();
              if (items.length) go({ name: 'queue', kind: 'refresher', items, idx: 0, failed: 0 });
            }} />
            <Btn big kind="ghost" label="Not now" onPress={() => update((x) => { x.refresherDoneFor = x.lastActive; })} />
          </View>
        </Card>
      ) : null}

      {ramadan ? (
        <Card tint={C.goldTint}><H>Ramadan Mubarak 🌙</H><P color={C.ink}>Your daily goal is {s.goalMin} minutes. Raise it in Settings if you want to push this month.</P></Card>
      ) : toRamadan != null && toRamadan > 0 && toRamadan <= 45 ? (
        <Card tint={C.goldTint}>
          <H>Ramadan is about {toRamadan} days away</H>
          <P color={C.ink}>Build up now so you start Ramadan where you left off. A bigger daily goal helps.</P>
          {s.goalMin < 15 ? <View style={{ flexDirection: 'row' }}><Btn label="Set my goal to 15 minutes" onPress={() => update((x) => { x.goalMin = 15; })} /></View> : null}
        </Card>
      ) : null}

      {contPath && !welcomeBack ? (
        <Card tint={C.goldTint}>
          <Pill label={!started ? 'New here? Start here' : 'Pick up where you left off'} />
          <H>{!started ? 'Start with the first lesson' : contLevel ? `Continue: ${contLevel.title}` : 'Continue memorizing'}</H>
          <P color={C.ink}>{!started
            ? 'Learn to Read, lesson 1: the Arabic letters. A few minutes is enough. Already read Quran? Pick Read Better or Memorize below.'
            : contLevel ? `${PATHS.find((x) => x.id === contPath)!.title} · ${contLevel.sub}` : 'Your surahs and what to review next.'}</P>
          <View style={{ flexDirection: 'row' }}><Btn big label={!started ? 'Start lesson 1' : 'Continue'} onPress={startNow} isDefault={!due.length} /></View>
        </Card>
      ) : null}

      {due.length ? (
        <Card tint={C.panel2} onPress={() => go({ name: 'queue', kind: 'review', items: due.slice(0, 5), idx: 0, failed: 0 })} label="Start review" isDefault={!welcomeBack}>
          <Pill label={`${due.length} to review`} />
          <H>Quick review first</H>
          <P>Things you learned come back right before you'd forget them. A few minutes keeps them.</P>
        </Card>
      ) : null}

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
        {PATHS.map((p, k) => {
          const total = p.id === 'hifz' ? 114 : levelsOf(p.id).length;
          const done = p.id === 'hifz' ? Object.values(s.hifz).filter((h) => h.done).length : levelsOf(p.id).filter((l) => s.levels[l.id]?.done).length;
          const nxt = p.id === 'hifz' ? null : nextLevel(s, p.id);
          return (
            <Card key={p.id} onPress={() => go({ name: 'path', path: p.id })} label={p.title} isDefault={k === 0 && !due.length && !welcomeBack && !contPath}
              style={{ flexBasis: 300, flexGrow: 1 }}>
              <Arabic size={34} color={C.gold} center={false}>{p.arabic}</Arabic>
              <H>{p.title}</H>
              <P>{p.blurb}</P>
              <Bar value={done / total} />
              <Text style={[sans(600), { fontSize: 17, color: C.ink2 }]}>
                {p.id === 'hifz' ? `${done} surah${done === 1 ? '' : 's'} memorized` : nxt ? `Next: ${nxt.title}` : 'All levels done ✓'}
              </Text>
            </Card>
          );
        })}
      </View>

      <Card onPress={() => go({ name: 'read' })} label="Read and listen to any surah" style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <Arabic size={30} color={C.gold} center={false}>التلاوة</Arabic>
        <View style={{ flex: 1, gap: 2 }}>
          <H size={22}>Read and listen</H>
          <P size={17}>Open any surah with recitation. No lessons, just read along.</P>
        </View>
        <Text style={[sans(700), { fontSize: 26, color: C.ink2 }]}>›</Text>
      </Card>

      <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
        <Btn kind="ghost" icon="⚙" label="Settings" onPress={() => go({ name: 'settings' })} />
      </View>
    </Screen>
  );
}

// ── A path's levels ────────────────────────────────────────────────────
function PathScreen({ s, path, onBack, go }: { s: State; path: PathId; onBack: () => void; go: (v: V) => void }) {
  const p = PATHS.find((x) => x.id === path)!;
  const levels = levelsOf(path);
  const cur = levels.find((l) => !s.levels[l.id]?.done);
  const compact = useCompact();
  return (
    <Screen>
      <TopBar title={p.title} onBack={onBack} />
      <P>Start at the top. If a level feels too easy, tap "Test out" and skip it.</P>
      {levels.map((l, i) => {
        const done = !!s.levels[l.id]?.done;
        const isCur = cur?.id === l.id;
        return (
          <Card key={l.id} tint={done ? C.goodTint : isCur ? C.goldTint : C.panel} style={{ flexDirection: compact ? 'column' : 'row', alignItems: compact ? 'stretch' : 'center', gap: compact ? 12 : 20 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 12 : 20, flex: compact ? undefined : 1 }}>
              <View style={{ width: compact ? 40 : 54, height: compact ? 40 : 54, borderRadius: 999, backgroundColor: done ? C.good : isCur ? C.gold : C.panel2, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={[sans(700), { fontSize: compact ? 17 : 22, color: done || isCur ? '#141109' : C.ink2 }]}>{done ? '✓' : i + 1}</Text>
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <H size={24}>{l.title}</H>
                <Text style={[sans(500), { fontSize: compact ? 15 : 18, color: C.ink2 }]} numberOfLines={compact ? 2 : 1}>{l.sub}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Btn kind={isCur ? 'primary' : 'ghost'} label={done ? 'Practice' : isCur ? 'Learn' : 'Open'} onPress={() => go({ name: 'lesson', id: l.id })} isDefault={isCur} />
              {!done ? <Btn kind="ghost" label="Test out" onPress={() => go({ name: 'check', id: l.id, mode: 'testout' })} /> : null}
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

// ── Reviews and refreshers ─────────────────────────────────────────────
function Queue({ v, s, replace, home }: { v: Extract<V, { name: 'queue' }>; s: State; replace: (v: V) => void; home: () => void }) {
  const ch = useChapters();
  if (v.idx >= v.items.length) {
    return (
      <Screen>
        <TopBar title={v.kind === 'review' ? 'Review done' : 'Refresher done'} />
        <View style={{ alignItems: 'center', gap: 16, paddingTop: 30 }}>
          <Text style={{ fontSize: 72 }}>✅</Text>
          <P size={24} color={C.ink}>
            {v.kind === 'refresher'
              ? v.failed ? `You're set. ${v.failed === 1 ? 'One level was' : 'A few levels were'} opened back up so you can brush up. Everything before it stays done.` : 'Everything held up. Carry on right where you left off.'
              : 'All caught up. These will come back later so they stay strong.'}
          </P>
          <Btn big label="Continue" onPress={home} isDefault />
        </View>
      </Screen>
    );
  }
  const item = v.items[v.idx];
  const [kind, id] = item.split(':');
  const nextV = (ok: boolean): V => ({ ...v, idx: v.idx + 1, failed: v.failed + (ok ? 0 : 1) });
  const label = `${v.kind === 'review' ? 'Review' : 'Refresher'} ${v.idx + 1} of ${v.items.length}`;

  if (kind === 'lvl') {
    const l = levelById(id) as Level;
    return (
      <Check key={item + v.idx} title={`${label}: ${l.title}`} load={() => buildCheck(l, 5, s.reciter)} onBack={home} passLabel="Next"
        onDone={(score) => {
          const ok = score >= PASS;
          if (v.kind === 'refresher' && !ok) reopenLevel(id); else reviewResult(item, ok);
          replace(nextV(ok));
        }} />
    );
  }
  const n = Number(id);
  const name = ch?.find((c) => c.id === n)?.name ?? `Surah ${n}`;
  return (
    <Check key={item + v.idx} title={`${label}: ${name}`} load={() => hifzCheck(n, s.reciter, 4)} onBack={home} passLabel="Next"
      onDone={(score) => { const ok = score >= PASS; reviewResult(item, ok); replace(nextV(ok)); }} />
  );
}

// ── Read any surah ─────────────────────────────────────────────────────
function SurahPicker({ onBack, onPick }: { onBack: () => void; onPick: (n: number) => void }) {
  const ch = useChapters();
  const compact = useCompact();
  return (
    <Screen>
      <TopBar title="Read and listen" onBack={onBack} />
      {!ch ? <Loading /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {ch.map((c, i) => (
            <Card key={c.id} onPress={() => onPick(c.id)} label={c.name} isDefault={i === 0} style={{ width: compact ? '48%' : 250, padding: 16, gap: 4 }}>
              <Text style={[sans(700), { fontSize: 15, color: C.ink2 }]}>{c.id}</Text>
              <Arabic size={30} color={C.ink}>{c.arabic}</Arabic>
              <Text style={[sans(700), { fontSize: 19, color: C.ink }]}>{c.name}</Text>
              <Text style={[sans(500), { fontSize: 15, color: C.ink2 }]}>{c.verses} ayat · {c.meaning}</Text>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

// ── Settings ───────────────────────────────────────────────────────────
function Settings({ s, onBack }: { s: State; onBack: () => void }) {
  const Row = ({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) => (
    <Card><H size={22}>{title}</H>{sub ? <P size={17}>{sub}</P> : null}<View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{children}</View></Card>
  );
  return (
    <Screen>
      <TopBar title="Settings" onBack={onBack} />
      <Row title="Daily goal" sub="Small and steady beats big and rare. After Ramadan, 3–5 minutes keeps what you learned.">
        {[3, 5, 10, 15, 20, 30].map((m) => <Btn key={m} kind={s.goalMin === m ? 'primary' : 'ghost'} label={`${m} min`} onPress={() => update((x) => { x.goalMin = m; })} />)}
      </Row>
      <Row title="Reciter">
        {RECITERS.map((r) => <Btn key={r.id} kind={s.reciter === r.id ? 'primary' : 'ghost'} label={r.name} onPress={() => update((x) => { x.reciter = r.id; })} />)}
      </Row>
      <Row title="Repeats when memorizing" sub="How many times an ayah plays in the Listen step.">
        {[1, 3, 5, 7, 10].map((n) => <Btn key={n} kind={s.repeats === n ? 'primary' : 'ghost'} label={`${n}×`} onPress={() => update((x) => { x.repeats = n; })} />)}
      </Row>
      <Row title="Transliteration under words" sub="Helpful while learning. Turn it off once you're reading on your own.">
        <Btn kind={s.translit ? 'primary' : 'ghost'} label="On" onPress={() => update((x) => { x.translit = true; })} />
        <Btn kind={!s.translit ? 'primary' : 'ghost'} label="Off" onPress={() => update((x) => { x.translit = false; })} />
      </Row>
      <P size={15}>Quran text, translation and recitations come from Quran.com (Quran Foundation). Learn Quran is free.</P>
    </Screen>
  );
}
