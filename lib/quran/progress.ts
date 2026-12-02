// Learn Quran progress. Saved on this device right away and synced to the learner's
// account: the signed-in user, or the owner of the Siqa device (linked to a home).
// Progress never resets. A long break triggers a short refresher, not a restart.

import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase';
import { readToken } from '../screenDevice';

export type ReviewItem = { box: number; due: string };
export type State = {
  v: 1;
  levels: Record<string, { done: boolean; best: number; at: string }>;
  hifz: Record<string, { ayat: Record<string, number>; done: boolean; at?: string }>; // ayah number → strength 0..3
  myHifz: number[];                   // surahs the learner picked to memorize, in their order
  review: Record<string, ReviewItem>; // "lvl:read-3" | "hifz:112"
  days: Record<string, number>;       // dayKey → seconds practiced
  goalMin: number;
  reciter: number;
  repeats: number;
  translit: boolean;
  lastActive: string | null;
  refresherDoneFor: string | null;    // lastActive value we already ran a refresher for
};

const KEY = 'siqa_quran_progress_v1';
// Days until the next review, by how well it's known.
export const INTERVALS = [1, 3, 7, 14, 30, 60, 120];

const fresh = (): State => ({
  v: 1, levels: {}, hifz: {}, myHifz: [], review: {}, days: {}, goalMin: 5, reciter: 12, repeats: 3, translit: true,
  lastActive: null, refresherDoneFor: null,
});

let state: State = fresh();
let ready = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const newer = (a: State, b: State) => ((a.lastActive ?? '') >= (b.lastActive ?? '') ? a : b);

async function load() {
  try { const r = await AsyncStorage.getItem(KEY); if (r) state = { ...fresh(), ...JSON.parse(r) }; } catch {}
  ready = true; emit();
  try {
    const { data } = await supabase.rpc('quran_progress_get', { p_device_token: readToken() });
    if (data && typeof data === 'object' && (data as any).v) {
      const remote = { ...fresh(), ...(data as any) } as State;
      state = newer(remote, state);
      await AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
      emit();
    }
  } catch {}
}
let loading: Promise<void> | null = null;
export const loadProgress = () => (loading ??= load());

let saveTimer: any = null;
function persist() {
  AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    supabase.rpc('quran_progress_save', { p_device_token: readToken(), p_state: state }).then(() => {}, () => {});
  }, 1500);
}

export function update(fn: (s: State) => void) {
  const next = JSON.parse(JSON.stringify(state)) as State;
  fn(next);
  state = next;
  persist();
  emit();
}
export const getProgress = () => state;

export function useProgress() {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    loadProgress();
    return () => { listeners.delete(l); };
  }, []);
  return { s: state, ready };
}

// ── Time and days ──────────────────────────────────────────────────────
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function addSeconds(sec: number) {
  update((s) => { const k = dayKey(); s.days[k] = (s.days[k] ?? 0) + sec; s.lastActive = new Date().toISOString(); });
}

/** Consecutive days (ending today or yesterday) that met the daily goal. */
export function streak(s: State) {
  let n = 0; const d = new Date();
  if ((s.days[dayKey(d)] ?? 0) < s.goalMin * 60) d.setDate(d.getDate() - 1);
  while ((s.days[dayKey(d)] ?? 0) >= s.goalMin * 60) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export const daysAway = (s: State) => (s.lastActive ? Math.floor((Date.now() - Date.parse(s.lastActive)) / 86400000) : 0);

// ── Levels and review ──────────────────────────────────────────────────
const dueIn = (days: number) => new Date(Date.now() + days * 86400000).toISOString();

export function passLevel(id: string, score: number) {
  update((s) => {
    const prev = s.levels[id];
    s.levels[id] = { done: true, best: Math.max(score, prev?.best ?? 0), at: new Date().toISOString() };
    if (!s.review['lvl:' + id]) s.review['lvl:' + id] = { box: 0, due: dueIn(INTERVALS[0]) };
    s.lastActive = new Date().toISOString();
  });
}

/** Steps a level back after a failed refresher (never touches earlier levels). */
export function reopenLevel(id: string) {
  update((s) => { if (s.levels[id]) s.levels[id].done = false; delete s.review['lvl:' + id]; });
}

export function reviewResult(item: string, ok: boolean) {
  update((s) => {
    const r = s.review[item] ?? { box: 0, due: '' };
    const box = ok ? Math.min(r.box + 1, INTERVALS.length - 1) : Math.max(r.box - 1, 0);
    s.review[item] = { box, due: dueIn(ok ? INTERVALS[box] : 1) };
    s.lastActive = new Date().toISOString();
  });
}

export function dueReviews(s: State) {
  const now = Date.now();
  return Object.entries(s.review).filter(([, r]) => Date.parse(r.due) <= now).sort((a, b) => a[1].due.localeCompare(b[1].due)).map(([k]) => k);
}

// ── Hifz ───────────────────────────────────────────────────────────────
export function setAyahStrength(surah: number, ayah: number, v: number, total: number) {
  update((s) => {
    const h = (s.hifz[surah] ??= { ayat: {}, done: false });
    h.ayat[ayah] = v;
    const all = Array.from({ length: total }, (_, i) => h.ayat[i + 1] ?? 0);
    if (!h.done && all.every((x) => x >= 2)) {
      h.done = true; h.at = new Date().toISOString();
      if (!s.review['hifz:' + surah]) s.review['hifz:' + surah] = { box: 0, due: dueIn(INTERVALS[0]) };
    }
    s.lastActive = new Date().toISOString();
  });
}

// ── Ramadan ────────────────────────────────────────────────────────────
/** Days until about 1 Ramadan (Umm al-Qura calendar; local moon sighting can differ by a day). */
export function daysToRamadan(from = new Date()): number | null {
  try {
    const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric', day: 'numeric' });
    const d = new Date(from);
    for (let i = 0; i < 400; i++) {
      const parts = f.formatToParts(d);
      const m = Number(parts.find((p) => p.type === 'month')?.value);
      const day = Number(parts.find((p) => p.type === 'day')?.value);
      void day; if (m === 9) return i;
      d.setDate(d.getDate() + 1);
    }
  } catch {}
  return null;
}
export function inRamadan(from = new Date()) {
  try { return Number(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric' }).formatToParts(from).find((p) => p.type === 'month')?.value) === 9; } catch { return false; }
}
