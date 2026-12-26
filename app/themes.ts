/**
 * A party's look: a few flat inks and one motif, like a screen-printed poster.
 * `tests/themes.test.ts` checks that every pair used for text is readable.
 */
export interface Theme {
  name: string;
  /** The page itself, and text on it. */
  paper: string;
  ink: string;
  /** The misprinted second layer behind the title. Also used in the motif. */
  shadow: string;
  /** Buttons and highlights, and text on them. */
  pop: string;
  onPop: string;
  /** The ticket and other cards, and text on them. */
  card: string;
  onCard: string;
  dark: boolean;
}

export const themeIds = ['porch', 'melon', 'lemonade', 'fireflies', 'bunting', 'disco'] as const;
export type ThemeId = (typeof themeIds)[number];

export const themes: Record<ThemeId, Theme> = {
  porch: {
    name: 'Porch lights',
    paper: '#1b2a6b',
    ink: '#fff3d6',
    shadow: '#e8502f',
    pop: '#ffc53a',
    onPop: '#1a1a3d',
    card: '#fff3d6',
    onCard: '#1b2358',
    dark: true,
  },
  melon: {
    name: 'Watermelon',
    paper: '#ff8086',
    ink: '#33080f',
    shadow: '#fff1e4',
    pop: '#0b5a3c',
    onPop: '#ffffff',
    card: '#fff1e4',
    onCard: '#33080f',
    dark: false,
  },
  lemonade: {
    name: 'Lemonade',
    paper: '#ffd62e',
    ink: '#2b1c02',
    shadow: '#ff9d5c',
    pop: '#c22a1c',
    onPop: '#ffffff',
    card: '#fffbe9',
    onCard: '#2b1c02',
    dark: false,
  },
  fireflies: {
    name: 'Fireflies',
    paper: '#0c322c',
    ink: '#eefbd8',
    shadow: '#2c7a5e',
    pop: '#d9f24b',
    onPop: '#10261f',
    card: '#eefbd8',
    onCard: '#0c322c',
    dark: true,
  },
  bunting: {
    name: 'Block party',
    paper: '#86d0f5',
    ink: '#0c2143',
    shadow: '#ffffff',
    pop: '#c81f57',
    onPop: '#ffffff',
    card: '#ffffff',
    onCard: '#0c2143',
    dark: false,
  },
  disco: {
    name: 'Kitchen disco',
    paper: '#32114a',
    ink: '#ffe8f6',
    shadow: '#7d3cf0',
    pop: '#ff86cf',
    onPop: '#2a0b3d',
    card: '#ffe8f6',
    onCard: '#32114a',
    dark: true,
  },
};

/** The theme as CSS variables, for the element that wraps a page or a swatch. */
export function themeStyle(id: ThemeId): Record<string, string> {
  const t = themes[id];
  return {
    '--paper': t.paper,
    '--ink': t.ink,
    '--shadow': t.shadow,
    '--pop': t.pop,
    '--on-pop': t.onPop,
    '--card': t.card,
    '--on-card': t.onCard,
    // The bright inks of the dark themes fade into their pale tickets.
    '--card-pop': t.dark ? t.onCard : t.pop,
    '--on-card-pop': t.dark ? t.card : t.onPop,
    colorScheme: t.dark ? 'dark' : 'light',
  };
}
