/**
 * AppBar — the seamless 46 px application bar (feature 122, FR-016 /
 * ux-standard.md §3.1a, component-guidelines.md §1.16).
 *
 * One row hosts the toolbar (features/toolbar) on the left and a cut-down
 * transport strip (features/transport) on the right, in BOTH Visual and Code
 * mode. The strip is the same transport component — no duplicated controls —
 * visually cut down by app-bar.css (play/pause/stop/apply/live/loop + BPM LCD +
 * beat LED; nudge/rec/vol/LCD readouts hidden).
 *
 * The shell provides #bb-toolbar-host; this module builds the two slots inside
 * it and hands them to the existing factories, so every handle API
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
  root.setAttribute('role', 'toolbar');
  root.setAttribute('aria-label', 'Application');

  const mainSlot = document.createElement('div');
  mainSlot.className = 'bb-app-bar__main';
  mainSlot.id = 'bb-app-bar-main';

  // The Visual|Code mode switch lives in the app bar next to the transport
  // strip, matching the single-row topbar in the 01-sequence-page mockup.
  const modeSlot = document.createElement('div');
  modeSlot.className = 'bb-app-bar__mode';
  modeSlot.id = 'bb-app-bar-mode';

  const transportSlot = document.createElement('div');
  transportSlot.className = 'bb-app-bar__transport';
  transportSlot.id = 'bb-app-bar-transport';
  transportSlot.setAttribute('aria-label', 'Transport');

  root.append(mainSlot, modeSlot, transportSlot);
  host.appendChild(root);
  return { root, mainSlot, modeSlot, transportSlot };
}
