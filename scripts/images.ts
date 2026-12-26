/** Draws the app icons and the pictures shown under a texted link: `bun scripts/images.ts`. */
import { chromium } from '@playwright/test';
import { mkdir, readFile } from 'node:fs/promises';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import sharp from 'sharp';
import { createServer } from 'vite';
import { themeIds, themes } from '../app/themes';

const { paper, ink, shadow, pop } = themes.porch;
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="${paper}"/>
  <path d="M-10 60 Q256 170 522 60" fill="none" stroke="${ink}" stroke-width="16"/>
  <circle cx="256" cy="292" r="168" fill="${pop}" opacity="0.18"/>
  <rect x="214" y="102" width="84" height="84" rx="12" fill="${shadow}"/>
  <path d="M214 186 C122 270 156 414 256 414 S390 270 298 186 Z" fill="${pop}"/>
</svg>`;
for (const size of [192, 512]) {
  await sharp(Buffer.from(icon)).resize(size, size).png().toFile(`public/icon-${size}.png`);
}

// Vite loads the motifs because they use CSS modules.
const vite = await createServer({
  configFile: false,
  cacheDir: 'node_modules/.vite-images',
  appType: 'custom',
  server: { middlewareMode: true, ws: false },
});
const { Motif } = (await vite.ssrLoadModule('/app/poster/motif.tsx')) as typeof import('../app/poster/motif');
const font = await readFile('node_modules/@fontsource/bowlby-one/files/bowlby-one-latin-400-normal.woff2', 'base64');

await mkdir('public/cards', { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const id of themeIds) {
  const { paper, ink, shadow, pop, card } = themes[id];
  await page.setContent(`<style>
    @font-face { font-family: Bowlby; src: url(data:font/woff2;base64,${font}) }
    body { --paper: ${paper}; --ink: ${ink}; --shadow: ${shadow}; --pop: ${pop}; --card: ${card};
      margin: 0; height: 630px; overflow: hidden; background: var(--paper); color: var(--ink) }
    svg { display: block; width: 1200px; height: 510px }
    p { position: absolute; inset: auto 0 44px; margin: 0; text-align: center; font: 128px/1 Bowlby;
      text-shadow: 7px 7px 0 var(--shadow) }
  </style>${renderToStaticMarkup(createElement(Motif, { theme: id }))}<p>Y’all coming?</p>`);
  await page.evaluate(() => document.fonts.ready);
  await sharp(await page.screenshot())
    .png({ palette: true })
    .toFile(`public/cards/${id}.png`);
}
await browser.close();
await vite.close();
