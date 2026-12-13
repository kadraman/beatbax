import { useCallback, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Button } from '../../design-system';

import './DesktopPageSwitcher.css';

import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';
import {
  VISUAL_PAGES,
  VISUAL_PAGE_LABELS,
  type VisualPage,
} from '@beatbax/app-core/utils/visual-page';

export interface DesktopPageSwitcherHandle {
  setPage: (page: VisualPage) => void;
  getPage: () => VisualPage;
  dispose: () => void;
}

interface DesktopPageSwitcherProps {
  initialPage: VisualPage;
  switcherRef: Ref<DesktopPageSwitcherHandle>;
  onPageChange?: (page: VisualPage) => void;
}

function DesktopPageSwitcher({
  initialPage,
  switcherRef,
  onPageChange,
}: DesktopPageSwitcherProps): React.JSX.Element {
  const [page, setPage] = useState<VisualPage>(initialPage);
  const pageRef = useRef(page);
  pageRef.current = page;

  const select = useCallback((next: VisualPage) => {
    if (next === pageRef.current) return;
    pageRef.current = next;
    setPage(next);
    onPageChange?.(next);
  }, [onPageChange]);

  useImperativeHandle(switcherRef, () => ({
    setPage: select,
    getPage: () => pageRef.current,
    dispose: () => undefined,
  }), [select]);

  return (
    <div className="bb-visual-pages" role="tablist" aria-label="Visual pages">
      {VISUAL_PAGES.map((id) => (
        <Button
          key={id}
          type="button"
          role="tab"
          aria-selected={page === id}
          aria-label={VISUAL_PAGE_LABELS[id]}
          variant="ghost"
          size="sm"
          className={`bb-visual-pages__tab${page === id ? ' bb-visual-pages__tab--active' : ''}`}
          onClick={() => select(id)}
        >
          {VISUAL_PAGE_LABELS[id]}
        </Button>
      ))}
    </div>
  );
}

export function createDesktopPageSwitcher(
  container: HTMLElement,
  options: { initialPage: VisualPage; onPageChange?: (page: VisualPage) => void } = { initialPage: 'sequence' },
): DesktopPageSwitcherHandle {
  const handleRef: { current: DesktopPageSwitcherHandle | null } = { current: null };
  // React mounts asynchronously; remember a page requested before the ref
  // attaches so it is neither lost nor misreported by getPage().
  let pendingPage: VisualPage | null = null;
  const root = mountReactRoot(container);
  root.render(
    <DesktopPageSwitcher
      initialPage={options.initialPage}
      onPageChange={options.onPageChange}
      switcherRef={(handle) => {
        handleRef.current = handle;
        if (handle && pendingPage != null) {
          const pending = pendingPage;
          pendingPage = null;
          handle.setPage(pending);
        }
      }}
    />,
  );
  const dispose = () => unmountReactRoot(container, root);
  return {
    setPage: (page) => {
      if (handleRef.current) handleRef.current.setPage(page);
      else pendingPage = page;
    },
    getPage: () => handleRef.current?.getPage() ?? pendingPage ?? options.initialPage,
    dispose,
  };
}
