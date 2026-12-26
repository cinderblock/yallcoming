import { expect, test } from 'vitest';
import { themeIds, themes, themeStyle } from '~/themes';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map(at => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

test.each(themeIds)('%s: text is readable (WCAG AA)', id => {
  const t = themes[id];
  expect(contrast(t.paper, t.ink)).toBeGreaterThan(7);
  expect(contrast(t.card, t.onCard)).toBeGreaterThan(7);
  expect(contrast(t.pop, t.onPop)).toBeGreaterThan(4.5);
  const style = themeStyle(id);
  expect(contrast(style['--card-pop']!, style['--on-card-pop']!)).toBeGreaterThan(4.5);
  // Buttons stand out from the ticket they are on.
  expect(contrast(style['--card-pop']!, t.card)).toBeGreaterThan(3);
});
