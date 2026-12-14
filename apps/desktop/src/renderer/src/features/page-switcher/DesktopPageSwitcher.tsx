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
  /** Pages are only actionable in Visual mode; in Code mode the tabs stay
   *  visible but disabled (ux-standard.md §3.1 row 3). */
  setEnabled: (enabled: boolean) => void;
  dispose: () => void;
}

interface DesktopPageSwitcherProps {
  initialPage: VisualPage;
  initialEnabled: boolean;
  switcherRef: Ref<DesktopPageSwitcherHandle>;
  onPageChange?: (page: VisualPage) => void;
}

function DesktopPageSwitcher({
  initialPage,
  initialEnabled,
  switcherRef,
  onPageChange,
}: DesktopPageSwitcherProps): React.JSX.Element {
  const [page, setPage] = useState<VisualPage>(initialPage);
  const pageRef = useRef(page);
  pageRef.current = page;
  const [enabled, setEnabled] = useState(initialEnabled);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const onPageChangeRef = useRef(onPageChange);
  onPageChangeRef.current = onPageChange;

  // User clicks are gated on enabled; the imperative setPage always applies
  // and reports (the workspace uses it to reflect the remembered page).
  const select = useCallback((next: VisualPage) => {
    if (!enabledRef.current || next === pageRef.current) return;
    pageRef.current = next;
    setPage(next);
    onPageChangeRef.current?.(next);
  }, []);

  useImperativeHandle(switcherRef, () => ({
    setPage: (next) => {
      if (next === pageRef.current) return;
      pageRef.current = next;
      setPage(next);
      onPageChangeRef.current?.(next);
    },
    getPage: () => pageRef.current,
    setEnabled: (next) => {
      enabledRef.current = next;
      setEnabled(next);
    },
    dispose: () => undefined,
  }), []);

  return (
    <div className="bb-visual-pages" role="tablist" aria-label="Visual pages" aria-disabled={!enabled}>
      {VISUAL_PAGES.map((id, index) => (
        <Button
          key={id}
          type="button"
          role="tab"
          aria-selected={page === id}
          aria-label={`${index + 1} ${VISUAL_PAGE_LABELS[id]}`}
          variant="ghost"
          size="sm"
          disabled={!enabled}
          className={`bb-visual-pages__tab${page === id ? ' bb-visual-pages__tab--active' : ''}`}
          onClick={() => select(id)}
        >
          <span className="bb-visual-pages__num" aria-hidden="true">{index + 1}</span>
          {' '}
          {VISUAL_PAGE_LABELS[id]}
        </Button>
      ))}
    </div>
  );
}

export function createDesktopPageSwitcher(
  container: HTMLElement,
  options: {
    initialPage: VisualPage;
    initialEnabled?: boolean;
    onPageChange?: (page: VisualPage) => void;
  } = { initialPage: 'sequence' },
): DesktopPageSwitcherHandle {
  const handleRef: { current: DesktopPageSwitcherHandle | null } = { current: null };
  // React mounts asynchronously; remember a page requested before the ref
  // attaches so it is neither lost nor misreported by getPage().
  let pendingPage: VisualPage | null = null;
  let pendingEnabled: boolean | null = null;
  const root = mountReactRoot(container);
  root.render(
    <DesktopPageSwitcher
      initialPage={options.initialPage}
      initialEnabled={options.initialEnabled ?? true}
      onPageChange={options.onPageChange}
      switcherRef={(handle) => {
        handleRef.current = handle;
        if (handle && pendingPage != null) {
          const pending = pendingPage;
          pendingPage = null;
          handle.setPage(pending);
        }
        if (handle && pendingEnabled != null) {
          const pending = pendingEnabled;
          pendingEnabled = null;
          handle.setEnabled(pending);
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
    setEnabled: (enabled) => {
      if (handleRef.current) handleRef.current.setEnabled(enabled);
      else pendingEnabled = enabled;
    },
    dispose,
  };
}
