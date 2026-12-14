#!/usr/bin/env node
/**
 * audit-tokens.mjs — feature 122 (FR-001, SC-002).
 *
 * 1. Parses packages/ui-tokens/src/tokens.css and asserts dark/light parity for
 *    every semantic `--bb-color-*` token.
 * 2. Scans the desktop renderer sources for hardcoded colour literals
 *    (#hex, rgb(), rgba(), hsl(), hsla()) outside the allowlist
 *    (scripts/color-allowlist.json). Allowlist entries carry owner + expiry.
 *
 * Exit 0 = clean, 1 = violations. Wired as `npm run audit-tokens -w @beatbax/desktop`.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const desktopRoot = join(here, '..');
const repoRoot = join(desktopRoot, '..', '..');
const tokensCssPath = join(repoRoot, 'packages/ui-tokens/src/tokens.css');
const rendererRoot = join(desktopRoot, 'src/renderer/src');
const allowlistPath = join(here, 'color-allowlist.json');

const COLOR_RE = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g;

function extractBlock(css, selectorRe) {
  const m = css.match(selectorRe);
  if (!m) return '';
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

function customProps(block) {
  const props = new Set();
  for (const m of block.matchAll(/(--[a-z0-9-]+)\s*:/gi)) props.add(m[1]);
  return props;
}

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    const st = statSync(p);
    if (st.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx|css)$/.test(entry)) out.push(p);
  }
  return out;
}

function isAllowlisted(relPath, allowlist) {
  const rel = relPath.split('\\').join('/');
  return allowlist.some((e) => {
    if (e.path && (rel === e.path || rel.endsWith('/' + e.path))) return true;
    if (e.glob && rel.includes(e.glob.split('\\').join('/'))) return true;
    return false;
  });
}

let failures = 0;
const fail = (msg) => { failures++; console.error(`FAIL ${msg}`); };
const ok = (msg) => console.log(`ok   ${msg}`);

// ── 1. Theme parity ──────────────────────────────────────────────────────────
const css = readFileSync(tokensCssPath, 'utf8');
const darkBlock = extractBlock(css, /:root,\s*\[data-theme="dark"\]\s*\{/);
const lightBlock = extractBlock(css, /\[data-theme="light"\]\s*\{/);
// An empty block means the selector missed or extraction broke — never let an
// empty token set pass parity vacuously.
if (!darkBlock) fail('dark theme block (:root, [data-theme="dark"]) not found or empty in tokens.css');
if (!lightBlock) fail('[data-theme="light"] block not found or empty in tokens.css');
const dark = customProps(darkBlock);
const light = customProps(lightBlock);
const semantic = [...dark].filter((p) => p.startsWith('--bb-color-'));
if (semantic.length === 0) fail('no semantic --bb-color-* tokens extracted from the dark block');
const missingLight = semantic.filter((p) => !light.has(p));
const extraLight = [...light].filter((p) => p.startsWith('--bb-color-') && !dark.has(p));
if (missingLight.length === 0 && extraLight.length === 0) {
  ok(`theme parity: ${semantic.length} semantic colour tokens defined in both themes`);
} else {
  for (const p of missingLight) fail(`token ${p} missing in [data-theme="light"]`);
  for (const p of extraLight) fail(`token ${p} missing in dark :root`);
}

// ── 2. Hardcoded colour scan ─────────────────────────────────────────────────
const allowlist = JSON.parse(readFileSync(allowlistPath, 'utf8'));
const expired = allowlist.filter((e) => e.expiry && e.expiry < new Date().toISOString().slice(0, 10));
for (const e of expired) fail(`allowlist entry expired: ${e.path || e.glob} (${e.reason})`);

let scanned = 0;
let violations = 0;
for (const file of walk(rendererRoot)) {
  const rel = relative(desktopRoot, file);
  scanned++;
  if (isAllowlisted(rel, allowlist)) continue;
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(COLOR_RE)) {
    violations++;
    const line = text.slice(0, m.index).split('\n').length;
    fail(`${rel}:${line} hardcoded colour "${m[0]}"`);
  }
}
if (violations === 0) ok(`no hardcoded colours outside allowlist (${scanned} files scanned)`);
else fail(`${violations} hardcoded colour literal(s) outside allowlist — add a token or an allowlist entry with owner+expiry`);

if (failures > 0) {
  console.error(`\naudit-tokens: ${failures} failure(s)`);
  process.exit(1);
}
console.log('\naudit-tokens: clean');
