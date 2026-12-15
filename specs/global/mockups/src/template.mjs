/**
 * Shared template for the generated mockup artifacts (feature 122, FR-015).
 * generate.mjs combines these with src/pages/*.mjs into NN-*.html, index.html,
 * vocab.css and vocab.js. Output is deterministic: stable ordering, no
 * timestamps — check.mjs byte-diffs regeneration.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
export const mockupsDir = join(here, '..');
export const repoRoot = join(mockupsDir, '..', '..', '..');

/** Browser-side helper source (today's vocab.js), served as generated vocab.js. */
export function helpersSource() {
  return readFileSync(join(here, 'helpers.js'), 'utf8');
}

/** Canonical tokens.css, inlined into vocab.css so output is self-contained. */
export function tokensCss() {
  return readFileSync(join(repoRoot, 'packages/ui-tokens/src/tokens.css'), 'utf8');
}

/** Channel palette from the single source of truth (FR-014). */
export function channelColors() {
  const src = readFileSync(join(repoRoot, 'packages/ui-tokens/src/channel-meta.ts'), 'utf8');
  const block = src.match(/export const CHANNEL_COLORS = \{([\s\S]*?)\} as const;/);
  if (!block) throw new Error('CHANNEL_COLORS not found in packages/ui-tokens/src/channel-meta.ts');
  const out = {};
  for (const m of block[1].matchAll(/(ch\d+):\s*'(#[0-9a-fA-F]{6})'/g)) out[m[1]] = m[2];
  if (Object.keys(out).length < 8) throw new Error('CHANNEL_COLORS parse incomplete');
  return out;
}

export function vocabCss() {
  const adapter = readFileSync(join(here, 'mockup-theme.css'), 'utf8');
  const layout = readFileSync(join(here, 'vocab-layout.css'), 'utf8');
  const channels = channelColors();
  const channelLines = Object.entries(channels)
    .map(([k, v]) => `  --${k}: ${v};`)
    .join('\n');
  return adapter
    .replace('/* __TOKENS_CSS__ — inlined packages/ui-tokens/src/tokens.css */', tokensCss())
    .replace('  /* __CHANNEL_COLORS__ */', channelLines)
    + '\n' + layout;
}

export function pageHtml(page, { cssUrl, scriptUrl }) {
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<title>${page.title}</title>
<link rel="stylesheet" href="${cssUrl}">
<style>
${page.style}</style>
</head>
<body>
<div id="root"></div>
<script src="${scriptUrl}"></script>
<script>
// theme override for captures: ?theme=light (default dark)
const __q = new URLSearchParams(location.search);
if (__q.get('theme')) document.documentElement.dataset.theme = __q.get('theme');
</script>
<script>
${page.script}</script>
<script>
BB.syncRanges();
BB.bindChannels();
</script>
</body>
</html>
`;
}

export function indexHtml(pages, cssUrl) {
  const items = pages.map((p) => {
    const pageUrl = `${p.slug}.html?v=${p.revision}`;
    const captures = p.widths.map((w) => `<a href="png/${p.slug}-${w}.png">${w} px</a>`).join(' · ');
    const examples = (p.variants ?? []).map(({ suffix, query, widths }) =>
      `<a href="${pageUrl}&amp;${new URLSearchParams({ w: widths[0], ...query }).toString().replaceAll('&', '&amp;')}">${suffix.replaceAll('-', ' ')}</a>`,
    );
    return `  <li><a href="${pageUrl}">${p.title}</a> — captures: ${captures}${examples.length ? ` — examples: ${examples.join(' · ')}` : ''}</li>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en" data-theme="dark">
<head>
<meta charset="utf-8">
<title>BeatBax Desktop mockups</title>
<link rel="stylesheet" href="${cssUrl}">
<style> body { padding: 24px; font-size: 14px; } a { color: var(--accent); } li { margin: 6px 0; } </style>
</head>
<body>
<h1>BeatBax Desktop mockups</h1>
<p>Illustrative only. Generated artifacts — edit <code>src/</code>, run <code>node generate.mjs</code>.
Shared vocabulary in generated <code>vocab.css</code>/<code>vocab.js</code> stands in for
<code>specs/global/ui-vocabulary.md</code>; colours come from <code>@beatbax/ui-tokens</code>
(tokens.css + channel-meta.ts). Append <code>?theme=light</code> to any page for the light theme.</p>
<ol>
${items}
</ol>
<p>FM-1 (hardware device) screens are specified in the FM-1 repository, not here.</p>
</body>
</html>
`;
}
