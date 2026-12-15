#!/usr/bin/env node
/**
 * generate.mjs — regenerates the mockup artifacts from src/ (feature 122,
 * FR-015). Deterministic: stable ordering, no timestamps.
 *
 *   node generate.mjs            # write into this directory
 *   node generate.mjs --out DIR  # write into DIR (used by check.mjs)
 *
 * Outputs: NN-*.html, index.html, vocab.css, vocab.js
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { helpersSource, indexHtml, mockupsDir, pageHtml, vocabCss } from './src/template.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const outArg = process.argv.indexOf('--out');
const outDir = outArg !== -1 ? process.argv[outArg + 1] : mockupsDir;

const pagesDir = join(here, 'src', 'pages');
const slugs = readdirSync(pagesDir)
  .filter((f) => f.endsWith('.mjs'))
  .sort();
const definitions = await Promise.all(
  slugs.map(async (f) => (await import(pathToFileURL(join(pagesDir, f)).href)).default),
);

function revision(content) {
  return createHash('sha256').update(content.replace(/\r\n/g, '\n')).digest('hex').slice(0, 12);
}

const css = vocabCss();
const script = helpersSource();
const assets = { cssUrl: `vocab.css?v=${revision(css)}`, scriptUrl: `vocab.js?v=${revision(script)}` };
const pages = definitions.map((page) => {
  const html = pageHtml(page, assets);
  return { ...page, html, revision: revision(html) };
});

mkdirSync(outDir, { recursive: true });

for (const page of pages) {
  writeFileSync(join(outDir, `${page.slug}.html`), page.html);
}
writeFileSync(join(outDir, 'index.html'), indexHtml(pages, assets.cssUrl));
writeFileSync(join(outDir, 'vocab.css'), css);
writeFileSync(join(outDir, 'vocab.js'), script);

console.log(`generated ${pages.length} pages + index.html + vocab.css + vocab.js -> ${outDir}`);
for (const p of pages) console.log(`  ${p.slug}.html (widths: ${p.widths.join(', ')})`);
