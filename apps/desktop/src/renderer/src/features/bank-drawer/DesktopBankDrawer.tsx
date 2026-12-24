import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { parse } from '@beatbax/engine/parser';
import { appendPattern } from '@beatbax/app-core/editor/pattern-editor-model';
import { buildBankModel, resolveBankAst, type BankModel } from '@beatbax/app-core/editor/bank-model';
import { downsample, rawContour } from '@beatbax/app-core/editor/song-page-model';
import { bankFocusForPage, type BankDrawerFocus, type VisualPage } from '@beatbax/app-core/utils/visual-page';
import {
  duplicateDefinition,
  renameDefinition,
  deleteDefinition,
} from '@beatbax/app-core/editor/bank-definition-writeback';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';
import { icon } from '../../utils/icons';
import { setArrangeDrag, type ArrangeDragEvent } from '../../lib/arrangement-drag';
import { getChannelColor } from '@beatbax/ui-tokens/channel-meta';

export interface DesktopBankDrawerHandle {
  update: (source: string, ast: unknown) => void;
  /** Song lists sequences; Sequence and Pattern list patterns. */
  setContext: (page: VisualPage) => void;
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
  initialPage?: VisualPage;
  getSource: () => string;
  getAst: () => unknown;
  onApplySource: (next: string, previous: string) => boolean | void;
  onOpenPattern: (name: string) => void;
  onPreviewPattern: (name: string) => void;
}

function BankIconButton({
  label,
  name,
  onClick,
  disabled,
}: {
  label: string;
  name: string;
  onClick: () => void;
  disabled?: boolean;
}): React.JSX.Element {
  return (
    <button
      type="button"
      className="bb-bank-drawer__icon-btn"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      dangerouslySetInnerHTML={{ __html: icon(name, 'bb-bank-drawer__glyph') }}
    />
  );
}

function freeName(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; n < 10000; n++) {
    const candidate = `${base}${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}_copy`;
}

/**
 * Spec 126 T012: map each pattern name to the first channel that consumes it
 * (presentation only — patterns stay channel-agnostic). Walks channel roots
 * the same way bank-model's channelRoots does: seqSpecTokens or channel.pat,
 * then one level into each referenced sequence's items.
 */
function firstConsumerByPattern(ast: unknown): Map<string, number> {
  const out = new Map<string, number>();
  if (!ast || typeof ast !== 'object') return out;
  const a = ast as {
    channels?: Array<{ id: number; pat?: string | string[] } & { seqSpecTokens?: string[] }>;
    sequenceItems?: Record<string, Array<{ name: string }>>;
    seqs?: Record<string, string[]>;
    pats?: Record<string, string[]>;
    patternEvents?: Record<string, unknown>;
  };
  const isPattern = (name: string): boolean =>
    !!a.patternEvents?.[name] || !!a.pats?.[name];
  const claim = (name: string, channelId: number): void => {
    if (!out.has(name)) out.set(name, channelId);
  };
  for (const channel of a.channels ?? []) {
    const tokens: string[] = Array.isArray(channel.seqSpecTokens)
      ? channel.seqSpecTokens
      : typeof channel.pat === 'string'
        ? channel.pat.split(/[\s,]+/).filter(Boolean)
        : Array.isArray(channel.pat)
          ? channel.pat
          : [];
    for (const token of tokens) {
      const base = token.trim().split(':')[0]!.split(/\s*\*\s*\d+$/)[0]!.trim();
      if (!base) continue;
      if (isPattern(base)) {
        claim(base, channel.id);
        continue;
      }
      const items = a.sequenceItems?.[base]
        ? a.sequenceItems[base]!.map((item) => item.name)
        : (a.seqs?.[base] ?? []).map((t) => String(t).split(':')[0]!.trim());
      for (const item of items) {
        if (item && isPattern(item)) claim(item, channel.id);
      }
    }
  }
  return out;
}

/**
 * Spec 126 T012: pitch-contour mini-strip per mockup 01 (amended vocabulary,
 * decision 2026-12 "pitch contour everywhere"): a compact piano-roll preview
 * of a pattern — bar height encodes the note's pitch normalized within the
 * pattern's own range, drum/instrument tokens sit mid-height, rests are gaps.
 * Same contour contract as the Song-page clips (song-page-model.ts).
 * Presentation only; reads the already-parsed AST, no model change.
 */
function MiniStrip({
  ast,
  patternName,
}: {
  ast: unknown;
  patternName: string;
}): React.JSX.Element | null {
  const samples = useMemo(() => {
    try {
      const events = (ast as { patternEvents?: Record<string, Array<Record<string, unknown>>> } | null)
        ?.patternEvents?.[patternName];
      if (!events || !Array.isArray(events)) return null;
      const contour = downsample(rawContour(events as never), 36);
      // An all-rest (silence) pattern has no visible bars; the item's silence
      // hatch + tag carry the state instead.
      return contour.some((s) => s >= 0) ? contour : null;
    } catch {
      return null;
    }
  }, [ast, patternName]);

  if (!samples || samples.length === 0) return null;
  return (
    <div className="bb-bank-drawer__mini" aria-hidden="true">
      {samples.map((sample, i) => (
        <i
          key={i}
          style={{ height: `${sample < 0 ? 0 : Math.max(15, Math.round(sample * 100))}%` }}
        />
      ))}
    </div>
  );
}

function DesktopBankDrawer({
  drawerRef,
  initialPage = 'sequence',
  getSource,
  getAst,
  onApplySource,
  onOpenPattern,
  onPreviewPattern,
}: DesktopBankDrawerProps): React.JSX.Element {
  // The drawer starts closed (US3: "when the user opens the bank drawer"); at
  // overlay widths an open drawer would show a full-screen scrim on startup.
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [focus, setFocus] = useState<BankDrawerFocus>(() => bankFocusForPage(initialPage));
  // Spec 133 T013: Song-focus segmented source control (mockup 02).
  const [songSourceView, setSongSourceView] = useState<'sequences' | 'patterns'>('sequences');
  const [model, setModel] = useState<BankModel>({ patterns: [], sequences: [] });
  // Spec 126 T012: pattern name → first-consumer channel colour (presentation
  // only; the model itself is untouched — spec decision 11).
  const [patternChannelColor, setPatternChannelColor] = useState<Map<string, string>>(new Map());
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
    const parsed = resolveBankAst(source, ast);
    if (!parsed) {
      if (!source.trim()) {
        setModel({ patterns: [], sequences: [] });
        setPatternChannelColor(new Map());
      }
      return;
    }
    setModel(buildBankModel(source, parsed));
    // Spec 126 T012: --bb-channel per pattern from its first consuming
    // channel (getChannelColor — the FR-014 single source, no local palette).
    const chip = (parsed as { chip?: string }).chip ?? 'gameboy';
    const colors = new Map<string, string>();
    for (const [name, channelId] of firstConsumerByPattern(parsed)) {
      colors.set(name, getChannelColor(chip, channelId));
    }
    setPatternChannelColor(colors);
  }, []);

  const refreshFromEditor = useCallback(() => {
    update(getSource(), getAst());
  }, [getAst, getSource, update]);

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

  const authoredAst = () => resolveBankAst(getSource(), getAst());

  const doNewPattern = () => {
    const source = getSource();
    const ast = authoredAst();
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
    const ast = authoredAst();
    if (!ast) return;
    apply(duplicateDefinition(getSource(), ast, kind, name).nextSource);
  };
  const performDelete = (kind: 'pat' | 'seq', name: string) => {
    const ast = authoredAst();
    if (!ast) return;
    const res = deleteDefinition(getSource(), ast, kind, name);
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
    const ast = authoredAst();
    if (!ast) return;
    const res = renameDefinition(getSource(), ast, renaming.kind, renaming.name, renameValue.trim());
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
    setContext: (page) => {
      setFocus(bankFocusForPage(page));
      refreshFromEditor();
    },
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen((value) => !value),
    isOpen: () => openRef.current,
    isOverlay: () => overlayRef.current,
    closeOnDrop: () => {
      if (overlayRef.current) setOpen(false);
    },
    dispose: () => undefined,
  }), [refreshFromEditor, update]);


  return (
    <>
      {open && overlay ? (
        <div className="bb-bank-drawer__scrim" aria-hidden="true" onClick={() => setOpen(false)} />
      ) : null}
      {open ? (
      <div className={`bb-bank-drawer${overlay ? ' bb-bank-drawer--overlay' : ''}`} role="complementary" aria-label="Banks">
      <div className="bb-bank-drawer__head">
        <span className="bb-bank-drawer__title">Banks</span>
        <button
          type="button"
          className="bb-bank-drawer__close"
          aria-label="Close banks"
          title="Close banks"
          onClick={() => setOpen(false)}
          dangerouslySetInnerHTML={{ __html: icon('x-mark', 'bb-bank-drawer__glyph') }}
        />
      </div>
      <div className="bb-bank-drawer__controls">
        {focus === 'none' ? (
          <p className="bb-bank-drawer__empty">Instrument and Mix have no bank. Switch to Song, Sequence, or Pattern.</p>
        ) : focus === 'sequences' ? (
          <>
            {/* Spec 133 T013: mockup-02 segmented source control (Song focus) */}
            <div className="bb-bank-drawer__segmented" role="tablist" aria-label="Bank source">
              <button
                type="button"
                role="tab"
                aria-selected={songSourceView === 'sequences'}
                className={`bb-bank-drawer__segment${songSourceView === 'sequences' ? ' is-active' : ''}`}
                onClick={() => setSongSourceView('sequences')}
              >
                Sequences · {model.sequences.length}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={songSourceView === 'patterns'}
                className={`bb-bank-drawer__segment${songSourceView === 'patterns' ? ' is-active' : ''}`}
                onClick={() => setSongSourceView('patterns')}
              >
                Patterns → sequence
              </button>
            </div>
            <div className="bb-bank-drawer__hint-text">
              Dropping a pattern onto a role creates a sequence; roles never contain bare patterns.
            </div>
            <div className="bb-bank-drawer__search-row">
              <input
                type="search"
                placeholder={songSourceView === 'sequences' ? 'Search sequences…' : 'Search patterns…'}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={songSourceView === 'sequences' ? 'Search sequences' : 'Search patterns'}
              />
            </div>
          </>
        ) : (
          <>
            <div className="bb-bank-drawer__context">{`Patterns · ${model.patterns.length}`}</div>
            <div className="bb-bank-drawer__search-row">
              <input
                type="search"
                placeholder="Search patterns…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label="Search patterns"
              />
              <BankIconButton label="New pattern" name="plus" onClick={doNewPattern} />
            </div>
            <div className="bb-bank-drawer__hint-text">
              {overlay ? 'Drop inserts between blocks. Escape or Close returns focus to Banks.' : 'Pinned — drag a pattern onto a lane.'}
            </div>
          </>
        )}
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
        {/* Spec 133 T013: Song focus — Authored group title (mockup 02) */}
        {focus === 'sequences' && songSourceView === 'sequences' && filteredSequences.some((entry) => !entry.generated) ? (
          <div className="bb-bank-drawer__group-title"><span>Authored</span></div>
        ) : null}
        {(focus === 'patterns'
          ? filteredPatterns
          : focus === 'sequences'
            ? songSourceView === 'sequences'
              ? filteredSequences.filter((entry) => !entry.generated)
              : filteredPatterns
            : []).map((entry) => {
          const name = entry.name;
          const generated = entry.kind === 'sequence' && entry.generated;
          const silence = entry.kind === 'pattern' && entry.silence;
          const kind = entry.kind === 'pattern' ? 'pat' : 'seq';
          const channelColor = entry.kind === 'pattern' ? patternChannelColor.get(name) : undefined;
          return (
            <div
              key={`${entry.kind}:${name}`}
              className={`bb-bank-drawer__item${silence ? ' is-silence' : ''}${generated ? ' is-generated' : ''}`}
              style={channelColor ? { ['--bb-channel' as string]: channelColor } : undefined}
              draggable={!generated && !(renaming?.kind === kind && renaming.name === name)}
              title={generated ? 'Generated sequence' : entry.kind === 'pattern' ? 'Drag onto a lane · double-click to edit' : 'Drag onto a Song page role'}
              onDoubleClick={() => { if (entry.kind === 'pattern') onOpenPattern(name); }}
              onDragStart={(event: ArrangeDragEvent) => {
                if (generated) return;
                setArrangeDrag(event, { kind: 'bank', item: entry.kind === 'pattern' ? 'pat' : 'seq', name });
              }}
            >
              {renaming?.kind === kind && renaming.name === name ? (
                <div className="bb-bank-drawer__rename">
                  <input
                    value={renameValue}
                    aria-label={`Rename ${name}`}
                    onChange={(event) => setRenameValue(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') commitRename();
                      if (event.key === 'Escape') setRenaming(null);
                    }}
                    autoFocus
                  />
                  <BankIconButton label="Rename" name="check-circle" onClick={commitRename} />
                  <BankIconButton label="Cancel rename" name="x-mark" onClick={() => setRenaming(null)} />
                </div>
              ) : (
                <>
                  <div className="bb-bank-drawer__item-row">
                    <span className="bb-bank-drawer__item-name">{name}</span>
                    {focus === 'sequences' ? (
                      <span className="bb-bank-drawer__item-tag">{entry.kind === 'pattern' ? 'pat' : 'seq'}</span>
                    ) : null}
                    {silence ? <span className="bb-bank-drawer__item-tag">silence</span> : null}
                    {generated ? <span className="bb-bank-drawer__item-tag">generated</span> : null}
                    {entry.usageCount === 0 ? (
                      <span className="bb-bank-drawer__item-tag bb-bank-drawer__item-tag--unused">Unused</span>
                    ) : null}
                    <span className="bb-bank-drawer__item-meta">
                      {entry.kind === 'pattern' && entry.lengthSteps > 0 ? `${entry.lengthSteps} st · ` : ''}×{entry.usageCount}
                    </span>
                    <div className="bb-bank-drawer__item-actions">
                      <BankIconButton label="Preview" name="play" onClick={() => onPreviewPattern(name)} />
                      {generated ? null : (
                        <>
                          <BankIconButton label="Rename" name="pencil" onClick={() => { setRenaming({ kind, name }); setRenameValue(name); }} />
                          <BankIconButton label="Duplicate" name="document-duplicate" onClick={() => doDuplicate(kind, name)} />
                          <BankIconButton label="Delete" name="trash" onClick={() => doDelete(kind, name, entry.usageCount)} />
                        </>
                      )}
                    </div>
                  </div>
                  {entry.kind === 'pattern' && entry.lengthSteps > 0 ? (
                    <MiniStrip ast={authoredAst()} patternName={name} />
                  ) : null}
                </>
              )}
            </div>
          );
        })}
        {/* Spec 133 T013: Generated-from-sections group (mockup 02) — always visible
         * in Song focus sequences view, read-only tagged `generated`. */}
        {focus === 'sequences' && songSourceView === 'sequences' && filteredSequences.some((entry) => entry.generated) ? (
          <div className="bb-bank-drawer__group-title"><span>Generated from sections</span></div>
        ) : null}
        {focus === 'sequences' && songSourceView === 'sequences' ? filteredSequences.filter((entry) => entry.generated).map((entry) => (
          <div key={`seq:${entry.name}`} className="bb-bank-drawer__item is-generated" title="Compiled from a section role — read-only">
            <div className="bb-bank-drawer__item-row">
              <span className="bb-bank-drawer__item-name">{entry.name}</span>
              <span className="bb-bank-drawer__item-tag">generated</span>
            </div>
          </div>
        )) : null}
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
  flushSync(() => {
    root.render(
      <DesktopBankDrawer
        drawerRef={(handle) => { handleRef.current = handle; }}
        initialPage={options.initialPage}
        getSource={options.getSource}
        getAst={options.getAst}
        onApplySource={options.onApplySource}
        onOpenPattern={options.onOpenPattern}
        onPreviewPattern={options.onPreviewPattern}
      />,
    );
  });
  return {
    update: (source, ast) => handleRef.current?.update(source, ast),
    setContext: (page) => handleRef.current?.setContext(page),
    open: () => handleRef.current?.open(),
    close: () => handleRef.current?.close(),
    toggle: () => handleRef.current?.toggle(),
    isOpen: () => handleRef.current?.isOpen() ?? false,
    isOverlay: () => handleRef.current?.isOverlay() ?? false,
    closeOnDrop: () => handleRef.current?.closeOnDrop(),
    dispose: () => unmountReactRoot(container, root),
  };
}
