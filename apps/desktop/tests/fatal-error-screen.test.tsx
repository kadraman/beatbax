/**
 * SC-006 dogfood: features/fatal-error built strictly per agent-rules.md —
 * barrel import, co-located token-only CSS, role=alert + focus management.
 */
import { act } from 'react';
import { createRoot } from 'react-dom/client';

import { FatalErrorScreen } from '../src/renderer/src/features/fatal-error/FatalErrorScreen';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('FatalErrorScreen (feature 122 dogfood, SC-006)', () => {
  it('renders role=alert with the error message, focuses the heading, and uses the Button primitive', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => {
      root.render(<FatalErrorScreen error={new Error('boom: engine exploded')} />);
    });

    const alert = host.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert!.className).toBe('bb-fatal');
    expect(host.querySelector('.bb-fatal__message')?.textContent).toBe('boom: engine exploded');

    const heading = host.querySelector('.bb-fatal__heading') as HTMLHeadingElement;
    expect(document.activeElement).toBe(heading);

    const btn = host.querySelector('.bb-fatal__actions button') as HTMLButtonElement;
    expect(btn.className).toContain('bb-btn');
    expect(btn.textContent).toBe('Open logs folder');

    await act(async () => {
      root.unmount();
    });
    host.remove();
  });
});
