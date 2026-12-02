// Memorize: pick a surah, then for each ayah: listen → read along → fade → from memory.

import React, { useEffect, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { C, Screen, TopBar, Btn, P, H, Arabic, Paper, Card, Bar, Loading, Pill, useCompact, sans } from './ui';
import { tvTile } from '../masjid/useTVFocus';
import { HIFZ_ORDER } from '../../lib/quran/curriculum';
import { chapters, ayahAudio, type Ayah, type Chapter } from '../../lib/quran/api';
import { loadSurah } from '../../lib/quran/checks';
import { play, stop } from '../../lib/quran/audio';
import { useProgress, setAyahStrength, update } from '../../lib/quran/progress';
import { toArabicNum } from './Lessons';

let chapterCache: Chapter[] | null = null;
export function useChapters() {
  const [c, setC] = useState<Chapter[] | null>(chapterCache);
  useEffect(() => { if (!chapterCache) chapters().then((x) => { chapterCache = x; setC(x); }, () => setC([])); }, []);
  return c;
}

export function HifzList({ onBack, onOpen, onPick }: { onBack: () => void; onOpen: (n: number) => void; onPick: () => void }) {
  const { s } = useProgress();
  const ch = useChapters();
  const compact = useCompact();
  if (!ch) return <Screen><TopBar title="Memorize" onBack={onBack} /><Loading /></Screen>;
  const byId = new Map(ch.map((c) => [c.id, c]));
  const mine = s.myHifz ?? [];
  const nextUp = (mine.length ? mine : HIFZ_ORDER).find((n) => !s.hifz[n]?.done);
  const tiles = (list: number[]) => (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {list.map((n) => {
          const c = byId.get(n); if (!c) return null;
          const h = s.hifz[n];
          const learned = h ? Object.values(h.ayat).filter((v) => v >= 2).length : 0;
          return (
            <Card key={n} onPress={() => onOpen(n)} label={c.name} isDefault={n === nextUp} style={{ width: compact ? '48%' : 250, padding: compact ? 14 : 20 }}
              tint={h?.done ? C.goodTint : n === nextUp ? C.goldTint : C.panel}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[sans(700), { fontSize: 15, color: C.ink2 }]}>{n}</Text>
                {h?.done ? <Text style={{ fontSize: 22, color: C.good }}>✓</Text> : null}
              </View>
              <Arabic size={34} color={C.ink}>{c.arabic}</Arabic>
              <Text style={[sans(700), { fontSize: 20, color: C.ink }]}>{c.name}</Text>
              <Text style={[sans(500), { fontSize: 15, color: C.ink2 }]}>{c.verses} ayat · {c.meaning}</Text>
              {h && !h.done ? <Bar value={learned / c.verses} /> : null}
            </Card>
          );
        })}
      </View>
  );
  return (
    <Screen>
      <TopBar title="Memorize" onBack={onBack} />
      {mine.length ? (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <H>My list</H>
            <Btn kind="ghost" icon="＋" label="Add or remove surahs" onPress={onPick} />
          </View>
          <P>Already know one? Open it and tap "I already know this".</P>
          {tiles(mine)}
        </>
      ) : (
        <>
          <Card tint={C.goldTint}>
            <H>Pick what you want to memorize</H>
            <P color={C.ink}>Choose any surahs and they become your list. Not sure where to start? Use the suggested path: Al-Fatiha, then the short surahs from An-Nas back.</P>
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              <Btn label="Choose surahs" onPress={onPick} isDefault />
              <Btn kind="ghost" label="Use the suggested path" onPress={() => update((x) => { x.myHifz = [...HIFZ_ORDER]; })} />
            </View>
          </Card>
          <H>Suggested path</H>
          {tiles(HIFZ_ORDER)}
        </>
      )}
    </Screen>
  );
}

/** Pick surahs for "My list". Tap to add or remove; the order you add them is the order you learn them. */
export function HifzPicker({ onBack }: { onBack: () => void }) {
  const { s } = useProgress();
  const ch = useChapters();
  const compact = useCompact();
  const mine = s.myHifz ?? [];
  const toggle = (n: number) => update((x) => {
    const l = x.myHifz ?? [];
    x.myHifz = l.includes(n) ? l.filter((y) => y !== n) : [...l, n];
  });
  if (!ch) return <Screen><TopBar title="Choose surahs" onBack={onBack} /><Loading /></Screen>;
  return (
    <Screen>
      <TopBar title="Choose surahs" onBack={onBack} right={<Btn label={`Done (${mine.length})`} onPress={onBack} />} />
      <P>Tap a surah to add it to your list, tap again to remove it. You'll learn them in the order you add them.</P>
      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        <Btn kind="ghost" label="Add Juz 'Amma" onPress={() => update((x) => { const l = x.myHifz ?? []; x.myHifz = [...l, ...HIFZ_ORDER.filter((n) => n >= 78 && !l.includes(n))]; })} />
        {mine.length ? <Btn kind="quiet" label="Clear my list" onPress={() => update((x) => { x.myHifz = []; })} /> : null}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {ch.map((c) => {
          const pos = mine.indexOf(c.id);
          const on = pos >= 0;
          return (
            <Card key={c.id} onPress={() => toggle(c.id)} label={(on ? 'Remove ' : 'Add ') + c.name} tint={on ? C.goldTint : C.panel}
              style={{ width: compact ? '48%' : 250, padding: compact ? 14 : 18, gap: 4, borderWidth: 3, borderColor: on ? C.gold : 'transparent' }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={[sans(700), { fontSize: 15, color: C.ink2 }]}>{c.id}</Text>
                <Text style={[sans(700), { fontSize: 16, color: on ? C.goldInk : C.ink2 }]}>{on ? `✓ #${pos + 1}` : '＋'}</Text>
              </View>
              <Arabic size={30} color={C.ink}>{c.arabic}</Arabic>
              <Text style={[sans(700), { fontSize: 18, color: C.ink }]}>{c.name}</Text>
              <Text style={[sans(500), { fontSize: 14, color: C.ink2 }]}>{c.verses} ayat{s.hifz[c.id]?.done ? ' · memorized ✓' : ''}</Text>
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}

type Step = 'listen' | 'along' | 'fade' | 'memory';
const STEPS: { id: Step; label: string; tip: string }[] = [
  { id: 'listen', label: 'Listen', tip: 'Listen closely while you look at the words.' },
  { id: 'along', label: 'Read along', tip: 'Recite together with the reciter.' },
  { id: 'fade', label: 'Fill the gaps', tip: 'Some words are hidden. Recite the whole ayah.' },
  { id: 'memory', label: 'From memory', tip: 'The ayah is hidden. Recite it, then check.' },
];

export function HifzSession({ n, onBack, onKnowIt }: { n: number; onBack: () => void; onKnowIt: () => void }) {
  const { s } = useProgress();
  const ch = useChapters();
  const [ayat, setAyat] = useState<Ayah[] | null>(null);
  const [audio, setAudio] = useState<Record<string, string>>({});
  const [i, setI] = useState<number | null>(null);
  const [step, setStep] = useState<Step>('listen');
  const [shown, setShown] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [chain, setChain] = useState(false);
  const c = ch?.find((x) => x.id === n);

  useEffect(() => {
    loadSurah(n).then((a) => {
      setAyat(a);
      const h = s.hifz[n];
      const first = a.findIndex((x) => (h?.ayat[x.number] ?? 0) < 2);
      setI(first === -1 ? 0 : first);
    }, () => setAyat([]));
    ayahAudio(s.reciter, n).then(setAudio, () => {});
    return () => stop();
  }, [n]);

  if (!ayat || i === null) return <Screen><TopBar title={c?.name ?? 'Memorize'} onBack={onBack} /><Loading /></Screen>;
  const a = ayat[i];
  const url = audio[a.key];
  const h = s.hifz[n];
  const learned = ayat.filter((x) => (h?.ayat[x.number] ?? 0) >= 2).length;

  const listen = async (times: number) => {
    if (!url) return;
    setPlaying(true); await play(url, times); setPlaying(false);
  };
  const go = (st: Step) => { stop(); setPlaying(false); setShown(false); setStep(st); };
  const grade = (v: number) => {
    const prev = h?.ayat[a.number] ?? 0;
    setAyahStrength(n, a.number, v === 2 && prev >= 2 ? 3 : v, ayat.length);
    if (v === 0) { go('along'); return; }
    if (i > 0 && v >= 2) { setChain(true); return; }
    nextAyah();
  };
  const nextAyah = () => { setChain(false); go('listen'); if (i + 1 < ayat.length) setI(i + 1); };
  const playChain = async () => {
    setPlaying(true);
    for (let j = 0; j <= i; j++) { const u = audio[ayat[j].key]; if (!u || !(await play(u))) break; }
    setPlaying(false);
  };

  const words = a.words.map((w, k) => (step === 'fade' && k % 2 === 1) || (step === 'memory' && !shown) ? '•••' : w.text);
  const allDone = h?.done;

  return (
    <Screen>
      <TopBar title={c?.name ?? `Surah ${n}`} onBack={onBack} right={<Text style={[sans(700), { fontSize: 18, color: C.ink2 }]}>{learned} / {ayat.length} ayat</Text>} />
      <Bar value={learned / ayat.length} color={C.good} />
      {allDone ? <Pill label="Memorized ✓ It's in your review queue so it stays." color={C.good} bg={C.goodTint} /> : null}
      {!h || learned === 0 ? (
        <View style={{ flexDirection: 'row' }}><Btn kind="ghost" label="I already know this" onPress={onKnowIt} /></View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
        {STEPS.map((st, k) => (
          <Pressable key={st.id} {...tvTile()} onPress={() => go(st.id)} accessibilityRole="button" accessibilityLabel={st.label}
            style={({ focused }: any) => ({ paddingHorizontal: 18, paddingVertical: 10, borderRadius: 999, backgroundColor: step === st.id ? C.gold : C.panel2, borderWidth: 3, borderColor: focused ? C.ink : 'transparent', outlineStyle: 'none' } as any)}>
            <Text style={[sans(700), { fontSize: 18, color: step === st.id ? '#141109' : C.ink }]}>{k + 1}. {st.label}</Text>
          </Pressable>
        ))}
      </View>

      {chain ? (
        <Card tint={C.goldTint}>
          <H>Now connect it</H>
          <P color={C.ink}>Recite from ayah 1 up to ayah {a.number} without stopping. Play it first if you'd like.</P>
          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
            <Btn big icon="▶" label={playing ? 'Stop' : `Play 1–${a.number}`} onPress={() => (playing ? (stop(), setPlaying(false)) : playChain())} />
            <Btn big kind="good" label={i + 1 < ayat.length ? 'Next ayah' : 'Done'} onPress={nextAyah} isDefault />
          </View>
        </Card>
      ) : (
        <>
          <H>Ayah {a.number}: {STEPS.find((x) => x.id === step)!.tip}</H>
          <Paper style={{ minHeight: 200, justifyContent: 'center' }}>
            {step === 'memory' && !shown
              ? <Text style={[sans(600), { fontSize: 26, color: C.paperInk2, textAlign: 'center' }]}>Recite ayah {a.number} from memory.</Text>
              : <Arabic size={54}>{words.join(' ')} {'۝' + toArabicNum(a.number)}</Arabic>}
          </Paper>
          {step !== 'memory' || shown ? <P size={18}>{a.translation}</P> : null}

          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
            {step === 'listen' ? <>
              <Btn big icon="▶" label={playing ? 'Playing…' : `Play ${s.repeats}×`} onPress={() => listen(s.repeats)} isDefault />
              <Btn big kind="ghost" label="Next: read along" onPress={() => go('along')} />
            </> : null}
            {step === 'along' ? <>
              <Btn big icon="▶" label={playing ? 'Playing…' : 'Play'} onPress={() => listen(1)} isDefault />
              <Btn big kind="ghost" label="Next: fill the gaps" onPress={() => go('fade')} />
            </> : null}
            {step === 'fade' ? <>
              <Btn big kind="ghost" icon="▶" label="Hear it" onPress={() => listen(1)} />
              <Btn big label="Next: from memory" onPress={() => go('memory')} isDefault />
            </> : null}
            {step === 'memory' && !shown ? <Btn big label="Show" onPress={() => setShown(true)} isDefault /> : null}
            {step === 'memory' && shown ? <>
              <Btn big kind="good" label="Got it" onPress={() => grade(2)} isDefault />
              <Btn big kind="ghost" label="Almost" onPress={() => grade(1)} />
              <Btn big kind="ghost" label="Again" onPress={() => grade(0)} />
            </> : null}
          </View>
        </>
      )}

      <View style={{ flexDirection: 'row', gap: 12, marginTop: 10 }}>
        {i > 0 ? <Btn kind="quiet" label="‹ Previous ayah" onPress={() => { setChain(false); go('listen'); setI(i - 1); }} /> : null}
        {i + 1 < ayat.length ? <Btn kind="quiet" label="Skip to next ayah ›" onPress={nextAyah} /> : null}
      </View>
    </Screen>
  );
}
