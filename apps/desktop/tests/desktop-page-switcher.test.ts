import { act } from 'react';

import { createDesktopPageSwitcher } from '../src/renderer/src/features/page-switcher/DesktopPageSwitcher';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('DesktopPageSwitcher pending page (review #290 finding 8)', () => {
  it('keeps a setPage issued before the component mounts and applies it once mounted', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onPageChange = jest.fn();

    // createDesktopPageSwitcher returns before React has committed the tree, so
    // the imperative handle ref is not attached yet when setPage is called. The
    // creation still has to happen inside act (IS_REACT_ACT_ENVIRONMENT is on),
    // so setPage runs in the same act scope, before the mount is flushed.
    let switcher!: ReturnType<typeof createDesktopPageSwitcher>;
    let pageAtCallTime: string | undefined;
    await act(async () => {
      switcher = createDesktopPageSwitcher(container, { initialPage: 'sequence', onPageChange });
      switcher.setPage('mix');
      pageAtCallTime = switcher.getPage(); // pre-commit: served from the pending slot
    });
    expect(pageAtCallTime).toBe('mix');

    expect(switcher.getPage()).toBe('mix');
    expect(onPageChange).toHaveBeenCalledWith('mix');
    expect(container.querySelector('.bb-visual-pages__tab--active')?.getAttribute('aria-label')).toBe('5 Mix');

    await act(async () => switcher.dispose());
    container.remove();
  });
});
