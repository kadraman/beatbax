import { act } from 'react';

import { createDesktopPageSwitcher } from '../src/renderer/src/components/workspace/DesktopPageSwitcher';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('DesktopPageSwitcher pending page (review #290 finding 8)', () => {
  it('keeps a setPage issued before the component mounts and applies it once mounted', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onPageChange = jest.fn();

    // createDesktopPageSwitcher returns before React has committed the tree, so
    // the imperative handle ref is not attached yet when setPage is called.
    const switcher = createDesktopPageSwitcher(container, { initialPage: 'sequence', onPageChange });
    switcher.setPage('mix');
    expect(switcher.getPage()).toBe('mix');

    await act(async () => { /* flush the scheduled mount */ });

    expect(switcher.getPage()).toBe('mix');
    expect(onPageChange).toHaveBeenCalledWith('mix');
    expect(container.querySelector('.bb-visual-pages__tab--active')?.getAttribute('aria-label')).toBe('Mix');

    await act(async () => switcher.dispose());
    container.remove();
  });
});
