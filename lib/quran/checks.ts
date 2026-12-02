// Questions for test-outs, end-of-level checks, reviews and refreshers.
// Built from a few reusable types, so every level in every path gets a check.

import { LETTERS, RULES, syllables, ruleOfClass, EXAMPLE_SURAHS, type Level } from './curriculum';
import { surah, ayahAudio, type Ayah, type Word } from './api';

export type Choice = { label: string; arabic?: boolean };
export type Question =
  | { kind: 'mc'; prompt: string; show?: { text: string; arabic?: boolean; tajweed?: boolean; only?: string[] }; options: Choice[]; answer: number; after?: { audio?: string; letter?: number }; explain?: string }
  | { kind: 'self'; prompt: string; ayah: Ayah; audio?: string; hidden?: boolean };

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

function mc(prompt: string, correct: Choice, pool: Choice[], extra: Partial<Extract<Question, { kind: 'mc' }>> = {}): Question {
  const wrong = shuffle(pool.filter((p) => p.label !== correct.label)).slice(0, 3);
  const options = shuffle([correct, ...wrong]);
  return { kind: 'mc', prompt, options, answer: options.findIndex((o) => o.label === correct.label), ...extra };
}

const wordsCache = new Map<number, Promise<Ayah[]>>();
export const loadSurah = (n: number) => { if (!wordsCache.has(n)) wordsCache.set(n, surah(n).catch((e) => { wordsCache.delete(n); throw e; })); return wordsCache.get(n)!; };

const classesOf = (w: Word) => Array.from(w.tajweed.matchAll(/<tajweed class=([a-z_\-]+)>/g)).map((m) => m[1]);

export async function buildCheck(level: Level, count = 8, reciter = 12): Promise<Question[]> {
  if (level.kind === 'letters') {
    const mine = LETTERS.filter((l) => level.letters.includes(l.ch));
    const glyphs = LETTERS.map((l) => ({ label: l.ch, arabic: true }));
    const names = LETTERS.map((l) => ({ label: l.name }));
    const qs: Question[] = [];
    for (let i = 0; i < count; i++) {
      const l = mine[i % mine.length];
      const idx = LETTERS.indexOf(l);
      qs.push(i % 2
        ? mc(`Which letter is ${l.name}?`, { label: l.ch, arabic: true }, glyphs, { after: { letter: idx } })
        : mc('What is this letter called?', { label: l.name }, names, { show: { text: l.ch, arabic: true }, after: { letter: idx } }));
    }
    return shuffle(qs);
  }

  if (level.kind === 'syllables') {
    const all = syllables(level.set);
    const pool = all.map((s) => ({ label: s.en }));
    return shuffle(all).slice(0, count).map((s) => mc('How is this read?', { label: s.en }, pool, { show: { text: s.ar, arabic: true } }));
  }

  if (level.kind === 'words') {
    const ayat = (await Promise.all(level.surahs.map(loadSurah))).flat();
    const words = ayat.flatMap((a) => a.words).filter((w) => w.translit && w.text.length > 1);
    const pool = Array.from(new Set(words.map((w) => w.translit))).map((t) => ({ label: t }));
    return shuffle(words).slice(0, count).map((w) => mc('How is this word read?', { label: w.translit }, pool, {
      show: { text: w.text, arabic: true }, after: { audio: w.audio ?? undefined }, explain: w.meaning ? `It means "${w.meaning}".` : undefined,
    }));
  }

  if (level.kind === 'ayat') {
    const n = level.surahs[Math.floor(Math.random() * level.surahs.length)];
    const [ayat, audio] = await Promise.all([loadSurah(n), ayahAudio(reciter, n).catch(() => ({} as Record<string, string>))]);
    return shuffle(ayat).slice(0, Math.min(4, ayat.length)).map((a) => ({ kind: 'self' as const, prompt: 'Read this ayah out loud. Then play it to check yourself.', ayah: a, audio: audio[a.key] }));
  }

  // Tajweed: "which rule is the colored part?"
  const target = RULES.find((r) => r.id === level.rule)!;
  const ayat = (await Promise.all(EXAMPLE_SURAHS.map((n) => loadSurah(n).catch(() => [] as Ayah[])))).flat();
  const byRule = new Map<string, Word[]>();
  for (const w of ayat.flatMap((a) => a.words)) {
    // A word can carry several rules; each question colors only the rule it asks about.
    const rules = Array.from(new Set(classesOf(w).map((c) => ruleOfClass(c)?.id).filter(Boolean))) as string[];
    for (const k of rules) { if (!byRule.has(k)) byRule.set(k, []); byRule.get(k)!.push(w); }
  }
  const pool = RULES.map((r) => ({ label: r.name }));
  const mine = shuffle(byRule.get(target.id) ?? []).slice(0, Math.max(0, count - 2));
  const others = shuffle(RULES.filter((r) => r.id !== target.id && byRule.get(r.id)?.length)).slice(0, count - mine.length)
    .map((r) => ({ r, w: shuffle(byRule.get(r.id)!)[0] }));
  const qs: Question[] = [
    ...mine.map((w) => mc('Which rule is the colored part?', { label: target.name }, pool, { show: { text: w.tajweed, arabic: true, tajweed: true, only: target.classes }, after: { audio: w.audio ?? undefined } })),
    ...others.map(({ r, w }) => mc('Which rule is the colored part?', { label: r.name }, pool, { show: { text: w.tajweed, arabic: true, tajweed: true, only: r.classes }, after: { audio: w.audio ?? undefined } })),
  ];
  return shuffle(qs);
}

/** Ayat for a memorization check of a whole surah (used by reviews and "I already know this"). */
export async function hifzCheck(n: number, reciter: number, max = 5): Promise<Question[]> {
  const [ayat, audio] = await Promise.all([loadSurah(n), ayahAudio(reciter, n).catch(() => ({} as Record<string, string>))]);
  const chosen = ayat.length <= max ? ayat : shuffle(ayat).slice(0, max).sort((a, b) => a.number - b.number);
  return chosen.map((a) => ({ kind: 'self' as const, prompt: `Recite ayah ${a.number} from memory, then tap Show to check.`, ayah: a, audio: audio[a.key], hidden: true }));
}
