// One audio player for Learn Quran: plays a recitation or a word, optionally on repeat.
// Starting something new always stops what was playing.

import { Platform } from 'react-native';

// Play through the iPhone's silent switch, like any audio or Quran app. Without this iOS treats
// recitations and the letter voice as "ambient" sound and the silent switch mutes them.
if (Platform.OS === 'web') {
  try { const n: any = typeof navigator !== 'undefined' ? navigator : null; if (n?.audioSession) n.audioSession.type = 'playback'; } catch {}
} else {
  try {
    require('expo-av').Audio.setAudioModeAsync({ playsInSilentModeIOS: true, allowsRecordingIOS: false, staysActiveInBackground: false, shouldDuckAndroid: true, playThroughEarpieceAndroid: false }).catch(() => {});
  } catch {}
}

let el: HTMLAudioElement | null = null;
type Speaker = { say: (t: string) => void; stop: () => void };
let nativeSpeaker: Speaker | null = null;
/** Set by SpeechBridge (iPhone app): the phone's own Arabic voice through a hidden web view. */
export function setNativeSpeaker(s: Speaker | null) { nativeSpeaker = s; }
let nativeSound: any = null;
let token = 0;

let tracker: { cancel: () => void } | null = null;

export function stop() {
  token++;
  try { tracker?.cancel(); } catch {}
  tracker = null;
  try { el?.pause(); } catch {}
  try { nativeSound?.unloadAsync?.(); } catch {}
  nativeSound = null;
  try { if (Platform.OS === 'web' && typeof window !== 'undefined') window.speechSynthesis?.cancel(); } catch {}
  try { nativeSpeaker?.stop(); } catch {}
}

/** Plays a URL `times` times. Resolves when finished (false if stopped or failed). */
export async function play(url: string, times = 1, rate = 1): Promise<boolean> {
  stop();
  const my = token;
  for (let i = 0; i < times; i++) {
    if (my !== token) return false;
    const ok = await once(url, rate, my);
    if (!ok) return false;
  }
  return my === token;
}

function once(url: string, rate: number, my: number): Promise<boolean> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      if (!el) el = new Audio();
      const a = el;
      const done = (ok: boolean) => { a.onended = null; a.onerror = null; resolve(ok && my === token); };
      a.onended = () => done(true);
      a.onerror = () => done(false);
      a.src = url;
      a.playbackRate = rate;
      a.play().catch(() => done(false));
    });
  }
  return (async () => {
    try {
      const { Audio } = require('expo-av');
      const { sound } = await Audio.Sound.createAsync({ uri: url }, { shouldPlay: true, rate });
      nativeSound = sound;
      return await new Promise<boolean>((resolve) => {
        sound.setOnPlaybackStatusUpdate((s: any) => {
          if (my !== token) { resolve(false); return; }
          if (s.didJustFinish) { sound.unloadAsync(); resolve(true); }
        });
      });
    } catch { return false; }
  })();
}

/** Device voice in Arabic. Used for single letters until recorded letter audio is added. */
export function sayArabic(text: string) {
  stop();
  if (Platform.OS !== 'web') {
    if (!nativeSpeaker) return false;
    nativeSpeaker.say(text);
    return true;
  }
  if (typeof window === 'undefined' || !window.speechSynthesis) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ar-SA';
  u.rate = 0.7;
  // Voices can still be loading on the first tap (iPhone Safari); the lang alone picks Arabic.
  const v = window.speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith('ar'));
  if (v) u.voice = v;
  window.speechSynthesis.speak(u);
  return true;
}

/**
 * Which letters have a recording, from /quran/letters/index.json (e.g. [1, 2, 5]). Loaded once,
 * in the background, so a tap can decide right away. Safari only lets a page speak during the
 * tap itself, so we can't try the file first and fall back to the voice afterwards.
 */
const LETTERS_BASE = Platform.OS === 'web' ? '/quran/letters/' : 'https://www.siqa.us/quran/letters/';
let recorded = new Set<number>();
(async () => {
  try {
    const r = await fetch(LETTERS_BASE + 'index.json', { cache: 'no-cache' });
    const j = await r.json();
    if (Array.isArray(j)) recorded = new Set(j.filter((n) => Number.isInteger(n)));
  } catch { /* no recordings yet */ }
})();

/** Plays the recorded letter if there is one, otherwise the device's Arabic voice. */
export function playLetter(index: number, ch: string) {
  if (recorded.has(index + 1)) {
    play(LETTERS_BASE + String(index + 1).padStart(2, '0') + '.mp3').then((ok) => { if (!ok) sayArabic(ch); });
    return true;
  }
  return sayArabic(ch);
}

/**
 * Plays a long file from `fromMs`, reporting the position about 10 times a second so the
 * screen can follow along. Resolves true when it reaches the end, false if stopped.
 */
export function playTracked(url: string, fromMs: number, onTime: (ms: number) => void): Promise<boolean> {
  stop();
  const my = token;
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      if (!el) el = new Audio();
      const a = el;
      let raf = 0;
      const finish = (ok: boolean) => { cancelAnimationFrame(raf); a.onended = null; a.onerror = null; resolve(ok && my === token); };
      tracker = { cancel: () => finish(false) };
      const tick = () => { if (my !== token) return; onTime(a.currentTime * 1000); raf = requestAnimationFrame(tick); };
      a.onended = () => finish(true);
      a.onerror = () => finish(false);
      a.src = url;
      a.playbackRate = 1;
      const start = () => { try { a.currentTime = fromMs / 1000; } catch {} };
      if (fromMs > 0) a.addEventListener('loadedmetadata', start, { once: true });
      a.play().then(() => { raf = requestAnimationFrame(tick); }).catch(() => finish(false));
    });
  }
  return (async () => {
    try {
      const { Audio } = require('expo-av');
      const { sound } = await Audio.Sound.createAsync({ uri: url }, { shouldPlay: true, positionMillis: fromMs, progressUpdateIntervalMillis: 100 });
      nativeSound = sound;
      return await new Promise<boolean>((resolve) => {
        tracker = { cancel: () => { try { sound.unloadAsync(); } catch {} resolve(false); } };
        sound.setOnPlaybackStatusUpdate((st: any) => {
          if (my !== token) { resolve(false); return; }
          if (st.isLoaded) onTime(st.positionMillis);
          if (st.didJustFinish) { sound.unloadAsync(); resolve(true); }
        });
      });
    } catch { return false; }
  })();
}
