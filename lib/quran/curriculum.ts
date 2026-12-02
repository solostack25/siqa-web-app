// Learn Quran: the three paths and their levels.
// Everyone starts at the beginning and can test out of any level they already know.

export type PathId = 'read' | 'tajweed' | 'hifz';

export const PATHS: { id: PathId; title: string; arabic: string; blurb: string }[] = [
  { id: 'read', title: 'Learn to Read', arabic: 'القراءة', blurb: 'Letters, vowels, words, then whole ayat.' },
  { id: 'tajweed', title: 'Read Better', arabic: 'التجويد', blurb: 'Tajweed one rule at a time, with the colors.' },
  { id: 'hifz', title: 'Memorize', arabic: 'الحفظ', blurb: 'Listen, repeat, recite from memory, review.' },
];

// ── Learn to Read ──────────────────────────────────────────────────────
export type Letter = { ch: string; name: string; sound: string; hint: string };
export const LETTERS: Letter[] = [
  { ch: 'ا', name: 'Alif', sound: 'a', hint: 'Carries a long "aa" or a hamza' },
  { ch: 'ب', name: 'Baa', sound: 'b', hint: '"b" as in boy' },
  { ch: 'ت', name: 'Taa', sound: 't', hint: 'Light "t"' },
  { ch: 'ث', name: 'Thaa', sound: 'th', hint: '"th" as in think' },
  { ch: 'ج', name: 'Jeem', sound: 'j', hint: '"j" as in jam' },
  { ch: 'ح', name: 'Haa', sound: 'ḥ', hint: 'Breathy "h" from the middle of the throat' },
  { ch: 'خ', name: 'Khaa', sound: 'kh', hint: 'Rough "kh", like clearing the throat' },
  { ch: 'د', name: 'Daal', sound: 'd', hint: '"d" as in door' },
  { ch: 'ذ', name: 'Dhaal', sound: 'dh', hint: '"th" as in this' },
  { ch: 'ر', name: 'Raa', sound: 'r', hint: 'Rolled "r"' },
  { ch: 'ز', name: 'Zaa', sound: 'z', hint: '"z" as in zoo (also called Zaay)' },
  { ch: 'س', name: 'Seen', sound: 's', hint: '"s" as in sun' },
  { ch: 'ش', name: 'Sheen', sound: 'sh', hint: '"sh" as in ship' },
  { ch: 'ص', name: 'Saad', sound: 'ṣ', hint: 'Heavy "s"' },
  { ch: 'ض', name: 'Daad', sound: 'ḍ', hint: 'Heavy "d" from the side of the tongue' },
  { ch: 'ط', name: 'Taa (heavy)', sound: 'ṭ', hint: 'Heavy "t"' },
  { ch: 'ظ', name: 'Dhaa (heavy)', sound: 'ẓ', hint: 'Heavy "th" as in this' },
  { ch: 'ع', name: 'Ayn', sound: 'ʿ', hint: 'Squeezed sound from the middle of the throat' },
  { ch: 'غ', name: 'Ghayn', sound: 'gh', hint: 'Gargled "gh", like a French r' },
  { ch: 'ف', name: 'Faa', sound: 'f', hint: '"f" as in fish' },
  { ch: 'ق', name: 'Qaaf', sound: 'q', hint: 'Deep "k" from the back of the tongue' },
  { ch: 'ك', name: 'Kaaf', sound: 'k', hint: '"k" as in kite' },
  { ch: 'ل', name: 'Laam', sound: 'l', hint: '"l" as in light' },
  { ch: 'م', name: 'Meem', sound: 'm', hint: '"m" as in moon' },
  { ch: 'ن', name: 'Noon', sound: 'n', hint: '"n" as in noon' },
  { ch: 'ه', name: 'Haa (light)', sound: 'h', hint: '"h" as in hat' },
  { ch: 'و', name: 'Waaw', sound: 'w', hint: '"w" as in water, or a long "oo"' },
  { ch: 'ي', name: 'Yaa', sound: 'y', hint: '"y" as in yes, or a long "ee"' },
];

/** Consonants used for vowel drills (easy, distinct shapes). */
const DRILL = ['ب', 'ت', 'د', 'ر', 'س', 'ك', 'ل', 'م', 'ن', 'ف', 'ق', 'ج'];
const snd = (ch: string) => LETTERS.find((l) => l.ch === ch)!.sound.replace(/[ḥṣḍṭẓʿ]/g, (m) => ({ ḥ: 'h', ṣ: 's', ḍ: 'd', ṭ: 't', ẓ: 'z', ʿ: "'" } as any)[m]);

export type Syllable = { ar: string; en: string };
export const FATHA = 'َ', KASRA = 'ِ', DAMMA = 'ُ', SUKUN = 'ْ', SHADDA = 'ّ';
export const FATHATAN = 'ً', KASRATAN = 'ٍ', DAMMATAN = 'ٌ';

export function syllables(kind: 'harakat' | 'sukun' | 'tanween' | 'madd'): Syllable[] {
  const out: Syllable[] = [];
  for (const c of DRILL) {
    const s = snd(c);
    if (kind === 'harakat') out.push({ ar: c + FATHA, en: s + 'a' }, { ar: c + KASRA, en: s + 'i' }, { ar: c + DAMMA, en: s + 'u' });
    if (kind === 'sukun') out.push({ ar: 'أَ' + c + SUKUN, en: 'a' + s }, { ar: 'إِ' + c + SUKUN, en: 'i' + s }, { ar: 'أَ' + c + SHADDA + FATHA, en: 'a' + s + s + 'a' });
    if (kind === 'tanween') out.push({ ar: c + FATHATAN + (c === 'ة' ? '' : 'ا'), en: s + 'an' }, { ar: c + KASRATAN, en: s + 'in' }, { ar: c + DAMMATAN, en: s + 'un' });
    if (kind === 'madd') out.push({ ar: c + FATHA + 'ا', en: s + 'aa' }, { ar: c + KASRA + 'ي', en: s + 'ee' }, { ar: c + DAMMA + 'و', en: s + 'oo' });
  }
  return out;
}

// ── Read Better (tajweed) ──────────────────────────────────────────────
// Class names are the ones in Quran.com's tajweed markup.
export type Rule = { id: string; name: string; classes: string[]; color: string; what: string; how: string };
export const RULES: Rule[] = [
  { id: 'silent', name: 'Silent letters', classes: ['ham_wasl', 'laam_shamsiyah', 'slnt'], color: '#8a8a8a',
    what: 'Grey letters are written but not pronounced. The most common is the "l" in "al-" before a sun letter: ٱلرَّحْمَٰن is read ar-Rahman, not al-Rahman.',
    how: 'Skip the grey letter and join straight into the next one (which usually has a shaddah).' },
  { id: 'qalqalah', name: 'Qalqalah (echo)', classes: ['qalaqah'], color: '#d12a2a',
    what: 'The five letters ق ط ب ج د bounce with a small echo when they have a sukun or you stop on them.',
    how: 'Close on the letter, then release it with a light bounce, without adding a vowel.' },
  { id: 'ghunnah', name: 'Ghunnah (nasal)', classes: ['ghunnah'], color: '#e8731a',
    what: 'Noon or meem with a shaddah (نّ مّ) is held in the nose.',
    how: 'Hum it through your nose for about 2 counts before moving on.' },
  { id: 'ikhfa', name: 'Ikhfa (hiding)', classes: ['ikhafa', 'ikhafa_shafawi'], color: '#9a2bb0',
    what: 'Noon sakinah or tanween before one of 15 letters is "hidden": half-way between showing the noon and merging it.',
    how: 'Don\'t touch the tongue fully for the noon. Keep a nasal sound for 2 counts, shaping your mouth for the next letter.' },
  { id: 'idgham', name: 'Idgham (merging)', classes: ['idgham_ghunnah', 'idgham_wo_ghunnah', 'idgham_shafawi', 'idgham_mutajanisayn', 'idgham_mutaqaribayn'], color: '#16946e',
    what: 'A noon sakinah or tanween merges into the next letter (ي ن م و with a nasal sound, ل ر without one).',
    how: 'Don\'t pronounce the noon. Go straight into the next letter as if it had a shaddah.' },
  { id: 'iqlab', name: 'Iqlab (changing)', classes: ['iqlab'], color: '#1aa7e0',
    what: 'A noon sakinah or tanween before ب turns into a meem sound. A small meem is written above it.',
    how: 'Say a light "m" with the lips almost closed, nasal for 2 counts, then the ب.' },
  { id: 'madd', name: 'Madd (stretching)', classes: ['madda_normal', 'madda_permissible', 'madda_obligatory', 'madda_necessary'], color: '#3d5bf0',
    what: 'Long vowels are stretched. Normal madd is 2 counts; before a hamza it is 4–5; before a shaddah or sukun it can be 6.',
    how: 'Count on your fingers at an even pace. Darker blue means a longer stretch.' },
];
export const CLASS_COLOR: Record<string, string> = Object.fromEntries(
  RULES.flatMap((r) => r.classes.map((c) => [c, c === 'madda_necessary' ? '#1b2a9c' : c === 'madda_obligatory' ? '#2440c4' : r.color])),
);
export const ruleOfClass = (cls: string) => RULES.find((r) => r.classes.includes(cls));

// ── Levels ─────────────────────────────────────────────────────────────
export type Level =
  | { id: string; path: 'read'; title: string; sub: string; kind: 'letters'; letters: string[] }
  | { id: string; path: 'read'; title: string; sub: string; kind: 'syllables'; set: 'harakat' | 'sukun' | 'tanween' | 'madd' }
  | { id: string; path: 'read'; title: string; sub: string; kind: 'words'; surahs: number[] }
  | { id: string; path: 'read'; title: string; sub: string; kind: 'ayat'; surahs: number[] }
  | { id: string; path: 'tajweed'; title: string; sub: string; kind: 'rule'; rule: string };

const L = (a: number, b: number) => LETTERS.slice(a, b).map((l) => l.ch);
export const LEVELS: Level[] = [
  { id: 'read-1', path: 'read', title: 'Letters 1', sub: 'ا ب ت ث ج ح خ', kind: 'letters', letters: L(0, 7) },
  { id: 'read-2', path: 'read', title: 'Letters 2', sub: 'د ذ ر ز س ش ص', kind: 'letters', letters: L(7, 14) },
  { id: 'read-3', path: 'read', title: 'Letters 3', sub: 'ض ط ظ ع غ ف ق', kind: 'letters', letters: L(14, 21) },
  { id: 'read-4', path: 'read', title: 'Letters 4', sub: 'ك ل م ن ه و ي', kind: 'letters', letters: L(21, 28) },
  { id: 'read-5', path: 'read', title: 'Short vowels', sub: 'Fatha, kasra, damma', kind: 'syllables', set: 'harakat' },
  { id: 'read-6', path: 'read', title: 'Sukun and shaddah', sub: 'Stopping and doubling', kind: 'syllables', set: 'sukun' },
  { id: 'read-7', path: 'read', title: 'Tanween', sub: 'The "n" endings', kind: 'syllables', set: 'tanween' },
  { id: 'read-8', path: 'read', title: 'Long vowels', sub: 'aa, ee, oo', kind: 'syllables', set: 'madd' },
  { id: 'read-9', path: 'read', title: 'Reading words', sub: 'Words from Al-Fatiha and short surahs', kind: 'words', surahs: [1, 112, 113, 114] },
  { id: 'read-10', path: 'read', title: 'Reading ayat', sub: 'Al-Fatiha, Al-Ikhlas, Al-Falaq, An-Nas', kind: 'ayat', surahs: [1, 112, 113, 114] },
  ...RULES.map((r, i) => ({ id: `tajweed-${i + 1}`, path: 'tajweed' as const, title: r.name, sub: r.what.split('.')[0], kind: 'rule' as const, rule: r.id })),
];
export const levelsOf = (p: PathId) => LEVELS.filter((l) => l.path === p);
export const levelById = (id: string) => LEVELS.find((l) => l.id === id);

/** Surahs used for tajweed examples (short, familiar). */
export const EXAMPLE_SURAHS = [1, 112, 113, 114, 111, 110, 109, 108, 107, 106, 105, 104, 103, 102, 101, 100, 99, 97];

/** Memorization order: Al-Fatiha, then Juz 'Amma from An-Nas backwards, then Al-Mulk and Ya-Sin. */
export const HIFZ_ORDER = [1, ...Array.from({ length: 114 - 78 + 1 }, (_, i) => 114 - i), 67, 36, 18];

export const PASS = 0.8;
