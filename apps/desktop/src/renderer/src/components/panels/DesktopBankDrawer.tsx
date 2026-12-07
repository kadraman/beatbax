import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { parse } from '@beatbax/engine/parser';
import { appendPattern } from '@beatbax/app-core/editor/pattern-editor-model';
import { buildBankModel, type BankModel } from '@beatbax/app-core/editor/bank-model';
import {
  duplicateDefinition,
  renameDefinition,
  deleteDefinition,
} from '@beatbax/app-core/editor/bank-definition-writeback';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';
import { setArrangeDrag, type ArrangeDragEvent } from '../../lib/arrangement-drag';

export interface DesktopBankDrawerHandle {
  update: (source: string, ast: unknown) => void;
  open: () => void;
  close: () => void;
  toggle: () => void;
  isOpen: () => boolean;
  /** True when the window is narrower than 1280 px (drawer overlays instead of pushing). */
  isOverlay: () => boolean;
  /** Close only when in overlay mode (a drop below 1280 px dismisses the drawer). */
  closeOnDrop: () => void;
  dispose: () => void;
}

interface DesktopBankDrawerProps {
  drawerRef: Ref<DesktopBankDrawerHandle>;
  getSource: () => string;
  getAst: () => unknown;
  onApplySource: (next: string, previous: string) => boolean | void;
  onOpenPattern: (name: string) => void;
  onPreviewPattern: (name: string) => void;
}

function freeName(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; n < 10000; n++) {
    const candidate = `${base}${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}_copy`;
}

function DesktopBankDrawer({
  drawerRef,
  getSource,
  getAst,
  onApplySource,
  onOpenPattern,
  onPreviewPattern,
}: DesktopBankDrawerProps): React.JSX.Element {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'patterns' | 'sequences'>('patterns');
  const [model, setModel] = useState<BankModel>({ patterns: [], sequences: [] });
  const [renaming, setRenaming] = useState<{ kind: 'pat' | 'seq'; name: string } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: 'pat' | 'seq'; name: string; usage: number } | null>(null);
  const openRef = useRef(open);
  openRef.current = open;
  const overlayQuery = '(max-width: 1279px)';
  const [overlay, setOverlay] = useState(() => window.matchMedia(overlayQuery).matches);
  const overlayRef = useRef(overlay);
  overlayRef.current = overlay;
  useEffect(() => {
    const mq = window.matchMedia(overlayQuery);
    const onChange = (event: MediaQueryListEvent) => setOverlay(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const update = useCallback((source: string, ast: unknown) => {
    setModel(buildBankModel(source, ast as never));
  }, []);

  const apply = (next: string) => {
    const source = getSource();
    if (onApplySource(next, source) === false) {
      setNotice('The text changed; reparse and try again.');
      return;
    }
    try {
      setModel(buildBankModel(next, parse(next) as never));
    } catch {
      /* parent reparse refreshes */
    }
  };

  const doNewPattern = () => {
    const source = getSource();
    const ast = getAst() as never;
    const taken = new Set(buildBankModel(source, ast).patterns.map((entry) => entry.name));
    const name = freeName('new_pat', taken);
    const result = appendPattern(source, name);
    if (!result.ok) {
      setNotice(result.reason ?? 'Could not create pattern.');
      return;
    }
    apply(result.nextSource);
    onOpenPattern(result.patternName);
  };

  const doDuplicate = (kind: 'pat' | 'seq', name: string) => {
    apply(duplicateDefinition(getSource(), getAst() as never, kind, name).nextSource);
  };
  const performDelete = (kind: 'pat' | 'seq', name: string) => {
    const res = deleteDefinition(getSource(), getAst() as never, kind, name);
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not delete.');
      setConfirmDelete(null);
      return;
    }
    setConfirmDelete(null);
    apply(res.nextSource);
  };
  const doDelete = (kind: 'pat' | 'seq', name: string, usage: number) => {
    if (usage > 0) {
      setConfirmDelete({ kind, name, usage });
      return;
    }
    performDelete(kind, name);
  };
  const commitRename = () => {
    if (!renaming) return;
    const res = renameDefinition(getSource(), getAst() as never, renaming.kind, renaming.name, renameValue.trim());
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not rename.');
      return;
    }
    apply(res.nextSource);
    setRenaming(null);
  };

  const filteredPatterns = model.patterns.filter((entry) => entry.name.toLowerCase().includes(query.toLowerCase()));
  const filteredSequences = model.sequences.filter((entry) => entry.name.toLowerCase().includes(query.toLowerCase()));

  useImperativeHandle(drawerRef, () => ({
    update,
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen((value) => !value),
    isOpen: () => openRef.current,
    isOverlay: () => overlayRef.current,
    closeOnDrop: () => {
      if (overlayRef.current) setOpen(false);
    },
    dispose: () => undefined,
  }), [update]);


  return (
    <>
      {open && overlay ? (
        <div className="bb-bank-drawer__scrim" aria-hidden="true" onClick={() => setOpen(false)} />
      ) : null}
      {open ? (
      <div className="bb-bank-drawer" role="complementary" aria-label="Banks">
      <div className="bb-bank-drawer__head">
        <span>Banks</span>
        <button type="button" aria-label="Close banks" onClick={() => setOpen(false)}>×</button>
      </div>
      <div className="bb-bank-drawer__controls">
        <div className="bb-bank-drawer__tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'patterns'} onClick={() => setTab('patterns')}>Patterns</button>
          <button type="button" role="tab" aria-selected={tab === 'sequences'} onClick={() => setTab('sequences')}>Sequences</button>
        </div>
        <input
          type="search"
          placeholder="Search…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search banks"
        />
        {tab === 'patterns' ? <button type="button" onClick={doNewPattern}>New</button> : null}
      </div>
      {notice ? <div className="bb-bank-drawer__notice">{notice}</div> : null}
      {confirmDelete ? (
        <div className="bb-bank-drawer__confirm" role="alertdialog" aria-label="Confirm deletion">
          <span>Delete {confirmDelete.kind} “{confirmDelete.name}” and its {confirmDelete.usage} reference{confirmDelete.usage === 1 ? '' : 's'}?</span>
          <button type="button" onClick={() => performDelete(confirmDelete.kind, confirmDelete.name)}>Delete</button>
          <button type="button" onClick={() => setConfirmDelete(null)}>Cancel</button>
        </div>
      ) : null}
      <div className="bb-bank-drawer__list">
        {(tab === 'patterns' ? filteredPatterns : filteredSequences).map((entry) => {
          const name = entry.name;
          const generated = entry.kind === 'sequence' && entry.generated;
          const silence = entry.kind === 'pattern' && entry.silence;
          const kind = entry.kind === 'pattern' ? 'pat' : 'seq';
          return (
            <div key={`${entry.kind}:${name}`} className="bb-bank-drawer__item">
              {renaming?.kind === kind && renaming.name === name ? (
                <>
                  <input value={renameValue} onChange={(event) => setRenameValue(event.target.value)} autoFocus />
                  <button type="button" onClick={commitRename}>OK</button>
                  <button type="button" onClick={() => setRenaming(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    className="bb-bank-drawer__item-name"
                    draggable={!generated}
                    onClick={() => { if (entry.kind === 'pattern') onOpenPattern(name); }}
                    onDragStart={(event: ArrangeDragEvent) => {
                      if (generated) return;
                      setArrangeDrag(event, { kind: 'bank', item: entry.kind === 'pattern' ? 'pat' : 'seq', name });
                    }}
                    title={entry.kind === 'pattern' ? 'Edit pattern · drag onto a lane' : generated ? undefined : 'Drag onto a Song page role'}
                  >
                    {name}
                    {silence ? <span className="bb-bank-drawer__silence"> silence</span> : null}
                    {generated ? <span className="bb-bank-drawer__generated"> generated</span> : null}
                  </button>
                  <span className="bb-bank-drawer__usage">{entry.usageCount > 0 ? `Used ×${entry.usageCount}` : 'Unused'}</span>
                  <button type="button" onClick={() => onPreviewPattern(name)} title="Preview">▶</button>
                  <button type="button" onClick={() => { setRenaming({ kind, name }); setRenameValue(name); }}>Rename</button>
                  <button type="button" onClick={() => doDuplicate(kind, name)}>Duplicate</button>
                  <button type="button" onClick={() => doDelete(kind, name, entry.usageCount)}>Delete</button>
                </>
              )}
            </div>
          );
        })}
      </div>
      </div>
      ) : (
      <button
        type="button"
        className="bb-bank-drawer__rail"
        onClick={() => setOpen(true)}
        aria-label="Open banks"
        title="Open banks (Ctrl/Cmd+B)"
      >
        Banks
      </button>
      )}
    </>
  );
}

export function createDesktopBankDrawer(
  container: HTMLElement,
  options: Omit<DesktopBankDrawerProps, 'drawerRef'>,
): DesktopBankDrawerHandle {
  const handleRef: { current: DesktopBankDrawerHandle | null } = { current: null };
  const root = mountReactRoot(container);
  root.render(
    <DesktopBankDrawer
      drawerRef={(handle) => { handleRef.current = handle; }}
      getSource={options.getSource}
      getAst={options.getAst}
      onApplySource={options.onApplySource}
      onOpenPattern={options.onOpenPattern}
      onPreviewPattern={options.onPreviewPattern}
    />,
  );
  return {
    update: (source, ast) => handleRef.current?.update(source, ast),
    open: () => handleRef.current?.open(),
    close: () => handleRef.current?.close(),
    toggle: () => handleRef.current?.toggle(),
    isOpen: () => handleRef.current?.isOpen() ?? false,
    isOverlay: () => handleRef.current?.isOverlay() ?? false,
    closeOnDrop: () => handleRef.current?.closeOnDrop(),
    dispose: () => unmountReactRoot(container, root),
  };
}
