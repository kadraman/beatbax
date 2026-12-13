/**
 * AppBar — the seamless chrome below the title bar (feature 122, FR-016 /
 * ux-standard.md §3.1a, component-guidelines.md §1.16).
 *
 * TWO rows, in BOTH Visual and Code mode:
 *   row 1 — the app toolbar (features/toolbar), full width;
 *   row 2 — the Visual|Code mode switch on the left, then the FULL transport
 *           bar (features/transport) filling the rest of the row. The
 *           transport is the same component with all its controls (BPM LCD +
 *           nudge, readouts, play/pause/stop/apply/live/loop/record/rewind,
 *           volume); no cut-down strip.
 *
 * The shell provides #bb-toolbar-host; this module builds the slots inside it
 * and hands them to the existing factories, so every handle API
 * (DesktopToolbarHandle / DesktopTransportBarHandle) keeps working unchanged.
 */
import './app-bar.css';

export interface AppBarSlots {
  root: HTMLDivElement;
  mainSlot: HTMLDivElement;
  modeSlot: HTMLDivElement;
  transportSlot: HTMLDivElement;
}

export function mountAppBarChrome(host: HTMLElement): AppBarSlots {
  host.classList.add('bb-app-bar-host');

  const root = document.createElement('div');
  root.className = 'bb-app-bar';

  const toolbarRow = document.createElement('div');
  toolbarRow.className = 'bb-app-bar__row bb-app-bar__row--toolbar';
  toolbarRow.setAttribute('role', 'toolbar');
  toolbarRow.setAttribute('aria-label', 'Application');

  const mainSlot = document.createElement('div');
  mainSlot.className = 'bb-app-bar__main';
  mainSlot.id = 'bb-app-bar-main';
  toolbarRow.appendChild(mainSlot);

  const transportRow = document.createElement('div');
  transportRow.className = 'bb-app-bar__row bb-app-bar__row--transport';

  // The Visual|Code mode switch sits at the left of the transport row,
  // immediately next to the transport controls.
  const modeSlot = document.createElement('div');
  modeSlot.className = 'bb-app-bar__mode';
  modeSlot.id = 'bb-app-bar-mode';

  const transportSlot = document.createElement('div');
  transportSlot.className = 'bb-app-bar__transport';
  transportSlot.id = 'bb-app-bar-transport';
  transportSlot.setAttribute('aria-label', 'Transport');

  transportRow.append(modeSlot, transportSlot);
  root.append(toolbarRow, transportRow);
  host.appendChild(root);
  return { root, mainSlot, modeSlot, transportSlot };
}
