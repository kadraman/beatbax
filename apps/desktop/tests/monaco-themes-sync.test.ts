/**
 * Feature 122 (T012): the checked-in generated Monaco themes must be in sync
 * with packages/ui-tokens/src/tokens.css (theme-standard.md §1.5).
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const repoRoot = join(__dirname, '..', '..', '..');

describe('feature 122: generated Monaco themes are in sync with tokens.css', () => {
  it('monaco-themes.generated.ts matches regeneration from tokens.css', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'bb-monaco-'));
    try {
      // Regenerate to a temp location by running the generator with a patched target:
      // simplest is to run the generator in-place (it writes the same file) and then
      // diff against git HEAD content captured before.
      const generatedPath = join(repoRoot, 'packages/ui-tokens/src/monaco-themes.generated.ts');
      const before = readFileSync(generatedPath, 'utf8');
      execFileSync(process.execPath, [
        join(repoRoot, 'packages/ui-tokens/scripts/generate-monaco-themes.mjs'),
      ], { stdio: 'pipe' });
      const after = readFileSync(generatedPath, 'utf8');
      expect(after).toBe(before);
      expect(after).toContain('beatbax-dark');
      expect(after).toContain('beatbax-light');
      // channel keyword colours come from the theme-independent --bb-chN tokens
      expect(after).toContain('569CD6');
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
