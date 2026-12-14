/**
 * Feature 122 (T004, SC-002): WCAG contrast of the mandatory token pairs
 * (CONTRAST_PAIRS from @beatbax/ui-tokens) computed from tokens.css for both
 * themes. Fails below 4.5:1 for text pairs and 3:1 for non-text pairs.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTRAST_PAIRS } from '@beatbax/ui-tokens';

// ts-jest compiles to CJS, so __dirname is available.
const tokensCss = readFileSync(
  join(__dirname, '../../../packages/ui-tokens/src/tokens.css'),
  'utf8',
);

function extractBlock(css: string, selectorRe: RegExp): string {
  const m = css.match(selectorRe);
  if (!m || m.index === undefined) return '';
  // The regex consumes the opening brace; start scanning AT it so the first
  // '{' raises depth to 1 and the block's own closing '}' returns to 0.
  const start = m.index + m[0].length - 1;
  let depth = 0;
  for (let i = start; i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}') {
      depth--;
      if (depth === 0) return css.slice(start + 1, i);
    }
  }
  return '';
}

function propsOf(block: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    map.set(m[1], m[2].trim());
  }
  return map;
}

const darkBlock = extractBlock(tokensCss, /:root,\s*\[data-theme="dark"\]\s*\{/);
const lightBlock = extractBlock(tokensCss, /\[data-theme="light"\]\s*\{/);
const darkProps = propsOf(darkBlock);
const lightProps = propsOf(lightBlock);

function parseColor(value: string): [number, number, number, number] {
  const v = value.trim();
  if (v.startsWith('#')) {
    const hex = v.slice(1);
    const full = hex.length === 3 || hex.length === 4
      ? hex.split('').map((c) => c + c).join('')
      : hex;
    const r = parseInt(full.slice(0, 2), 16);
    const g = parseInt(full.slice(2, 4), 16);
    const b = parseInt(full.slice(4, 6), 16);
    const a = full.length === 8 ? parseInt(full.slice(6, 8), 16) / 255 : 1;
    return [r, g, b, a];
  }
  const fn = v.match(/^(rgba?|hsla?)\(([^)]+)\)$/);
  if (fn) {
    const parts = fn[2].split(',').map((p) => parseFloat(p));
    if (fn[1].startsWith('rgb')) {
      return [parts[0], parts[1], parts[2], parts.length > 3 ? parts[3] : 1];
    }
    // hsl → rgb
    const [h, s, l] = [parts[0] / 360, parts[1] / 100, parts[2] / 100];
    const f = (n: number) => {
      const k = (n + h * 12) % 12;
      const a = s * Math.min(l, 1 - l);
      return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
    return [f(0) * 255, f(8) * 255, f(4) * 255, parts.length > 3 ? parts[3] : 1];
  }
  throw new Error(`unparseable colour: ${v}`);
}

function luminance([r, g, b]: [number, number, number, number]): number {
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b);
}

function over(fg: [number, number, number, number], bg: [number, number, number, number]): [number, number, number, number] {
  const [fr, fgG, fb, fa] = fg;
  const [br, bgG, bb, ba] = bg;
  const oa = fa + ba * (1 - fa);
  if (oa === 0) return [0, 0, 0, 0];
  return [
    (fr * fa + br * ba * (1 - fa)) / oa,
    (fgG * fa + bgG * ba * (1 - fa)) / oa,
    (fb * fa + bb * ba * (1 - fa)) / oa,
    oa,
  ];
}

function contrast(fg: string, bg: string, base: string): number {
  // composite semi-transparent backgrounds over the theme surface first
  const bgComp = over(parseColor(bg), parseColor(base));
  const fgComp = over(parseColor(fg), bgComp);
  const l1 = luminance(fgComp);
  const l2 = luminance(bgComp);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

describe('feature 122: token contrast (WCAG 2.2 AA)', () => {
  const themes: Array<[string, Map<string, string>]> = [
    ['dark', darkProps],
    ['light', lightProps],
  ];

  for (const [themeName, props] of themes) {
    describe(`${themeName} theme`, () => {
      for (const pair of CONTRAST_PAIRS) {
        it(`${pair.note}: ${pair.fg} on ${pair.bg} >= ${pair.minRatio}:1`, () => {
          const fg = props.get(`--${pair.fg}`);
          const bg = props.get(`--${pair.bg}`);
          const base = props.get('--bb-color-surface-app');
          expect(fg).toBeDefined();
          expect(bg).toBeDefined();
          expect(base).toBeDefined();
          const ratio = contrast(fg as string, bg as string, base as string);
          expect(ratio).toBeGreaterThanOrEqual(pair.minRatio);
        });
      }
    });
  }

  it('defines every semantic colour token in both themes', () => {
    const semantic = [...darkProps.keys()].filter((k) => k.startsWith('--bb-color-'));
    expect(semantic.length).toBeGreaterThan(30);
    for (const key of semantic) {
      expect(lightProps.has(key)).toBe(true);
    }
  });
});
