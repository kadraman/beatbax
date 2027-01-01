/**
 * AppBar — the seamless chrome below the title bar (feature 122, FR-016 /
 * ux-standard.md §3.1a, component-guidelines.md §1.16).
 *
 * TWO rows, in BOTH Visual and Code mode:
 *   row 1 — the app toolbar (features/toolbar), full width;
 *   row 2 — the Visual|Code mode switch on the left, then the page switcher
 *           (features/page-switcher, Visual mode only — ux-standard.md §3.1
 *           row 3 / mockup 01 topbar), then the cut-down transport strip
 *           (features/transport, spec 125 / mockup 13) filling the rest of
 *           the row. The strip is the same component in both modes.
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
  pageSlot: HTMLDivElement;
  errorSlot: HTMLDivElement;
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
  // immediately next to the page switcher (ux-standard.md §3.1 row 3:
  // "[Visual|Code] pages 1–5 · spacer · transport…").
  const modeSlot = document.createElement('div');
  modeSlot.className = 'bb-app-bar__mode';
  modeSlot.id = 'bb-app-bar-mode';

  // The page switcher (Song/Sequence/Pattern/Instrument/Mix) lives in the
  // transport row too, between the mode switch and the transport controls;
  // CSS hides it in Code mode (the row keeps just the mode switch).
  const pageSlot = document.createElement('div');
  pageSlot.className = 'bb-app-bar__pages';
  pageSlot.id = 'bb-app-bar-pages';

  // Spec 135 FR-001: the parse-error chip mounts here, between the page
  // switcher and the transport strip. Visible in both modes (the app bar is
  // mode-independent); the chip itself hides when the last parse succeeded.
  const errorSlot = document.createElement('div');
  errorSlot.className = 'bb-app-bar__errors';
  errorSlot.id = 'bb-app-bar-errors';

  const transportSlot = document.createElement('div');
  transportSlot.className = 'bb-app-bar__transport';
  transportSlot.id = 'bb-app-bar-transport';
  transportSlot.setAttribute('aria-label', 'Transport');

  transportRow.append(modeSlot, pageSlot, errorSlot, transportSlot);
  root.append(toolbarRow, transportRow);
  host.appendChild(root);
  return { root, mainSlot, modeSlot, pageSlot, errorSlot, transportSlot };
}
