/**
 * Spec 135 — shared parse-error banner for the Visual workspace (FR-002 /
 * FR-003). One banner, mounted as the first child of `layoutHost`; CSS shows
 * it only while the host carries `bb-mode-visual`, so every Visual page
 * (Song, Sequence, Pattern, Instrument, Mix) presents the same error state
 * and Code mode keeps Monaco markers alone.
 *
 * Modeled on file-reload-banner.ts: module-level current-banner tracking,
 * dismissible, `role="status"`. The banner names the first parse/validation
 * error `line:col — message` and states that Visual edits are paused while
 * the AST is stale (the existing write-back gates stay untouched).
 *
 * `attachParseErrorBanner` owns the store wiring: it shows the banner when
 * `parseStatus` is `'error'` (covering both the hard `parse:error` path and
 * `parse:success` with `valid:false` — the stores merge both), dismisses it
 * on the next successful parse, and re-shows it on each new failure after a
 * dismiss (a dismissal only lasts until the parse state leaves `'error'`).
 */
import { parseStatus, validationErrors } from '@beatbax/app-core/stores/editor.store';
import type { ValidationIssue } from '@beatbax/app-core/types/validation';

let currentBanner: HTMLElement | null = null;

export function dismissParseErrorBanner(): void {
  currentBanner?.remove();
  currentBanner = null;
}

/** `line:col` when the issue carries a start location, else null. */
function formatIssueLocation(issue: ValidationIssue): string | null {
  const start = issue.loc?.start;
  if (typeof start?.line !== 'number') return null;
  const column = typeof start.column === 'number' ? start.column : 1;
  return `${start.line}:${column}`;
}

function issueKey(issue: ValidationIssue | null): string {
  if (!issue) return 'generic';
  return `${formatIssueLocation(issue) ?? '?'}:${issue.component}:${issue.message}`;
}

export function showParseErrorBanner(host: HTMLElement, issue: ValidationIssue | null): void {
  dismissParseErrorBanner();

  const banner = document.createElement('div');
  banner.className = 'bb-parse-error-banner';
  banner.setAttribute('role', 'status');

  const label = document.createElement('span');
  label.className = 'bb-parse-error-banner__label';
  label.textContent = 'Song has errors';
  banner.append(label);

  const message = document.createElement('span');
  message.className = 'bb-parse-error-banner__message';
  if (issue) {
    const location = formatIssueLocation(issue);
    message.textContent = location ? `${location} — ${issue.message}` : issue.message;
  } else {
    // Resolve/throw failures set parseStatus 'error' without publishing
    // validation issues (create-app-context.ts) — still surface the state.
    message.textContent = 'The song text could not be parsed.';
  }
  banner.append(message);

  const hint = document.createElement('span');
  hint.className = 'bb-parse-error-banner__hint';
  hint.textContent = 'Edits are paused until the text parses — the arrangement lanes return after a successful parse.';
  banner.append(hint);

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'bb-parse-error-banner__dismiss';
  dismissBtn.textContent = 'Dismiss';
  dismissBtn.setAttribute('aria-label', 'Dismiss parse error banner');
  dismissBtn.addEventListener('click', () => dismissParseErrorBanner());
  banner.append(dismissBtn);

  // First child of the host so the banner sits above every Visual page host.
  host.prepend(banner);
  currentBanner = banner;
}

/**
 * Subscribe the shared banner to the parse stores. Returns the cleanup
 * (unsubscribe + dismiss). Re-shows on each new failure after a dismiss:
 * the error key rearms as soon as the parse state leaves `'error'`
 * (`'parsing'` precedes every new attempt), so a dismissal never hides a
 * later failure.
 */
export function attachParseErrorBanner(host: HTMLElement): () => void {
  let lastErrorKey: string | null = null;

  const sync = (): void => {
    if (parseStatus.get() === 'error') {
      const issue = validationErrors.get()[0] ?? null;
      const key = issueKey(issue);
      if (key !== lastErrorKey) {
        lastErrorKey = key;
        showParseErrorBanner(host, issue);
      }
    } else {
      lastErrorKey = null;
      dismissParseErrorBanner();
    }
  };

  const unsubs = [parseStatus.listen(sync), validationErrors.listen(sync)];
  sync();

  return () => {
    for (const unsub of unsubs) unsub();
    dismissParseErrorBanner();
  };
}
