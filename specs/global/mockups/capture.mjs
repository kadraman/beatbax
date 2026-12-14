#!/usr/bin/env node
/**
 * capture.mjs — regenerates png/ via Playwright (chromium, file:// URLs) at
 * 1024 and 1920 px widths in both themes. Naming: NN-slug-<width>[-light].png
 * (dark has no suffix). Stale NN-*.png captures are removed first so the set is
 * exactly what the sources produce.
 *
 *   node capture.mjs            # needs @playwright/test resolvable from repo root
 */
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { chromium } from '@playwright/test';

const here = dirname(fileURLToPath(import.meta.url));
const pngDir = join(here, 'png');
const pagesDir = join(here, 'src', 'pages');
const slugs = readdirSync(pagesDir).filter((f) => f.endsWith('.mjs')).sort();
const pages = await Promise.all(
  slugs.map(async (f) => (await import(pathToFileURL(join(pagesDir, f)).href)).default),
);

const HEIGHTS = { 1024: 768, 1920: 1080 };
const THEMES = ['dark', 'light'];

mkdirSync(pngDir, { recursive: true });
for (const f of readdirSync(pngDir)) {
  if (/^\d\d-.*\.png$/.test(f)) rmSync(join(pngDir, f));
}

const browser = await chromium.launch();
let count = 0;
try {
  for (const page of pages) {
    for (const width of page.widths) {
      for (const theme of THEMES) {
        const pw = Number(width);
        const ctx = await browser.newContext({
          viewport: { width: pw, height: HEIGHTS[width] ?? 1080 },
          deviceScaleFactor: 1,
        });
        const tab = await ctx.newPage();
        const url = pathToFileURL(join(here, `${page.slug}.html`)).href
          + `?w=${width}&theme=${theme}`;
        await tab.goto(url);
        await tab.waitForSelector('#root > *', { timeout: 10_000 });
        await tab.waitForTimeout(150); // settle fonts/animations
        const name = theme === 'light'
          ? `${page.slug}-${width}-light.png`
          : `${page.slug}-${width}.png`;
        await tab.screenshot({ path: join(pngDir, name), fullPage: true });
        await ctx.close();
        count += 1;
        console.log(`  png/${name}`);
      }
    }
  }
} finally {
  await browser.close();
}
console.log(`captured ${count} pngs -> png/`);
