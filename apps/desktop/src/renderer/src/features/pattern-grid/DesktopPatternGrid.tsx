import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type DragEvent as ReactDragEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefCallback,
} from 'react';
import type { Root } from 'react-dom/client';
import {
  channelStates,
  isChannelAudible,
  toggleChannelMuted,
  toggleChannelSoloed,
  type ChannelInfo,
} from '@beatbax/app-core/stores/channel.store';
import type { ArrangementSectionBlock, SectionFocusInfo } from '@beatbax/app-core/editor/arrangement-slice';
import {
  cloneSectionInForm, deleteFormSection, duplicateFormSection, inspectFormTarget, insertSectionRoleItemAtGap, moveFormSection,
  type SectionRoleEditResult,
} from '@beatbax/app-core/editor/section-form-writeback';
import { downsample, rawContour } from '@beatbax/app-core/editor/song-page-model';
import { getChannelMeta } from '@beatbax/ui-tokens/channel-meta';
import { listStatementSpans, parse } from '@beatbax/engine/parser';
import { resolveSong } from '@beatbax/engine';
import { patternStepCount } from '@beatbax/app-core/editor/pattern-editor-model';
import { collectPatternSilence } from '@beatbax/app-core/editor/bank-model';
import { VisualCommandRegistry, type VisualCommand } from '@beatbax/app-core/editor/visual-command-registry';
import {
  arrangementBlocks, editArrangement, formBinding, inspectArrangementTarget, type ArrangementOperation,
} from '../../lib/desktop-arrangement-edits';
import type { AST } from '@beatbax/engine';
import { buildChannelTimelines, listArrangementSections, segmentMatchesSectionFocus } from '@beatbax/app-core/editor/arrangement-slice';
import { collectStepBoundaries, type LoopRange } from '@beatbax/app-core/playback/playback-range';
import { playbackBpm, playbackStatus } from '@beatbax/app-core/stores/playback.store';
import { settingPatternGridAutoFollow } from '@beatbax/app-core/stores/settings.store';
import { useStoreValue } from '../../hooks/useStoreValue';
import {
  clearPlaybackLoopRange,
  getActivePlaybackLoopRange,
  playbackLoopEnabled,
  playbackLoopRange,
  playbackStartStep,
  setPlaybackLoopRange,
  setPlaybackStartStep,
} from '@beatbax/app-core/stores/playback-range.store';
import {
  contentWidth,
  edgeAutoscrollDelta,
  fitPxPerStep,
  resolveAutoPxPerStep,
  steppedPxPerStep,
  zoomAboutAnchor,
} from '@beatbax/app-core/playback/pattern-grid-zoom';
import { getChannelColor } from '@beatbax/ui-tokens/channel-meta';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';
import {
  idlePlayheadStep,
  resolveTimelineGesture,
  rowStepSpans,
  type TimelineDragKind,
} from '@beatbax/app-core/playback/pattern-grid-timeline';
import {
  blockSequenceTarget,
  insertArrangementAtGap,
  isCopyModifier,
  moveSectionRoleToGap,
  readArrangeDrag,
  setArrangeDrag,
  transferArrangementToGap,
  type ArrangeDragPayload,
  type SequenceEditResult,
} from '../../lib/arrangement-drag';

type ZoomMode = 'auto' | 'fit' | 'manual';

/** Hide block text when the block is narrower than this many CSS pixels. */
const COMPACT_LABEL_PX = 28;

/** Match playback engine: 16th-note steps → `60 / bpm / 4` seconds each. */
function stepSecondsAtBpm(bpm: number): number {
  return 60 / Math.max(1, bpm) / 4;
}

function formatStepClock(step: number, bpm: number): string {
  const sec = Math.max(0, step) * stepSecondsAtBpm(bpm);
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

type Segment = SelectedPatternBlock & { count: number };

interface PatternGridRow {
  channelId: number;
  color: string;
  segs: Segment[];
  displayTotal: number;
}

export interface ArrangementSlicePlayRequest {
  channelId: number;
  startStep: number;
  endStep: number;
  seqName: string | null;
  patName: string;
  /** 0-based top-level channel seq/pat item (e.g. second `lead_seq`). */
  channelItemIndex?: number | null;
  /** Pass of a top-level `name*N` (0-based). Omit to cover every pass of that item. */
  repeatIndex?: number | null;
  loop?: boolean;
  /** When false, enter focus without starting playback (use transport Play). */
  autoPlay?: boolean;
}

export interface SelectedPatternBlock {
  channelId: number;
  patName: string;
  seqName: string | null;
  startStep: number;
  endStep: number;
  channelItemIndex: number | null;
  repeatIndex: number;
  itemIndexInSeq: number;
}

/** Context shown in the "Opened from Song" bar (spec 126 FR-007, decision 9). */
export interface SequenceContextInfo {
  section: string;
  role: string;
  sequence: string;
}

interface DesktopPatternGridProps {
  gridRef: RefCallback<DesktopPatternGridHandle>;
  /** Pattern selection changed: name to highlight in the editor, or `null` when cleared. */
  onNavigate?: (patName: string | null) => void;
  /** Specific block occurrence selected on the grid, or `null` when cleared. */
  onSelectBlock?: (block: SelectedPatternBlock | null) => void;
  /** Open the Pattern Tracker tethered to this block occurrence (double-click or Edit button). */
  onOpenInTracker?: (block: SelectedPatternBlock) => void;
  onPlaySlice?: (request: ArrangementSlicePlayRequest) => void;
  /** Ruler click or start-flag drop; owns setting the pending start and seeking playback. */
  onPickStart?: (startStep: number) => void;
  /** Ruler loop drag; owns setting the range, Loop (`enableLoop` for a new range) and seeking playback. */
  onPickLoop?: (loop: LoopRange, enableLoop: boolean) => void;
  onApplySource?: (nextSource: string, previousSource: string) => boolean | void;
  /** Reveal a 1-based source line in the editor (read-only lanes point at the text). */
  onJumpToLine?: (line: number) => void;
  /** A drag-and-drop gesture just committed an arrangement edit (spec 117 T012/T013). */
  onArrangeDrop?: () => void;
  /** Toggle the bank drawer (spec 126 FR-008: grid-tools row Banks chip). */
  onToggleBankDrawer?: () => void;
  /** Return to the Song page from the "Opened from Song" context bar (spec 126 FR-007). */
  onReturnToSong?: () => void;
  /** Leave section focus (ruler-cell ✕ peel, spec 127); Esc takes the same path via the shortcut catalog. */
  onExitSectionFocus?: () => void;
}

export interface DesktopPatternGridHandle {
  setSong: (song: unknown, ast?: unknown, source?: string) => void;
  /** Clear the editable AST after a failed parse. Pass the live editor text so the next writeback previous-check can resync. */
  invalidateSource: (liveSource?: string) => void;
  setPosition: (channelId: number, progress: number) => void;
  setGlobalProgress: (progress: number) => void;
  pausePositions: () => void;
  resumePositions: () => void;
  clearPositions: () => void;
  /** Highlight the active arrangement-slice column (step window). */
  setSliceHighlight: (window: { startStep: number; endStep: number } | null) => void;
  /** Section focus banner + editor highlight metadata. */
  setSectionFocus: (info: SectionFocusInfo | null) => void;
  /** When true, map playback progress into the focused section column (slice playback only). */
  setSlicePlaybackRemap: (remap: boolean) => void;
  /** Retarget the selected block after Clone Unique (or clear). */
  setSelectedBlock: (block: SelectedPatternBlock | null, notify?: boolean) => void;
  /** Select (as if clicked) and scroll to the earliest block of `patName`. Returns false when it is not arranged. */
  selectFirstBlockOf: (patName: string) => boolean;
  /** Clear same-name pattern selection (grid + editor highlight). */
  clearPatternSelection: () => void;
  /** Sync Pattern Tracker open state and active pattern for grid tether indicators. */
  setTrackerState: (state: { open: boolean; patName: string | null }) => void;
  /** Set the "Opened from Song" context bar info, or null to hide it (spec 126 FR-007). */
  setSequenceContext: (info: SequenceContextInfo | null) => void;
  dispose: () => void;
}

function abbreviatePatternName(name: string, maxLen = 9): string {
  if (name.length <= maxLen) return name;
  const keepHead = Math.max(3, Math.floor((maxLen - 1) / 2));
  const keepTail = Math.max(2, maxLen - keepHead - 1);
  return `${name.slice(0, keepHead)}…${name.slice(-keepTail)}`;
}

/** Map 0–1 playback progress into a global step on the full-song grid.
 *  Spec 127: grid geometry is px-per-step (blocks, overlays, cursors are all
 *  step × pxPerStep), so helpers work in steps and callers convert to px —
 *  zoom then resizes patterns in both directions instead of only re-spacing
 *  the background bar lines. */
function mapProgressIntoWindowSteps(
  progress: number,
  window: { startStep: number; endStep: number } | null | undefined,
  musicalTotal: number,
): number {
  const total = Math.max(1, musicalTotal);
  if (!window) return progress * total;
  const sliceSteps = window.endStep - window.startStep;
  if (sliceSteps <= 0) return progress * total;
  return window.startStep + progress * sliceSteps;
}

/** Overlay rect in px for a step window (tracks are px-per-step geometry). */
function sectionWindowRectPx(
  window: { startStep: number; endStep: number } | null | undefined,
  pxPerStep: number,
): { left: string; width: string } | null {
  if (!window || pxPerStep <= 0) return null;
  const width = (window.endStep - window.startStep) * pxPerStep;
  if (width <= 0) return null;
  return {
    left: `${window.startStep * pxPerStep}px`,
    width: `${width}px`,
  };
}

function channelPositionsAtStep(
  rows: PatternGridRow[],
  step: number,
): Record<number, number> {
  return Object.fromEntries(rows.map((row) => [row.channelId, step]));
}

/** Bars are `stepsPerBar` steps (ast.time is the legacy alias); the engine's
 *  canonical fallback is 4 — same resolver the playback path uses. */
function stepsPerBarOf(ast: any): number {
  return Math.max(1, ast?.stepsPerBar ?? ast?.time ?? 4);
}

/** Spec 127 (user decision): graphical zoom presets — small/medium/large block
 *  sizes in px per step, drawn as bar-density icons. The active button is the
 *  preset nearest the current effective scale, so wheel zoom moves the
 *  highlight between presets. */
const ZOOM_PRESETS = [
  { px: 4, label: 'Small blocks', hint: ' More of the song stays visible.', bars: [{ x: 1, w: 2 }, { x: 4.75, w: 2 }, { x: 8.5, w: 2 }, { x: 12.25, w: 2 }, { x: 16, w: 2 }] },
  { px: 8, label: 'Medium blocks', hint: '', bars: [{ x: 1, w: 4 }, { x: 8, w: 4 }, { x: 15, w: 4 }] },
  { px: 16, label: 'Large blocks', hint: ' Fewer steps stay visible.', bars: [{ x: 1, w: 7.5 }, { x: 11.5, w: 7.5 }] },
] as const;

function buildRows(song: any, ast?: any, source = ''): {
  rows: PatternGridRow[];
  globalEventTotal: number;
  sectionBlocks: ArrangementSectionBlock[];
} {
  const channels: any[] = song?.channels ?? [];
  if (channels.length === 0) {
    return { rows: [], globalEventTotal: 1, sectionBlocks: [] };
  }

  const timelines = buildChannelTimelines(source, song, ast);
  const rowData = timelines.map((timeline) => {
    const segs: Segment[] = arrangementBlocks(timeline.segments).map((s) => ({
      ...s,
      count: Math.max(1, s.endStep - s.startStep),
    }));
    const displayTotal = Math.max(1, segs.reduce((acc, seg) => acc + seg.count, 0));
    const ch = channels.find((c) => (c?.id ?? 0) === timeline.channelId) ?? { id: timeline.channelId };
    return { ch, segs, displayTotal };
  });

  const globalEventTotal = Math.max(1, ...rowData.map((row) => row.displayTotal));
  const chip: string = song?.chip ?? 'gameboy';
  const formChannel = ast ? channels.find((ch) => formBinding(ast, source, ch.id)) : null;
  return {
    globalEventTotal,
    sectionBlocks: listArrangementSections(source, formChannel ? { ...song, channels: [formChannel] } : song, ast),
    rows: rowData.map((row) => ({
      channelId: row.ch?.id ?? 0,
      color: getChannelColor(chip, row.ch?.id ?? 0),
      segs: row.segs,
      displayTotal: row.displayTotal,
    })),
  };
}

interface TimelineDrag {
  kind: TimelineDragKind;
  pointerId: number;
  anchorStep: number;
  originX: number;
  moved: boolean;
}

/** Insertion gap (0..segs.length) for a pointer position in global steps —
 *  past the last block (trailing append bar included) resolves to the end gap. */
function laneInsertIndex(row: PatternGridRow, step: number): number {
  const relUnits = Math.max(0, step);
  let cum = 0;
  for (let i = 0; i < row.segs.length; i++) {
    const units = Math.max(1, row.segs[i].count);
    const mid = cum + units / 2;
    cum += units;
    if (relUnits < mid) return i;
  }
  return row.segs.length;
}

/** Left px of the gap before `insertAt` (px-per-step geometry). */
function laneGapPx(row: PatternGridRow, insertAt: number, pxPerStep: number): number {
  let cum = 0;
  for (let i = 0; i < insertAt && i < row.segs.length; i++) cum += Math.max(1, row.segs[i].count);
  return cum * pxPerStep;
}

function DesktopPatternGrid({
  gridRef,
  onNavigate,
  onSelectBlock,
  onOpenInTracker,
  onPlaySlice,
  onPickStart,
  onPickLoop,
  onApplySource,
  onJumpToLine,
  onArrangeDrop,
  onToggleBankDrawer,
  onReturnToSong,
  onExitSectionFocus,
}: DesktopPatternGridProps): React.JSX.Element {
  const [rows, setRows] = useState<PatternGridRow[]>([]);
  const [sectionBlocks, setSectionBlocks] = useState<ArrangementSectionBlock[]>([]);
  const [globalEventTotal, setGlobalEventTotal] = useState(1);
  const [focusColumnRect, setFocusColumnRect] = useState<{ left: string; width: string } | null>(null);
  const globalStepRef = useRef<number | null>(null);
  const positionsRef = useRef<Record<number, number>>({});
  const globalCursorRef = useRef<HTMLDivElement | null>(null);
  const channelCursorRefs = useRef(new Map<number, HTMLDivElement | null>());
  const pausedRef = useRef(false);
  const [channelInfo, setChannelInfo] = useState<Record<number, ChannelInfo>>(channelStates.get());
  const [sliceWindow, setSliceWindow] = useState<{ startStep: number; endStep: number } | null>(null);
  const [sectionFocus, setSectionFocusState] = useState<SectionFocusInfo | null>(null);
  const [selectedSeg, setSelectedSeg] = useState<SelectedPatternBlock | null>(null);
  const [trackerState, setTrackerState] = useState<{ open: boolean; patName: string | null }>({
    open: false,
    patName: null,
  });
  const [arrangeStatus, setArrangeStatus] = useState<string | null>(null);
  const [laneId, setLaneId] = useState<number | null>(null);
  const [formSelection, setFormSelection] = useState<{ channelId: number; index: number } | null>(null);
  const [snapshot, setSnapshot] = useState<{ source: string; ast: AST | null }>({ source: '', ast: null });
  /** Spec 127 T032 (FR-006, user decision 2026-12-22: one bar): every lane
   *  renders one bar of trailing append space. `layoutTotal` is the rendered
   *  track length (musical total + trailing bar) used for all on-screen
   *  geometry; `globalEventTotal` stays the musical total for playback, loop
   *  and boundary logic. */
  const stepsPerBar = stepsPerBarOf(snapshot.ast);
  const layoutTotal = globalEventTotal + stepsPerBar;
  const selectedSegRef = useRef<SelectedPatternBlock | null>(null);
  const expectedSourceRef = useRef<string | null>(null);
  const arrangeStatusTimerRef = useRef<number | null>(null);
  const [pendingSeqFlatten, setPendingSeqFlatten] = useState<{
    statementKey: string;
    label: string;
    apply: () => void;
  } | null>(null);
  const confirmedSeqFlattenRef = useRef(new Set<string>());
  const sectionFocusRef = useRef<SectionFocusInfo | null>(null);
  const slicePlaybackRemapRef = useRef(false);
  const globalEventTotalRef = useRef(1);
  const layoutTotalRef = useRef(1);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const hscrollRef = useRef<HTMLDivElement | null>(null);
  const firstTrackRef = useRef<HTMLDivElement | null>(null);
  const rowsRef = useRef<PatternGridRow[]>([]);
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const onSelectBlockRef = useRef(onSelectBlock);
  onSelectBlockRef.current = onSelectBlock;
  const selectedPatNameRef = useRef<string | null>(null);
  const selectBlock = useCallback((block: SelectedPatternBlock | null, notify = true) => {
    const name = block?.patName ?? null;
    const changed = selectedPatNameRef.current !== name || (block && selectedSegRef.current !== block);
    selectedPatNameRef.current = name;
    selectedSegRef.current = block;
    setSelectedPatName(name);
    setSelectedSeg(block);
    if (block) setLaneId(block.channelId);
    if (notify && changed) onNavigateRef.current?.(name);
    if (notify) onSelectBlockRef.current?.(block);
  }, []);
  const onPlaySliceRef = useRef(onPlaySlice);
  onPlaySliceRef.current = onPlaySlice;
  const onPickLoopRef = useRef(onPickLoop);
  useEffect(() => {
    onPickLoopRef.current = onPickLoop;
  }, [onPickLoop]);
  const onPickStartRef = useRef(onPickStart);
  useEffect(() => {
    onPickStartRef.current = onPickStart;
  }, [onPickStart]);
  const onArrangeDropRef = useRef(onArrangeDrop);
  onArrangeDropRef.current = onArrangeDrop;
  const [pendingStart, setPendingStart] = useState<number | null>(playbackStartStep.get());
  const [loopRange, setLoopRangeState] = useState<LoopRange | null>(playbackLoopRange.get());
  const [loopEnabled, setLoopEnabled] = useState(playbackLoopEnabled.get());
  const [bpm, setBpm] = useState(playbackBpm.get());
  const [dragPreview, setDragPreview] = useState<{ start?: number; loop?: LoopRange | null } | null>(null);
  const [dropTarget, setDropTarget] = useState<{ channelId: number; insertAt: number } | null>(null);
  const [dragRefuse, setDragRefuse] = useState<{ channelId: number; reason: string; line: number | null } | null>(null);
  const [dragCopyHint, setDragCopyHint] = useState<{ x: number; y: number } | null>(null);
  /** Spec 127 (user report 2026-12-23): "Insert pattern after…" / "Replace with…"
   *  open a second page of this same menu listing the song's patterns — the
   *  picker belongs at the cursor. The old bottom-bar select was easy to miss
   *  and was suppressed entirely on mismatch targets while the menu item
   *  stayed enabled, so the item looked like it did nothing. */
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; block: SelectedPatternBlock; chooser?: 'insert' | 'swap' } | null>(null);
  /** Spec 127 (user request): the menu is clamped inside the viewport — opened
   *  near a screen edge it flips inward instead of rendering off-screen. */
  const contextMenuRef = useRef<HTMLDivElement | null>(null);
  const [contextMenuPos, setContextMenuPos] = useState<{ x: number; y: number } | null>(null);
  const [sequenceContext, setSequenceContext] = useState<SequenceContextInfo | null>(null);
  const clipboardRef = useRef<SelectedPatternBlock | null>(null);
  const [rangeOverlay, setRangeOverlay] = useState<{
    loopRect: { left: string; width: string } | null;
    startLeft: string | null;
  }>({ loopRect: null, startLeft: null });
  const rangeShownRef = useRef<{ loop: LoopRange | null; start: number | null }>({ loop: null, start: null });
  const rulerTrackRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<TimelineDrag | null>(null);
  const [zoomMode, setZoomMode] = useState<ZoomMode>('auto');
  const [selectedPatName, setSelectedPatName] = useState<string | null>(null);
  const [manualPxPerStep, setManualPxPerStep] = useState(4);
  const [viewportWidth, setViewportWidth] = useState(0);
  const [hscrollTrackWidth, setHscrollTrackWidth] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const pxPerStepRef = useRef(4);
  const hScrollDraggingRef = useRef(false);

  useEffect(() => channelStates.subscribe((states) => {
    setChannelInfo({ ...states });
  }), []);

  useEffect(() => playbackStartStep.subscribe((step) => setPendingStart(step)), []);
  useEffect(() => playbackLoopRange.subscribe((range) => setLoopRangeState(range)), []);
  useEffect(() => playbackLoopEnabled.subscribe((enabled) => setLoopEnabled(enabled)), []);
  useEffect(() => playbackBpm.subscribe((value) => setBpm(value)), []);

  const stepBoundaries = useMemo(
    () => collectStepBoundaries(rows.map((row) => rowStepSpans(row.segs.map((seg) => seg.count))), globalEventTotal),
    [rows, globalEventTotal],
  );

  /** Cursor left px for a global step, clamped inside the rendered track.
   *  Refs store steps (not px) so a zoom re-paint recomputes at the new scale. */
  const cursorLeftPx = useCallback((step: number): number => {
    const px = pxPerStepRef.current;
    const max = layoutTotalRef.current * px;
    return Math.min(max * 0.995, Math.max(0, step * px));
  }, []);

  const paintGlobalCursor = useCallback((step: number | null): void => {
    globalStepRef.current = step;
    const el = globalCursorRef.current;
    if (!el) return;
    if (step === null) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    el.style.left = `${cursorLeftPx(step)}px`;
  }, [cursorLeftPx]);

  const paintChannelCursor = useCallback((channelId: number, step: number | undefined): void => {
    if (step === undefined) delete positionsRef.current[channelId];
    else positionsRef.current[channelId] = step;
    const el = channelCursorRefs.current.get(channelId);
    if (!el) return;
    if (step === undefined) {
      el.style.display = 'none';
      return;
    }
    el.style.display = 'block';
    el.style.left = `${cursorLeftPx(step)}px`;
  }, [cursorLeftPx]);

  const paintPaused = useCallback((next: boolean): void => {
    pausedRef.current = next;
    const toggle = (el: HTMLDivElement | null | undefined) => {
      if (!el) return;
      el.classList.toggle('bb-pgrid__cursor--paused', next);
    };
    toggle(globalCursorRef.current);
    for (const el of channelCursorRefs.current.values()) toggle(el);
  }, []);

  const showIdlePlayhead = useCallback((
    gridRows: PatternGridRow[] = rowsRef.current,
  ): void => {
    const step = idlePlayheadStep({
      focusWindow: sectionFocusRef.current?.window,
      loop: getActivePlaybackLoopRange(),
      startStep: playbackStartStep.get(),
    });
    const nextPositions = channelPositionsAtStep(gridRows, step);
    positionsRef.current = nextPositions;
    globalStepRef.current = step;
    paintGlobalCursor(step);
    for (const row of gridRows) paintChannelCursor(row.channelId, step);
    paintPaused(false);
  }, [paintChannelCursor, paintGlobalCursor, paintPaused]);

  const rangeMountedRef = useRef(false);
  useEffect(() => {
    if (!rangeMountedRef.current) {
      rangeMountedRef.current = true;
      return;
    }
    if (rowsRef.current.length === 0 || playbackStatus.get() !== 'stopped') return;
    showIdlePlayhead();
  }, [pendingStart, loopRange, loopEnabled, showIdlePlayhead]);

  const rulerStepAt = (clientX: number): number => {
    const track = rulerTrackRef.current;
    if (!track) return 0;
    const rect = track.getBoundingClientRect();
    const px = pxPerStepRef.current;
    const step = rect.width > 0 && px > 0 ? (clientX - rect.left) / px : 0;
    // Spec 127 T032: the trailing append bar is not musical time — loop/start
    // drags clamp to the song's musical total.
    return Math.min(globalEventTotalRef.current, Math.max(0, step));
  };

  const beginTimelineDrag = (event: ReactPointerEvent<HTMLElement>, kind: TimelineDragKind): void => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      kind,
      pointerId: event.pointerId,
      anchorStep: rulerStepAt(event.clientX),
      originX: event.clientX,
      moved: false,
    };
    try { rulerTrackRef.current?.setPointerCapture(event.pointerId); } catch { /* jsdom / detached */ }
  };

  const onRulerPointerMove = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.moved && Math.abs(event.clientX - drag.originX) < 4) return;
    drag.moved = true;
    const scroller = scrollerRef.current;
    if (scroller) {
      const delta = edgeAutoscrollDelta(event.clientX, scroller.getBoundingClientRect());
      if (delta !== 0) scroller.scrollLeft += delta;
    }
    const snap = event.altKey ? 'step' as const : 'pattern' as const;
    const result = resolveTimelineGesture(
      drag.kind, drag.anchorStep, rulerStepAt(event.clientX), true, stepBoundaries, playbackLoopRange.get(),
      { snap },
    );
    if (result.kind === 'start') setDragPreview({ start: result.startStep });
    else if (result.kind === 'loop') setDragPreview({ loop: result.loop });
  };

  const onRulerPointerUp = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragPreview(null);
    try { rulerTrackRef.current?.releasePointerCapture(event.pointerId); } catch { /* ignore */ }
    const snap = event.altKey ? 'step' as const : 'pattern' as const;
    const result = resolveTimelineGesture(
      drag.kind, drag.anchorStep, rulerStepAt(event.clientX), drag.moved, stepBoundaries, playbackLoopRange.get(),
      { snap },
    );
    if (result.kind === 'none') return;
    if (result.kind === 'start') {
      if (onPickStartRef.current) {
        onPickStartRef.current(result.startStep);
      } else {
        setPlaybackStartStep(result.startStep);
        if (getActivePlaybackLoopRange()) playbackLoopEnabled.set(false);
      }
      return;
    }
    const enableLoop = drag.kind === 'new';
    if (onPickLoopRef.current) {
      onPickLoopRef.current(result.loop, enableLoop);
    } else {
      setPlaybackLoopRange(result.loop);
      if (enableLoop) playbackLoopEnabled.set(true);
    }
  };

  const onRulerPointerCancel = (): void => {
    dragRef.current = null;
    setDragPreview(null);
  };

  useEffect(() => {
    sectionFocusRef.current = sectionFocus;
  }, [sectionFocus]);

  useEffect(() => {
    globalEventTotalRef.current = globalEventTotal;
  }, [globalEventTotal]);

  useEffect(() => {
    layoutTotalRef.current = layoutTotal;
  }, [layoutTotal]);

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const pxPerStep = useMemo(() => {
    if (viewportWidth <= 0 || layoutTotal <= 0) return 4;
    if (zoomMode === 'fit') return fitPxPerStep(viewportWidth, layoutTotal);
    if (zoomMode === 'manual') return manualPxPerStep;
    return resolveAutoPxPerStep(viewportWidth, layoutTotal);
  }, [viewportWidth, layoutTotal, zoomMode, manualPxPerStep]);

  // Layout effect, not passive: the zoom-repaint layout effects below (cursor
  // painters, focus column, range overlay) declare after this and read
  // pxPerStepRef.current — layout effects run in declaration order, so the ref
  // must be current before they run, not after paint.
  useLayoutEffect(() => {
    pxPerStepRef.current = pxPerStep;
  }, [pxPerStep]);

  /** Nearest graphical zoom preset to the effective scale (wheel zoom included). */
  const activeZoomPresetPx = useMemo(
    () => ZOOM_PRESETS.reduce((best, preset) =>
      Math.abs(preset.px - pxPerStep) < Math.abs(best.px - pxPerStep) ? preset : best,
    ).px,
    [pxPerStep],
  );

  const trackContentWidth = useMemo(
    () => contentWidth(viewportWidth, layoutTotal, pxPerStep),
    [viewportWidth, layoutTotal, pxPerStep],
  );
  const needsHScroll = viewportWidth > 0 && trackContentWidth > viewportWidth + 0.5;
  const maxScrollLeft = Math.max(0, trackContentWidth - viewportWidth);
  const scrollTrackWidth = hscrollTrackWidth > 0 ? hscrollTrackWidth : viewportWidth;
  const hScrollThumbWidth = needsHScroll && trackContentWidth > 0
    ? Math.max(24, (viewportWidth / trackContentWidth) * scrollTrackWidth)
    : 0;
  const hScrollThumbLeft = needsHScroll && maxScrollLeft > 0
    ? (scrollLeft / maxScrollLeft) * Math.max(0, scrollTrackWidth - hScrollThumbWidth)
    : 0;

  const lastManualScrollRef = useRef(0);
  const lastProgrammaticScrollRef = useRef(0);
  const autoFollow = useStoreValue(settingPatternGridAutoFollow);

  const setScrollerScrollLeft = useCallback((next: number): void => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const clamped = Math.min(maxScrollLeft, Math.max(0, next));
    lastProgrammaticScrollRef.current = Date.now();
    scroller.scrollLeft = clamped;
    setScrollLeft(scroller.scrollLeft);
  }, [maxScrollLeft]);

  // FR-008 auto-follow (spec 117/118): keep the selected — including newly
  // added, duplicated or moved — block in view. Scroll only, never changes
  // zoom, and never overrides a recent manual scroll.
  useEffect(() => {
    if (!autoFollow || !selectedSeg) return;
    if (Date.now() - lastManualScrollRef.current < 750) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const px = pxPerStepRef.current;
    const left = selectedSeg.startStep * px;
    const right = selectedSeg.endStep * px;
    const view = scroller.clientWidth;
    const cur = scroller.scrollLeft;
    const margin = 4 * px;
    if (right > cur + view - margin) setScrollerScrollLeft(right - view + margin);
    else if (left < cur + margin) setScrollerScrollLeft(left - margin);
  }, [autoFollow, selectedSeg, pxPerStep, setScrollerScrollLeft]);

  const onScrollerScroll = useCallback((): void => {
    if (hScrollDraggingRef.current) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    // Scrolls we initiate ourselves (auto-follow, zoom-about-anchor) are not
    // "manual" — only user wheel/touch/scrollbar drags count (FR-008).
    if (Date.now() - lastProgrammaticScrollRef.current < 150) {
      setScrollLeft(scroller.scrollLeft);
      return;
    }
    lastManualScrollRef.current = Date.now();
    setScrollLeft(scroller.scrollLeft);
  }, []);

  const onHScrollTrackPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!needsHScroll || maxScrollLeft <= 0) return;
    const track = event.currentTarget;
    const rect = track.getBoundingClientRect();
    const travel = Math.max(1, rect.width - hScrollThumbWidth);
    const x = event.clientX - rect.left - hScrollThumbWidth / 2;
    setScrollerScrollLeft((x / travel) * maxScrollLeft);
  }, [hScrollThumbWidth, maxScrollLeft, needsHScroll, setScrollerScrollLeft]);

  const onHScrollThumbPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>): void => {
    if (!needsHScroll || maxScrollLeft <= 0) return;
    event.preventDefault();
    event.stopPropagation();
    const thumb = event.currentTarget;
    const startX = event.clientX;
    const startScroll = scrollerRef.current?.scrollLeft ?? scrollLeft;
    const trackWidth = hscrollRef.current?.clientWidth || scrollTrackWidth;
    const travel = Math.max(1, trackWidth - hScrollThumbWidth);
    hScrollDraggingRef.current = true;
    thumb.setPointerCapture(event.pointerId);
    const onMove = (ev: PointerEvent): void => {
      const dx = ev.clientX - startX;
      setScrollerScrollLeft(startScroll + (dx / travel) * maxScrollLeft);
    };
    const onUp = (ev: PointerEvent): void => {
      hScrollDraggingRef.current = false;
      thumb.releasePointerCapture(ev.pointerId);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }, [hScrollThumbWidth, maxScrollLeft, needsHScroll, scrollLeft, scrollTrackWidth, setScrollerScrollLeft]);

  const applyZoom = useCallback((nextMode: ZoomMode, nextManualPx?: number, anchorClientX?: number): void => {
    const scroller = scrollerRef.current;
    const track = rulerTrackRef.current ?? firstTrackRef.current;
    const oldPx = pxPerStepRef.current;
    let newPx = oldPx;
    if (nextMode === 'fit') {
      newPx = fitPxPerStep(viewportWidth, layoutTotalRef.current);
    } else if (nextMode === 'auto') {
      newPx = resolveAutoPxPerStep(viewportWidth, layoutTotalRef.current);
    } else if (nextManualPx !== undefined) {
      newPx = nextManualPx;
    }
    let nextScroll: number | null = null;
    if (scroller && track && anchorClientX !== undefined && oldPx > 0) {
      // Anchor in global steps at the CURRENT (old) scale — zoomAboutAnchor
      // works in step × px space.
      const trackRect = track.getBoundingClientRect();
      const anchorStep = trackRect.width > 0 ? (anchorClientX - trackRect.left) / oldPx : 0;
      nextScroll = zoomAboutAnchor({
        oldPxPerStep: oldPx,
        newPxPerStep: newPx,
        anchorStep,
        scrollLeft: scroller.scrollLeft,
      });
    }
    setZoomMode(nextMode);
    if (nextMode === 'manual' && nextManualPx !== undefined) setManualPxPerStep(nextManualPx);
    if (nextScroll !== null && scroller) {
      requestAnimationFrame(() => {
        const el = scrollerRef.current;
        if (!el) return;
        const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
        el.scrollLeft = Math.min(maxScroll, Math.max(0, nextScroll!));
        setScrollLeft(el.scrollLeft);
      });
    }
  }, [viewportWidth]);

  const updateFocusColumnRect = useCallback((): void => {
    setFocusColumnRect(sectionWindowRectPx(
      sectionFocusRef.current?.window,
      pxPerStepRef.current,
    ));
  }, []);

  // Re-paint on zoom too: geometry is px-per-step now, so a scale change must
  // recompute cursor and overlay positions from the stored steps.
  useLayoutEffect(() => {
    paintGlobalCursor(globalStepRef.current);
    for (const [channelId, step] of Object.entries(positionsRef.current)) {
      paintChannelCursor(Number(channelId), step);
    }
    paintPaused(pausedRef.current);
    updateFocusColumnRect();
  }, [rows, sectionFocus, pxPerStep, paintChannelCursor, paintGlobalCursor, paintPaused, updateFocusColumnRect]);

  const updateRangeOverlay = useCallback((): void => {
    const { loop, start } = rangeShownRef.current;
    const px = pxPerStepRef.current;
    setRangeOverlay({
      loopRect: loop ? sectionWindowRectPx(loop, px) : null,
      startLeft: start !== null ? `${start * px}px` : null,
    });
  }, []);

  // Do NOT depend on globalPct — progress ticks every ~33ms and recreating the
  // ResizeObserver + measuring on each tick stalls the playhead on long songs.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || typeof ResizeObserver === 'undefined') return undefined;
    const measure = (): void => {
      setViewportWidth(scroller.clientWidth);
      updateFocusColumnRect();
      updateRangeOverlay();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [rows, sectionFocus, updateFocusColumnRect, updateRangeOverlay]);

  useEffect(() => {
    if (!needsHScroll) {
      setHscrollTrackWidth(0);
      return undefined;
    }
    const track = hscrollRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return undefined;
    const measure = (): void => setHscrollTrackWidth(track.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [needsHScroll, rows, zoomMode]);

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    if (scroller.scrollLeft > maxScrollLeft) {
      scroller.scrollLeft = maxScrollLeft;
      setScrollLeft(maxScrollLeft);
    }
  }, [maxScrollLeft]);

  useLayoutEffect(() => {
    const previous = selectedSegRef.current;
    if (!previous) return;
    const updated = rows.find((row) => row.channelId === previous.channelId)?.segs.find((seg) =>
      seg.patName === previous.patName && seg.seqName === previous.seqName
      && (!seg.seqName || (seg.channelItemIndex === previous.channelItemIndex && seg.repeatIndex === previous.repeatIndex))
      && seg.itemIndexInSeq === previous.itemIndexInSeq);
    if (!updated) {
      selectBlock(null);
    } else if (updated.startStep !== previous.startStep || updated.endStep !== previous.endStep
      || updated.channelItemIndex !== previous.channelItemIndex || updated.repeatIndex !== previous.repeatIndex) {
      selectBlock(updated, false);
      onSelectBlockRef.current?.(updated);
    }
  }, [rows, selectBlock]);

  useImperativeHandle(gridRef, () => ({
    setSong: (song, ast, source) => {
      setSnapshot({ source: source ?? '', ast: (ast as AST | undefined) ?? null });
      setPendingSeqFlatten(null);
      if (expectedSourceRef.current !== source) {
        if (arrangeStatusTimerRef.current != null) {
          window.clearTimeout(arrangeStatusTimerRef.current);
          arrangeStatusTimerRef.current = null;
        }
        setArrangeStatus(null);
      }
      expectedSourceRef.current = null;
      const next = buildRows(song, ast, source ?? '');
      setRows(next.rows);
      setSectionBlocks(next.sectionBlocks);
      globalEventTotalRef.current = next.globalEventTotal;
      layoutTotalRef.current = next.globalEventTotal + stepsPerBarOf(ast);
      setGlobalEventTotal(next.globalEventTotal);
      setZoomMode('auto');
      setSliceWindow(null);
      setSectionFocusState(null);
      sectionFocusRef.current = null;
      if (scrollerRef.current) scrollerRef.current.scrollLeft = 0;
      setScrollLeft(0);
      if (next.rows.length > 0 && playbackStatus.get() === 'stopped') {
        showIdlePlayhead(next.rows);
      } else {
        positionsRef.current = {};
        globalStepRef.current = null;
        paintGlobalCursor(null);
        for (const row of next.rows) paintChannelCursor(row.channelId, undefined);
        paintPaused(false);
      }
    },
    invalidateSource: (liveSource) => {
      // Keep the live buffer (same as the tracker) so a later successful parse can
      // replace this snapshot. Emptying source made every arrange edit fail the
      // previous-match gate with "The text changed…" until the app was reloaded.
      if (arrangeStatusTimerRef.current != null) {
        window.clearTimeout(arrangeStatusTimerRef.current);
        arrangeStatusTimerRef.current = null;
      }
      setSnapshot({ source: liveSource ?? '', ast: null });
      setPendingSeqFlatten(null);
      // Spec 135: the parse-failure message moved to the shared banner;
      // clear any lingering arrange status instead of restating it here.
      setArrangeStatus(null);
      expectedSourceRef.current = null;
    },
    setPosition: (channelId, progress) => {
      const window = slicePlaybackRemapRef.current ? sectionFocusRef.current?.window : null;
      const step = mapProgressIntoWindowSteps(progress, window, globalEventTotalRef.current);
      // Paint via DOM — avoid React re-rendering every block on each audio tick.
      paintChannelCursor(channelId, step);
      if (pausedRef.current) paintPaused(false);
    },
    setGlobalProgress: (progress) => {
      const window = slicePlaybackRemapRef.current ? sectionFocusRef.current?.window : null;
      const step = mapProgressIntoWindowSteps(progress, window, globalEventTotalRef.current);
      paintGlobalCursor(step);
      if (pausedRef.current) paintPaused(false);
    },
    pausePositions: () => paintPaused(true),
    resumePositions: () => paintPaused(false),
    clearPositions: () => showIdlePlayhead(),
    setSliceHighlight: (window) => setSliceWindow(window),
    setSlicePlaybackRemap: (remap) => {
      slicePlaybackRemapRef.current = remap;
    },
    clearPatternSelection: () => {
      selectBlock(null);
      setFormSelection(null);
      setLaneId(null);
      setPendingSeqFlatten(null);
      confirmedSeqFlattenRef.current.clear();
    },
    setSelectedBlock: (block, notify) => {
      selectBlock(block, notify);
    },
    selectFirstBlockOf: (patName) => {
      let first: Segment | null = null;
      for (const row of rowsRef.current) {
        const seg = row.segs.find((s) => s.patName === patName);
        if (seg && (!first || seg.startStep < first.startStep)) first = seg;
      }
      if (!first) return false;
      const block: SelectedPatternBlock = first;
      selectBlock(block);
      setLaneId(block.channelId);
      setFormSelection(null);
      setPendingSeqFlatten(null);
      requestAnimationFrame(() => {
        const scroller = scrollerRef.current;
        if (!scroller) return;
        const px = pxPerStepRef.current;
        const left = block.startStep * px;
        const right = block.endStep * px;
        if (left < scroller.scrollLeft || right > scroller.scrollLeft + scroller.clientWidth) {
          scroller.scrollLeft = Math.max(0, left - 4 * px);
          setScrollLeft(scroller.scrollLeft);
        }
      });
      return true;
    },
    setTrackerState: (next) => {
      setTrackerState(next);
    },
    setSequenceContext: (info) => {
      setSequenceContext(info);
    },
    setSectionFocus: (info) => {
      const prevWindow = sectionFocusRef.current?.window;
      sectionFocusRef.current = info;
      setSectionFocusState(info);
      setFocusColumnRect(sectionWindowRectPx(info?.window, pxPerStepRef.current));
      const window = info?.window;
      const windowChanged = !prevWindow || !window
        || prevWindow.startStep !== window.startStep
        || prevWindow.endStep !== window.endStep;
      if (window && windowChanged) {
        const startStep = window.startStep;
        const nextPositions = channelPositionsAtStep(rowsRef.current, startStep);
        positionsRef.current = nextPositions;
        globalStepRef.current = startStep;
        paintGlobalCursor(startStep);
        for (const row of rowsRef.current) {
          paintChannelCursor(row.channelId, nextPositions[row.channelId]);
        }
        paintPaused(false);
      }
    },
    dispose: () => {
      setRows([]);
      setSectionBlocks([]);
      positionsRef.current = {};
      globalStepRef.current = null;
      paintGlobalCursor(null);
      channelCursorRefs.current.clear();
      paintPaused(false);
      setSliceWindow(null);
      setSectionFocusState(null);
      setZoomMode('auto');
      if (selectedPatNameRef.current) onNavigateRef.current?.(null);
      selectedPatNameRef.current = null;
      setSelectedPatName(null);
      setSelectedSeg(null);
      setTrackerState({ open: false, patName: null });
      onSelectBlockRef.current?.(null);
      dragRef.current = null;
      setDragPreview(null);
    },
  }), [paintChannelCursor, paintGlobalCursor, paintPaused, selectBlock, showIdlePlayhead]);

  const empty = rows.length === 0;

  const sectionLane = useMemo(() => {
    if (rows.length === 0) return { blocks: [] as ArrangementSectionBlock[], tailEvents: 0, displayTotal: 0 };
    const refRow = rows.find((row) => row.channelId === sectionBlocks[0]?.channelId) ?? rows[0];
    return {
      blocks: sectionBlocks,
      // Spec 127 T032: trailing append bar included, so the section lane also
      // ends with empty drop space.
      tailEvents: layoutTotal - refRow.displayTotal,
      displayTotal: refRow.displayTotal,
    };
  }, [rows, layoutTotal, sectionBlocks]);

  const { source, ast } = snapshot;
  // Spec 135: the parse-failure explanation moved to the shared banner — a
  // failed parse keeps the live source with a null AST, and the banner
  // (not this empty state) tells the user the lanes return after a
  // successful parse. Non-parse empty states keep their text.
  const emptyStatus = arrangeStatus
    ?? (source && !ast ? null : 'Parse a song with channels to show the Pattern Grid.');
  // FR-009: all-rest patterns render as silence (dim + hatch + length) on the
  // grid blocks; sustain-only patterns are not silence.
  const patternSilence = useMemo(() => collectPatternSilence(source, ast), [source, ast]);
  const bank = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      for (const seg of row.segs) counts.set(seg.patName, (counts.get(seg.patName) ?? 0) + 1);
    }
    const names = new Set(listStatementSpans(source).flatMap((span) => span.kind === 'pat' ? [span.name] : []));
    return [...names].map((name) => ({ name, count: counts.get(name) ?? 0 }));
  }, [source, rows]);

  const refChannel = sectionLane.blocks[0]?.channelId;
  const refForm = useMemo(() => ast && refChannel != null ? formBinding(ast, source, refChannel) : null,
    [ast, source, refChannel]);
  const formModel = useMemo(() => refForm && onApplySource ? inspectFormTarget(source, ast!, refForm.formName) : null,
    [refForm, onApplySource, source, ast]);
  const formIndex = refChannel === formSelection?.channelId ? formSelection?.index : undefined;
  const sectionName = formIndex == null ? undefined : formModel?.items[formIndex]?.name;
  const showSectionLane = sectionLane.blocks.length > 0 && (!!onPlaySlice || !!formModel);
  const lane = rows.find((row) => row.channelId === laneId) ?? rows[0];
  const laneForm = useMemo(() => lane && ast && refForm && formIndex != null ? formBinding(ast, source, lane.channelId) : null,
    [lane, ast, refForm, formIndex, source]);
  const laneEnd = laneForm?.formName === refForm?.formName && laneForm
    ? lane?.segs.filter((seg) => seg.channelItemIndex === formIndex).at(-1)
    : lane?.segs.at(-1);
  const arrangeBlock = selectedSeg ?? laneEnd;
  const arrangeTarget = useMemo(() => onApplySource && ast && arrangeBlock ? inspectArrangementTarget(source, ast, arrangeBlock) : null,
    [onApplySource, ast, source, arrangeBlock]);
  const blockTargetMismatch = selectedSeg && arrangeTarget
    && arrangeTarget.model.items[selectedSeg.itemIndexInSeq]?.name !== selectedSeg.patName;
  const targetReason = arrangeTarget?.reason
    ?? (blockTargetMismatch ? 'This block does not map to a single editable item — read-only on the grid.' : null);
  const adoptSourceLocally = (next: string): boolean => {
    try {
      const nextAst = parse(next);
      const nextSong = resolveSong(nextAst);
      const built = buildRows(nextSong, nextAst, next);
      setSnapshot({ source: next, ast: nextAst });
      setRows(built.rows);
      setSectionBlocks(built.sectionBlocks);
      globalEventTotalRef.current = built.globalEventTotal;
      layoutTotalRef.current = built.globalEventTotal + stepsPerBarOf(nextAst);
      setGlobalEventTotal(built.globalEventTotal);
      return true;
    } catch {
      setSnapshot({ source: next, ast: null });
      return false;
    }
  };
  const clearArrangeStatus = () => {
    if (arrangeStatusTimerRef.current != null) {
      window.clearTimeout(arrangeStatusTimerRef.current);
      arrangeStatusTimerRef.current = null;
    }
    setArrangeStatus(null);
  };
  const showArrangeStatus = (message: string | null, ephemeral = false) => {
    if (arrangeStatusTimerRef.current != null) {
      window.clearTimeout(arrangeStatusTimerRef.current);
      arrangeStatusTimerRef.current = null;
    }
    setArrangeStatus(message);
    if (message && ephemeral) {
      arrangeStatusTimerRef.current = window.setTimeout(() => {
        arrangeStatusTimerRef.current = null;
        setArrangeStatus(null);
      }, 4000);
    }
  };
  const commitArrangement = (next: string) => {
    setPendingSeqFlatten(null);
    if (next === source) return false;
    expectedSourceRef.current = next;
    if (onApplySource?.(next, source) === false) {
      expectedSourceRef.current = null;
      showArrangeStatus('The text changed. Wait for the song to reparse before editing again.');
      return false;
    }
    // Monaco already has `next`. Refresh the grid snapshot immediately so the next
    // arrange edit does not race the async parse:success and trip the previous-match gate.
    if (!adoptSourceLocally(next)) {
      showArrangeStatus('Song text no longer parses. Undo in the editor or fix the text.');
    }
    expectedSourceRef.current = null;
    return true;
  };
  const runArrange = (op: ArrangementOperation, block: SelectedPatternBlock | null, pattern?: string) => {
    if (!onApplySource || !ast) return;
    const targetBlock = block ?? selectedSeg ?? laneEnd;
    if (!targetBlock) return;
    const target = inspectArrangementTarget(source, ast, targetBlock);
    if (target.reason) {
      showArrangeStatus(target.reason);
      return;
    }
    if (op === 'dup' && target.kind === 'section') {
      showArrangeStatus('Duplicate is not available on a section role.');
      return;
    }
    const idx = targetBlock.itemIndexInSeq;
    if (idx == null && op !== 'insert') return;
    const result = editArrangement(source, target, op, idx, pattern);
    if (!result.ok) {
      const last = target.model.items.length - 1;
      showArrangeStatus(op === 'left' && idx === 0 ? 'This block is already first in the sequence.'
        : op === 'right' && idx === last ? 'This block is already last in the sequence.'
        : result.reason ?? 'This arrangement edit cannot be applied.');
      return;
    }
    const apply = () => {
      if (!commitArrangement(result.nextSource)) return;
      let nextIndex: number | null = idx;
      if (op === 'left' && idx != null) nextIndex = idx - 1;
      if (op === 'right' && idx != null) nextIndex = idx + 1;
      if (op === 'del') nextIndex = null;
      const nextName = result.newPatternName ?? (op === 'swap' ? pattern : undefined) ?? targetBlock.patName;
      if (selectedSeg) {
        selectBlock(nextIndex == null ? null : { ...selectedSeg, itemIndexInSeq: nextIndex, patName: nextName });
      }
      const consumers = result.sharedConsumers;
      showArrangeStatus(result.newPatternName ? `Cloned as ${result.newPatternName}`
        : consumers.length > 1 ? `This sequence is shared, so channels ${consumers.join(', ')} all change.` : null,
      !!result.newPatternName || consumers.length > 1);
    };
    if (result.requiresFlattenConfirm && !confirmedSeqFlattenRef.current.has(result.statementKey)) {
      clearArrangeStatus();
      setPendingSeqFlatten({ statementKey: result.statementKey, label: targetBlock.seqName ?? `channel ${targetBlock.channelId}`, apply });
    } else {
      apply();
    }
  };
  const blockCommandsFor = (block: SelectedPatternBlock): VisualCommand[] => {
    const target = ast && onApplySource ? inspectArrangementTarget(source, ast, block) : null;
    const canEdit = !!target && !target.reason;
    const idx = block.itemIndexInSeq;
    const last = target?.model.items.length ?? 0;
    // Labels + shortcut column per mockup 04 .menu; entries without an
    // existing action ("Swap with next", "Group into sequence") stay out
    // (spec 126 decision 10 — QA gap notes, not new actions).
    return [
      { id: 'edit', label: 'Edit pattern', shortcut: 'Enter', enabled: () => !!onOpenInTracker, run: () => onOpenInTracker?.(block) },
      { id: 'goto', label: 'Go to code', shortcut: 'F12', enabled: () => !!target?.reason && target.line != null, run: () => onJumpToLine?.(target!.line!) },
      { id: 'left', label: 'Move left', shortcut: 'Alt+←', enabled: () => canEdit && idx != null && idx > 0, run: () => runArrange('left', block) },
      { id: 'right', label: 'Move right', shortcut: 'Alt+→', enabled: () => canEdit && idx != null && idx < last - 1, run: () => runArrange('right', block) },
      { id: 'dup', label: 'Duplicate (linked)', shortcut: 'Ctrl+D', enabled: () => canEdit && idx != null && target?.kind !== 'section', run: () => runArrange('dup', block) },
      { id: 'clone', label: 'Clone unique', shortcut: 'Ctrl+Shift+D', enabled: () => canEdit && idx != null, run: () => runArrange('clone', block) },
      { id: 'insert', label: 'Insert pattern after…', shortcut: 'Ins', enabled: () => canEdit,
        run: () => setContextMenu((cur) => (cur ? { ...cur, chooser: 'insert' } : cur)) },
      { id: 'swap', label: 'Replace with…', shortcut: '▸', enabled: () => canEdit && idx != null,
        run: () => setContextMenu((cur) => (cur ? { ...cur, chooser: 'swap' } : cur)) },
      { id: 'copy', label: 'Copy', shortcut: 'Ctrl+C', enabled: () => true, run: () => { clipboardRef.current = block; showArrangeStatus(`Copied ${block.patName}`, true); } },
      { id: 'paste', label: 'Paste after', shortcut: 'Ctrl+V', enabled: () => canEdit && clipboardRef.current != null, run: () => { if (clipboardRef.current) runArrange('insert', block, clipboardRef.current.patName); } },
      { id: 'del', label: 'Delete', shortcut: 'Del', enabled: () => canEdit && idx != null, run: () => runArrange('del', block) },
    ];
  };

  const commandRegistryFor = (block: SelectedPatternBlock): VisualCommandRegistry => {
    const registry = new VisualCommandRegistry();
    for (const command of blockCommandsFor(block)) registry.register(command);
    return registry;
  };

  const openContextMenu = (block: SelectedPatternBlock, x: number, y: number) => {
    setContextMenu({ x, y, block });
  };

  const runBlockKey = (block: SelectedPatternBlock, event: KeyboardEvent<HTMLDivElement>): boolean => {
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      return commandRegistryFor(block).run('del');
    }
    if (mod && key === 'd') {
      event.preventDefault();
      return commandRegistryFor(block).run('dup');
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      return commandRegistryFor(block).run('left');
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      return commandRegistryFor(block).run('right');
    }
    if (event.key === 'F10' && event.shiftKey) {
      event.preventDefault();
      const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
      openContextMenu(block, rect.left, rect.bottom);
      return true;
    }
    if (event.key === 'F12') {
      event.preventDefault();
      return commandRegistryFor(block).run('goto');
    }
    if (mod && key === 'c') {
      event.preventDefault();
      clipboardRef.current = block;
      showArrangeStatus(`Copied ${block.patName}`, true);
      return true;
    }
    if (mod && key === 'v' && clipboardRef.current) {
      event.preventDefault();
      runArrange('insert', block, clipboardRef.current.patName);
      return true;
    }
    return false;
  };

  const selectLane = (channelId: number) => {
    selectBlock(null);
    setLaneId(channelId);
    if (formSelection && ast && formBinding(ast, source, channelId)?.formName !== refForm?.formName) {
      setFormSelection(null);
    }
    setPendingSeqFlatten(null);
    // Spec 127 (user report 2026-12-23): no "Ch N ready for + Insert" toast —
    // the head outline plus the whole-lane tint already show the selection,
    // and the toast duplicated the arrange bar's read-only reason message.
  };
  const runForm = (op: 'left' | 'right' | 'dup' | 'del' | 'clone') => {
    if (!ast || !formModel || !formSelection || formIndex == null) return;
    const nextIndex = op === 'left' ? formIndex - 1 : op === 'right' ? formIndex + 1 : formIndex;
    const result = op === 'left' || op === 'right' ? moveFormSection(source, formModel, formIndex, nextIndex)
      : op === 'dup' ? duplicateFormSection(source, formModel, formIndex)
      : op === 'del' ? deleteFormSection(source, formModel, formIndex)
      : cloneSectionInForm(source, ast, formModel, formIndex, { replaceSlot: true });
    if (!result.ok) {
      showArrangeStatus(result.reason ?? 'This form edit cannot be applied.');
      return;
    }
    if (commitArrangement(result.nextSource)) {
      clearArrangeStatus();
      setFormSelection({ ...formSelection, index: Math.min(nextIndex, result.model.items.length - 1) });
    }
  };

  const dropInsertIndex = (row: PatternGridRow, event: ReactDragEvent<HTMLDivElement>): number => {
    const rect = event.currentTarget.getBoundingClientRect();
    // Pointer position in global steps (px-per-step geometry); past the last
    // block — trailing append bar and any zoomed-out slack included — it
    // resolves to the end gap.
    const step = rect.width > 0 && pxPerStep > 0 ? (event.clientX - rect.left) / pxPerStep : 0;
    return laneInsertIndex(row, step);
  };

  /**
   * Spec 127 FR-005: section-role lanes accept bank-pattern drops and
   * within-role block moves; a block drag from a different role (or from a
   * classic lane) is refused with a reason (plan open question 2).
   */
  const sectionDropRefusal = (
    payload: ArrangeDragPayload,
    target: ReturnType<typeof inspectArrangementTarget>,
  ): string | null => {
    if (target.kind !== 'section' || payload.kind !== 'block' || !ast || !source) return null;
    const from = inspectArrangementTarget(source, ast, payload);
    const sameRole = from.kind === 'section'
      && from.model.sectionName === target.model.sectionName
      && from.model.role === target.model.role;
    return sameRole ? null : 'Cross-role block moves are not supported yet — use the context menu.';
  };

  const chip = (ast as { chip?: string } | null)?.chip ?? 'gameboy';

  /** Spec 127 T022: pitch-contour samples per pattern (Song-page contract, decision 12). */
  const contourByPattern = useMemo(() => {
    const map = new Map<string, number[]>();
    const events = (ast as unknown as { patternEvents?: Record<string, Array<Record<string, unknown>>> } | null)?.patternEvents ?? {};
    for (const [name, evs] of Object.entries(events)) {
      try {
        const contour = downsample(rawContour(evs as never), 36);
        // An all-rest (silence) pattern has no visible bars; the silence
        // styling carries the state instead (same rule as the bank mini-strip).
        if (contour.some((s) => s >= 0)) map.set(name, contour);
      } catch {
        // Pattern with no mappable events — no strip.
      }
    }
    return map;
  }, [ast]);

  /** Bar-line spacing in px — inherits to every track as --bar (Song-page lane look). */
  const barPx = stepsPerBar * pxPerStep;
  /** Spec 127 T023/T032: bar numbers span the rendered track (layoutTotal), so
   *  the trailing append bar is numbered like the mockup's empty tail. */
  const barNumbers = useMemo(() => {
    const count = Math.max(1, Math.ceil(layoutTotal / stepsPerBar));
    return Array.from({ length: count }, (_, i) => ({ step: i * stepsPerBar, label: i + 1 }));
  }, [layoutTotal, stepsPerBar]);

  const handleTrackDragOver = (row: PatternGridRow) => (event: ReactDragEvent<HTMLDivElement>) => {
    const payload = readArrangeDrag(event);
    if (!payload) return;
    event.preventDefault();
    event.stopPropagation();

    // Spec 126 FR-002: refused drops on read-only (cat()/alias/nested-seq) lanes
    // show a refuse outline plus the reason tooltip with a Go to code action.
    // Spec 127 FR-005: section-role lanes accept drops; only read-only targets
    // and cross-role block moves are refused.
    if (ast && source) {
      const refBlock = row.segs[0];
      if (refBlock) {
        const target = inspectArrangementTarget(source, ast, refBlock);
        const refusal = target.reason ?? sectionDropRefusal(payload, target);
        if (refusal) {
          event.dataTransfer.dropEffect = 'none';
          setDropTarget(null);
          setDragRefuse({
            channelId: row.channelId,
            reason: refusal,
            line: target.line ?? null,
          });
          return;
        }
      }
    }
    setDragRefuse(null);

    const copyMod = isCopyModifier(event);
    event.dataTransfer.dropEffect = payload.kind === 'bank' || copyMod ? 'copy' : 'move';
    setDropTarget({ channelId: row.channelId, insertAt: dropInsertIndex(row, event) });
    setDragCopyHint(copyMod && payload.kind === 'block' ? { x: event.clientX, y: event.clientY } : null);
    const scroller = scrollerRef.current;
    if (scroller) {
      const delta = edgeAutoscrollDelta(event.clientX, scroller.getBoundingClientRect());
      if (delta !== 0) scroller.scrollLeft += delta;
    }
  };

  const handleTrackDragLeave = (event: ReactDragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDropTarget(null);
      setDragRefuse(null);
      setDragCopyHint(null);
    }
  };

  const handleTrackDrop = (row: PatternGridRow) => (event: ReactDragEvent<HTMLDivElement>) => {
    const payload = readArrangeDrag(event);
    setDropTarget(null);
    setDragRefuse(null);
    setDragCopyHint(null);
    if (!payload) return;
    event.preventDefault();
    event.stopPropagation();
    if (!ast || !onApplySource || !source) return;
    const refBlock = row.segs[0];
    if (!refBlock) {
      showArrangeStatus(`Channel ${row.channelId} has no editable arrangement.`);
      setLaneId(row.channelId);
      return;
    }
    const target = inspectArrangementTarget(source, ast, refBlock);
    const refusal = target.reason ?? sectionDropRefusal(payload, target);
    if (refusal) {
      selectLane(row.channelId);
      showArrangeStatus(refusal);
      return;
    }
    const insertAt = dropInsertIndex(row, event);
    let result: SequenceEditResult | (SectionRoleEditResult & { requiresFlattenConfirm: boolean; sharedConsumers: number[] });
    if (target.kind === 'section') {
      // Spec 127 FR-005: section-role lanes accept bank-pattern inserts and
      // within-role block moves through the section writeback (one edit each).
      let sectionResult: SectionRoleEditResult;
      if (payload.kind === 'bank') {
        if (payload.item !== 'pat') {
          showArrangeStatus('Drop sequences onto Song page roles.');
          return;
        }
        sectionResult = insertSectionRoleItemAtGap(source, target.model, payload.name, insertAt);
      } else {
        sectionResult = moveSectionRoleToGap(source, target.model, payload.itemIndexInSeq, insertAt, isCopyModifier(event));
      }
      result = { ...sectionResult, requiresFlattenConfirm: target.compact, sharedConsumers: [] };
    } else if (payload.kind === 'bank') {
      if (payload.item !== 'pat') {
        showArrangeStatus('Drop sequences onto Song page roles.');
        return;
      }
      result = insertArrangementAtGap(source, ast, target.model.target, { name: payload.name, modifiers: [] }, insertAt);
    } else {
      result = transferArrangementToGap(
        source, ast, blockSequenceTarget(payload), payload.itemIndexInSeq, target.model.target, insertAt, isCopyModifier(event),
      );
    }
    if (!result.ok) {
      selectLane(row.channelId);
      showArrangeStatus(result.reason ?? 'This arrangement edit cannot be applied.');
      return;
    }
    const label = refBlock.seqName ?? `channel ${row.channelId}`;
    const apply = () => {
      if (!commitArrangement(result.nextSource)) return;
      onArrangeDropRef.current?.();
      selectBlock(null);
      setLaneId(row.channelId);
      const consumers = result.sharedConsumers;
      showArrangeStatus(
        consumers.length > 1 ? `This sequence is shared, so channels ${consumers.join(', ')} all change.` : null,
        consumers.length > 1,
      );
    };
    if (result.requiresFlattenConfirm && !confirmedSeqFlattenRef.current.has(result.statementKey)) {
      clearArrangeStatus();
      setPendingSeqFlatten({ statementKey: result.statementKey, label, apply });
    } else {
      apply();
    }
  };

  useEffect(() => {
    const onDragEnd = () => {
      setDropTarget(null);
      setDragRefuse(null);
      setDragCopyHint(null);
    };
    window.addEventListener('dragend', onDragEnd);
    return () => window.removeEventListener('dragend', onDragEnd);
  }, []);

  useEffect(() => {
    if (!contextMenu) return;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!(event.target as Element | null)?.closest?.('.bb-pgrid__context-menu')) setContextMenu(null);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') setContextMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [contextMenu]);

  // Spec 127 (user request): clamp the menu inside the viewport — near a
  // screen edge it flips inward instead of rendering off-screen. Runs before
  // paint so the raw cursor position is never visible.
  useLayoutEffect(() => {
    if (!contextMenu) {
      setContextMenuPos(null);
      return;
    }
    const el = contextMenuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const margin = 8;
    const maxX = Math.max(margin, window.innerWidth - rect.width - margin);
    const maxY = Math.max(margin, window.innerHeight - rect.height - margin);
    setContextMenuPos({
      x: Math.min(Math.max(margin, contextMenu.x), maxX),
      y: Math.min(Math.max(margin, contextMenu.y), maxY),
    });
  }, [contextMenu]);

  const sectionLengths = arrangeTarget?.kind === 'section'
    ? arrangeTarget.model.allRoles.map(({ role, items }) => ({
      role,
      length: items.reduce((total, item) => total + patternStepCount(ast?.patternEvents?.[item.name]), 0),
    }))
    : [];
  const hasSectionMismatch = new Set(sectionLengths.map(({ length }) => length)).size > 1;

  const draggingLoop = !!dragPreview && 'loop' in dragPreview;
  const shownLoop = draggingLoop ? dragPreview.loop ?? null : loopRange;
  const shownLoopInactive = !!shownLoop && !loopEnabled && !draggingLoop;
  /** Spec 014 play precedence: while section focus is on, Play ignores the loop
   *  range, so it is drawn dimmed like a Loop-off range (spec 127 user request). */
  const loopOverriddenByFocus = !!shownLoop && !!sectionFocus && loopEnabled && !draggingLoop;
  const loopDimmed = shownLoopInactive || loopOverriddenByFocus;
  const shownStart = dragPreview && 'start' in dragPreview ? dragPreview.start ?? null : pendingStart;
  const showStartMarker = (!shownLoop || shownLoopInactive) && shownStart !== null && shownStart > 0;

  useLayoutEffect(() => {
    rangeShownRef.current = { loop: shownLoop, start: showStartMarker ? shownStart : null };
    updateRangeOverlay();
  }, [shownLoop, shownStart, showStartMarker, rows, layoutTotal, pxPerStep, updateRangeOverlay]);

  const loopRect = shownLoop ? rangeOverlay.loopRect : null;
  const startMarkerLeft = showStartMarker ? rangeOverlay.startLeft : null;
  const stepLabel = (step: number): string => `step ${step + 1}`;

  const posStep = shownStart !== null && shownStart > 0 ? shownStart : 0;
  const navReadout = useMemo(() => {
    const position = posStep > 0
      ? { step: String(posStep), time: formatStepClock(posStep, bpm) }
      : null;
    if (!shownLoop) {
      return { position, loop: null as null | { steps: string; time: string; inactive: boolean } };
    }
    const loopStart = shownLoop.startStep;
    const loopEnd = Math.max(loopStart, shownLoop.endStep);
    if (loopEnd <= loopStart) {
      return { position, loop: null };
    }
    const loopEndDisplay = Math.max(loopStart, loopEnd - 1);
    return {
      position,
      loop: {
        steps: `${loopStart}–${loopEndDisplay}`,
        time: `${formatStepClock(loopStart, bpm)}–${formatStepClock(loopEnd, bpm)}`,
        inactive: loopDimmed,
      },
    };
  }, [bpm, posStep, shownLoop, loopDimmed]);

  // Non-passive wheel listener: React's onWheel is passive, so preventDefault
  // fails and macOS pinch / Ctrl+scroll never reaches applyZoom reliably.
  // Spec 127 (user decision): plain wheel zooms about the cursor; Shift+wheel
  // scrolls sideways; Ctrl/Cmd+wheel keeps its global-contract meaning (zoom).
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onWheel = (event: WheelEvent): void => {
      if (event.shiftKey) {
        event.preventDefault();
        scroller.scrollLeft += event.deltaY || event.deltaX;
        return;
      }
      if (event.deltaY === 0) return; // horizontal trackpad swipe scrolls natively
      event.preventDefault();
      const direction = event.deltaY < 0 ? 'in' : 'out';
      applyZoom('manual', steppedPxPerStep(pxPerStepRef.current, direction), event.clientX);
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [applyZoom, empty]);

  // Spec 127 (user decision 2026-12-23): each head row owns its own ✕ — the
  // Bars row clears the loop range / start marker, the Sections row exits
  // section focus. No cross-row peeling.
  const rulerClearControl = loopRange ? (
    <button
      aria-label="Clear loop range"
      className="bb-pgrid__btn bb-pgrid__btn--clear-range"
      onClick={(event) => {
        event.stopPropagation();
        clearPlaybackLoopRange();
      }}
      title="Clear loop range"
      type="button"
    >
      ✕
    </button>
  ) : pendingStart !== null && pendingStart > 0 ? (
    <button
      aria-label="Clear start marker"
      className="bb-pgrid__btn bb-pgrid__btn--clear-range"
      onClick={(event) => {
        event.stopPropagation();
        setPlaybackStartStep(null);
      }}
      title="Clear start marker (play from the beginning)"
      type="button"
    >
      ✕
    </button>
  ) : null; // spec 127 (user request): no "Pos" label — the bar numbers are self-evident

  return (
    <div
      className="bb-pgrid"
      role="region"
      aria-label="Pattern grid"
      data-empty={empty && bank.length === 0 ? 'true' : undefined}
      data-section-focus={sectionFocus ? 'true' : undefined}
      data-pat-select={selectedPatName ? 'true' : undefined}
      data-zoom-mode={zoomMode}
      style={{
        ['--bb-pgrid-px-per-step' as string]: `${pxPerStep}px`,
        ['--bar' as string]: `${barPx}px`,
      }}
    >
      {empty ? (
        <div className="bb-pgrid__arrange" role="status">
          {emptyStatus ? (
            <span className="bb-pgrid__arrange-status">{emptyStatus}</span>
          ) : null}
        </div>
      ) : null}
      {empty ? null : (
        <>
          {sequenceContext ? (
            <div className="bb-pgrid__context-bar" role="navigation" aria-label="Sequence context">
              <span className="bb-pgrid__context-bar-tag">Opened from Song</span>
              <span className="bb-pgrid__context-bar-trail">{sequenceContext.section} › {sequenceContext.role} ›</span>
              <span className="bb-pgrid__context-bar-name">{sequenceContext.sequence}</span>
              <span className="bb-pgrid__tools-spacer" />
              {onReturnToSong ? (
                <button
                  type="button"
                  className="bb-pgrid__context-bar-return"
                  onClick={() => onReturnToSong()}
                  title="Return to the Song page"
                >
                  ← Song
                </button>
              ) : null}
            </div>
          ) : null}
          <div className="bb-pgrid__tools-row" role="toolbar" aria-label="Pattern grid tools">
            {onToggleBankDrawer ? (
              <button
                type="button"
                className="bb-pgrid__chip"
                onClick={() => onToggleBankDrawer()}
                title="Toggle the bank drawer (Ctrl/Cmd+B)"
                aria-label="Toggle bank drawer"
              >
                ☰ Banks
              </button>
            ) : null}
            <span className="bb-pgrid__tools-spacer" />
            <button
              type="button"
              className={`bb-pgrid__chip${autoFollow ? ' bb-pgrid__chip--lit' : ''}`}
              onClick={() => settingPatternGridAutoFollow.set(!autoFollow)}
              aria-pressed={autoFollow}
              title="Auto-follow: scroll newly added, duplicated or moved blocks into view. Scroll only — never changes zoom (FR-008)."
            >
              Follow: {autoFollow ? 'on (scroll)' : 'off'}
            </button>
            {/* Spec 127 (user decision): graphical S/M/L zoom presets replace the
                −/Auto/Fit/+ cluster and the static Zoom chip; the mouse wheel
                still fine-tunes between presets. */}
            <div className="bb-pgrid__zoom-seg" role="toolbar" aria-label="Pattern grid zoom">
              {ZOOM_PRESETS.map((preset) => (
                <button
                  key={preset.px}
                  type="button"
                  className={`bb-pgrid__zoom-seg-btn${activeZoomPresetPx === preset.px ? ' bb-pgrid__zoom-seg-btn--active' : ''}`}
                  aria-pressed={activeZoomPresetPx === preset.px}
                  aria-label={preset.label}
                  title={`${preset.label} — ${preset.px} px per step.${preset.hint} Mouse wheel fine-tunes.`}
                  onClick={() => applyZoom('manual', preset.px)}
                >
                  <svg width="20" height="14" viewBox="0 0 20 14" aria-hidden="true" focusable="false">
                    {preset.bars.map((bar, i) => (
                      <rect key={i} x={bar.x} y="2" width={bar.w} height="10" rx="1.5" fill="currentColor" />
                    ))}
                  </svg>
                </button>
              ))}
            </div>
          </div>
          <div className="bb-pgrid__body">
            <div className="bb-pgrid__gutter" aria-hidden={false}>
              <div className="bb-pgrid__gutter-row bb-pgrid__gutter-row--ruler">
                <span className="bb-pgrid__section-heading">Bars</span>
                <div className="bb-pgrid__controls bb-pgrid__controls--ruler">{rulerClearControl}</div>
              </div>
              {showSectionLane ? (
                <div className="bb-pgrid__gutter-row bb-pgrid__gutter-row--sections">
                  <span className="bb-pgrid__section-heading">{refForm ? 'Form' : 'Sections'}</span>
                  <div className="bb-pgrid__controls">
                    {sectionFocus && onExitSectionFocus ? (
                      <button
                        aria-label="Exit section focus"
                        className="bb-pgrid__btn bb-pgrid__btn--clear-range"
                        onClick={(event) => {
                          event.stopPropagation();
                          onExitSectionFocus();
                        }}
                        title="Exit section focus (Esc)"
                        type="button"
                      >
                        ✕
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
              {rows.map((row) => {
                const info = channelInfo[row.channelId];
                return (
                  <div
                    className={`bb-pgrid__gutter-row${laneId === row.channelId ? ' bb-pgrid__gutter-row--lane-selected' : ''}`}
                    key={`gutter-${row.channelId}`}
                    style={{ '--ch': row.color } as CSSProperties}
                    onClick={() => selectLane(row.channelId)}
                    title={`Select channel ${row.channelId} as the + Insert target (append on this lane)`}
                  >
                    <button
                      aria-label={`Select channel ${row.channelId} for + Insert`}
                      aria-pressed={laneId === row.channelId}
                      className="bb-pgrid__lane-select"
                      onClick={(event) => {
                        event.stopPropagation();
                        selectLane(row.channelId);
                      }}
                      title={`Select channel ${row.channelId} as the + Insert target (append on this lane)`}
                      type="button"
                    >
                      <span aria-hidden="true" className="bb-pgrid__chnum">{row.channelId}</span>
                      <span className="bb-pgrid__lane-name">{getChannelMeta(chip, row.channelId).label}</span>
                    </button>
                    <div className="bb-pgrid__controls">
                      <button
                        aria-label={`Mute channel ${row.channelId}`}
                        aria-pressed={!!info?.muted}
                        className={`bb-pgrid__btn bb-pgrid__btn--mute${info?.muted ? ' bb-pgrid__btn--active' : ''}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleChannelMuted(row.channelId);
                        }}
                        title={`Mute channel ${row.channelId}`}
                        type="button"
                      >
                        M
                      </button>
                      <button
                        aria-label={`Solo channel ${row.channelId}`}
                        aria-pressed={!!info?.soloed}
                        className={`bb-pgrid__btn bb-pgrid__btn--solo${info?.soloed ? ' bb-pgrid__btn--active' : ''}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          toggleChannelSoloed(row.channelId);
                        }}
                        title={`Solo channel ${row.channelId}`}
                        type="button"
                      >
                        S
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="bb-pgrid__scroll-col">
            <div
              className="bb-pgrid__scroller"
              onScroll={onScrollerScroll}
              ref={scrollerRef}
            >
              <div
                className="bb-pgrid__content"
                ref={contentRef}
                style={{ width: trackContentWidth > 0 ? `${trackContentWidth}px` : '100%' }}
              >
                {sectionFocus && focusColumnRect ? (
                  <div
                    aria-hidden="true"
                    className="bb-pgrid__focus-column"
                    style={focusColumnRect}
                  />
                ) : null}
                {loopRect ? (
                  <div
                    aria-hidden="true"
                    className={[
                      'bb-pgrid__loop-range',
                      dragPreview ? 'bb-pgrid__loop-range--preview' : '',
                      loopDimmed ? 'bb-pgrid__loop-range--inactive' : '',
                    ].filter(Boolean).join(' ')}
                    style={loopRect}
                  />
                ) : null}
                {startMarkerLeft ? (
                  <div
                    aria-hidden="true"
                    className="bb-pgrid__start-marker"
                    style={{ left: startMarkerLeft }}
                  />
                ) : null}
                <div
                  aria-hidden="true"
                  className="bb-pgrid__cursor bb-pgrid__cursor--global"
                  ref={globalCursorRef}
                  style={{
                    display: globalStepRef.current === null ? 'none' : 'block',
                    left: globalStepRef.current === null ? '0px' : `${globalStepRef.current * pxPerStep}px`,
                  }}
                />
                <div className="bb-pgrid__row bb-pgrid__row--ruler" role="group" aria-label="Playback timeline">
                  <div
                    className="bb-pgrid__track bb-pgrid__track--ruler"
                    data-range-mode={loopRange && loopEnabled ? 'loop' : pendingStart ? 'pending-start' : 'off'}
                    onLostPointerCapture={onRulerPointerCancel}
                    onPointerCancel={onRulerPointerCancel}
                    onPointerDown={(event) => beginTimelineDrag(event, 'new')}
                    onPointerMove={onRulerPointerMove}
                    onPointerUp={onRulerPointerUp}
                    ref={rulerTrackRef}
                    title={'Click: set playback start · Drag: set loop range (turns Loop on)\nAlt: snap to steps'}
                  >
                    {shownLoop ? (
                      <div
                        className={`bb-pgrid__ruler-loop${loopDimmed ? ' bb-pgrid__ruler-loop--inactive' : ''}`}
                        style={{
                          left: `${shownLoop.startStep * pxPerStep}px`,
                          width: `${(shownLoop.endStep - shownLoop.startStep) * pxPerStep}px`,
                        }}
                        title={loopOverriddenByFocus
                          ? `Loop ${stepLabel(shownLoop.startStep)} – ${stepLabel(shownLoop.endStep - 1)} (inactive while section focus is on — Play follows the focused section)`
                          : shownLoopInactive
                            ? `Loop ${stepLabel(shownLoop.startStep)} – ${stepLabel(shownLoop.endStep - 1)} (off — turn Loop on to repeat it)`
                            : `Loop ${stepLabel(shownLoop.startStep)} – ${stepLabel(shownLoop.endStep - 1)}`}
                      >
                        <span
                          aria-label="Loop start handle"
                          className="bb-pgrid__loop-handle bb-pgrid__loop-handle--start"
                          onPointerDown={(event) => beginTimelineDrag(event, 'loop-start')}
                          role="separator"
                          title="Drag to move loop start"
                        />
                        <span
                          aria-label="Loop end handle"
                          className="bb-pgrid__loop-handle bb-pgrid__loop-handle--end"
                          onPointerDown={(event) => beginTimelineDrag(event, 'loop-end')}
                          role="separator"
                          title="Drag to move loop end"
                        />
                      </div>
                    ) : null}
                    {showStartMarker ? (
                      <span
                        aria-label={`Pending start at ${stepLabel(shownStart as number)}`}
                        className="bb-pgrid__start-flag"
                        onPointerDown={(event) => beginTimelineDrag(event, 'start')}
                        role="separator"
                        style={{ left: `${(shownStart as number) * pxPerStep}px` }}
                        title={`Pending start (${stepLabel(shownStart as number)}) — drag to move`}
                      />
                    ) : null}
                    {barNumbers.map((bar) => (
                      <span
                        key={bar.step}
                        aria-hidden="true"
                        className="bb-pgrid__ruler-bar"
                        style={{ left: `calc(${bar.step * pxPerStep}px + 3px)` }}
                      >
                        {bar.label}
                      </span>
                    ))}
                  </div>
                </div>
                {showSectionLane ? (
                  <div className="bb-pgrid__row bb-pgrid__row--sections" role="group" aria-label={refForm ? 'Form sections' : 'Sequence sections'}>
                    <div className="bb-pgrid__track bb-pgrid__track--sections" ref={firstTrackRef}>
                      {sectionLane.blocks.map((block) => {
                        const displayUnits = block.endStep - block.startStep;
                        const flexBasis = `${displayUnits * pxPerStep}px`;
                        const sliceRequest: ArrangementSlicePlayRequest = {
                          channelId: block.channelId,
                          startStep: block.startStep,
                          endStep: block.endStep,
                          seqName: block.seqName,
                          patName: block.patName,
                          channelItemIndex: block.channelItemIndex,
                          repeatIndex: block.repeatIndex,
                        };
                        const inSlice = sectionFocus
                          ? segmentMatchesSectionFocus(
                            {
                              channelItemIndex: block.channelItemIndex,
                              repeatIndex: block.repeatIndex,
                              startStep: block.startStep,
                              endStep: block.endStep,
                            },
                            sectionFocus,
                          )
                          : !!sliceWindow
                            && block.startStep < sliceWindow.endStep
                            && sliceWindow.startStep < block.endStep;
                        const chipLabel = abbreviatePatternName(block.label, 11);
                        const compact = displayUnits * pxPerStep < COMPACT_LABEL_PX;
                        return (
                          <div
                            key={block.key}
                            className={[
                              'bb-pgrid__section-block',
                            inSlice || (refForm && formIndex === block.channelItemIndex) ? 'bb-pgrid__section-block--focus' : '',
                              compact ? 'bb-pgrid__section-block--compact' : '',
                            ].filter(Boolean).join(' ')}
                            style={{ flex: `0 0 ${flexBasis}` }}
                            title={`${block.label}\nClick: focus section · ▶: play section`}
                          >
                            {onPlaySlice && <button
                              aria-label={`Play sequence section ${block.label}`}
                              className="bb-pgrid__section-play"
                              onClick={(event) => {
                                event.stopPropagation();
                                onPlaySliceRef.current?.({ ...sliceRequest, autoPlay: true });
                              }}
                              title={`Play ${block.label}`}
                              type="button"
                            >
                              ▶
                            </button>}
                            <button
                              aria-label={`Focus sequence section ${block.label}`}
                              aria-pressed={refForm ? formIndex === block.channelItemIndex : undefined}
                              className="bb-pgrid__section-label"
                              onClick={() => {
                                const sameForm = refForm && ast && lane
                                  && formBinding(ast, source, lane.channelId)?.formName === refForm.formName;
                                selectLane((sameForm ? lane?.channelId : block.channelId) ?? block.channelId);
                                setFormSelection(refForm && block.channelItemIndex != null
                                  ? { channelId: block.channelId, index: block.channelItemIndex } : null);
                                onPlaySliceRef.current?.({ ...sliceRequest, autoPlay: false });
                              }}
                              title={`Focus ${block.label}`}
                              type="button"
                            >
                              {chipLabel}
                            </button>
                          </div>
                        );
                      })}
                      {sectionLane.tailEvents > 0 ? (
                        <div
                          className="bb-pgrid__block bb-pgrid__block--filler"
                          style={{ flex: `0 0 ${sectionLane.tailEvents * pxPerStep}px` }}
                        />
                      ) : null}
                    </div>
                  </div>
                ) : null}
                {rows.map((row, rowIndex) => {
                  const audible = isChannelAudible(channelInfo, row.channelId);
                  const tailEvents = layoutTotal - row.displayTotal;
                  const primaryStartByPat = new Map<string, number>();
                  const patCountOnLane = new Map<string, number>();
                  {
                    let probe = 0;
                    for (const seg of row.segs) {
                      const units = Math.max(1, seg.count);
                      if (!primaryStartByPat.has(seg.patName)) primaryStartByPat.set(seg.patName, probe);
                      patCountOnLane.set(seg.patName, (patCountOnLane.get(seg.patName) ?? 0) + 1);
                      probe += units;
                    }
                  }
                  let stepCursor = 0;
                  return (
                    <div
                      className={`bb-pgrid__row${laneId === row.channelId ? ' bb-pgrid__row--lane-selected' : ''}`}
                      role="group"
                      aria-label={`Channel ${row.channelId}`}
                      key={row.channelId}
                    >
                      <div
                        className={`bb-pgrid__track${dragRefuse?.channelId === row.channelId ? ' bb-pgrid__track--refuse' : ''}`}
                        ref={rowIndex === 0 && !showSectionLane ? firstTrackRef : undefined}
                        style={{ opacity: audible ? '1' : '0.4' }}
                        onDragEnter={handleTrackDragOver(row)}
                        onDragOver={handleTrackDragOver(row)}
                        onDragLeave={handleTrackDragLeave}
                        onDrop={handleTrackDrop(row)}
                      >
                        {row.segs.map((seg, index) => {
                          const displayUnits = Math.max(1, seg.count);
                          const startStep = stepCursor;
                          const endStep = stepCursor + Math.max(1, displayUnits);
                          stepCursor = endStep;
                          const flexBasis = `${displayUnits * pxPerStep}px`;
                          const blockLabel = seg.seqName ? `${seg.seqName} › ${seg.patName}` : seg.patName;
                          // Spec 127 (user request 2026-12-23): render the full
                          // pattern name — .bb-pgrid__block-label already has
                          // overflow:hidden + text-overflow:ellipsis + max-width:100%,
                          // so CSS truncates only when the name exceeds the block
                          // width and responds to zoom resizes. No JS pre-shortening.
                          const chipLabel = seg.patName;
                          const silenceInfo = patternSilence.get(seg.patName);
                          const isSilent = silenceInfo?.silence === true;
                          const inSlice = sectionFocus
                            ? segmentMatchesSectionFocus(
                              { channelItemIndex: seg.channelItemIndex, repeatIndex: seg.repeatIndex, startStep, endStep },
                              sectionFocus,
                            )
                            : !!sliceWindow
                              && startStep < sliceWindow.endStep
                              && sliceWindow.startStep < endStep;
                          const selected = selectedPatName === seg.patName;
                          const trackerOpenHere = trackerState.open && trackerState.patName === seg.patName;
                          const hasLinkedCopies = (patCountOnLane.get(seg.patName) ?? 0) > 1;
                          const isPrimaryInstance = primaryStartByPat.get(seg.patName) === startStep;
                          const isLinkedGhost = hasLinkedCopies && !isPrimaryInstance;
                          const isMasterInstance = hasLinkedCopies && isPrimaryInstance;
                          const blockInfo: SelectedPatternBlock = seg;
                          const isSameSeg = Boolean(
                            selectedSeg
                              && selectedSeg.channelId === blockInfo.channelId
                              && selectedSeg.seqName === blockInfo.seqName
                              && selectedSeg.channelItemIndex === blockInfo.channelItemIndex
                              && selectedSeg.repeatIndex === blockInfo.repeatIndex
                              && selectedSeg.itemIndexInSeq === blockInfo.itemIndexInSeq
                              && selectedSeg.startStep === blockInfo.startStep,
                          );
                          const selectAndNavigate = (forceSelect = false) => {
                            if (!forceSelect && isSameSeg) {
                              // Drop the block grips (Lane / Insert) but keep the pattern-name
                              // highlight so every Master on other channels does not suddenly
                              // light up when dimming lifts.
                              selectedSegRef.current = null;
                              setSelectedSeg(null);
                              onSelectBlockRef.current?.(null);
                            } else {
                              selectBlock(blockInfo);
                            }
                            setLaneId(row.channelId);
                            setFormSelection(null);
                            clearArrangeStatus();
                            setPendingSeqFlatten(null);
                          };
                          const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              selectAndNavigate();
                              return;
                            }
                            selectAndNavigate(true);
                            runBlockKey(blockInfo, event);
                          };
                          const compact = displayUnits <= 1 || displayUnits * pxPerStep < COMPACT_LABEL_PX;
                          const linkHint = isLinkedGhost
                            ? `\nLinked copy of ${seg.patName} — edits change the Master and every Linked block`
                            : isMasterInstance
                              ? `\nMaster ${seg.patName} — later Linked blocks share this pattern`
                              : '';
                          return (
                            <div
                              aria-label={`Pattern block: ${blockLabel}${isMasterInstance ? ' (Master)' : isLinkedGhost ? ' (Linked)' : ''}${isSilent ? ` (silence, ${silenceInfo!.lengthSteps} steps)` : ''}. Click to highlight all uses and go to pattern; double-click to edit in Pattern Tracker.`}
                              aria-pressed={selected}
                              className={[
                                'bb-pgrid__block',
                                compact ? 'bb-pgrid__block--compact' : '',
                                inSlice ? 'bb-pgrid__block--slice' : '',
                                selected ? 'bb-pgrid__block--selected' : '',
                                trackerOpenHere ? 'bb-pgrid__block--tracker-open' : '',
                                isMasterInstance ? 'bb-pgrid__block--master' : '',
                                isLinkedGhost ? 'bb-pgrid__block--linked-ghost' : '',
                                isSilent ? 'bb-pgrid__block--silence' : '',
                              ].filter(Boolean).join(' ')}
                              data-label={seg.patName}
                              data-start-step={startStep}
                              data-end-step={endStep}
                              data-silence={isSilent ? 'true' : undefined}
                              data-active-instance={isSameSeg ? 'true' : undefined}
                              data-tracker-open={trackerOpenHere ? 'true' : undefined}
                              data-linked-ghost={isLinkedGhost ? 'true' : undefined}
                              data-primary-instance={isPrimaryInstance ? 'true' : undefined}
                              data-master={isMasterInstance ? 'true' : undefined}
                              key={`${row.channelId}-${seg.seqName ?? 'pat'}-${seg.patName}-${index}`}
                              onClick={(event) => selectAndNavigate(event.detail >= 2)}
                              onDoubleClick={() => {
                                selectAndNavigate(true);
                                onOpenInTracker?.(blockInfo);
                              }}
                              onKeyDown={onKeyDown}
                              onContextMenu={(event) => {
                                event.preventDefault();
                                selectAndNavigate(true);
                                openContextMenu(blockInfo, event.clientX, event.clientY);
                              }}
                              role="button"
                              style={{
                                '--ch': row.color,
                                cursor: 'grab',
                                flex: `0 0 ${flexBasis}`,
                              } as CSSProperties}
                              tabIndex={0}
                              draggable
                              onDragStart={(event) => {
                                setArrangeDrag(event, {
                                  kind: 'block',
                                  channelId: row.channelId,
                                  seqName: seg.seqName,
                                  patName: seg.patName,
                                  channelItemIndex: seg.channelItemIndex,
                                  repeatIndex: seg.repeatIndex,
                                  itemIndexInSeq: seg.itemIndexInSeq,
                                  startStep,
                                  endStep,
                                });
                              }}
                              title={`${blockLabel}${linkHint}${isSilent ? `\nSilence — all ${silenceInfo!.lengthSteps} steps are rests` : ''}`}
                            >
                              <span aria-hidden="true" className="bb-pgrid__block-label">{chipLabel}</span>
                              {!compact ? (
                                // Spec 127 (user request 2026-12-23): spell out
                                // "steps" when the block is wide enough for it,
                                // else keep the short "st" — width-aware, so it
                                // responds to zoom like the CSS ellipsis does.
                                <span aria-hidden="true" className="bb-pgrid__block-len">
                                  {displayUnits * pxPerStep >= 56 ? `${seg.count} steps` : `${seg.count} st`}
                                </span>
                              ) : null}
                              {!compact && contourByPattern.get(seg.patName) ? (
                                <span aria-hidden="true" className="bb-pgrid__block-notes">
                                  {contourByPattern.get(seg.patName)!.map((sample, i) => (
                                    <i key={i} style={{ height: `${sample < 0 ? 0 : Math.max(15, Math.round(sample * 100))}%` }} />
                                  ))}
                                </span>
                              ) : null}
                              {isSilent && !compact ? (
                                <span aria-hidden="true" className="bb-pgrid__block-silence">
                                  silence · {silenceInfo!.lengthSteps}
                                </span>
                              ) : null}
                            </div>
                          );
                        })}
                        {tailEvents > 0 ? (
                          <div
                            className="bb-pgrid__block bb-pgrid__block--filler"
                            style={{ flex: `0 0 ${tailEvents * pxPerStep}px` }}
                          />
                        ) : null}
                        <div
                          aria-hidden="true"
                          className="bb-pgrid__cursor bb-pgrid__cursor--channel"
                          ref={(el) => {
                            channelCursorRefs.current.set(row.channelId, el);
                          }}
                          style={{
                            display: positionsRef.current[row.channelId] === undefined ? 'none' : 'block',
                            left: `${(positionsRef.current[row.channelId] ?? 0) * pxPerStep}px`,
                          }}
                        />
                        {dropTarget?.channelId === row.channelId ? (
                          <div
                            aria-hidden="true"
                            className="bb-pgrid__insert-marker"
                            style={{ left: `${laneGapPx(row, dropTarget.insertAt, pxPerStep)}px` }}
                          />
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="bb-pgrid__nav">
              {navReadout.position || navReadout.loop ? (
                <div className="bb-pgrid__nav-readout" aria-live="polite">
                  {navReadout.position ? (
                    <div className="bb-pgrid__nav-chip bb-pgrid__nav-chip--position" title="Playback start">
                      <span className="bb-pgrid__nav-chip-label">Position</span>
                      <span className="bb-pgrid__nav-chip-value">{navReadout.position.step}</span>
                      <span className="bb-pgrid__nav-chip-sep" aria-hidden="true" />
                      <span className="bb-pgrid__nav-chip-time">{navReadout.position.time}</span>
                    </div>
                  ) : null}
                  {navReadout.loop ? (
                    <div
                      className={`bb-pgrid__nav-chip bb-pgrid__nav-chip--loop${navReadout.loop.inactive ? ' bb-pgrid__nav-chip--inactive' : ''}`}
                      title={loopOverriddenByFocus
                        ? 'Loop range (section focus takes precedence — exit focus to loop it)'
                        : navReadout.loop.inactive ? 'Loop range (off)' : 'Loop range'}
                    >
                      <span className="bb-pgrid__nav-chip-label">Loop</span>
                      <span className="bb-pgrid__nav-chip-value">{navReadout.loop.steps}</span>
                      <span className="bb-pgrid__nav-chip-sep" aria-hidden="true" />
                      <span className="bb-pgrid__nav-chip-time">{navReadout.loop.time}</span>
                    </div>
                  ) : null}
                </div>
              ) : null}
              {needsHScroll ? (
                <div
                  aria-label="Pattern grid horizontal scroll"
                  className="bb-pgrid__hscroll"
                  onPointerDown={onHScrollTrackPointerDown}
                  ref={hscrollRef}
                  role="scrollbar"
                  aria-orientation="horizontal"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(maxScrollLeft)}
                  aria-valuenow={Math.round(scrollLeft)}
                >
                  <div
                    className="bb-pgrid__hscroll-thumb"
                    onPointerDown={onHScrollThumbPointerDown}
                    style={{ width: `${hScrollThumbWidth}px`, left: `${hScrollThumbLeft}px` }}
                  />
                </div>
              ) : (
                <div aria-hidden="true" className="bb-pgrid__nav-spacer" />
              )}
            </div>
            {sectionName && formModel && (
              <div className="bb-pgrid__arrange" role="toolbar" aria-label="Selected Form section">
                <span className="bb-pgrid__arrange-kicker">Form</span>
                <span className="bb-pgrid__arrange-name">{formModel.formName} › {sectionName}</span>
                {([
                  ['left', '◀', 'Move section earlier'], ['right', '▶', 'Move section later'],
                  ['dup', 'Dup', 'Duplicate section reference'], ['del', 'Del', 'Delete section reference'],
                  ['clone', 'Clone', 'Clone Section'],
                ] as const).map(([op, label, title]) => (
                  <button key={op} type="button" className="bb-pgrid__btn bb-pgrid__btn--bar"
                    aria-label={title} title={title} onClick={() => runForm(op)}>{label}</button>
                ))}
              </div>
            )}
            {((selectedSeg && onOpenInTracker) || arrangeTarget || pendingSeqFlatten || arrangeStatus) && (
              <div className="bb-pgrid__arrange" role="toolbar" aria-label={selectedSeg ? 'Selected Pattern Grid block' : 'Pattern Grid lane arrangement'}>
                <span className="bb-pgrid__arrange-kicker">{selectedSeg ? 'Block' : 'Lane'}</span>
                <span className="bb-pgrid__arrange-name">
                  {selectedSeg
                    ? `${selectedSeg.seqName ?? `Ch ${selectedSeg.channelId}`} › ${selectedSeg.patName}`
                    : `Ch ${lane?.channelId}${sectionName ? ` › ${sectionName}` : ''}`}
                </span>
                {pendingSeqFlatten ? (
                  <>
                    <span className="bb-pgrid__arrange-status">Expand {pendingSeqFlatten.label}?</span>
                    <button type="button" className="bb-pgrid__btn bb-pgrid__btn--bar" onClick={() => {
                      confirmedSeqFlattenRef.current.add(pendingSeqFlatten.statementKey);
                      pendingSeqFlatten.apply();
                    }}>Expand</button>
                    <button type="button" className="bb-pgrid__btn bb-pgrid__btn--bar"
                      onClick={() => setPendingSeqFlatten(null)}>Cancel</button>
                  </>
                ) : (
                  <>
                    {targetReason ? (
                      <>
                        <span className="bb-pgrid__arrange-status">{targetReason}</span>
                        {arrangeTarget?.line != null && onJumpToLine && (
                          <button type="button" className="bb-pgrid__btn bb-pgrid__btn--bar"
                            onClick={() => onJumpToLine(arrangeTarget.line!)}>Go to code</button>
                        )}
                      </>
                    ) : null}
                    {hasSectionMismatch && (
                      <span className="bb-pgrid__arrange-status"
                        title={'Roles in this section do not share the same step count, so channels drift out of alignment. '
                          + sectionLengths.map(({ role, length }) => `${role}: ${length}`).join(', ')}>
                        Section roles differ ({sectionLengths.map(({ role, length }) => `${role} ${length}`).join(', ')})
                      </span>
                    )}
                    {arrangeStatus && (
                      <span className="bb-pgrid__arrange-status" role="status">
                        {arrangeStatus}
                        <button
                          type="button"
                          className="bb-pgrid__btn bb-pgrid__btn--bar"
                          aria-label="Dismiss arrangement status"
                          title="Dismiss"
                          onClick={() => clearArrangeStatus()}
                        >
                          ×
                        </button>
                      </span>
                    )}
                  </>
                )}
              </div>
            )}
            </div>
          </div>
        </>
      )}
      {dragRefuse ? (
        <div
          className="bb-pgrid__drag-tooltip bb-pgrid__drag-tooltip--err"
          role="alert"
          style={{ left: 16, bottom: 16 }}
        >
          Can't drop here: {dragRefuse.reason}
          {dragRefuse.line != null && onJumpToLine ? (
            <button
              type="button"
              className="bb-pgrid__drag-tooltip-action"
              onClick={() => { setDragRefuse(null); onJumpToLine(dragRefuse.line!); }}
            >
              Go to code
            </button>
          ) : null}
        </div>
      ) : null}
      {dragCopyHint ? (
        <div
          className="bb-pgrid__drag-tooltip"
          style={{ left: dragCopyHint.x + 16, top: dragCopyHint.y + 16 }}
        >
          Linked copy — moving never forks a shared pattern
        </div>
      ) : null}
      {contextMenu ? (
        <div
          ref={contextMenuRef}
          className="bb-pgrid__context-menu"
          role="menu"
          aria-label="Block actions"
          style={{ left: contextMenuPos?.x ?? contextMenu.x, top: contextMenuPos?.y ?? contextMenu.y }}
        >
          {(() => {
            if (contextMenu.chooser) {
              const mode = contextMenu.chooser;
              const block = contextMenu.block;
              const names = bank.filter(({ name }) => mode !== 'swap' || name !== block.patName);
              return [
                <div key="title" className="bb-pgrid__context-menu-title">
                  {mode === 'swap' ? `Replace ${block.patName} with…` : 'Insert pattern after…'}
                </div>,
                <button key="back" type="button" role="menuitem" className="bb-pgrid__context-menu-item"
                  onClick={() => setContextMenu((cur) => (cur ? { ...cur, chooser: undefined } : cur))}>
                  <span>← Back</span>
                </button>,
                <div key="sep" className="bb-pgrid__context-menu-sep" role="separator" />,
                ...(names.length === 0
                  ? [<button key="empty" type="button" role="menuitem" className="bb-pgrid__context-menu-item" disabled>
                      <span>{mode === 'swap' ? 'No other patterns in this song' : 'No patterns in this song'}</span>
                    </button>]
                  : names.map(({ name }) => (
                      <button key={name} type="button" role="menuitem" className="bb-pgrid__context-menu-item"
                        onClick={() => {
                          setContextMenu(null);
                          runArrange(mode, block, name);
                        }}>
                        <span>{name}</span>
                      </button>
                    ))),
              ];
            }
            const commands = commandRegistryFor(contextMenu.block).list();
            // Mockup 04 groups: edit / move / duplicate / insert-replace / clipboard / delete
            const groups: string[][] = [
              ['edit', 'goto'],
              ['left', 'right', 'dup', 'clone', 'insert', 'swap'],
              ['copy', 'paste'],
              ['del'],
            ];
            const rendered: React.JSX.Element[] = [];
            for (const group of groups) {
              const items = commands.filter((c) => group.includes(c.id));
              if (items.length === 0) continue;
              if (rendered.length > 0) {
                rendered.push(<div key={`sep-${group[0]}`} className="bb-pgrid__context-menu-sep" role="separator" />);
              }
              for (const command of items) {
                rendered.push(
                  <button
                    key={command.id}
                    type="button"
                    role="menuitem"
                    className={`bb-pgrid__context-menu-item${command.id === 'del' ? ' bb-pgrid__context-menu-item--danger' : ''}`}
                    disabled={!command.enabled()}
                    onClick={() => {
                      if (command.id === 'insert' || command.id === 'swap') {
                        // Opens the pattern picker as a second page of this
                        // menu — the menu stays open at the cursor.
                        command.run();
                        return;
                      }
                      setContextMenu(null);
                      command.run();
                    }}
                  >
                    <span>{command.label}</span>
                    {command.shortcut ? <span className="bb-pgrid__context-menu-shortcut">{command.shortcut}</span> : null}
                  </button>,
                );
              }
            }
            return rendered;
          })()}
          {contextMenu.chooser ? null : (
            <div className="bb-pgrid__context-menu-footer">
              Shortcut letters are provisional; the full map is fixed in the mockup review.
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function createDesktopPatternGrid(
  container: HTMLElement,
  options: {
    /** Pattern selection changed: name to highlight in the editor, or `null` when cleared. */
    onNavigate?: (patName: string | null) => void;
    onSelectBlock?: (block: SelectedPatternBlock | null) => void;
    onOpenInTracker?: (block: SelectedPatternBlock) => void;
    onPlaySlice?: (request: ArrangementSlicePlayRequest) => void;
    onPickStart?: (startStep: number) => void;
    onPickLoop?: (loop: LoopRange, enableLoop: boolean) => void;
    onApplySource?: (nextSource: string, previousSource: string) => boolean | void;
    onJumpToLine?: (line: number) => void;
    onArrangeDrop?: () => void;
    onToggleBankDrawer?: () => void;
    onReturnToSong?: () => void;
    /** Leave section focus (ruler-cell ✕ peel, spec 127); Esc takes the same path via the shortcut catalog. */
    onExitSectionFocus?: () => void;
  } = {},
): DesktopPatternGridHandle {
  const handleRef = { current: null as DesktopPatternGridHandle | null };
  const pendingCalls: Array<(handle: DesktopPatternGridHandle) => void> = [];
  let root: Root | null = mountReactRoot(container);

  const flushPending = (handle: DesktopPatternGridHandle) => {
    for (const fn of pendingCalls) fn(handle);
    pendingCalls.length = 0;
  };

  const assignGridRef = (handle: DesktopPatternGridHandle | null): void => {
    handleRef.current = handle;
    if (handle === null) return;
    flushPending(handle);
  };

  root.render(
    <DesktopPatternGrid
      gridRef={assignGridRef}
      onNavigate={options.onNavigate}
      onSelectBlock={options.onSelectBlock}
      onOpenInTracker={options.onOpenInTracker}
      onPlaySlice={options.onPlaySlice}
      onPickStart={options.onPickStart}
      onPickLoop={options.onPickLoop}
      onApplySource={options.onApplySource}
      onJumpToLine={options.onJumpToLine}
      onArrangeDrop={options.onArrangeDrop}
      onToggleBankDrawer={options.onToggleBankDrawer}
      onReturnToSong={options.onReturnToSong}
      onExitSectionFocus={options.onExitSectionFocus}
    />,
  );

  const call = (fn: (handle: DesktopPatternGridHandle) => void) => {
    if (handleRef.current) fn(handleRef.current);
    else pendingCalls.push(fn);
  };

  return {
    setSong: (song, ast, source) => call((handle) => handle.setSong(song, ast, source)),
    invalidateSource: (liveSource) => call((handle) => handle.invalidateSource(liveSource)),
    setPosition: (channelId, progress) => call((handle) => handle.setPosition(channelId, progress)),
    setGlobalProgress: (progress) => call((handle) => handle.setGlobalProgress(progress)),
    pausePositions: () => call((handle) => handle.pausePositions()),
    resumePositions: () => call((handle) => handle.resumePositions()),
    clearPositions: () => call((handle) => handle.clearPositions()),
    setSliceHighlight: (window) => call((handle) => handle.setSliceHighlight(window)),
    setSlicePlaybackRemap: (remap) => call((handle) => handle.setSlicePlaybackRemap(remap)),
    setSectionFocus: (info) => call((handle) => handle.setSectionFocus(info)),
    clearPatternSelection: () => call((handle) => handle.clearPatternSelection()),
    setSelectedBlock: (block, notify) => call((handle) => handle.setSelectedBlock(block, notify)),
    selectFirstBlockOf: (patName) => handleRef.current?.selectFirstBlockOf(patName) ?? false,
    setTrackerState: (state) => call((handle) => handle.setTrackerState(state)),
    setSequenceContext: (info) => call((handle) => handle.setSequenceContext(info)),
    dispose: () => {
      handleRef.current?.dispose();
      unmountReactRoot(container, root);
      root = null;
    },
  };
}
