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

  const transportSlot = document.createElement('div');
  transportSlot.className = 'bb-app-bar__transport';
  transportSlot.id = 'bb-app-bar-transport';
  transportSlot.setAttribute('aria-label', 'Transport');

  root.append(mainSlot, transportSlot);
  host.appendChild(root);
  return { root, mainSlot, transportSlot };
}
