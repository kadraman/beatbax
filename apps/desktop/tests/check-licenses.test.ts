/**
 * check-licenses.mjs (FR-017): the license gate must scan nested
 * (package-local) and workspace-local node_modules, not just the root one,
 * and must survive symlink cycles. Builds a fixture tree in a temp dir and
 * runs the script with CHECK_LICENSES_ROOT pointed at it.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, symlinkSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// ts-jest compiles to CJS, so __dirname is available.
const script = join(__dirname, '..', 'scripts', 'check-licenses.mjs');

function pkg(dir: string, json: Record<string, unknown>): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'package.json'), JSON.stringify(json));
}

function runGate(root: string) {
  return spawnSync(process.execPath, [script], {
    env: { ...process.env, CHECK_LICENSES_ROOT: root },
    encoding: 'utf8',
    timeout: 30_000,
  });
}

describe('check-licenses gate (nested + workspace-local deps)', () => {
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'beatbax-licenses-'));
    pkg(root, { name: 'fixture-root', private: true });
    // allowed top-level dep
    pkg(join(root, 'node_modules', 'good'), { name: 'good', version: '1.0.0', license: 'MIT' });
    // nested package-local node_modules with a disallowed license
    pkg(join(root, 'node_modules', 'outer'), { name: 'outer', version: '1.0.0', license: 'MIT' });
    pkg(join(root, 'node_modules', 'outer', 'node_modules', 'evil-nested'), {
      name: 'evil-nested', version: '1.0.0', license: 'GPL-3.0-only',
    });
    // workspace-local node_modules with a disallowed license
    pkg(join(root, 'apps', 'desktop'), { name: 'fixture-desktop', private: true });
    pkg(join(root, 'apps', 'desktop', 'node_modules', 'ws-evil'), {
      name: 'ws-evil', version: '1.0.0', license: 'GPL-2.0-only',
    });
    // symlink cycle: node_modules/loop -> repo root (must not hang or repeat)
    const loop = join(root, 'node_modules', 'loop');
    if (!existsSync(loop)) symlinkSync(root, loop, 'junction');
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('fails on a nested package-local dependency with a disallowed license', () => {
    const r = runGate(root);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('GPL-3.0-only');
    expect(r.stderr).toContain('evil-nested');
  });

  it('fails on a workspace-local dependency with a disallowed license', () => {
    const r = runGate(root);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('GPL-2.0-only');
    expect(r.stderr).toContain('ws-evil');
  });

  it('passes once the disallowed deps are gone, without looping on the symlink cycle', () => {
    rmSync(join(root, 'node_modules', 'outer', 'node_modules', 'evil-nested'), { recursive: true, force: true });
    rmSync(join(root, 'apps', 'desktop', 'node_modules', 'ws-evil'), { recursive: true, force: true });
    const r = runGate(root);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('check-licenses: clean');
  });
});

describe('check-licenses gate (copied @beatbax packages)', () => {
  let root: string;

  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), 'beatbax-licenses-scoped-'));
    pkg(root, { name: 'fixture-root', private: true });
    pkg(join(root, 'node_modules', 'good'), { name: 'good', version: '1.0.0', license: 'MIT' });
    // Copied first-party package: its own license is disallowed, so it proves
    // the @beatbax scope stays exempt from license reporting.
    pkg(join(root, 'node_modules', '@beatbax', 'copied-pkg'), {
      name: '@beatbax/copied-pkg', version: '1.0.0', license: 'AGPL-3.0-only',
    });
    // Nested dependency of that copy: must be scanned and fail the gate.
    pkg(join(root, 'node_modules', '@beatbax', 'copied-pkg', 'node_modules', 'evil-scoped-nested'), {
      name: 'evil-scoped-nested', version: '1.0.0', license: 'GPL-3.0-only',
    });
  });

  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('fails on the nested dep of a copied @beatbax package, exempting the package itself', () => {
    const r = runGate(root);
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('GPL-3.0-only');
    expect(r.stderr).toContain('evil-scoped-nested');
    expect(r.stderr).not.toContain('AGPL-3.0-only');
  });

  it('passes once the nested disallowed dep is gone', () => {
    rmSync(join(root, 'node_modules', '@beatbax', 'copied-pkg', 'node_modules', 'evil-scoped-nested'), { recursive: true, force: true });
    const r = runGate(root);
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('check-licenses: clean');
  });
});
