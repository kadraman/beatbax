import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { parse } from '@beatbax/engine/parser';
import { serializeInstrument } from '@beatbax/engine';
import { appendPattern } from '@beatbax/app-core/editor/pattern-editor-model';
import { buildBankModel, resolveBankAst, type BankModel } from '@beatbax/app-core/editor/bank-model';
import { downsample, rawContour } from '@beatbax/app-core/editor/song-page-model';
import { bankGroupsForPage, type BankDrawerGroup, type VisualPage } from '@beatbax/app-core/utils/visual-page';
import {
  collectLocalInstNames,
  deleteInstLine,
  duplicateInstLine,
  insertInstLine,
  instIsReferenced,
  isValidInstName,
  renameInstrumentInSource,
} from '@beatbax/app-core/editor/instrument-editor-writeback';
import { resolveInstrumentEditorSchema } from '@beatbax/app-core/editor/instrument-editor-schema';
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
  /** Sequence/Pattern list patterns (Pattern also lists instruments); Instrument lists instruments; Song and Mix have no bank. */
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
  /** Spec 131 instrument bank: open the named instrument in the editor. */
  onOpenInstrument: (name: string) => void;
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
  onOpenInstrument,
}: DesktopBankDrawerProps): React.JSX.Element {
  // The drawer starts closed (US3: "when the user opens the bank drawer"); at
  // overlay widths an open drawer would show a full-screen scrim on startup.
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [instQuery, setInstQuery] = useState('');
  const [groups, setGroups] = useState<BankDrawerGroup[]>(() => bankGroupsForPage(initialPage));
  const [model, setModel] = useState<BankModel>({ patterns: [], sequences: [], instruments: [] });
  // Spec 126 T012: pattern name → first-consumer channel colour (presentation
  // only; the model itself is untouched — spec decision 11).
  const [patternChannelColor, setPatternChannelColor] = useState<Map<string, string>>(new Map());
  // Spec 131 instrument bank: chip name for instrument row colours.
  const [chipName, setChipName] = useState('gameboy');
  const [renaming, setRenaming] = useState<{ kind: 'pat' | 'seq' | 'inst'; name: string } | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ kind: 'pat' | 'seq' | 'inst'; name: string; usage: number } | null>(null);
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
        setModel({ patterns: [], sequences: [], instruments: [] });
        setPatternChannelColor(new Map());
      }
      return;
    }
    setModel(buildBankModel(source, parsed));
    // Spec 126 T012: --bb-channel per pattern from its first consuming
    // channel (getChannelColor — the FR-014 single source, no local palette).
    const chip = (parsed as { chip?: string }).chip ?? 'gameboy';
    setChipName(String(chip).toLowerCase());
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

  const doDuplicate = (kind: 'pat' | 'seq' | 'inst', name: string) => {
    if (kind === 'inst') {
      const res = duplicateInstLine(getSource(), name);
      if (!res.ok) {
        setNotice('Could not duplicate instrument.');
        return;
      }
      apply(res.next);
      return;
    }
    const ast = authoredAst();
    if (!ast) return;
    apply(duplicateDefinition(getSource(), ast, kind, name).nextSource);
  };
  const performDelete = (kind: 'pat' | 'seq' | 'inst', name: string) => {
    if (kind === 'inst') {
      setConfirmDelete(null);
      apply(deleteInstLine(getSource(), name));
      return;
    }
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
  const doDelete = (kind: 'pat' | 'seq' | 'inst', name: string, usage: number) => {
    if (kind === 'inst') {
      // instIsReferenced is the authoritative check (covers bare hit tokens
      // the usage projection does not count) — same gate as the editor.
      if (instIsReferenced(getSource(), name)) {
        setConfirmDelete({ kind, name, usage });
        return;
      }
      performDelete(kind, name);
      return;
    }
    if (usage > 0) {
      setConfirmDelete({ kind, name, usage });
      return;
    }
    performDelete(kind, name);
  };
  const commitRename = () => {
    if (!renaming) return;
    if (renaming.kind === 'inst') {
      const next = renameValue.trim();
      if (!isValidInstName(next)) {
        setNotice('Choose a valid instrument name.');
        return;
      }
      const taken = collectLocalInstNames(getSource());
      if (next !== renaming.name && taken.has(next)) {
        setNotice('That instrument name is already used.');
        return;
      }
      const res = renameInstrumentInSource(getSource(), renaming.name, next, { updateReferences: true });
      if (!res.ok) {
        setNotice('Could not rename instrument.');
        return;
      }
      apply(res.next);
      setRenaming(null);
      return;
    }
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

  /** Spec 131 instrument bank: + New creates a default-typed inst and opens it. */
  const doNewInstrument = () => {
    const source = getSource();
    const ast = authoredAst();
    const chip = String((ast as { chip?: string } | null)?.chip ?? chipName).toLowerCase();
    const schema = resolveInstrumentEditorSchema(chip);
    const defaultType = schema.types[0]?.id ?? 'pulse1';
    const name = freeName('new_inst', collectLocalInstNames(source));
    apply(insertInstLine(source, serializeInstrument(name, { type: defaultType })));
    onOpenInstrument(name);
  };

  const filteredPatterns = model.patterns.filter((entry) => entry.name.toLowerCase().includes(query.toLowerCase()));
  const filteredInstruments = model.instruments.filter((entry) =>
    entry.name.toLowerCase().includes(instQuery.toLowerCase()),
  );
  const instSchema = useMemo(() => resolveInstrumentEditorSchema(chipName), [chipName]);

  useImperativeHandle(drawerRef, () => ({
    update,
    setContext: (page) => {
      setGroups(bankGroupsForPage(page));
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
        {groups.length === 0 ? (
          <p className="bb-bank-drawer__empty">Song and Mix have no bank. Switch to Sequence, Pattern or Instrument.</p>
        ) : (
          <>
            {groups.includes('patterns') ? (
              <>
                <div className="bb-bank-drawer__context">
                  Patterns
                  <span className="bb-bank-drawer__count-tag">{model.patterns.length}</span>
                </div>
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
              </>
            ) : null}
            {groups.includes('instruments') ? (
              <>
                <div className="bb-bank-drawer__context">
                  Instruments
                  <span className="bb-bank-drawer__count-tag">{model.instruments.length}</span>
                </div>
                <div className="bb-bank-drawer__search-row">
                  <input
                    type="search"
                    placeholder="Search instruments…"
                    value={instQuery}
                    onChange={(event) => setInstQuery(event.target.value)}
                    aria-label="Search instruments"
                  />
                  <BankIconButton label="New instrument" name="plus" onClick={doNewInstrument} />
                </div>
              </>
            ) : null}
            <div className="bb-bank-drawer__hint-text">
              {groups.includes('patterns')
                ? (overlay ? 'Drop inserts between blocks. Escape or Close returns focus to Banks.' : 'Pinned — drag a pattern onto a lane.')
                : 'Click an instrument to open it in the editor.'}
            </div>
          </>
        )}
      </div>
      {notice ? <div className="bb-bank-drawer__notice">{notice}</div> : null}
      {confirmDelete ? (
        <div className="bb-bank-drawer__confirm" role="alertdialog" aria-label="Confirm deletion">
          <span>{confirmDelete.kind === 'inst'
            ? `Delete instrument “${confirmDelete.name}”? It is still referenced in the song.`
            : `Delete ${confirmDelete.kind} “${confirmDelete.name}” and its ${confirmDelete.usage} reference${confirmDelete.usage === 1 ? '' : 's'}?`}</span>
          <button type="button" onClick={() => performDelete(confirmDelete.kind, confirmDelete.name)}>Delete</button>
          <button type="button" onClick={() => setConfirmDelete(null)}>Cancel</button>
        </div>
      ) : null}
      <div className="bb-bank-drawer__list">
        {(groups.includes('patterns') ? filteredPatterns : []).map((entry) => {
          const name = entry.name;
          const silence = entry.silence;
          const channelColor = patternChannelColor.get(name);
          return (
            <div
              key={`pat:${name}`}
              className={`bb-bank-drawer__item${silence ? ' is-silence' : ''}`}
              style={channelColor ? { ['--bb-channel' as string]: channelColor } : undefined}
              draggable={!(renaming?.kind === 'pat' && renaming.name === name)}
              title="Drag onto a lane · double-click to edit"
              onDoubleClick={() => onOpenPattern(name)}
              onDragStart={(event: ArrangeDragEvent) => {
                setArrangeDrag(event, { kind: 'bank', item: 'pat', name });
              }}
            >
              {renaming?.kind === 'pat' && renaming.name === name ? (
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
                    {silence ? <span className="bb-bank-drawer__item-tag">silence</span> : null}
                    {/* One usage slot per row (maintainer review round 3): an
                        unused entry shows "Unused" instead of both an Unused
                        tag and a ×0 meta, leaving more width for the name. */}
                    <span className={`bb-bank-drawer__item-meta${entry.usageCount === 0 ? ' bb-bank-drawer__item-meta--unused' : ''}`}>
                      {entry.usageCount === 0
                        ? 'Unused'
                        : `${entry.lengthSteps > 0 ? `${entry.lengthSteps} st · ` : ''}×${entry.usageCount}`}
                    </span>
                    <div className="bb-bank-drawer__item-actions">
                      <BankIconButton label="Preview" name="play" onClick={() => onPreviewPattern(name)} />
                      <BankIconButton label="Rename" name="pencil" onClick={() => { setRenaming({ kind: 'pat', name }); setRenameValue(name); }} />
                      <BankIconButton label="Duplicate" name="document-duplicate" onClick={() => doDuplicate('pat', name)} />
                      <BankIconButton label="Delete" name="trash" onClick={() => doDelete('pat', name, entry.usageCount)} />
                    </div>
                  </div>
                  {entry.lengthSteps > 0 ? (
                    <MiniStrip ast={authoredAst()} patternName={name} />
                  ) : null}
                </>
              )}
            </div>
          );
        })}
        {(groups.includes('instruments') ? filteredInstruments : []).map((entry) => {
          const name = entry.name;
          // Spec 131 instrument bank: row colour from the first bound channel
          // (getChannelColor — the FR-014 single source).
          const channelColor = entry.channelId != null ? getChannelColor(chipName, entry.channelId) : undefined;
          const typeLabel = instSchema.types.find((t) => t.id === entry.type)?.label ?? entry.type;
          const isRenaming = renaming?.kind === 'inst' && renaming.name === name;
          return (
            <div
              key={`inst:${name}`}
              className="bb-bank-drawer__item"
              style={channelColor ? { ['--bb-channel' as string]: channelColor } : undefined}
              title={entry.imported ? 'Imported instrument — read-only' : 'Click to open in the Instrument editor'}
            >
              {isRenaming ? (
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
                <div
                  className="bb-bank-drawer__item-row"
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenInstrument(name)}
                  onKeyDown={(event) => {
                    // Only the row itself activates; Enter on a nested
                    // Rename/Duplicate/Delete button bubbles here and must run
                    // the button's own action, not open the editor.
                    if (event.target !== event.currentTarget) return;
                    if (event.key === 'Enter') onOpenInstrument(name);
                  }}
                >
                  <span className="bb-bank-drawer__item-name">{name}</span>
                  {typeLabel ? <span className="bb-bank-drawer__item-tag">{typeLabel}</span> : null}
                  {entry.imported ? <span className="bb-bank-drawer__item-tag">imported</span> : null}
                  <span className={`bb-bank-drawer__item-meta${entry.usageCount === 0 ? ' bb-bank-drawer__item-meta--unused' : ''}`}>
                    {entry.usageCount === 0 ? 'Unused' : `×${entry.usageCount}`}
                  </span>
                  <div className="bb-bank-drawer__item-actions">
                    <BankIconButton
                      label="Rename instrument"
                      name="pencil"
                      disabled={entry.imported}
                      onClick={() => {
                        setRenaming({ kind: 'inst', name });
                        setRenameValue(name);
                      }}
                    />
                    <BankIconButton
                      label="Duplicate instrument"
                      name="document-duplicate"
                      disabled={entry.imported}
                      onClick={() => doDuplicate('inst', name)}
                    />
                    <BankIconButton
                      label="Delete instrument"
                      name="trash"
                      disabled={entry.imported}
                      onClick={() => doDelete('inst', name, entry.usageCount)}
                    />
                  </div>
                </div>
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
        onOpenInstrument={options.onOpenInstrument}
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
