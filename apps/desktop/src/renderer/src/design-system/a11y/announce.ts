/**
 * announce — screen-reader announcements via a shared aria-live region
 * (feature 122, component-guidelines.md §2: status changes are announced).
 * polite by default; 'assertive' maps to role="alert".
 */

let region: HTMLElement | null = null;

function ensureRegion(assertive: boolean): HTMLElement {
  if (region && region.getAttribute('aria-live') === (assertive ? 'assertive' : 'polite')) return region;
  region = document.createElement('div');
  region.setAttribute('aria-live', assertive ? 'assertive' : 'polite');
  region.setAttribute('role', assertive ? 'alert' : 'status');
  region.className = 'bb-visually-hidden';
  document.body.appendChild(region);
  return region;
}

export function announce(message: string, assertive = false): void {
  const el = ensureRegion(assertive);
  // clear then set so repeated identical messages are re-announced
  el.textContent = '';
  window.setTimeout(() => {
    el.textContent = message;
  }, 30);
}
