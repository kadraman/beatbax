/**
 * Spec 135 amendment — parse-status text policy for the status bar.
 *
 * One error indicator per mode: in Visual mode the app-bar chip + shared
 * banner own the parse-error state, so the status bar must not set (or
 * keep) the parse-status text there — it also sat directly next to the
 * playback time label, reading like an error timestamp ("Parse error
 * 0:00"). Code mode keeps the status text as before.
 *
 * Kept as a pure module so the policy is unit-testable without pulling in
 * the StatusBar component (whose import chain needs a newer TS target than
 * the jest transform allows).
 */
import type { ParseStatus } from '@beatbax/app-core/stores/editor.store';
import type { EditingMode } from '@beatbax/app-core/utils/editing-mode';

/** Status texts this policy owns (used to clear stale text on mode switch). */
export function isParseStatusText(text: string): boolean {
  return text === 'Parsing...' || text === 'Parse error';
}

/**
 * The status text a parse-status change should set, or null to leave the
 * current text alone. In Visual mode always null — the chip + banner own
 * the parse-error state there.
 */
export function parseStatusText(
  mode: EditingMode,
  status: ParseStatus,
  currentText: string,
): string | null {
  if (mode === 'visual') return null;
  switch (status) {
    case 'parsing':
      return 'Parsing...';
    case 'success':
      return currentText === 'Parsing...' ? 'Idle' : null;
    case 'error':
      return 'Parse error';
    default:
      return null;
  }
}
