/**
 * Spec 135 FR-001 / FR-004 — app-bar parse-error chip. Mounts into the
 * app-bar transport-row error slot (AppBar.tsx) and subscribes to the parse
 * stores directly, so both failure paths are covered: hard `parse:error`
 * and `parse:success` with `valid:false` (the stores merge both —
 * create-app-context.ts). Renders a danger-token chip with the error count
 * while `parseStatus === 'error'`, hidden otherwise (auto-clear on the next
 * successful parse). Clicking hands the first validation issue to
 * `onActivate`, which the workspace wires to Code mode at the error
 * location (the onJumpToLine pattern). Errors only — warnings stay on the
 * bottom status bar.
 */
import { parseStatus, validationErrors } from '@beatbax/app-core/stores/editor.store';
import type { ValidationIssue } from '@beatbax/app-core/types/validation';
import { icon } from '../../utils/icons';

export interface ParseErrorChipOptions {
  /** First validation issue of the failed parse, or null when the failure
   *  published no issues (resolve/throw path). */
  onActivate: (issue: ValidationIssue | null) => void;
}

export interface ParseErrorChipHandle {
  el: HTMLButtonElement;
  dispose: () => void;
}

export function mountParseErrorChip(
  host: HTMLElement,
  options: ParseErrorChipOptions,
): ParseErrorChipHandle {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'bb-parse-error-chip';
  el.hidden = true;
  el.title = 'Show the first parse error in the editor';

  const iconSpan = document.createElement('span');
  iconSpan.className = 'bb-parse-error-chip__icon';
  iconSpan.innerHTML = icon('exclamation-circle', 'w-3.5 h-3.5 inline-block align-middle');
  const countEl = document.createElement('span');
  countEl.className = 'bb-parse-error-chip__count';
  el.append(iconSpan, countEl);

  el.addEventListener('click', () => {
    options.onActivate(validationErrors.get()[0] ?? null);
  });

  const render = (): void => {
    const errors = validationErrors.get();
    if (parseStatus.get() === 'error') {
      el.hidden = false;
      const count = errors.length;
      countEl.textContent = count > 0
        ? `${count} error${count === 1 ? '' : 's'}`
        : 'Parse error';
      el.setAttribute(
        'aria-label',
        count > 0
          ? `Parse failed with ${count} error${count === 1 ? '' : 's'}; show the first error in the editor`
          : 'Parse failed; show the error in the editor',
      );
    } else {
      el.hidden = true;
      countEl.textContent = '';
      el.removeAttribute('aria-label');
    }
  };

  const unsubs = [parseStatus.listen(render), validationErrors.listen(render)];
  host.appendChild(el);
  render();

  return {
    el,
    dispose: () => {
      for (const unsub of unsubs) unsub();
      el.remove();
    },
  };
}
