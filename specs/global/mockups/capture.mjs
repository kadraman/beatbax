#!/usr/bin/env node
/**
 * capture.mjs — regenerates png/ via Playwright (chromium, file:// URLs) at
 * each page's declared widths and examples, in both themes. Naming:
 * NN-slug-<width>[-<example>][-light].png (dark has no suffix).
 *
 *   node capture.mjs            # needs @playwright/test resolvable from repo root
 */
import { mkdirSync, readdirSync } from 'node:fs';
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

const HEIGHTS = { 1024: 700, 1280: 900, 1920: 1080 };
const THEMES = ['dark', 'light'];

mkdirSync(pngDir, { recursive: true });

const browser = await chromium.launch();
let count = 0;
try {
  for (const page of pages) {
    const examples = [{ widths: page.widths }, ...(page.variants ?? [])];
    for (const { widths, suffix, query } of examples) {
      for (const width of widths) {
        for (const theme of THEMES) {
          const ctx = await browser.newContext({
            viewport: { width: Number(width), height: HEIGHTS[width] },
            deviceScaleFactor: 1,
          });
          try {
            const tab = await ctx.newPage();
            const url = pathToFileURL(join(here, `${page.slug}.html`));
            url.search = new URLSearchParams({ w: width, theme, ...query }).toString();
            await tab.goto(url.href);
            await tab.waitForSelector('#root > *', { timeout: 10_000 });
            await tab.evaluate(() => document.fonts.ready);
            const name = `${page.slug}-${width}${suffix ? `-${suffix}` : ''}${theme === 'light' ? '-light' : ''}.png`;
            await tab.screenshot({ path: join(pngDir, name), fullPage: true });
            count += 1;
            console.log(`  png/${name}`);
          } finally {
            await ctx.close();
          }
        }
      }
    }
  }
} finally {
  await browser.close();
}
console.log(`captured ${count} pngs -> png/`);
