/**
 * Spec 135 — visual parse-error surfacing (SC-002).
 *
 * jsdom coverage for the shared error state: the app-bar chip (FR-001 /
 * FR-004), the shared Visual-workspace banner (FR-002 / FR-003), the AppBar
 * error slot, the Song-page write-back behavior after the string
 * retirement, and a source-level guard that the retired per-page
 * parse-failure strings stay gone.
 *
 * The store-driven tests set the nanostores atoms directly in the same
 * order emitParse publishes them (validation issues first, then
 * parseStatus), which covers both failure paths — hard parse:error and
 * parse:success with valid:false — because both merge into the same stores.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { parseStatus, validationErrors } from '@beatbax/app-core/stores/editor.store';
import type { ValidationIssue } from '@beatbax/app-core/types/validation';
import { mountAppBarChrome } from '../src/renderer/src/features/app-bar/AppBar';
import { mountParseErrorChip, type ParseErrorChipHandle } from '../src/renderer/src/features/app-bar/parse-error-chip';
import { attachParseErrorBanner } from '../src/renderer/src/lib/parse-error-banner';
import {
  createDesktopSongPage,
  type DesktopSongPageHandle,
} from '../src/renderer/src/features/song-page/DesktopSongPage';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function issue(line: number, column: number, message: string): ValidationIssue {
  return { component: 'parser', message, loc: { start: { line, column } } };
}

/** Mirror emitParse ordering: issues published, then the status flips. */
function failParse(errors: ValidationIssue[]): void {
  validationErrors.set(errors);
  parseStatus.set('error');
}

function succeedParse(): void {
  validationErrors.set([]);
  parseStatus.set('success');
}

afterEach(() => {
  validationErrors.set([]);
  parseStatus.set('idle');
  document.body.innerHTML = '';
});

describe('app-bar parse-error chip (FR-001, FR-004)', () => {
  let host: HTMLDivElement;
  let chip: ParseErrorChipHandle;
  let onActivate: jest.Mock;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    onActivate = jest.fn();
    chip = mountParseErrorChip(host, { onActivate });
  });

  afterEach(() => {
    chip.dispose();
  });

  it('stays hidden until a parse fails and clears on the next success', () => {
    expect(chip.el.hidden).toBe(true);

    failParse([issue(3, 14, 'Expected ";" but found "x".')]);
    expect(chip.el.hidden).toBe(false);
    expect(chip.el.textContent).toContain('1 error');

    // A reparse passes through 'parsing' — the chip hides while it runs.
    parseStatus.set('parsing');
    expect(chip.el.hidden).toBe(true);

    succeedParse();
    expect(chip.el.hidden).toBe(true);
    expect(chip.el.textContent).not.toContain('error');
  });

  it('shows the error count for the validation-invalid (valid:false) path', () => {
    // parse:success with valid:false publishes validation issues and sets
    // parseStatus 'error' — the same store state as a hard parse error.
    failParse([issue(1, 1, 'Unknown chip.'), issue(2, 5, 'Bad channel.')]);
    expect(chip.el.hidden).toBe(false);
    expect(chip.el.textContent).toContain('2 errors');
  });

  it('renders in both modes — the chip is not gated on bb-mode-visual', () => {
    // The app bar lives outside layoutHost; no mode class is present here.
    expect(host.classList.contains('bb-mode-visual')).toBe(false);
    failParse([issue(3, 14, 'Expected ";" but found "x".')]);
    expect(chip.el.hidden).toBe(false);
  });

  it('click hands the first validation issue to onActivate', () => {
    const first = issue(3, 14, 'Expected ";" but found "x".');
    failParse([first, issue(9, 2, 'Another error.')]);
    chip.el.click();
    expect(onActivate).toHaveBeenCalledTimes(1);
    expect(onActivate).toHaveBeenCalledWith(first);
  });

  it('still surfaces the state when the failure published no issues', () => {
    // Resolve/throw failures set parseStatus 'error' without issues.
    parseStatus.set('error');
    expect(chip.el.hidden).toBe(false);
    expect(chip.el.textContent).toContain('Parse error');
    chip.el.click();
    expect(onActivate).toHaveBeenCalledWith(null);
  });
});

describe('shared parse-error banner (FR-002, FR-003)', () => {
  let host: HTMLDivElement;
  let detach: () => void;

  beforeEach(() => {
    host = document.createElement('div');
    host.className = 'bb-mode-visual';
    document.body.appendChild(host);
    detach = attachParseErrorBanner(host);
  });

  afterEach(() => {
    detach();
  });

  function banner(): HTMLElement | null {
    return host.querySelector('.bb-parse-error-banner');
  }

  it('shows the first error line:col — message as the first child of the host', () => {
    failParse([issue(3, 14, 'Expected ";" but found "x".')]);
    const el = banner();
    expect(el).not.toBeNull();
    expect(host.firstChild).toBe(el);
    expect(el!.getAttribute('role')).toBe('status');
    expect(el!.textContent).toContain('3:14 — Expected ";" but found "x".');
  });

  it('states that edits are paused until the text parses (FR-003)', () => {
    failParse([issue(3, 14, 'Expected ";" but found "x".')]);
    expect(banner()!.textContent).toContain('Edits are paused until the text parses');
    expect(banner()!.textContent).toContain('lanes return after a successful parse');
  });

  it('keeps visibility pure CSS so bb-mode-visual gates it (no inline display)', () => {
    failParse([issue(3, 14, 'Expected ";" but found "x".')]);
    expect(banner()!.style.display).toBe('');
  });

  it('shows a generic message when the failure published no issues', () => {
    parseStatus.set('error');
    expect(banner()!.textContent).toContain('The song text could not be parsed.');
  });

  it('stays dismissed until the next parse failure, then reappears', () => {
    failParse([issue(3, 14, 'Expected ";" but found "x".')]);
    const dismiss = banner()!.querySelector<HTMLButtonElement>('.bb-parse-error-banner__dismiss')!;
    dismiss.click();
    expect(banner()).toBeNull();

    // Same failure re-published (new array, same first issue) while the
    // status never left 'error' — the dismissal holds.
    validationErrors.set([issue(3, 14, 'Expected ";" but found "x".')]);
    expect(banner()).toBeNull();

    // The next parse attempt rearms: parsing → error shows it again.
    parseStatus.set('parsing');
    parseStatus.set('error');
    expect(banner()).not.toBeNull();
  });

  it('clears on the next successful parse with no stale error state (FR-004)', () => {
    failParse([issue(3, 14, 'Expected ";" but found "x".')]);
    expect(banner()).not.toBeNull();
    succeedParse();
    expect(banner()).toBeNull();

    // A later failure shows it again.
    failParse([issue(7, 1, 'Unknown section.')]);
    expect(banner()!.textContent).toContain('7:1 — Unknown section.');
  });

  it('updates to a new first error while the failure persists', () => {
    failParse([issue(3, 14, 'Expected ";" but found "x".')]);
    validationErrors.set([issue(5, 2, 'Unknown instrument.')]);
    expect(banner()!.textContent).toContain('5:2 — Unknown instrument.');
    expect(host.querySelectorAll('.bb-parse-error-banner').length).toBe(1);
  });

  it('is one shared banner present for every Visual page host (FR-002)', () => {
    // Simulate the workspace layout: five page hosts under layoutHost, one
    // visible at a time (applyVisualPage toggles style.display). The banner
    // is a sibling first child, so every page shows the same banner.
    const layoutHost = document.createElement('div');
    layoutHost.className = 'bb-mode-visual';
    const pages = ['song', 'sequence', 'pattern', 'instrument', 'mix'].map((id) => {
      const el = document.createElement('div');
      el.id = `bb-${id}-page-host`;
      layoutHost.appendChild(el);
      return el;
    });
    document.body.appendChild(layoutHost);
    const detachLayout = attachParseErrorBanner(layoutHost);
    try {
      failParse([issue(3, 14, 'Expected ";" but found "x".')]);
      const shared = layoutHost.querySelector('.bb-parse-error-banner');
      expect(shared).not.toBeNull();
      expect(layoutHost.firstChild).toBe(shared);
      for (const active of pages) {
        for (const page of pages) page.style.display = page === active ? '' : 'none';
        expect(layoutHost.querySelectorAll('.bb-parse-error-banner').length).toBe(1);
        expect(layoutHost.contains(shared)).toBe(true);
      }
    } finally {
      detachLayout();
      layoutHost.remove();
    }
  });
});

describe('AppBar error-chip slot (T000)', () => {
  it('mounts an error slot in the transport row between the page switcher and the transport', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const slots = mountAppBarChrome(host);
    const row = slots.errorSlot.parentElement!;
    expect(row.className).toContain('bb-app-bar__row--transport');
    const children = Array.from(row.children);
    expect(children.indexOf(slots.errorSlot)).toBe(children.indexOf(slots.pageSlot) + 1);
    expect(children.indexOf(slots.errorSlot)).toBe(children.indexOf(slots.transportSlot) - 1);
  });
});

describe('Song page after the parse-notice retirement (FR-003, T022)', () => {
  let container: HTMLDivElement;
  let songPage: DesktopSongPageHandle;
  let applySource: jest.Mock;

  const CLASSIC_SONG = [
    'chip gameboy',
    'inst lead type=pulse1',
    'pat a = C4',
    'seq main = a',
    'channel 1 => seq main',
    '',
  ].join('\n');

  const FORM_SONG = [
    'chip gameboy',
    'inst lead type=pulse1',
    'pat a = C4',
    'pat b = D4',
    'section verse {',
    '  mel = a',
    '}',
    'section chorus {',
    '  mel = b',
    '}',
    'form main = verse, chorus',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    applySource = jest.fn();
    await act(async () => {
      songPage = createDesktopSongPage(container, { onApplySource: applySource });
    });
  });

  afterEach(async () => {
    await act(async () => songPage.dispose());
    container.remove();
  });

  async function open(source: string): Promise<void> {
    await act(async () => {
      songPage.update(source, null);
    });
  }

  function buttonByText(text: string): HTMLButtonElement | undefined {
    return Array.from(container.querySelectorAll('button')).find((el) => el.textContent === text);
  }

  it('blocks write-back on an unparseable source without the retired notice', async () => {
    await open(CLASSIC_SONG);
    expect(buttonByText('Create first section')).toBeDefined();

    // The workspace parse:error handler pushes the broken live source with a
    // null AST; the section-free model adopts it.
    await act(async () => {
      songPage.update('chip gameboy\npat a = C4 ???\n', null);
    });

    await act(async () => buttonByText('Create first section')!.click());
    expect(applySource).not.toHaveBeenCalled();
    expect(container.querySelector('.bb-song-page__notice')).toBeNull();
    expect(container.textContent).not.toContain('Could not read the song');
  });

  it('keeps the stale model and the non-parse refusal notice on a failed parse', async () => {
    await open(FORM_SONG);
    // Model has sections: update() keeps the stale model (existing behavior).
    await act(async () => {
      songPage.update('chip gameboy\npat a = C4 ???\n', null);
    });
    expect(container.querySelector('[data-section-name="verse"]')).not.toBeNull();

    // An edit attempt runs against the stale source; the workspace
    // previous-match gate refuses it and the page shows the non-parse
    // refusal notice — not the retired parse string.
    applySource.mockReturnValue(false);
    const tab = container.querySelector<HTMLElement>('[data-section-name="chorus"]')!;
    await act(async () => {
      tab.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Delete' }));
    });
    expect(applySource).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.bb-song-page__notice')?.textContent)
      .toContain('The text changed; parse and try again.');
    expect(container.textContent).not.toContain('Could not read the song');
  });
});

describe('retired per-page parse-failure strings (T021/T022)', () => {
  const featuresDir = resolve(__dirname, '../src/renderer/src/features');

  it('removes the pattern-grid parse-failure arrange-status strings', () => {
    const grid = readFileSync(resolve(featuresDir, 'pattern-grid/DesktopPatternGrid.tsx'), 'utf8');
    expect(grid).not.toContain('Song has errors');
  });

  it('removes the Song-page parse-failure notice string', () => {
    const song = readFileSync(resolve(featuresDir, 'song-page/DesktopSongPage.tsx'), 'utf8');
    expect(song).not.toContain('Could not read the song');
  });
});
