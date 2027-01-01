/**
 * Spec 135 — shared parse-error banner for the Visual workspace (FR-002 /
 * FR-003). One banner, mounted as the first child of `layoutHost`; CSS shows
 * it only while the host carries `bb-mode-visual`, so every Visual page
 * (Song, Sequence, Pattern, Instrument, Mix) presents the same error state
 * and Code mode keeps Monaco markers alone.
 *
 * Modeled on file-reload-banner.ts: dismissible, `role="status"`. The banner
 * names the current error `line:col — message` as a link that jumps to Code
 * mode at that location, states that edits are paused while the AST is stale
 * (the existing write-back gates stay untouched), and — when a failure
 * carries several errors — shows `N of M` with prev/next arrows (disabled
 * at the first/last error, both placed before the message so its length
 * never shifts them) to step through them instead of dumping the whole
 * list.
 *
 * `attachParseErrorBanner` owns the store wiring: it shows the banner when
 * `parseStatus` is `'error'` (covering both the hard `parse:error` path and
 * `parse:success` with `valid:false` — the stores merge both), dismisses it
 * on the next successful parse, and re-shows it on each new failure after a
 * dismiss (a dismissal only lasts until the parse state leaves `'error'`).
 * Warnings never surface here — they block nothing (spec decision: errors
 * only; warnings stay on the bottom status bar).
 */
import { parseStatus, validationErrors } from '@beatbax/app-core/stores/editor.store';
import type { ValidationIssue } from '@beatbax/app-core/types/validation';

export interface ParseErrorBannerState {
  issues: ValidationIssue[];
  index: number;
}

export interface ParseErrorBannerHandlers {
  /** Message-link click: jump to Code mode at this error's location. */
  onNavigate: (issue: ValidationIssue) => void;
  /** Prev/next arrow click. */
  onSelect: (index: number) => void;
  onDismiss: () => void;
}

export interface ParseErrorBannerHandle {
  el: HTMLElement;
  update: (state: ParseErrorBannerState) => void;
  dispose: () => void;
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

function errorListKey(issues: ValidationIssue[]): string {
  if (issues.length === 0) return 'generic';
  return `${issues.length}:${issueKey(issues[0])}`;
}

export function showParseErrorBanner(
  host: HTMLElement,
  state: ParseErrorBannerState,
  handlers: ParseErrorBannerHandlers,
): ParseErrorBannerHandle {
  const el = document.createElement('div');
  el.className = 'bb-parse-error-banner';
  el.setAttribute('role', 'status');

  const label = document.createElement('span');
  label.className = 'bb-parse-error-banner__label';
  label.textContent = 'Song has errors';
  el.append(label);

  const position = document.createElement('span');
  position.className = 'bb-parse-error-banner__position';
  el.append(position);

  // Both arrows sit BEFORE the message so a long message never shifts them;
  // they disable at the first/last error instead of wrapping around.
  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'bb-parse-error-banner__nav';
  prevBtn.textContent = '‹';
  prevBtn.setAttribute('aria-label', 'Previous error');
  prevBtn.title = 'Previous error';
  el.append(prevBtn);

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'bb-parse-error-banner__nav';
  nextBtn.textContent = '›';
  nextBtn.setAttribute('aria-label', 'Next error');
  nextBtn.title = 'Next error';
  el.append(nextBtn);

  // The message is a link-style button: clicking jumps to Code mode at the
  // error location (the same jump the app-bar chip performs).
  const message = document.createElement('button');
  message.type = 'button';
  message.className = 'bb-parse-error-banner__message';
  el.append(message);

  const hint = document.createElement('span');
  hint.className = 'bb-parse-error-banner__hint';
  hint.textContent = 'Edits are paused until the text parses.';
  el.append(hint);

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'bb-parse-error-banner__dismiss';
  dismissBtn.textContent = 'Dismiss';
  dismissBtn.setAttribute('aria-label', 'Dismiss parse error banner');
  dismissBtn.addEventListener('click', () => handlers.onDismiss());
  el.append(dismissBtn);

  let current: ParseErrorBannerState = { issues: [], index: 0 };

  const update = (next: ParseErrorBannerState): void => {
    current = next;
    const { issues, index } = next;
    const issue = issues[index] ?? null;
    const multiple = issues.length > 1;

    position.hidden = !multiple;
    position.textContent = multiple ? `${index + 1} of ${issues.length}` : '';
    prevBtn.hidden = !multiple;
    nextBtn.hidden = !multiple;
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index >= issues.length - 1;

    if (issue) {
      const location = formatIssueLocation(issue);
      message.textContent = location ? `${location} — ${issue.message}` : issue.message;
      message.title = 'Show this error in the editor';
      message.disabled = false;
    } else {
      // Resolve/throw failures set parseStatus 'error' without publishing
      // validation issues (create-app-context.ts) — still surface the state.
      message.textContent = 'The song text could not be parsed.';
      message.title = '';
      message.disabled = true;
    }
  };

  prevBtn.addEventListener('click', () => {
    if (current.index > 0) handlers.onSelect(current.index - 1);
  });
  nextBtn.addEventListener('click', () => {
    if (current.index < current.issues.length - 1) handlers.onSelect(current.index + 1);
  });
  message.addEventListener('click', () => {
    const issue = current.issues[current.index];
    if (issue) handlers.onNavigate(issue);
  });

  update(state);
  // First child of the host so the banner sits above every Visual page host.
  host.prepend(el);

  return {
    el,
    update,
    dispose: () => el.remove(),
  };
}

/**
 * Subscribe the shared banner to the parse stores. Returns the cleanup
 * (unsubscribe + remove). Re-shows on each new failure after a dismiss:
 * the error key rearms as soon as the parse state leaves `'error'`
 * (`'parsing'` precedes every new attempt), so a dismissal never hides a
 * later failure. Cycling resets to the first error on each new failure.
 */
export function attachParseErrorBanner(
  host: HTMLElement,
  options: { onNavigate: (issue: ValidationIssue) => void },
): () => void {
  let lastErrorKey: string | null = null;
  let issues: ValidationIssue[] = [];
  let index = 0;
  let dismissed = false;
  let view: ParseErrorBannerHandle | null = null;

  const render = (): void => {
    if (dismissed) {
      view?.dispose();
      view = null;
      return;
    }
    const state = { issues, index };
    if (view) {
      view.update(state);
    } else {
      view = showParseErrorBanner(host, state, {
        onNavigate: options.onNavigate,
        onSelect: (next) => {
          index = next;
          render();
        },
        onDismiss: () => {
          dismissed = true;
          render();
        },
      });
    }
  };

  const sync = (): void => {
    if (parseStatus.get() === 'error') {
      const next = validationErrors.get();
      const key = errorListKey(next);
      if (key !== lastErrorKey) {
        lastErrorKey = key;
        issues = next;
        index = 0;
        dismissed = false;
        render();
      }
    } else {
      lastErrorKey = null;
      dismissed = false;
      view?.dispose();
      view = null;
    }
  };

  const unsubs = [parseStatus.listen(sync), validationErrors.listen(sync)];
  sync();

  return () => {
    for (const unsub of unsubs) unsub();
    view?.dispose();
    view = null;
  };
}
