// Quran content for Learn Quran. Text, word-by-word data, tajweed markup and audio
// come from the Quran.com / Quran Foundation API through our `quran` edge function.

const FN = 'https://eixlmylbqqrfazjlgxcz.supabase.co/functions/v1/quran';
export const WORD_AUDIO = 'https://audio.qurancdn.com/';

/** Reciters learners can pick. Husary Muallim is the teaching recitation (slow, clear). */
export const RECITERS = [
  { id: 12, name: 'Al-Husary (teaching)', note: 'Slow and clear, made for learners' },
  { id: 6, name: 'Al-Husary', note: 'Measured murattal' },
  { id: 7, name: 'Mishary Alafasy', note: 'Popular, a little faster' },
] as const;
export const SAHEEH = 20; // Saheeh International translation

export type Word = { position: number; text: string; audio: string | null; meaning: string; translit: string; tajweed: string };
export type Ayah = { key: string; number: number; text: string; tajweed: string; words: Word[]; translation: string };
export type Chapter = { id: number; name: string; arabic: string; meaning: string; verses: number };

const mem = new Map<string, Promise<any>>();
function get(path: string, params: Record<string, string | number> = {}) {
  const q = new URLSearchParams({ path, ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) });
  const url = `${FN}?${q}`;
  if (!mem.has(url)) {
    const p = (async () => {
      const cacheKey = 'siqa_quran_' + q.toString();
      try {
        const r = await fetch(url);
        if (!r.ok) throw new Error(String(r.status));
        const j = await r.json();
        try { localStorage.setItem(cacheKey, JSON.stringify(j)); } catch {}
        return j;
      } catch (e) {
        // Offline: use what we saved last time.
        try { const c = localStorage.getItem(cacheKey); if (c) return JSON.parse(c); } catch {}
        mem.delete(url);
        throw e;
      }
    })();
    mem.set(url, p);
  }
  return mem.get(url)!;
}

export async function chapters(): Promise<Chapter[]> {
  const j = await get('chapters', { language: 'en' });
  return (j.chapters as any[]).map((c) => ({ id: c.id, name: c.name_simple, arabic: c.name_arabic, meaning: c.translated_name?.name ?? '', verses: c.verses_count }));
}

const stripTags = (s: string) => s.replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '');

/**
 * Splits a verse's tajweed markup into one chunk per word (the end-of-ayah number is dropped).
 * Some rules (idgham, iqlab, ikhfa) start on one word and finish on the next, so a tag can
 * contain a space. When that happens the tag is closed at the end of the word and reopened
 * at the start of the next, so every chunk is valid markup on its own.
 */
export function tajweedWords(markup: string): string[] {
  const clean = markup.replace(/<span class=end>[^<]*<\/span>/g, '').trim();
  const words: string[] = [];
  let cur = '';
  let open: string | null = null;
  const re = /<tajweed class=([a-z_\-]+)>|<\/tajweed>|<[^>]*>|\s+|[^<\s]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean))) {
    const t = m[0];
    if (m[1]) { open = m[1]; cur += t; }
    else if (t === '</tajweed>') { open = null; cur += t; }
    else if (t.startsWith('<')) { /* other markup: drop */ }
    else if (/^\s+$/.test(t)) {
      if (open) cur += '</tajweed>';
      if (cur) words.push(cur);
      cur = open ? `<tajweed class=${open}>` : '';
    } else cur += t;
  }
  if (cur && cur !== (open ? `<tajweed class=${open}>` : '')) words.push(open ? cur + '</tajweed>' : cur);
  // A word that is only an empty tag pair can appear when a tag ends right after a space.
  return words.map((w) => w.replace(/<tajweed class=[a-z_\-]+><\/tajweed>/g, ''));
}

export async function surah(ch: number): Promise<Ayah[]> {
  const out: Ayah[] = [];
  let page = 1;
  for (;;) {
    const j = await get(`verses/by_chapter/${ch}`, {
      words: 'true', word_fields: 'text_uthmani', fields: 'text_uthmani,text_uthmani_tajweed',
      translations: SAHEEH, per_page: 50, page,
    });
    for (const v of j.verses as any[]) {
      const raw = (v.words as any[]).filter((w) => w.char_type_name === 'word');
      let tj = tajweedWords(v.text_uthmani_tajweed ?? '');
      // Never color the wrong word: if the markup doesn't line up one-to-one, show it uncolored.
      if (tj.length !== raw.length) tj = [];
      const words = raw.map((w, i) => ({
        position: w.position, text: w.text_uthmani ?? w.text, audio: w.audio_url ? WORD_AUDIO + w.audio_url : null,
        meaning: w.translation?.text ?? '', translit: w.transliteration?.text ?? '', tajweed: tj[i] ?? (w.text_uthmani ?? w.text),
      }));
      out.push({
        key: v.verse_key, number: v.verse_number, text: v.text_uthmani, tajweed: v.text_uthmani_tajweed ?? v.text_uthmani,
        words, translation: stripTags(v.translations?.[0]?.text ?? ''),
      });
    }
    const next = j.pagination?.next_page;
    if (!next) break;
    page = next;
  }
  return out;
}

/** verse_key → full audio URL for one reciter and surah. */
export async function ayahAudio(reciter: number, ch: number): Promise<Record<string, string>> {
  const j = await get(`recitations/${reciter}/by_chapter/${ch}`, { per_page: 300 });
  const map: Record<string, string> = {};
  for (const a of j.audio_files as any[]) {
    const u: string = a.url;
    map[a.verse_key] = u.startsWith('//') ? 'https:' + u : u.startsWith('http') ? u : 'https://verses.quran.com/' + u;
  }
  return map;
}

export type Timing = { key: string; from: number; to: number; words: { pos: number; start: number; end: number }[] };
/** One audio file for the whole surah, with when each ayah and word is recited (ms). */
export async function chapterAudio(reciter: number, ch: number): Promise<{ url: string; timings: Timing[] }> {
  const j = await get(`chapter_recitations/${reciter}/${ch}`, { segments: 'true' });
  const f = j.audio_file;
  if (!f?.audio_url || !Array.isArray(f.timestamps)) throw new Error('no timings');
  return {
    url: f.audio_url,
    timings: (f.timestamps as any[]).map((t) => ({
      key: t.verse_key, from: Number(t.timestamp_from), to: Number(t.timestamp_to),
      // Some entries are incomplete ([1]); keep only [position, start, end].
      words: ((t.segments ?? []) as any[]).filter((x) => Array.isArray(x) && x.length >= 3).map((x) => ({ pos: Number(x[0]), start: Number(x[1]), end: Number(x[2]) })),
    })),
  };
}
