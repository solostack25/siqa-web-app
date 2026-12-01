// One audio player for Learn Quran: plays a recitation or a word, optionally on repeat.
// Starting something new always stops what was playing.

import { Platform } from 'react-native';

let el: HTMLAudioElement | null = null;
let nativeSound: any = null;
let token = 0;

export function stop() {
  token++;
  try { el?.pause(); } catch {}
  try { nativeSound?.unloadAsync?.(); } catch {}
  nativeSound = null;
  try { if (typeof window !== 'undefined') window.speechSynthesis?.cancel(); } catch {}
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
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.speechSynthesis) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ar-SA';
  u.rate = 0.7;
  const v = window.speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith('ar'));
  if (v) u.voice = v; else return false;
  window.speechSynthesis.speak(u);
  return true;
}

/**
 * Plays a recorded letter if one has been added at /quran/letters/<index>.mp3,
 * otherwise falls back to the device's Arabic voice.
 */
export async function playLetter(index: number, ch: string) {
  const ok = await play(`/quran/letters/${String(index + 1).padStart(2, '0')}.mp3`);
  if (!ok) return sayArabic(ch);
  return true;
}
