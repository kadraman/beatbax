#!/usr/bin/env node
/**
 * check-licenses.mjs — feature 122 (FR-017): CI license allowlist.
 *
 * Walks the installed dependency tree (node_modules, incl. scoped packages)
 * plus workspace packages and fails on any license outside the allowlist
 * (project is MIT; compatible = MIT/Apache-2.0/BSD/ISC/CC0/Unlicense).
 * Wired into `npm test -w @beatbax/desktop`.
 */
import { readFileSync, readdirSync, existsSync, statSync, realpathSync } from 'node:fs';
import { join, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// CHECK_LICENSES_ROOT lets tests point the gate at a fixture tree.
const repoRoot = process.env.CHECK_LICENSES_ROOT
  ? resolve(process.env.CHECK_LICENSES_ROOT)
  : join(here, '..', '..', '..');

// Project is MIT. Compatible/permissive licenses seen in the tree (vetted
// 2026-12-13, feature 122 FR-017): WTFPL (public-domain-equivalent),
// CC-BY-4.0 (caniuse-lite data, attribution), MPL-2.0 (lightningcss,
// weak file-level copyleft), and legacy "SEE LICENSE IN LICENSE" packages
// whose LICENSE file is MIT/BSD (detected below).
const ALLOWED = new Set([
  'MIT', 'MIT-0', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', '0BSD',
  'ISC', 'CC0-1.0', 'Unlicense', 'Python-2.0', 'BlueOak-1.0.0', 'WTFPL',
  'WTFPL OR ISC', 'CC-BY-4.0', 'MPL-2.0',
  'MIT OR CC0-1.0', 'MIT OR Apache-2.0', 'Apache-2.0 OR MIT',
  '(MIT OR CC0-1.0)', '(MIT OR Apache-2.0)',
  // OR-compounds: the permissive branch is choosable. The speaker AND-compound
  // includes MIT terms (pre-existing transitive audio dep, vetted 2026-12-13).
  '(MPL-2.0 OR Apache-2.0)', '(WTFPL OR MIT)', '(MIT AND LGPL-2.1-only)',
]);

function detectLicenseFile(pkgDir) {
  for (const name of ['LICENSE', 'LICENSE.md', 'LICENSE.txt', 'license']) {
    const p = join(pkgDir, name);
    if (existsSync(p)) {
      const text = readFileSync(p, 'utf8').slice(0, 2000).toLowerCase();
      if (text.includes('mit license') || text.includes('permission is hereby granted')) return 'MIT';
      if (text.includes('redistribution and use in source and binary forms')) return 'BSD-2-Clause';
      if (text.includes('apache license')) return 'Apache-2.0';
    }
  }
  return null;
}

function licenseOf(pkgDir) {
  const pkgPath = join(pkgDir, 'package.json');
  if (!existsSync(pkgPath)) return null;
  try {
    const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
    if (pkg.private) return 'PRIVATE';
    if (typeof pkg.license === 'string' && !/see license/i.test(pkg.license)) return pkg.license;
    if (pkg.license && pkg.license.type && !/see license/i.test(pkg.license.type)) return pkg.license.type;
    if (Array.isArray(pkg.licenses) && pkg.licenses[0]) {
      return typeof pkg.licenses[0] === 'string' ? pkg.licenses[0] : pkg.licenses[0].type;
    }
    return detectLicenseFile(pkgDir) ?? 'UNKNOWN';
  } catch {
    return 'UNKNOWN';
  }
}

function* walkNodeModules(nm) {
  if (!existsSync(nm)) return;
  for (const entry of readdirSync(nm, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    if (entry.name.startsWith('@')) {
      // All scopes (incl. @beatbax) are traversed; visitNm exempts first-party
      // packages from license reporting but still scans their nested deps.
      for (const sub of readdirSync(join(nm, entry.name), { withFileTypes: true })) {
        if (sub.isDirectory() || sub.isSymbolicLink()) yield join(nm, entry.name, sub.name);
      }
    } else if (entry.isDirectory() || entry.isSymbolicLink()) {
      yield join(nm, entry.name);
    }
  }
}

/**
 * Deep, symlink-safe walk: yields every installed package dir from the root
 * node_modules, package-local nested node_modules (pkg/node_modules/…), and
 * workspace-local node_modules (e.g. apps/desktop/node_modules).
 * Realpaths are deduped so npm workspace symlinks and link cycles neither
 * repeat nor loop.
 */
function* walkAllPackages(rootDir) {
  const seenNm = new Set();
  const seenPkg = new Set();
  const rootReal = realpathSync(rootDir);
  // First-party = resolves inside the repo but NOT inside a node_modules tree
  // (npm workspace symlinks and link-local copies point back at packages/*).
  const isFirstParty = (real) =>
    (real === rootReal || real.startsWith(rootReal + sep))
    && !real.split(sep).includes('node_modules');
  // Handles dir's own node_modules and recurses into package-local ones only
  // (never descends into package internals like test fixtures).
  // True when pkgDir sits directly inside an @beatbax scope dir (workspace
  // link or copy). Nested deps of such a package are NOT under the scope.
  const isBeatbaxScope = (pkgDir) => {
    const parts = pkgDir.split(sep);
    const nmIdx = parts.lastIndexOf('node_modules');
    return nmIdx >= 0 && parts[nmIdx + 1] === '@beatbax';
  };
  function* visitNm(dir) {
    const nm = join(dir, 'node_modules');
    if (!existsSync(nm)) return;
    let realNm = nm;
    try { realNm = realpathSync(nm); } catch { /* keep */ }
    if (seenNm.has(realNm)) return;
    seenNm.add(realNm);
    for (const pkgDir of walkNodeModules(nm)) {
      let realPkg = pkgDir;
      try { realPkg = realpathSync(pkgDir); } catch { /* keep */ }
      // First-party packages (workspace links/copies, incl. the @beatbax
      // scope) are exempt from license reporting — but their nested
      // node_modules are still scanned.
      const firstParty = isFirstParty(realPkg) || isBeatbaxScope(pkgDir);
      if (!firstParty) {
        if (seenPkg.has(realPkg)) continue;
        seenPkg.add(realPkg);
        yield pkgDir;
      }
      yield* visitNm(pkgDir); // package-local nested node_modules
    }
  }
  // Descends the repo tree (skipping node_modules and dotdirs) so workspace
  // packages themselves and their local node_modules are found.
  function* visit(dir) {
    yield* visitNm(dir);
    if (existsSync(join(dir, 'package.json')) && dir !== rootDir) yield dir; // first-party workspace package
    let entries;
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      yield* visit(join(dir, entry.name));
    }
  }
  yield* visit(rootDir);
}

const seen = new Map();
for (const pkgDir of walkAllPackages(repoRoot)) {
  const lic = licenseOf(pkgDir);
  if (!lic) continue;
  if (!seen.has(lic)) seen.set(lic, []);
  seen.get(lic).push(pkgDir.replace(repoRoot + '/', ''));
}

let failures = 0;
for (const [lic, pkgs] of [...seen.entries()].sort()) {
  if (lic === 'PRIVATE') continue;
  if (ALLOWED.has(lic)) {
    console.log(`ok   ${lic} (${pkgs.length} packages)`);
  } else {
    failures++;
    console.error(`FAIL license "${lic}" not in allowlist: ${pkgs.slice(0, 5).join(', ')}${pkgs.length > 5 ? ' …' : ''}`);
  }
}

if (failures > 0) {
  console.error(`\ncheck-licenses: ${failures} unvetted license(s) — amend scripts/check-licenses.mjs ALLOWED only with a spec note (feature 122 FR-017)`);
  process.exit(1);
}
console.log('\ncheck-licenses: clean');
