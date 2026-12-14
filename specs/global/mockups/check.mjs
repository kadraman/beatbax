#!/usr/bin/env node
/**
 * check.mjs — drift guard (constitution VI: determinism). Regenerates the
 * mockup artifacts into a temp dir and diffs them against the committed
 * outputs. Exits 1 listing drifted files; run `node generate.mjs` to fix.
 *
 * Wired into the root `npm test` as `mockups:check`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const CRLF = String.fromCharCode(13, 10);
const LF = String.fromCharCode(10);
const norm = (buf) => buf.toString('utf8').split(CRLF).join(LF);

const files = ['index.html', 'vocab.css', 'vocab.js'];
for (const f of readdirSync(join(here, 'src', 'pages'))) {
  if (f.endsWith('.mjs')) files.push(f.replace(/\.mjs$/, '.html'));
}

const tmp = mkdtempSync(join(tmpdir(), 'beatbax-mockups-check-'));
try {
  execFileSync(process.execPath, [join(here, 'generate.mjs'), '--out', tmp], { stdio: 'pipe' });
  const drifted = [];
  for (const f of files) {
    const a = join(here, f);
    const b = join(tmp, f);
    if (!existsSync(a)) { drifted.push(`${f} (missing — run node generate.mjs)`); continue; }
    if (!existsSync(b)) { drifted.push(`${f} (no longer generated)`); continue; }
    // Normalize CRLF→LF: git autocrlf may rewrite the working tree on checkout,
    // which must not count as drift (content is what matters).
    if (norm(readFileSync(a)) === norm(readFileSync(b))) continue;
    drifted.push(f);
  }
  if (drifted.length > 0) {
    console.error('mockups:check FAILED — generated artifacts drifted from src/:');
    for (const f of drifted) console.error(`  ${f}`);
    console.error('Run `node specs/global/mockups/generate.mjs` and commit the outputs.');
    process.exit(1);
  }
  console.log(`mockups:check ok — ${files.length} generated files match src/`);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
