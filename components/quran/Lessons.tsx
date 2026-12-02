// The lesson for each level. Every lesson ends with the level's check.

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, Platform } from 'react-native';
import { C, Screen, TopBar, Btn, P, H, Arabic, Tajweed, Paper, Card, Pill, Loading, useCompact, useScreenScroll, sans } from './ui';
import { tvTile } from '../masjid/useTVFocus';
import { LETTERS, RULES, syllables, ruleOfClass, EXAMPLE_SURAHS, type Level } from '../../lib/quran/curriculum';
import { loadSurah } from '../../lib/quran/checks';
import { ayahAudio, chapterAudio, type Ayah, type Word, type Timing } from '../../lib/quran/api';
import { play, playLetter, playTracked, sayArabic, stop } from '../../lib/quran/audio';
import { getProgress } from '../../lib/quran/progress';

const SET_INTRO: Record<string, string> = {
  harakat: 'Short vowels sit above or below a letter. Fatha (a line above) gives "a", kasra (a line below) gives "i", damma (a small waw above) gives "u".',
  sukun: 'A sukun (a small circle) means no vowel: stop on the letter. A shaddah (a small "w" shape) doubles the letter: say it twice, joined.',
  tanween: 'Tanween is a doubled vowel mark that adds an "n" sound at the end: "an", "in", "un".',
  madd: 'A vowel followed by its matching letter is stretched for 2 counts: fatha + alif = "aa", kasra + yaa = "ee", damma + waw = "oo".',
};

export function Lesson({ level, onBack, onCheck }: { level: Level; onBack: () => void; onCheck: () => void }) {
  useEffect(() => () => stop(), []);
  const footer = (
    <Card tint={C.goldTint}>
      <H>Ready?</H>
      <P>Take the check for this level. Get 80% or more and you move on.</P>
      <View style={{ flexDirection: 'row' }}><Btn big label="Take the check" onPress={onCheck} /></View>
    </Card>
  );
  return (
    <Screen>
      <TopBar title={level.title} onBack={onBack} />
      {level.kind === 'letters' ? <Letters letters={level.letters} /> : null}
      {level.kind === 'syllables' ? <Syllables set={level.set} /> : null}
      {level.kind === 'words' ? <Words surahs={level.surahs} /> : null}
      {level.kind === 'ayat' ? <Reader surahs={level.surahs} /> : null}
      {level.kind === 'rule' ? <RuleLesson ruleId={level.rule} /> : null}
      {footer}
    </Screen>
  );
}

function Letters({ letters }: { letters: string[] }) {
  const [sel, setSel] = useState(0);
  const l = LETTERS.find((x) => x.ch === letters[sel])!;
  const idx = LETTERS.indexOf(l);
  const compact = useCompact();
  const tile = compact ? 72 : 120;
  return (
    <>
      <P>Tap a letter to hear it. Say it out loud after it plays.</P>
      <Paper style={{ flexDirection: compact ? 'column' : 'row', alignItems: 'center', gap: compact ? 4 : 30 }}>
        <Arabic size={150} style={{ width: compact ? undefined : 200 }}>{l.ch}</Arabic>
        <View style={{ flex: compact ? undefined : 1, gap: 8, alignItems: compact ? 'center' : 'flex-start' }}>
          <Text style={[sans(700), { fontSize: compact ? 28 : 40, color: C.paperInk }]}>{l.name}</Text>
          <Text style={[sans(500), { fontSize: compact ? 16 : 22, color: C.paperInk2, textAlign: compact ? 'center' : 'left' }]}>{l.hint}</Text>
          <View style={{ flexDirection: 'row', marginTop: 10 }}><Btn big icon="🔊" label="Hear it" onPress={() => playLetter(idx, l.ch)} isDefault /></View>
        </View>
      </Paper>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {letters.map((ch, i) => (
          <Pressable key={ch} {...tvTile()} accessibilityRole="button" accessibilityLabel={LETTERS.find((x) => x.ch === ch)!.name}
            onPress={() => { setSel(i); const k = LETTERS.findIndex((x) => x.ch === ch); playLetter(k, ch); }}
            style={({ focused, hovered }: any) => ({ width: tile, height: tile, borderRadius: 20, backgroundColor: i === sel ? C.goldTint : C.paper, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: i === sel || focused || hovered ? C.gold : 'transparent', outlineStyle: 'none' } as any)}>
            <Arabic size={64} color={i === sel ? C.goldInk : C.paperInk} style={{ fontSize: Math.round(tile * 0.46), lineHeight: Math.round(tile * 0.9), marginTop: -Math.round(tile * 0.22) }}>{ch}</Arabic>
          </Pressable>
        ))}
      </View>
      <P size={16}>Letter sounds use this device's Arabic voice for now.</P>
    </>
  );
}

function Syllables({ set }: { set: 'harakat' | 'sukun' | 'tanween' | 'madd' }) {
  const all = useMemo(() => syllables(set), [set]);
  const [reveal, setReveal] = useState(false);
  const compact = useCompact();
  return (
    <>
      <Card><P size={22} color={C.ink}>{SET_INTRO[set]}</P></Card>
      <P>{reveal ? 'Read each one out loud. Tap a card to hear it.' : 'Read each one out loud, then tap "Show sounds" to check yourself. Tap a card to hear it.'}</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {all.map((s, i) => (
          <Pressable key={i} {...tvTile(i === 0)} onPress={() => sayArabic(s.ar)} accessibilityRole="button" accessibilityLabel={s.en}
            style={({ focused, hovered }: any) => ({ width: compact ? 100 : 150, borderRadius: 20, backgroundColor: C.paper, alignItems: 'center', paddingTop: 8, paddingBottom: 10, borderWidth: 4, borderColor: focused || hovered ? C.gold : 'transparent', outlineStyle: 'none' } as any)}>
            {/* Tall line so deep tails (ج ع with kasra) never reach the sound label */}
            <Arabic size={56} style={{ lineHeight: compact ? 112 : 150 }}>{s.ar}</Arabic>
            <Text style={[sans(700), { fontSize: compact ? 17 : 22, marginTop: compact ? 10 : 12, color: reveal ? C.paperInk2 : 'transparent' }]}>{s.en}</Text>
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row' }}><Btn kind="ghost" label={reveal ? 'Hide sounds' : 'Show sounds'} onPress={() => setReveal(!reveal)} /></View>
    </>
  );
}

function Words({ surahs }: { surahs: number[] }) {
  const [words, setWords] = useState<Word[] | null>(null);
  useEffect(() => { Promise.all(surahs.map(loadSurah)).then((a) => {
    const seen = new Set<string>(); setWords(a.flat().flatMap((x) => x.words).filter((w) => (seen.has(w.text) ? false : (seen.add(w.text), true))).slice(0, 40));
  }, () => setWords([])); }, []);
  const [show, setShow] = useState(false);
  if (!words) return <Loading />;
  return (
    <>
      <P>Try reading each word on your own first. Tap it to hear it.</P>
      <View style={{ flexDirection: 'row' }}><Btn kind="ghost" label={show ? 'Hide sounds and meanings' : 'Show sounds and meanings'} onPress={() => setShow(!show)} isDefault /></View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
        {words.map((w, i) => (
          <Pressable key={i} {...tvTile()} onPress={() => w.audio && play(w.audio)} accessibilityRole="button" accessibilityLabel={w.translit}
            style={({ focused, hovered }: any) => ({ minWidth: 120, borderRadius: 20, backgroundColor: C.paper, alignItems: 'center', padding: 12, borderWidth: 4, borderColor: focused || hovered ? C.gold : 'transparent', outlineStyle: 'none' } as any)}>
            <Arabic size={48}>{w.text}</Arabic>
            {show ? <Text style={[sans(700), { fontSize: 18, color: C.paperInk }]}>{w.translit}</Text> : null}
            {show ? <Text style={[sans(500), { fontSize: 15, color: C.paperInk2 }]} numberOfLines={1}>{w.meaning}</Text> : null}
          </Pressable>
        ))}
      </View>
    </>
  );
}

/**
 * Listen and follow: plays the surah and highlights the ayah and the word being recited,
 * keeping it on screen. Uses Quran.com's word timings; if they're missing it falls back to
 * one ayah at a time (ayah highlight only). Tap any word to hear it alone.
 */
export function Reader({ surahs, colors = false }: { surahs: number[]; colors?: boolean }) {
  const [n, setN] = useState(surahs[0]);
  const [ayat, setAyat] = useState<Ayah[] | null>(null);
  const [audio, setAudio] = useState<Record<string, string>>({});
  const [chapter, setChapter] = useState<{ url: string; timings: Timing[] } | null>(null);
  const [cur, setCur] = useState<number | null>(null);
  const [word, setWord] = useState<number | null>(null);
  const [tajweed, setTajweed] = useState(colors);
  const { reciter, translit } = getProgress();
  const scroll = useScreenScroll();
  const boxes = useRef<Record<number, any>>({});
  const ys = useRef<Record<number, number>>({});

  useEffect(() => {
    setAyat(null); stop(); setCur(null); setWord(null); setChapter(null);
    loadSurah(n).then(setAyat, () => setAyat([]));
    ayahAudio(reciter, n).then(setAudio, () => setAudio({}));
    chapterAudio(reciter, n).then(setChapter, () => setChapter(null));
  }, [n]);
  useEffect(() => () => stop(), []);

  // Keep the ayah being read on screen.
  useEffect(() => {
    if (cur === null) return;
    if (Platform.OS === 'web') { try { boxes.current[cur]?.scrollIntoView?.({ block: 'center', behavior: 'smooth' }); } catch {} }
    else if (ys.current[cur] != null) scroll?.current?.scrollTo({ y: Math.max(0, ys.current[cur] - 140), animated: true });
  }, [cur]);

  const follow = async (k: number) => {
    if (!ayat) return;
    if (chapter && chapter.timings.length) {
      const idx = new Map(ayat.map((a, i) => [a.key, i]));
      const t0 = chapter.timings.find((t) => t.key === ayat[k].key)?.from ?? 0;
      let last = -1;
      const ok = await playTracked(chapter.url, t0, (ms) => {
        const t = chapter.timings.find((x) => ms >= x.from && ms < x.to);
        if (!t) return;
        const i = idx.get(t.key) ?? null;
        if (i !== last) { last = i ?? -1; setCur(i); }
        const w = t.words.find((x) => ms >= x.start && ms < x.end);
        setWord(w ? w.pos : null);
      });
      if (ok || last >= 0) { setCur(null); setWord(null); return; }
    }
    // Fallback: one ayah file at a time.
    for (let j = k; j < ayat.length; j++) {
      setCur(j); setWord(null);
      const u = audio[ayat[j].key];
      if (!u || !(await play(u))) break;
    }
    setCur(null);
  };
  const stopAll = () => { stop(); setCur(null); setWord(null); };

  return (
    <>
      {surahs.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {surahs.map((s) => <Btn key={s} kind={s === n ? 'primary' : 'ghost'} label={NAMES[s] ?? `Surah ${s}`} onPress={() => setN(s)} />)}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
        <Btn big icon={cur === null ? '▶' : '■'} label={cur === null ? 'Play and follow' : 'Stop'} onPress={() => (cur === null ? follow(0) : stopAll())} isDefault />
        <Btn kind="ghost" label={tajweed ? 'Tajweed colors on' : 'Tajweed colors off'} onPress={() => setTajweed(!tajweed)} />
      </View>
      {!ayat ? <Loading /> : ayat.map((a, j) => {
        const on = cur === j;
        return (
          <View key={a.key} ref={(r) => { boxes.current[j] = r; }} onLayout={(e) => { ys.current[j] = e.nativeEvent.layout.y; }}>
            <Paper style={{ borderWidth: 4, borderColor: on ? C.gold : 'transparent', backgroundColor: on ? '#fdf0d2' : C.paper, gap: 6 }}>
              <View style={{ flexDirection: 'row-reverse', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14 }}>
                {a.words.map((w, k) => {
                  const lit = on && word === w.position;
                  return (
                    <Pressable key={k} onPress={() => { stopAll(); if (w.audio) play(w.audio); }} accessibilityLabel={w.translit}
                      style={{ alignItems: 'center', borderRadius: 12, paddingHorizontal: 4, backgroundColor: lit ? C.gold : 'transparent' }}>
                      {tajweed ? <Tajweed markup={w.tajweed} size={46} /> : <Arabic size={46}>{w.text}</Arabic>}
                      {translit ? <Text style={[sans(500), { fontSize: 15, color: lit ? C.paperInk : C.paperInk2, marginTop: 16 }]}>{w.translit}</Text> : null}
                    </Pressable>
                  );
                })}
                <Arabic size={34} color={C.paperInk2}>{'۝' + toArabicNum(a.number)}</Arabic>
              </View>
              <Text style={[sans(500), { fontSize: 18, lineHeight: 26, color: C.paperInk2, textAlign: 'center' }]}>{a.translation}</Text>
              <View style={{ alignItems: 'center' }}>
                <Pressable {...tvTile()} onPress={() => follow(j)} accessibilityRole="button" accessibilityLabel={`Play from ayah ${a.number}`}
                  style={({ focused }: any) => ({ paddingHorizontal: 16, paddingVertical: 6, borderRadius: 999, borderWidth: 2, borderColor: focused ? C.gold : '#d9cfb8', outlineStyle: 'none' } as any)}>
                  <Text style={[sans(700), { fontSize: 16, color: C.paperInk2 }]}>▶ From here</Text>
                </Pressable>
              </View>
            </Paper>
          </View>
        );
      })}
    </>
  );
}

function RuleLesson({ ruleId }: { ruleId: string }) {
  const rule = RULES.find((r) => r.id === ruleId)!;
  const [examples, setExamples] = useState<Word[] | null>(null);
  const [ayah, setAyah] = useState<Ayah | null>(null);
  const [ayahUrl, setAyahUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    Promise.all(EXAMPLE_SURAHS.map((n) => loadSurah(n).catch(() => [] as Ayah[]))).then((all) => {
      const ayat = all.flat();
      const has = (w: Word) => Array.from(w.tajweed.matchAll(/<tajweed class=([a-z_\-]+)>/g)).some((m) => ruleOfClass(m[1])?.id === rule.id);
      const seen = new Set<string>();
      setExamples(ayat.flatMap((a) => a.words).filter((w) => has(w) && !seen.has(w.text) && (seen.add(w.text), true)).slice(0, 12));
      const a = ayat.find((x) => x.words.filter(has).length >= 2) ?? ayat.find((x) => x.words.some(has)) ?? null;
      setAyah(a);
      if (a) ayahAudio(getProgress().reciter, Number(a.key.split(':')[0])).then((m) => setAyahUrl(m[a.key] ?? null), () => {});
    });
  }, [ruleId]);
  const playAyah = async () => {
    if (!ayahUrl) return;
    if (playing) { stop(); setPlaying(false); return; }
    setPlaying(true); await play(ayahUrl); setPlaying(false);
  };
  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 22, height: 22, borderRadius: 999, backgroundColor: rule.color }} />
          <H>{rule.name}</H>
        </View>
        <P size={22} color={C.ink}>{rule.what}</P>
        <Pill label="How to read it" />
        <P size={22} color={C.ink}>{rule.how}</P>
      </Card>
      <H>Examples from short surahs</H>
      <P>Only this rule is colored. Tap a word to hear it.</P>
      {!examples ? <Loading /> : !examples.length ? <P>No examples found for this rule in the short surahs yet.</P> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
          {examples.map((w, i) => (
            <Pressable key={i} {...tvTile(i === 0)} onPress={() => w.audio && play(w.audio)} accessibilityRole="button" accessibilityLabel={w.translit}
              style={({ focused, hovered }: any) => ({ minWidth: 120, borderRadius: 20, backgroundColor: C.paper, alignItems: 'center', padding: 12, borderWidth: 4, borderColor: focused || hovered ? C.gold : 'transparent', outlineStyle: 'none' } as any)}>
              <Tajweed markup={w.tajweed} size={52} only={rule.classes} />
              <Text style={[sans(600), { fontSize: 16, color: C.paperInk2 }]}>{w.translit}</Text>
            </Pressable>
          ))}
        </View>
      )}
      {ayah ? (
        <>
          <H>In a full ayah</H>
          <Pressable onPress={playAyah} accessibilityRole="button" accessibilityLabel="Play this ayah">
            <Paper style={{ gap: 6 }}>
              <Tajweed markup={ayah.tajweed} size={48} only={rule.classes} />
              <Text style={[sans(600), { fontSize: 15, color: C.paperInk2, textAlign: 'center' }]}>Surah {ayah.key.replace(':', ', ayah ')}</Text>
            </Paper>
          </Pressable>
          <View style={{ flexDirection: 'row' }}>
            <Btn icon={playing ? '■' : '▶'} label={playing ? 'Stop' : 'Play this ayah'} onPress={playAyah} disabled={!ayahUrl} />
          </View>
        </>
      ) : null}
    </>
  );
}

export const toArabicNum = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);
export const NAMES: Record<number, string> = { 1: 'Al-Fatiha', 112: 'Al-Ikhlas', 113: 'Al-Falaq', 114: 'An-Nas' };
