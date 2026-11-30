// Siqa color themes (Settings › Appearance › Theme).
//
// The rule that never changes: gold means giving (Donate, Follow, checked
// prayers). A theme only changes the brand color (active tab, links, the
// wordmark), the ground behind the ص mark, dark "hero" areas, and in Night
// the tint of the dark background. Classic is the original Siqa look and
// changes nothing.

export type ThemeId = 'classic' | 'ruby' | 'emerald' | 'lapis' | 'turquoise' | 'plum' | 'saffron';

/** Brand tokens a theme adds on top of the base palette, per mode. */
export type BrandTokens = {
  /** Active tab, links, selected states, the wordmark. Text-safe on bg (4.5:1). */
  brand: string;
  /** Soft brand background: selected chips, active nav rows. */
  brandTint: string;
  /** Text and icons on a brand fill. */
  onBrand: string;
  /** Dark brand areas: prayer banner, splash, hero stages. White text on it. */
  hero: string;
  /** Ground of the ص mark and the Gems tab tile. */
  mark: string;
  /** The ص letter and the gem on `mark`. */
  markText: string;
};

/** Ground colors (backgrounds, text, lines) a theme replaces. Only what differs. */
export type Ground = Partial<{
  bg: string;
  bgSunk: string;
  surface: string;
  surfaceSoft: string;
  surfaceStrong: string;
  line: string;
  ink: string;
  ink2: string;
  ink3: string;
  /** Seed progress, when the theme's brand would clash with Seed green. */
  seed: string;
  seedTint: string;
  /** Giving color, only Saffron swaps it. */
  gold: string;
  onGold: string;
  goldInk: string;
  goldTint: string;
}>;

export type SiqaTheme = {
  id: ThemeId;
  name: string;
  light: BrandTokens;
  night: BrandTokens;
  lightGround: Ground;
  nightGround: Ground;
};

export const THEMES: Record<ThemeId, SiqaTheme> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    light: { brand: '#7e6330', brandTint: '#f7f1e4', onBrand: '#ffffff', hero: '#0a0f1c', mark: '#0a0f1c', markText: '#d4ac73' },
    night: { brand: '#e6c290', brandTint: '#2b2618', onBrand: '#0a0f1c', hero: '#141c30', mark: '#d4ac73', markText: '#0a0f1c' },
    lightGround: {},
    nightGround: {},
  },
  ruby: {
    id: 'ruby',
    name: 'Ruby',
    light: { brand: '#9b1b30', brandTint: '#fbeef0', onBrand: '#ffffff', hero: '#1a0a10', mark: '#7a1426', markText: '#d4ac73' },
    night: { brand: '#e8607a', brandTint: '#3a1622', onBrand: '#160a0e', hero: '#21121a', mark: '#7a1426', markText: '#d4ac73' },
    lightGround: {},
    nightGround: {
      bg: '#120a0d', bgSunk: '#180d12', surface: '#21121a', surfaceSoft: '#2a1720', surfaceStrong: '#3a2430',
      line: '#2e1a23', ink: '#f6ecef', ink2: '#cbb0b9', ink3: '#a8909a',
    },
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    light: { brand: '#0f6b50', brandTint: '#e6f2ed', onBrand: '#ffffff', hero: '#0b2e24', mark: '#0f5c45', markText: '#d4ac73' },
    night: { brand: '#4fc79a', brandTint: '#123a2d', onBrand: '#081a14', hero: '#0f2a20', mark: '#0f5c45', markText: '#d4ac73' },
    // Seed green would blend into an emerald brand, so Seed progress uses gold here.
    lightGround: { seed: '#7e6330', seedTint: '#f7f1e4' },
    nightGround: {
      bg: '#081a14', bgSunk: '#0b2019', surface: '#0f2a20', surfaceSoft: '#143429', surfaceStrong: '#1d4637',
      line: '#173a2e', ink: '#ecf5f1', ink2: '#a6c4b8', ink3: '#86a89b', seed: '#d4ac73', seedTint: '#2b2618',
    },
  },
  lapis: {
    id: 'lapis',
    name: 'Lapis',
    light: { brand: '#1e40af', brandTint: '#e9eefb', onBrand: '#ffffff', hero: '#0f1b45', mark: '#1e3a8a', markText: '#d4ac73' },
    night: { brand: '#8fa8f7', brandTint: '#1a2550', onBrand: '#0a1024', hero: '#141d3d', mark: '#1e3a8a', markText: '#d4ac73' },
    lightGround: {},
    nightGround: {
      bg: '#0a1024', bgSunk: '#0d142d', surface: '#141d3d', surfaceSoft: '#1a2449', surfaceStrong: '#25315c',
      line: '#1f2a52', ink: '#eef1fb', ink2: '#a9b4d6', ink3: '#8792b8',
    },
  },
  turquoise: {
    id: 'turquoise',
    name: 'Turquoise',
    light: { brand: '#0b6f7a', brandTint: '#e3f3f2', onBrand: '#ffffff', hero: '#083d44', mark: '#0e7c86', markText: '#f5ecdc' },
    night: { brand: '#4fd1d9', brandTint: '#0f3a40', onBrand: '#061e22', hero: '#0c3036', mark: '#0e7c86', markText: '#f5ecdc' },
    // The one theme with a warm cream page instead of white.
    lightGround: {
      bg: '#fbf6ec', bgSunk: '#f3ead9', surface: '#ffffff', surfaceSoft: '#f1e8d8', surfaceStrong: '#e4d9c4',
      line: '#ebe1cf', ink3: '#6b675f',
    },
    nightGround: {
      bg: '#061e22', bgSunk: '#08252a', surface: '#0c3036', surfaceSoft: '#113a41', surfaceStrong: '#1a4a52',
      line: '#15414a', ink: '#ecf6f6', ink2: '#a3c6c8', ink3: '#82a9ab',
    },
  },
  plum: {
    id: 'plum',
    name: 'Plum',
    light: { brand: '#6b2a85', brandTint: '#f4ecf7', onBrand: '#ffffff', hero: '#2a1033', mark: '#4a1d5c', markText: '#d4ac73' },
    night: { brand: '#c98be0', brandTint: '#33173f', onBrand: '#140a19', hero: '#24132c', mark: '#4a1d5c', markText: '#d4ac73' },
    lightGround: {},
    nightGround: {
      bg: '#140a19', bgSunk: '#190d1f', surface: '#24132c', surfaceSoft: '#2d1836', surfaceStrong: '#3d2449',
      line: '#331d3d', ink: '#f5eef8', ink2: '#c4adcf', ink3: '#a48eb0',
    },
  },
  saffron: {
    id: 'saffron',
    name: 'Saffron',
    light: { brand: '#8a5200', brandTint: '#fdf1dc', onBrand: '#ffffff', hero: '#0a0f1c', mark: '#0a0f1c', markText: '#f4a623' },
    night: { brand: '#f4a623', brandTint: '#2e2410', onBrand: '#0a0f1c', hero: '#141c30', mark: '#0a0f1c', markText: '#f4a623' },
    // Saffron is the only theme that swaps the giving color itself.
    lightGround: { gold: '#f4a623', onGold: '#111111', goldInk: '#8a5200', goldTint: '#fdf1dc' },
    nightGround: { gold: '#f4a623', onGold: '#0a0f1c', goldInk: '#f8bf5c', goldTint: '#2e2410' },
  },
};

export const THEME_ORDER: ThemeId[] = ['classic', 'ruby', 'emerald', 'lapis', 'turquoise', 'plum', 'saffron'];
export const DEFAULT_THEME: ThemeId = 'classic';

export function isThemeId(v: unknown): v is ThemeId {
  return typeof v === 'string' && v in THEMES;
}
