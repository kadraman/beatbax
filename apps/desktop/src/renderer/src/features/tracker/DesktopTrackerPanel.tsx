import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type RefCallback,
} from 'react';
import type { Root } from 'react-dom/client';
import type { AST } from '@beatbax/engine';
import { listStatementSpans } from '@beatbax/engine/parser';
import {
  describeTrackerPatternContext,
  instrumentMarkerCoveringStep,
  projectPatternModel,
  resolveTrackerCellAudition,
  resolveTrackerInstrumentAtStep,
  setEffectsOnNotes,
  setInstrumentAtStep,
  setStep,
  setSteps,
  type PatternEditResult,
  type PatternEditorModel,
  type StepInput,
  type TrackerBlockAnchor,
  type TrackerCellAudition,
} from '@beatbax/app-core/editor/pattern-editor-model';

import { VisualSelection } from '@beatbax/app-core/editor/visual-selection';
import { insertNamedEffect } from '@beatbax/app-core/editor/tracker-effect-catalog';

import { getChannelColor } from '@beatbax/ui-tokens/channel-meta';
import { collectPatternSilence } from '@beatbax/app-core/editor/bank-model';
import {
  createPatternOnChannel,
  listNewPatternChannels,
} from '@beatbax/app-core/editor/tracker-new-pattern';
import {
  projectSliceStepMatrix, type SliceStepCell, type SliceWindow,
} from '@beatbax/app-core/editor/slice-step-matrix';
import { buildChannelTimelines } from '@beatbax/app-core/editor/arrangement-slice';
import { channelStates } from '@beatbax/app-core/stores/channel.store';
import { settingTrackerKnobLayout, settingTrackerStepRows } from '@beatbax/app-core/stores/settings.store';
import { stepRows } from '@beatbax/app-core/editor/step-editor-options';
import { useStoreValue } from '../../hooks/useStoreValue';
import { arrangementBlocks, editArrangement, inspectArrangementTarget } from '../../lib/desktop-arrangement-edits';
import { DesktopSliceMatrix } from '../slice-matrix/DesktopSliceMatrix';
import { DesktopKnobBar } from '../knob-bar/DesktopKnobBar';
import type { EventBus, PatternPreviewPlayhead } from '@beatbax/app-core/utils/event-bus';
import { parse } from '@beatbax/engine/parser';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';
import { icon } from '../../utils/icons';
import {
  TrackerDialogFrame,
  TrackerEffectDialog,
  TrackerInstrumentDialog,
  TrackerNewPatternDialog,
} from './DesktopTrackerDialogs';

export interface DesktopTrackerPanelHandle {
  setParseState: (source: string, ast: AST | null, song?: unknown) => void;
  selectPattern: (patternName: string | null) => void;
  /** Pattern currently shown, or null when the tracker has none. */
  getSelectedPattern: () => string | null;
  /** Pattern audition or song-transport playhead. `null` clears it. */
  setPlayhead: (playhead: PatternPreviewPlayhead | null) => void;
  /** Tether the tracker header and Slice action to a clicked Pattern Grid block. */
  setBlockAnchor: (anchor: TrackerBlockAnchor | null) => void;
  setSectionWindow: (window: SliceWindow | null) => void;
  setSongStep: (step: number | null) => void;
  /** Reflect whether multi-channel arrangement slice playback is active, and its mode. */
  setSlicePlaying: (playing: boolean, mode?: 'once' | 'loop') => void;
  /** Active pattern audition on the preview player (drives the This-pattern buttons), or null. */
  setPatternPreview: (preview: { patternName: string; mode: 'once' | 'loop' } | null) => void;
  show: () => void;
  hide: () => void;
  isVisible: () => boolean;
  /** Prefer All Channels when the slice matrix is available (spec 116 Visual Mode). */
  setAllChannels: (on: boolean) => void;
  /** Set the edit scope (Alone / Together). */
  setScope: (scope: EditScope) => void;
  /**
   * Show or hide the top resize divider. Only meaningful with the Pattern Grid
   * above the panel (Sequence page); on the Pattern page the editor is the
   * whole page, so the divider is hidden and any pinned height is released.
   */
  setSplitterEnabled: (enabled: boolean) => void;
  dispose: () => void;
}

export interface DesktopTrackerPanelOptions {
  applySource: (nextSource: string, previousSource: string) => boolean | void;
  onVisibilityChange?: (visible: boolean) => void;
  /** Notifies when the tracker's visible active pattern changes (`null` when hidden or empty). */
  onActivePatternChange?: (patternName: string | null) => void;
  /** Audition only the pattern open in the tracker. */
  onPlayPattern?: (patternName: string, mode: 'once' | 'loop') => void;
  onStopPattern?: () => void;
  /** Play all channels in the tethered Pattern Grid slice (or first channel occurrence). `mode: 'loop'` loops the window and picks up edits each pass (FR-012). */
  onPlaySlice?: (patternName: string, anchor: TrackerBlockAnchor | null, mode: 'once' | 'loop') => void;
  onStopSlice?: () => void;
  /** Audition one clicked cell. Omitted clicks still select the cell. */
  onAuditionCell?: (audition: TrackerCellAudition) => void;
  /** After Clone Unique / Make unique, retarget Pattern Grid selection to the forked block. */
  onPatternCloned?: (info: { newPatternName: string; anchor: TrackerBlockAnchor }) => void;
  /** T041 knob bar: routes instrument knob writes to the shared instrument session. */
  eventBus?: EventBus;
}

const CELL_AUDITION_STORAGE_KEY = 'beatbax.tracker.auditionOnClick';

type TrackerStatus = {
  tone: 'error' | 'notice';
  title: string;
  detail?: string;
};

/** Note or hit that owns effect suffixes. A `:N` sustain continues that note; it does not carry its own effect. */
function effectOwnerStep(model: PatternEditorModel, stepIndex: number): number | null {
  const step = model.steps[stepIndex];
  if (!step) return null;
  if ((step.kind === 'note' || step.kind === 'hit') && step.spanOffset === 0) return step.stepIndex;
  if (step.kind === 'sustain' && step.spanOffset > 0) {
    const head = model.steps.find((s) => s.spanId === step.spanId && s.spanOffset === 0);
    if (head && (head.kind === 'note' || head.kind === 'hit')) return head.stepIndex;
  }
  return null;
}

function effectsOnSelectedStep(model: PatternEditorModel, stepIndex: number): string[] {
  const owner = effectOwnerStep(model, stepIndex);
  if (owner == null) return [];
  return model.steps[owner]?.effects ?? [];
}

function readAuditionOnClick(): boolean {
  try {
    return localStorage.getItem(CELL_AUDITION_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

type CellZoom = 'sm' | 'md' | 'lg';

const CELL_MIN_WIDTH: Record<CellZoom, number> = {
  sm: 34,
  md: 42,
  lg: 52,
};

const CELL_MIN_HEIGHT: Record<CellZoom, number> = {
  sm: 32,
  md: 38,
  lg: 46, // >= 44 CSS px for touch targets (spec 105 US5)
};

/** FR-011: the Together/cycle window is capped at 64 steps for display. */
const MAX_WINDOW_STEPS = 64;

/** Theme tokens from `.bb-tracker-panel` CSS variables (dark + light). */
const T = {
  surface: 'var(--bb-tracker-surface)',
  surface2: 'var(--bb-tracker-surface-2)',
  border: 'var(--bb-tracker-border)',
  fg: 'var(--bb-tracker-fg)',
  muted: 'var(--bb-tracker-muted)',
  stepSelected: 'var(--bb-tracker-step-selected)',
  stepPlaying: 'var(--bb-tracker-step-playing)',
  accent: 'var(--bb-tracker-accent)',
} as const;

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const OCTAVES = [2, 3, 4, 5, 6] as const;

/** Step editor height bounds (spec 117 FR-010). */
export const PANEL_MIN_HEIGHT = 160;
export const PANEL_MAX_HEIGHT_FRACTION = 0.7;
const PANEL_HEIGHT_STORAGE_PREFIX = 'beatbax.tracker.height';
const PANEL_RESIZE_STEP = 20;

/** Step-editor edit scope (spec 117 FR-011 / T032). One height is remembered for
 *  both scopes (121 T027): flipping Alone/Together never resizes the panel. */
export type EditScope = 'alone' | 'together';

function panelHeightStorageKey(): string {
  return PANEL_HEIGHT_STORAGE_PREFIX;
}

export function clampPanelHeight(value: number, max: number): number {
  const upper = Math.max(PANEL_MIN_HEIGHT, max);
  return Math.max(PANEL_MIN_HEIGHT, Math.min(upper, Math.round(value)));
}

export function readPanelHeight(): number | null {
  try {
    // Legacy per-scope keys (`….alone` / `….together`, pre-121) still seed the
    // unified key so an existing height survives the upgrade.
    const raw = localStorage.getItem(panelHeightStorageKey())
      ?? localStorage.getItem(`${PANEL_HEIGHT_STORAGE_PREFIX}.alone`);
    if (raw == null) return null;
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? Math.round(value) : null;
  } catch {
    return null;
  }
}

export function writePanelHeight(height: number): void {
  try {
    localStorage.setItem(panelHeightStorageKey(), String(Math.round(height)));
  } catch {
    /* preference stays in memory for this view */
  }
}

/** 70% of the workspace height (the layout host two parents up), with a window fallback. */
function workspaceMaxHeight(el: HTMLElement | null): number {
  const workspace = el?.parentElement?.parentElement ?? null;
  const workspaceHeight = workspace?.getBoundingClientRect().height ?? 0;
  const max = Math.round(workspaceHeight * PANEL_MAX_HEIGHT_FRACTION);
  if (max >= PANEL_MIN_HEIGHT) return max;
  const fallback = Math.round(window.innerHeight * PANEL_MAX_HEIGHT_FRACTION);
  return fallback >= PANEL_MIN_HEIGHT ? fallback : 600;
}

interface PendingSharedEdit {
  pendingEdit: PatternEditResult;
  replay: (source: string, model: PatternEditorModel) => PatternEditResult;
}

function DesktopTrackerPanelView({
  panelRef,
  applySource,
  onVisibilityChange,
  onActivePatternChange,
  onPlayPattern,
  onStopPattern,
  onPlaySlice,
  onStopSlice,
  onAuditionCell,
  onPatternCloned,
  eventBus,
}: DesktopTrackerPanelOptions & { panelRef: RefCallback<DesktopTrackerPanelHandle> }) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const confirmedEditAllKeysRef = useRef<Set<string>>(new Set());

  const [visible, setVisible] = useState(false);
  const [source, setSource] = useState('');
  const [ast, setAst] = useState<AST | null>(null);
  const [song, setSong] = useState<unknown>(null);
  const [selectedPattern, setSelectedPattern] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState<number>(0);
  // Spec 134: multi-cell selection (anchor lives in `selectedStep`). The model is
  // mutable, so a version counter drives re-renders after each mutation.
  const selectionRef = useRef<VisualSelection>(new VisualSelection());
  const [selectionVersion, setSelectionVersion] = useState(0);
  const bumpSelection = useCallback(() => setSelectionVersion((v) => v + 1), []);
  /** Plain selection move: anchor + `selectedStep` stay in sync (FR-001). */
  const selectStep = useCallback((index: number) => {
    selectionRef.current.select(index);
    setSelectedStep(index);
    bumpSelection();
  }, [bumpSelection]);
  /** Active cell drag-range gesture (window-level, so pointer capture on the
   *  pointerdown cell — implicit on touch — cannot starve the other cells). */
  const dragGestureRef = useRef<{ cleanup: () => void } | null>(null);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  /** Last entered pitch class, for the context menu's Set note (FR-003). */
  const [lastPitchClass, setLastPitchClass] = useState('C');
  const [octave, setOctave] = useState<number>(4);
  const [cellZoom, setCellZoom] = useState<CellZoom>('md');
  const [pendingSharedEdit, setPendingSharedEdit] = useState<PendingSharedEdit | null>(null);
  const [statusMessage, setStatusMessage] = useState<TrackerStatus | null>(null);
  const [playhead, setPlayhead] = useState<PatternPreviewPlayhead | null>(null);
  const [blockAnchor, setBlockAnchor] = useState<TrackerBlockAnchor | null>(null);
  const [blockWindow, setBlockWindow] = useState<SliceWindow | null>(null);
  const [sectionWindow, setSectionWindow] = useState<SliceWindow | null>(null);
  const [scope, setScope] = useState<EditScope>('alone');
  const [songStep, setSongStep] = useState<number | null>(null);
  const [slicePick, setSlicePick] = useState<SliceStepCell | null>(null);
  const [ghostPick, setGhostPick] = useState<SliceStepCell | null>(null);
  const [channelInfo, setChannelInfo] = useState(channelStates.get());
  const [confirmClone, setConfirmClone] = useState<(() => void) | null>(null);
  const confirmedCloneKeys = useRef(new Set<string>());
  const [slicePlaying, setSlicePlaying] = useState(false);
  const [sliceMode, setSliceMode] = useState<'once' | 'loop'>('once');
  const [patternPreview, setPatternPreview] = useState<{ patternName: string; mode: 'once' | 'loop' } | null>(null);
  const [auditionOnClick, setAuditionOnClick] = useState(readAuditionOnClick);
  const [effectDialogStep, setEffectDialogStep] = useState<number | null>(null);
  const [effectDialogFocus, setEffectDialogFocus] = useState<string | null>(null);
  const [instrumentDialogStep, setInstrumentDialogStep] = useState<number | null>(null);
  const [newPatternOpen, setNewPatternOpen] = useState(false);
  const knobLayoutSetting = useStoreValue(settingTrackerKnobLayout);
  const stepRowLayout = useStoreValue(settingTrackerStepRows);
  const [panelHeight, setPanelHeight] = useState<number | null>(() => {
    const stored = readPanelHeight();
    return stored == null ? null : clampPanelHeight(stored, workspaceMaxHeight(null));
  });
  // False on pages without the Pattern Grid above (Pattern page, mockup 17):
  // no divider, and a height pinned on the Sequence page is not applied.
  const [splitterEnabled, setSplitterEnabled] = useState(true);
  const resizeGestureRef = useRef<{ cleanup: () => void } | null>(null);

  // FR-010 as amended by 121 T027: the remembered height is shared by both edit
  // scopes, so an Alone/Together flip (including the automatic flip to 'alone'
  // when the selected pattern has no channel window) never resizes the panel.
  // With a pinned height just re-clamp to the workspace bounds; with none yet,
  // pin the last natural height on the first flip so the flip itself does not
  // resize the panel (the Together matrix has more rows than Alone's).
  const prevScopeRef = useRef<EditScope | null>(null);
  // Last rendered panel height, recorded after every commit. Declared after the
  // scope effect on purpose: on a flip commit the scope effect still reads the
  // PRE-switch height here, not the newly rendered (possibly taller) one.
  const lastNaturalHeightRef = useRef(0);
  useEffect(() => {
    const max = workspaceMaxHeight(rootRef.current);
    // Capture before scheduling: the updater runs at the next render, after the
    // refs below have already moved on.
    const prev = prevScopeRef.current;
    const preFlipNatural = lastNaturalHeightRef.current;
    prevScopeRef.current = scope;
    setPanelHeight((current) => {
      if (current != null) return clampPanelHeight(current, max);
      if (prev !== null && prev !== scope) {
        const pinned = clampPanelHeight(Math.max(PANEL_MIN_HEIGHT, preFlipNatural), max);
        writePanelHeight(pinned);
        return pinned;
      }
      return null;
    });
  }, [scope]);

  useEffect(() => {
    lastNaturalHeightRef.current = rootRef.current?.getBoundingClientRect().height ?? 0;
  });

  // The visible separator is the mount host's top edge, not the panel root's:
  // in Visual mode the host is flex-sized (flex: 1 1 45% !important), so the
  // panel's own height style is stretched away and a drag would move nothing.
  // Pin the host itself to the dragged height — bb-tracker-host--fixed makes
  // the flex rule yield to the explicit height (styles.css). Cleared when no
  // explicit height is set (default flex layout) or when the divider is disabled
  // (Pattern page: nothing above to split, the panel fills the page instead).
  // Falls back to the panel root alone when mounted outside the host (tests, overlays).
  useEffect(() => {
    const host = rootRef.current?.parentElement;
    if (!host || host.id !== 'bb-tracker-panel-host') return;
    if (panelHeight != null && splitterEnabled) {
      host.classList.add('bb-tracker-host--fixed');
      host.style.height = `${panelHeight}px`;
    } else {
      host.classList.remove('bb-tracker-host--fixed');
      host.style.height = '';
    }
    return () => {
      host.classList.remove('bb-tracker-host--fixed');
      host.style.height = '';
    };
  }, [panelHeight, splitterEnabled]);

  // Re-clamp when the workspace shrinks: a height saved in a larger window must
  // not exceed the current bounds.
  useEffect(() => {
    const onWindowResize = () => {
      setPanelHeight((current) => current == null
        ? current
        : clampPanelHeight(current, workspaceMaxHeight(rootRef.current)));
    };
    globalThis.addEventListener('resize', onWindowResize);
    return () => globalThis.removeEventListener('resize', onWindowResize);
  }, []);

  // Remove any active resize gesture listeners on unmount.
  useEffect(() => () => {
    resizeGestureRef.current?.cleanup();
    resizeGestureRef.current = null;
  }, []);

  const patternNames = useMemo(() => {
    if (!source) return [];
    const seen = new Set<string>();
    const names: string[] = [];
    for (const s of listStatementSpans(source)) {
      if (s.kind === 'pat' && !seen.has(s.name)) {
        seen.add(s.name);
        names.push(s.name);
      }
    }
    return names;
  }, [source]);

  const activePattern = useMemo(() => {
    if (selectedPattern && patternNames.includes(selectedPattern)) return selectedPattern;
    return patternNames[0] ?? null;
  }, [selectedPattern, patternNames]);

  const model: PatternEditorModel | null = useMemo(() => {
    if (!ast || !activePattern || !source) return null;
    return projectPatternModel(source, ast, activePattern);
  }, [source, ast, activePattern]);

  const patternContext = useMemo(
    () => describeTrackerPatternContext(ast, activePattern, blockAnchor),
    [ast, activePattern, blockAnchor],
  );

  // FR-014 / spec 121: the step rows carry the single per-chip channel colour
  // as --bb-channel; the cell classes in styles.css consume it.
  const chipName = useMemo(
    () => (song as { chip?: string } | null)?.chip ?? ast?.chip ?? 'gameboy',
    [song, ast],
  );
  const channelColor = getChannelColor(chipName, patternContext.channelId ?? 1);

  // FR-009: all-rest pattern in the step editor shows a silence chip (dim +
  // hatch + length); sustain-only patterns are not silence.
  const patternSilence = useMemo(() => collectPatternSilence(source, ast), [source, ast]);
  const activeSilence = activePattern ? patternSilence.get(activePattern) : undefined;
  // FR-011: cap the Together/cycle display window at 64 steps so selecting a long
  // sequence stays usable; the Window playback buttons still use the full span.
  const rawWindow = sectionWindow ?? blockWindow;
  const window = useMemo(() => {
    if (!rawWindow) return null;
    if (rawWindow.endStep - rawWindow.startStep <= MAX_WINDOW_STEPS) return rawWindow;
    return { startStep: rawWindow.startStep, endStep: rawWindow.startStep + MAX_WINDOW_STEPS };
  }, [rawWindow]);
  const windowCapped = !!rawWindow && !!window && rawWindow.endStep - rawWindow.startStep > MAX_WINDOW_STEPS;
  const canShowMatrix = !!(song && ast && window && window.endStep > window.startStep
    && activePattern && patternContext.usageCount > 0);
  const matrix = useMemo(
    () => scope === 'together' && canShowMatrix && window ? projectSliceStepMatrix(source, song, ast, window) : null,
    [scope, canShowMatrix, source, song, ast, window],
  );
  const sliceModels = useMemo(() => {
    const models = new Map<string, PatternEditorModel>();
    if (!ast || !matrix) return models;
    for (const row of matrix.rows) {
      for (const cell of row.cells) {
        if (!models.has(cell.patName)) models.set(cell.patName, projectPatternModel(source, ast, cell.patName));
      }
    }
    return models;
  }, [source, ast, matrix]);
  const timelineBlocks = useMemo(() => matrix
    ? new Map(buildChannelTimelines(source, song, ast).map((row) => [row.channelId, arrangementBlocks(row.segments)]))
    : null, [matrix, source, song, ast]);
  const validSlicePick = matrix && slicePick && matrix.rows.some((row) => row.channelId === slicePick.channelId
    && row.cells.some((cell) => cell.songStep === slicePick.songStep && cell.patName === activePattern
      && !cell.readOnlyReason));
  const editingEnabled = scope !== 'together' || (!!slicePick && !!validSlicePick);

  // Together in-place editing (mockup 03): the picked row becomes the editable
  // row inside the matrix — no duplicated step row below. Lane data is derived
  // from the active pattern model, indexed by local step.
  const editingInMatrix = scope === 'together' && validSlicePick ? slicePick : null;
  const editingLanes = useMemo(() => {
    if (!editingInMatrix || !model) return null;
    const fxLane = model.steps.map((_, i) => {
      const owner = effectOwnerStep(model, i);
      const effects = owner != null ? (model.steps[owner]?.effects ?? []) : [];
      return { owner, isHead: owner === i, effects };
    });
    const instLane = model.steps.map((_, i) => {
      const covering = instrumentMarkerCoveringStep(model, i);
      if (!covering) return null;
      return {
        owner: covering.stepIndex,
        name: covering.name,
        held: covering.stepIndex !== i,
        temp: covering.kind === 'temp-inst' ? covering.duration : undefined,
      };
    });
    return { fxLane, instLane };
  }, [editingInMatrix, model]);

  // Corner tags for Together matrix cells — the same head-step rule as the
  // Alone editor: a cell shows the FX chip only where its effects start, and
  // the INS chip only where the instrument marker starts. Held steps show the
  // lane tie lines on the editable row instead, not a tag on every cell.
  const sliceCellTags = useMemo(() => {
    const tags = new Map<string, { fx: string[] | null; inst: string | null }>();
    if (!matrix) return tags;
    for (const row of matrix.rows) {
      for (const cell of row.cells) {
        const patModel = sliceModels.get(cell.patName);
        const step = patModel?.steps[cell.localStep];
        if (!patModel || !step) continue;
        const owner = effectOwnerStep(patModel, cell.localStep);
        const fx = owner === cell.localStep && step.effects.length > 0 ? step.effects : null;
        const covering = instrumentMarkerCoveringStep(patModel, cell.localStep);
        const inst = covering && covering.stepIndex === cell.localStep ? covering.name : null;
        if (fx || inst) tags.set(`${cell.channelId}:${cell.songStep}`, { fx, inst });
      }
    }
    return tags;
  }, [matrix, sliceModels]);

  // Desktop either wraps each group of 16 step cells into its own row (T033,
  // default) or keeps one row that scrolls sideways — the user's choice; the
  // pattern length itself stays variable.
  const stepPages = useMemo<PatternEditorModel['steps'][]>(
    () => stepRows(model?.steps ?? [], stepRowLayout),
    [model, stepRowLayout],
  );

  useEffect(() => channelStates.subscribe((states) => setChannelInfo({ ...states })), []);
  useEffect(() => {
    if (scope !== 'alone' && !canShowMatrix) setScope('alone');
  }, [scope, canShowMatrix]);

  useEffect(() => {
    onActivePatternChange?.(visible ? activePattern : null);
  }, [visible, activePattern, onActivePatternChange]);

  useEffect(() => {
    if (!statusMessage || statusMessage.tone !== 'notice') return;
    const timer = globalThis.setTimeout(() => setStatusMessage(null), 4000);
    return () => globalThis.clearTimeout(timer);
  }, [statusMessage]);

  useEffect(() => {
    if (!model) return;
    if (model.steps.length === 0) {
      if (selectedStep !== 0) setSelectedStep(0);
      return;
    }
    const clamped = Math.max(0, Math.min(selectedStep, model.steps.length - 1));
    if (clamped !== selectedStep) setSelectedStep(clamped);
    // Spec 134: drop selection indices that no longer exist (pattern shrank).
    if (selectionRef.current.indices().some((i) => i >= model.steps.length)) {
      selectionRef.current.clear();
      bumpSelection();
    }
    // Keep the anchor cell in the selection when nothing else is selected
    // (initial load, post-shrink collapse) so it still renders as selected.
    if (selectionRef.current.size === 0) {
      selectionRef.current.select(clamped);
      bumpSelection();
    }
  }, [model, selectedStep, bumpSelection]);

  // Remove any active drag-range gesture listeners on unmount.
  useEffect(() => () => {
    dragGestureRef.current?.cleanup();
  }, []);

  /**
   * Start a drag-range selection from the current anchor (the cell selected on
   * pointerdown). Uses window-level pointermove + elementFromPoint (not
   * pointerenter) so the gesture survives implicit pointer capture on the cell
   * where pointerdown landed.
   */
  const beginCellDrag = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    dragGestureRef.current?.cleanup();
    const pointerId = event.pointerId;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      // Fix #317: do not guard on ev.buttons here. WSLg/Linux can report
      // buttons=0 mid-drag even while the button is held, which silently
      // killed the gesture. The gesture ends only on pointerup/pointercancel.
      const face = document.elementFromPoint?.(ev.clientX, ev.clientY)?.closest('[data-step]') ?? null;
      if (!face) return;
      const stepIndex = Number(face.getAttribute('data-step')) - 1;
      // Dragging back onto the anchor collapses the range to just that cell:
      // extend(anchor) selects only the anchor.
      if (Number.isInteger(stepIndex) && stepIndex >= 0) {
        selectionRef.current.extend(stepIndex);
        bumpSelection();
      }
    };
    const finish = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };
    const cleanup = () => {
      globalThis.removeEventListener('pointermove', move);
      globalThis.removeEventListener('pointerup', finish);
      globalThis.removeEventListener('pointercancel', finish);
      if (dragGestureRef.current?.cleanup === cleanup) dragGestureRef.current = null;
    };
    dragGestureRef.current = { cleanup };
    globalThis.addEventListener('pointermove', move);
    globalThis.addEventListener('pointerup', finish);
    globalThis.addEventListener('pointercancel', finish);
  }, [bumpSelection]);

  useEffect(() => {
    if (!visible || (playhead?.stepIndex == null && songStep == null)) return;
    const el = rootRef.current?.querySelector('[data-playhead="true"]');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [visible, playhead, songStep]);

  const updateVisibility = useCallback((next: boolean) => {
    setVisible(next);
    onVisibilityChange?.(next);
  }, [onVisibilityChange]);

  useImperativeHandle(panelRef, () => ({
    setParseState(nextSource, nextAst, nextSong) {
      // Always keep the latest source. Clear the editable AST on parse failure so
      // tracker writeback cannot rewrite from a stale last-valid snapshot.
      setSource(nextSource);
      setAst(nextAst);
      setSong(nextSong ?? null);
      if (nextSource !== source) {
        setPendingSharedEdit(null);
        setGhostPick(null);
        setConfirmClone(null);
      }
    },
    selectPattern(patternName) {
      if (patternName) {
        setSelectedPattern(patternName);
        selectionRef.current.select(0);
        setSelectedStep(0);
        setSlicePick(null);
        setGhostPick(null);
        setPendingSharedEdit(null);
        setConfirmClone(null);
        setContextMenu(null);
        bumpSelection();
      }
    },
    getSelectedPattern() {
      return activePattern;
    },
    setPlayhead(next) {
      setPlayhead(next);
    },
    setBlockAnchor(anchor) {
      setBlockAnchor(anchor);
      setBlockWindow((prev) => anchor && prev?.startStep === anchor.startStep && prev.endStep === anchor.endStep
        ? prev : anchor ? { startStep: anchor.startStep, endStep: anchor.endStep } : null);
    },
    setSectionWindow(next) {
      setSectionWindow((prev) => next && prev?.startStep === next.startStep && prev.endStep === next.endStep ? prev : next);
    },
    setSongStep,
    setSlicePlaying(playing, mode) {
      setSlicePlaying(playing);
      if (playing) setSliceMode(mode ?? 'once');
    },
    setPatternPreview(preview) {
      setPatternPreview(preview);
    },
    show() {
      updateVisibility(true);
    },
    hide() {
      updateVisibility(false);
    },
    isVisible() {
      return visible;
    },
    setAllChannels(on) {
      setScope(on ? 'together' : 'alone');
    },
    setScope(next) {
      setScope(next);
    },
    setSplitterEnabled(enabled) {
      setSplitterEnabled(enabled);
    },
    dispose() {
      // handled by unmountReactRoot
    },
  }), [updateVisibility, visible, activePattern, source, bumpSelection]);

  const retargetAfterClone = useCallback((newPatternName: string, anchor: TrackerBlockAnchor) => {
    const nextAnchor = { ...anchor, patName: newPatternName };
    setSelectedPattern(newPatternName);
    setBlockAnchor(nextAnchor);
    onPatternCloned?.({ newPatternName, anchor: nextAnchor });
  }, [onPatternCloned]);

  const commitEdit = useCallback((
    res: PatternEditResult,
    options?: {
      retargetPattern?: string;
      retargetAnchor?: TrackerBlockAnchor;
    },
  ) => {
    if (!res.ok) {
      setStatusMessage({ tone: 'error', title: res.reason ?? 'Edit not allowed.' });
      return;
    }
    setStatusMessage(null);
    // Compact `pat` RHS expands on first edit without a confirm dialog: the header chip
    // already warns, and Monaco Undo restores the compact form.
    if (applySource(res.nextSource, source) === false) {
      setStatusMessage({ tone: 'error', title: 'The text changed. Wait for the song to reparse before editing again.' });
      return;
    }
    // Monaco already has nextSource; adopt it locally so the next cell edit does not
    // race async parse:success and fail the previous-match gate.
    setSource(res.nextSource);
    try {
      setAst(parse(res.nextSource));
    } catch {
      setAst(null);
    }
    if (options?.retargetPattern && options.retargetAnchor) {
      retargetAfterClone(options.retargetPattern, options.retargetAnchor);
    }
  }, [applySource, retargetAfterClone, source]);

  const runCloneUnique = useCallback((
    replay?: (source: string, model: PatternEditorModel) => PatternEditResult,
    anchor = blockAnchor,
    picked?: SliceStepCell,
  ): boolean => {
    if (!source || !ast || !anchor) {
      setStatusMessage({ tone: 'error', title: 'Select a Pattern Grid block to clone.' });
      return false;
    }
    if (anchor === blockAnchor && anchor.patName !== activePattern && replay) {
      setStatusMessage({ tone: 'error', title: 'Tether a grid block that matches this pattern first.' });
      return false;
    }
    if (typeof anchor.itemIndexInSeq !== 'number') {
      setStatusMessage({ tone: 'error', title: 'This block cannot be forked from the arrangement yet.' });
      return false;
    }
    const target = inspectArrangementTarget(source, ast, { ...anchor, channelItemIndex: anchor.channelItemIndex ?? null });
    if (target.reason || target.model.items[anchor.itemIndexInSeq]?.name !== anchor.patName) {
      setStatusMessage({ tone: 'error', title: target.reason ?? 'This block does not map to a single editable item.' });
      return false;
    }
    // A repeat of an entire named seq still shares the same authored items.
    // Editing one of those items cannot fork a single pass.
    if (anchor.seqName && (anchor.repeatIndex ?? 0) > 0) {
      setStatusMessage({ tone: 'error', title: 'Expand the channel’s repeated sequence in text to clone a single pass.' });
      return false;
    }
    const clone = editArrangement(source, target, 'clone', anchor.itemIndexInSeq);
    if (!clone.ok || !clone.newPatternName) {
      setStatusMessage({ tone: 'error', title: clone.reason ?? 'Clone Unique failed.' });
      return false;
    }

    const workingSource = clone.nextSource;
    const newName = clone.newPatternName;
    let workingAst: AST;
    try {
      workingAst = parse(workingSource);
    } catch {
      setStatusMessage({ tone: 'error', title: 'Clone Unique produced invalid song text.' });
      return false;
    }

    const apply = () => {
      const rebound = song && typeof song === 'object'
        ? buildChannelTimelines(workingSource, { ...song, pats: workingAst.pats }, workingAst)
          .find((row) => row.channelId === anchor.channelId)
        : null;
      const nextAnchor = (rebound && arrangementBlocks(rebound.segments).find((block) =>
        block.patName === newName && block.startStep === anchor.startStep)) || anchor;
      setSlicePick((prev) => picked || prev ? { ...(picked ?? prev!), patName: newName } : null);
      if (picked) setSelectedStep(picked.localStep);
      if (replay) {
        const clonedModel = projectPatternModel(workingSource, workingAst, newName);
        const edited = replay(workingSource, clonedModel);
        if (!edited.ok) {
          setStatusMessage({ tone: 'error', title: edited.reason ?? 'Edit failed after Clone Unique.' });
          return;
        }
        commitEdit(edited, { retargetPattern: newName, retargetAnchor: nextAnchor });
      } else {
        if (applySource(workingSource, source) === false) {
          setStatusMessage({ tone: 'error', title: 'The text changed. Wait for the song to reparse before editing again.' });
          return;
        }
        setSource(workingSource);
        setAst(workingAst);
        retargetAfterClone(newName, nextAnchor);
        setStatusMessage({ tone: 'notice', title: `Cloned as ${newName}` });
      }
    };
    if (clone.requiresFlattenConfirm && !confirmedCloneKeys.current.has(clone.statementKey)) {
      setConfirmClone(() => () => {
        confirmedCloneKeys.current.add(clone.statementKey);
        setConfirmClone(null);
        apply();
      });
    } else {
      apply();
    }
    return true;
  }, [source, ast, song, activePattern, blockAnchor, applySource, commitEdit, retargetAfterClone]);

  const activateSliceCell = (cell: SliceStepCell, shared = false, keepSelection = false) => {
    const cellModel = sliceModels.get(cell.patName);
    if (!ast || !cellModel || cell.readOnlyReason) return null;
    const anchor = timelineBlocks?.get(cell.channelId)?.find((block) =>
      block.patName === cell.patName && block.startStep <= cell.songStep && cell.songStep < block.endStep) ?? null;
    setSlicePick(cell);
    setSelectedPattern(cell.patName);
    if (!keepSelection) {
      selectionRef.current.select(cell.localStep);
      setSelectedStep(cell.localStep);
      bumpSelection();
    }
    setBlockAnchor(anchor);
    setPendingSharedEdit(null);
    setStatusMessage(null);
    if (shared) confirmedEditAllKeysRef.current.add(cellModel.statementKey);
    if (auditionOnClick && onAuditionCell) {
      const audition = resolveTrackerCellAudition(cellModel, cell.localStep, ast);
      if (audition) onAuditionCell(audition);
    }
    rootRef.current?.focus({ preventScroll: true });
    return anchor;
  };

  const gateSharedEdit = useCallback((
    res: PatternEditResult,
    replay: (source: string, model: PatternEditorModel) => PatternEditResult,
  ) => {
    if (!res.ok) {
      setStatusMessage({ tone: 'error', title: res.reason ?? 'Edit not allowed.' });
      return;
    }
    const sharedKey = res.model.statementKey;
    const shouldPrompt = patternContext.usageCount > 1
      && patternContext.tethered
      && Boolean(blockAnchor)
      && blockAnchor?.patName === activePattern
      && typeof blockAnchor?.itemIndexInSeq === 'number'
      && !confirmedEditAllKeysRef.current.has(sharedKey);
    if (shouldPrompt) {
      setPendingSharedEdit({ pendingEdit: res, replay });
      return;
    }
    commitEdit(res);
  }, [patternContext.usageCount, patternContext.tethered, blockAnchor, activePattern, commitEdit]);

  const handleSetStep = useCallback((stepIndex: number, input: StepInput) => {
    if (!model || !source) return;
    const res = setStep(source, model, stepIndex, input);
    gateSharedEdit(res, (src, nextModel) => setStep(src, nextModel, stepIndex, input));
  }, [model, source, gateSharedEdit]);

  // Spec 134 FR-004/FR-005: one batch write over the whole selection — a single
  // source edit, one undo entry, one shared-edit prompt — through the same
  // gateSharedEdit/commitEdit path as a single-cell edit.
  const handleBulkEdit = useCallback((input: StepInput) => {
    if (!model || !source || model.readOnly) return;
    const edits = selectionRef.current.indices()
      .filter((i) => i < model.steps.length)
      .map((stepIndex) => ({ stepIndex, input }));
    if (edits.length === 0) return;
    const res = setSteps(source, model, edits);
    gateSharedEdit(res, (src, nextModel) => setSteps(src, nextModel, edits));
  }, [model, source, gateSharedEdit]);

  const namedEffects = useMemo(() => {
    const table = (ast as { effects?: Record<string, string> } | null)?.effects ?? {};
    return Object.entries(table).map(([name, body]) => ({ name, body }));
  }, [ast]);

  const instrumentNames = useMemo(() => Object.keys(ast?.insts ?? {}), [ast]);
  const newPatternChannels = useMemo(
    () => listNewPatternChannels(source, ast),
    [source, ast],
  );

  const auditionEnteredNote = useCallback((note: string, stepIndex: number) => {
    if (!auditionOnClick || !model || !ast || !onAuditionCell) return;
    const instrument = resolveTrackerInstrumentAtStep(model, stepIndex, ast);
    if (!instrument) return;
    onAuditionCell({ mode: 'note', instrument, note });
  }, [auditionOnClick, model, ast, onAuditionCell]);

  const enterNoteAtSelected = useCallback((pitchClass: string) => {
    if (!model || !editingEnabled || ghostPick || confirmClone) return;
    const value = `${pitchClass}${octave}`;
    setLastPitchClass(pitchClass);
    // With a multi-selection, keyboard note entry is a bulk Set note (US2).
    if (selectionRef.current.size > 1) {
      handleBulkEdit({ kind: 'note', value });
    } else {
      handleSetStep(selectedStep, { kind: 'note', value });
    }
    auditionEnteredNote(value, selectedStep);
  }, [model, octave, selectedStep, handleSetStep, handleBulkEdit, auditionEnteredNote]);

  const handleKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    // Fix #318: only block text-entry fields, not checkboxes/radios/buttons.
    // A focused checkbox or select inside the panel should not kill letter
    // shortcuts while a multi-selection is active.
    if (target) {
      const tag = target.tagName;
      if (tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (tag === 'INPUT') {
        const inputType = (target as HTMLInputElement).type;
        // Block only text-entry input types; allow checkbox, radio, button, etc.
        if (!['checkbox', 'radio', 'button', 'submit', 'reset', 'color', 'range'].includes(inputType)) return;
      }
    }
    if (!rootRef.current?.contains(document.activeElement)) return;
    if (!model) return;

    if (e.key === 'Escape') {
      // Close the bulk-action context menu first; otherwise collapse a
      // multi-selection back to the single anchor cell (US1 scenario 5).
      if (contextMenu) {
        setContextMenu(null);
        return;
      }
      if (selectionRef.current.size > 1) {
        e.preventDefault();
        selectionRef.current.select(selectedStep);
        bumpSelection();
      }
      return;
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      selectStep(Math.min(Math.max(0, model.steps.length - 1), selectedStep + 1));
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      selectStep(Math.max(0, selectedStep - 1));
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOctave((o) => Math.min(OCTAVES[OCTAVES.length - 1], o + 1));
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOctave((o) => Math.max(OCTAVES[0], o - 1));
      return;
    }
    if (/^[2-6]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      const nextOctave = Number(e.key);
      setOctave(nextOctave);
      // Digit alone sets the octave for later entry; with a note already in the
      // selected cell (letter typed first, or an existing pitch) it retunes that note.
      const step = model.steps[selectedStep];
      if (step?.kind === 'note') {
        const match = /^([A-Ga-g]#?)/.exec(step.token);
        if (match) {
          const pitchClass = match[1].length > 1
            ? `${match[1][0].toUpperCase()}#`
            : match[1].toUpperCase();
          const retuned = `${pitchClass}${nextOctave}`;
          handleSetStep(selectedStep, { kind: 'note', value: retuned });
          auditionEnteredNote(retuned, selectedStep);
        }
      }
      return;
    }
    if (e.key === '.' || e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      // Delete/Backspace with a multi-selection is a bulk Set rest (US2); the
      // single-cell path is unchanged.
      if (selectionRef.current.size > 1) {
        handleBulkEdit({ kind: 'rest', value: '.' });
      } else {
        handleSetStep(selectedStep, { kind: 'rest', value: '.' });
      }
      return;
    }
    if (e.key === '_') {
      e.preventDefault();
      if (selectionRef.current.size > 1) {
        handleBulkEdit({ kind: 'sustain' });
      } else {
        handleSetStep(selectedStep, { kind: 'sustain' });
      }
      return;
    }
    const upper = e.key.toUpperCase();
    if (['C', 'D', 'E', 'F', 'G', 'A', 'B'].includes(upper) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      // Shift + letter writes the sharp when the chromatic palette has one (no E# / B#).
      const sharp = e.shiftKey && upper !== 'E' && upper !== 'B';
      enterNoteAtSelected(`${upper}${sharp ? '#' : ''}`);
    }
  }, [model, editingEnabled, ghostPick, confirmClone, selectedStep, handleSetStep, handleBulkEdit, enterNoteAtSelected, auditionEnteredNote, selectStep, contextMenu, bumpSelection]);

  // Spec 134: selected step indices (recomputed when the selection version bumps).
  const selectionIndices = useMemo(() => selectionRef.current.indices(), [selectionVersion]);
  const multiSelect = selectionIndices.length > 1;
  // FR-007: a homogeneous multi-selection shares one token, so the knob bar can
  // edit it through the anchor; a heterogeneous one must not show one cell's value.
  const anchorStep = model?.steps[selectedStep];
  const selectionHeterogeneous = multiSelect && selectionIndices.some((i) => {
    const s = model?.steps[i];
    return !s || !anchorStep || s.kind !== anchorStep.kind || s.token !== anchorStep.token;
  });
  const bulkActionsDisabled = !model || model.readOnly || selectionIndices.length === 0;

  // Close the bulk-action context menu on any pointerdown outside it.
  useEffect(() => {
    if (!contextMenu) return;
    const onDown = (ev: PointerEvent) => {
      const el = ev.target as HTMLElement | null;
      if (!el?.closest('.bb-tracker-contextmenu')) setContextMenu(null);
    };
    document.addEventListener('pointerdown', onDown, true);
    return () => document.removeEventListener('pointerdown', onDown, true);
  }, [contextMenu]);

  if (!visible) return null;

  const audition = playhead?.active && playhead.patternName === activePattern ? playhead : null;
  const playingStep = audition && audition.stepIndex != null
    && model
    && audition.stepIndex < model.steps.length
    ? audition.stepIndex
    : null;
  // Button state comes from the preview player itself, not from playhead
  // events, so Stop is always one click regardless of transport Loop.
  const activePreview = patternPreview?.patternName === activePattern ? patternPreview : null;
  const playingOnce = activePreview?.mode === 'once';
  const playingLoop = activePreview?.mode === 'loop';
  const canAudition = Boolean(activePattern && model && model.steps.length > 0);
  const canPlaySlice = Boolean(onPlaySlice && activePattern && patternContext.usageCount > 0);
  // Only the button matching the active slice mode shows the stop state, so
  // Play slice and Loop slice never render as two identical stop buttons.
  const slicePlayingOnce = slicePlaying && sliceMode === 'once';
  const slicePlayingLoop = slicePlaying && sliceMode === 'loop';
  const songHasChannels = (ast?.channels?.length ?? 0) > 0;
  const contextParts: string[] = [];
  if (patternContext.channelId !== null) contextParts.push(`Ch ${patternContext.channelId}`);
  if (patternContext.seqName) contextParts.push(patternContext.seqName);
  if (patternContext.tethered && patternContext.stepWindow) {
    contextParts.push(`steps ${patternContext.stepWindow.start}–${patternContext.stepWindow.end}`);
  }
  // The instrument is shown as its own link tag in the header chips, not in the summary.
  const contextSummary = contextParts.join(' · ');

  const minW = CELL_MIN_WIDTH[cellZoom];
  const minH = CELL_MIN_HEIGHT[cellZoom];
  const selectedKind = model?.steps[selectedStep]?.kind;
  const canEditEffects = selectedKind === 'note' || selectedKind === 'hit';
  const canEditInstrument = selectedKind === 'note' || selectedKind === 'hit' || selectedKind === 'rest';

  const currentPanelHeight = (): number => {
    const natural = rootRef.current?.getBoundingClientRect().height ?? 0;
    return panelHeight ?? Math.max(PANEL_MIN_HEIGHT, natural);
  };

  const beginResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    // Recover from a gesture whose pointerup was never delivered (e.g. the pointer
    // was released outside the window): a stuck ref would silently block every
    // future drag. Capture the pointer so up/cancel are always delivered to us.
    if (resizeGestureRef.current) resizeGestureRef.current.cleanup();
    const root = rootRef.current;
    const pointerId = event.pointerId;
    const target = event.currentTarget;
    try { target.setPointerCapture?.(pointerId); } catch { /* not supported / inactive pointer */ }
    const startY = event.clientY;
    const startHeight = currentPanelHeight();
    const maxHeight = workspaceMaxHeight(root);
    // Same 4px click-vs-drag threshold as the pattern-grid timeline drags.
    // Pointer-down alone — including both downs of a double-click — must not
    // exit hug mode or pin a height; only an actual drag does, so successive
    // double-clicks toggle hug mode and a plain click preserves it.
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return; // ignore unrelated pointers
      if (!moved && Math.abs(ev.clientY - startY) < 4) return;
      if (!moved) {
        moved = true;
        // A manual drag exits the double-click "hug" mode so the split follows the pointer.
        document.getElementById('bb-pattern-grid-host')?.classList.remove('bb-pattern-grid-host--hug');
      }
      setPanelHeight(clampPanelHeight(startHeight + (startY - ev.clientY), maxHeight));
    };
    const finish = (save: boolean) => (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (moved) {
        const next = clampPanelHeight(startHeight + (startY - ev.clientY), maxHeight);
        setPanelHeight(next);
        if (save) writePanelHeight(next);
      }
      cleanup();
    };
    const up = finish(true);
    const cancel = finish(false);
    const cleanup = () => {
      try { target.releasePointerCapture?.(pointerId); } catch { /* already released */ }
      globalThis.removeEventListener('pointermove', move);
      globalThis.removeEventListener('pointerup', up);
      globalThis.removeEventListener('pointercancel', cancel);
      if (resizeGestureRef.current?.cleanup === cleanup) resizeGestureRef.current = null;
    };
    resizeGestureRef.current = { cleanup };
    globalThis.addEventListener('pointermove', move);
    globalThis.addEventListener('pointerup', up);
    globalThis.addEventListener('pointercancel', cancel);
  };

  const handleResizeKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    const delta = event.key === 'ArrowUp' ? PANEL_RESIZE_STEP : -PANEL_RESIZE_STEP;
    const next = clampPanelHeight(currentPanelHeight() + delta, workspaceMaxHeight(rootRef.current));
    setPanelHeight(next);
    writePanelHeight(next);
  };

  /** Spec 127 (user decision): double-clicking the divider fits the sequence
   *  grid to its content — the grid host stops stretching (the dead space under
   *  the lanes disappears) and the step editor takes the remaining space.
   *  Double-click again restores the default split. A pinned height would fight
   *  the hug, so engaging it clears the pin and the remembered height. */
  const handleResizeDoubleClick = () => {
    const gridHost = document.getElementById('bb-pattern-grid-host');
    if (!gridHost) return;
    const hugging = gridHost.classList.toggle('bb-pattern-grid-host--hug');
    if (hugging) {
      setPanelHeight(null);
      try {
        localStorage.removeItem(panelHeightStorageKey());
        localStorage.removeItem(`${PANEL_HEIGHT_STORAGE_PREFIX}.alone`);
      } catch {
        /* preference stays in memory for this view */
      }
    }
  };

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-testid="desktop-tracker-panel"
      data-silence={activeSilence?.silence ? 'true' : undefined}
      className={`bb-tracker-panel${activeSilence?.silence ? ' bb-tracker-panel--silence' : ''}${scope === 'together' ? ' bb-tracker-panel--together' : ''}${splitterEnabled ? '' : ' bb-tracker-panel--no-splitter'}`}
      style={panelHeight != null && splitterEnabled ? { height: `${panelHeight}px`, maxHeight: '100%' } : undefined}
    >
      {splitterEnabled && (
        <div
          className="bb-tracker-panel__resize"
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize step editor height"
          tabIndex={0}
          title="Drag to resize · Arrow keys adjust · Double-click: fit the sequence grid to its content"
          onPointerDown={beginResize}
          onKeyDown={handleResizeKey}
          onDoubleClick={handleResizeDoubleClick}
        />
      )}
      <div className="bb-tracker-panel__header">
        {/* Title row (mockups 01/03/17 `se-head` title line): identity, scope and
            status live here; actions get their own row below so neither wraps
            into the other at narrow widths. */}
        <div className="bb-tracker-panel__row bb-tracker-panel__row--title">
          <div className="bb-tracker-panel__title">
            <span
              className="bb-chnum"
              style={{ '--bb-channel': channelColor } as CSSProperties}
              title={patternContext.channelId != null ? `Channel ${patternContext.channelId}` : 'No channel resolved'}
            >
              {patternContext.channelId ?? '–'}
            </span>
            <label className="bb-tracker-panel__pattern">
              <select
                className="bb-tracker-panel__pattern-select"
                aria-label="Tracker pattern"
                value={activePattern ?? ''}
                onChange={(e) => {
                  setSelectedPattern(e.target.value || null);
                  setSelectedStep(0);
                  setSlicePick(null);
                  setGhostPick(null);
                  setPendingSharedEdit(null);
                  setConfirmClone(null);
                }}
              >
                {patternNames.length === 0 ? (
                  <option value="">No patterns</option>
                ) : (
                  patternNames.map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))
                )}
              </select>
            </label>
            {activePattern && (
              <span
                className="bb-tracker-panel__summary"
                data-testid="tracker-pattern-summary"
                title={contextSummary
                  ? `${contextSummary} — ${patternContext.usageCount === 0
                    ? 'not placed on any channel timeline yet'
                    : `placed ${patternContext.usageCount}× across channel timelines`}`
                  : undefined}
              >
                {`${model?.steps.length ?? 0} steps`}
              </span>
            )}
          </div>

          <div className="bb-tracker-panel__seg" role="group" aria-label="Edit scope">
            <button type="button" className="bb-tracker-panel__btn" aria-pressed={scope === 'alone'} onClick={() => {
              setScope('alone');
              setGhostPick(null);
              setConfirmClone(null);
            }}>Alone</button>
            <button type="button" className="bb-tracker-panel__btn" aria-pressed={scope === 'together'} disabled={!canShowMatrix}
              title={canShowMatrix ? 'Show the aligned song channels' : 'Open a placed block or focus a section to see All Channels'}
              onClick={() => setScope('together')}>Together</button>
          </div>
          {activePattern && activeSilence?.silence ? (
            <span
              className="bb-tracker-panel__chip bb-tracker-panel__chip--silence"
              data-testid="tracker-silence-chip"
              title={`All ${activeSilence.lengthSteps} steps are rests — this pattern plays silence`}
            >
              Silence · {activeSilence.lengthSteps} steps
            </span>
          ) : null}
          {windowCapped && (
            <span
              className="bb-tracker-panel__chip bb-tracker-panel__chip--warn"
              title={`Showing the first ${MAX_WINDOW_STEPS} steps of the window; the All channels buttons still play the whole block`}
            >
              Window capped at {MAX_WINDOW_STEPS} steps (FR-011)
            </span>
          )}

          {activePattern && (contextSummary || patternContext.instrument || patternContext.modifiers.length > 0 || songHasChannels) && (
            <span className="bb-tracker-panel__chips" data-testid="tracker-pattern-context">
              {patternContext.instrument && (
                <button
                  type="button"
                  className="bb-tracker-panel__chip bb-tracker-panel__chip--link"
                  title={`Open inst ${patternContext.instrument} in the Instrument Editor`}
                  onClick={() => eventBus?.emit('instrument-editor:open', { name: patternContext.instrument! })}
                >
                  inst {patternContext.instrument} ↗
                </button>
              )}
              {contextSummary && (
                <span
                  className={`bb-tracker-panel__chip${patternContext.tethered ? ' bb-tracker-panel__chip--tether' : ''}`}
                  title={
                    patternContext.tethered
                      ? 'Tethered to the selected Pattern Grid block'
                      : 'Resolved song channel and instrument for this pattern'
                  }
                >
                  {contextSummary}
                </span>
              )}
              {patternContext.modifiers.length > 0 && (
                <span
                  className="bb-tracker-panel__chip bb-tracker-panel__chip--mod"
                  title="Sequence modifier active on this block — tracker cells show raw pattern tokens"
                >
                  :{patternContext.modifiers.join(':')}
                </span>
              )}
              {songHasChannels && (
                <span
                  className={`bb-tracker-panel__chip${patternContext.usageCount === 0 ? ' bb-tracker-panel__chip--unused' : ''}`}
                  title={
                    patternContext.usageCount === 0
                      ? 'This pattern is not placed on any channel timeline yet'
                      : `Placed ${patternContext.usageCount} time${patternContext.usageCount === 1 ? '' : 's'} across channel timelines`
                  }
                >
                  {patternContext.usageCount === 0 ? 'Unused' : `Used ×${patternContext.usageCount}`}
                </span>
              )}
              {editingEnabled && patternContext.usageCount > 1 && patternContext.tethered && blockAnchor && (
                <button
                  type="button"
                  className="bb-tracker-panel__btn"
                  aria-label="Clone Unique"
                  title="Fork this tethered block into a new pattern"
                  onClick={() => {
                    setPendingSharedEdit(null);
                    runCloneUnique();
                  }}
                >
                  <span dangerouslySetInnerHTML={{ __html: icon('document-duplicate') }} />
                  Clone Unique
                </button>
              )}
            </span>
          )}

          {model?.readOnly && (
            <span className="bb-tracker-panel__chip bb-tracker-panel__chip--warn">
              Read-only: {model.readOnlyReason}
            </span>
          )}
          {model && !model.readOnly && model.isCompact && (
            <span className="bb-tracker-panel__chip bb-tracker-panel__chip--notice">
              Repeats — first edit writes every step
            </span>
          )}

          {/* View control stays right-aligned on the title row (mockup
              grid-tools `Zoom`); actions cluster left on the row below so a
              very wide window never strands them at the far right edge. */}
          <div className="bb-tracker-panel__spacer">
            <span className="bb-tracker-panel__zoom-label">Cell size</span>
            {(['sm', 'md', 'lg'] as const).map((z) => (
              <button
                key={z}
                type="button"
                className={`bb-tracker-panel__btn${cellZoom === z ? ' bb-tracker-panel__btn--active' : ''}`}
                aria-label={`Cell size ${z.toUpperCase()}`}
                aria-pressed={cellZoom === z}
                onClick={() => setCellZoom(z)}
              >
                {z.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="bb-tracker-panel__row bb-tracker-panel__row--actions">
          <div className="bb-tracker-panel__actions">
            <button
              type="button"
              className="bb-tracker-panel__btn bb-tracker-panel__btn--icon"
              aria-label="New pattern"
              title="Create a new pattern"
              onClick={() => setNewPatternOpen(true)}
              dangerouslySetInnerHTML={{ __html: icon('plus') }}
            />
          </div>

          {/* Audition controls as two labelled segmented groups (target label +
              once/loop icon buttons) instead of four flat look-alike buttons. */}
          <div className="bb-tracker-panel__seg" role="group" aria-label="Audition this pattern">
            <span className="bb-tracker-panel__seg-label">This pattern</span>
            <button
              type="button"
              className={`bb-tracker-panel__btn bb-tracker-panel__btn--icon${playingOnce ? ' bb-tracker-panel__btn--active' : ''}`}
              aria-label={playingOnce ? 'Stop pattern' : 'Play pattern'}
              title={playingOnce ? 'Stop this pattern' : 'Play only this pattern once (other channels stay silent)'}
              disabled={!canAudition}
              onClick={() => {
                if (!activePattern || !canAudition) return;
                if (playingOnce) onStopPattern?.();
                else onPlayPattern?.(activePattern, 'once');
              }}
              dangerouslySetInnerHTML={{ __html: icon(playingOnce ? 'stop' : 'play') }}
            />
            <button
              type="button"
              className={`bb-tracker-panel__btn bb-tracker-panel__btn--icon${playingLoop ? ' bb-tracker-panel__btn--active' : ''}`}
              aria-label={playingLoop ? 'Stop pattern loop' : 'Loop pattern'}
              title={playingLoop ? 'Stop this pattern loop' : 'Loop only this pattern — edits are heard on the next pass'}
              disabled={!canAudition}
              onClick={() => {
                if (!activePattern || !canAudition) return;
                if (playingLoop) onStopPattern?.();
                else onPlayPattern?.(activePattern, 'loop');
              }}
              dangerouslySetInnerHTML={{ __html: icon(playingLoop ? 'stop' : 'arrow-path') }}
            />
          </div>
          {onPlaySlice && (
            <div className="bb-tracker-panel__seg" role="group" aria-label="Audition all channels in the window">
              <span className="bb-tracker-panel__seg-label">All channels</span>
              <button
                type="button"
                className={`bb-tracker-panel__btn bb-tracker-panel__btn--icon${slicePlayingOnce ? ' bb-tracker-panel__btn--active' : ''}`}
                aria-label={slicePlayingOnce ? 'Stop slice' : 'Play slice'}
                title={
                  slicePlayingOnce
                    ? 'Stop window playback'
                    : canPlaySlice
                      ? 'Play everything in the tethered window once (all channels in it)'
                      : 'Place this pattern on a channel to hear it in song context'
                }
                disabled={!slicePlayingOnce && !canPlaySlice}
                onClick={() => {
                  if (slicePlayingOnce) {
                    onStopSlice?.();
                    return;
                  }
                  if (!activePattern || !canPlaySlice) return;
                  if (playingOnce || playingLoop) onStopPattern?.();
                  onPlaySlice(activePattern, patternContext.tethered ? blockAnchor : null, 'once');
                }}
                dangerouslySetInnerHTML={{ __html: icon(slicePlayingOnce ? 'stop' : 'waveform') }}
              />
              <button
                type="button"
                className={`bb-tracker-panel__btn bb-tracker-panel__btn--icon${slicePlayingLoop ? ' bb-tracker-panel__btn--active' : ''}`}
                aria-label={slicePlayingLoop ? 'Stop slice loop' : 'Loop slice'}
                title={
                  slicePlayingLoop
                    ? 'Stop looping the arrangement window'
                    : canPlaySlice
                      ? 'Loop the tethered window only (all channels in it) — edits are heard on the next pass'
                      : 'Place this pattern on a channel to hear it in song context'
                }
                disabled={!slicePlayingLoop && !canPlaySlice}
                onClick={() => {
                  if (slicePlayingLoop) {
                    onStopSlice?.();
                    return;
                  }
                  if (!activePattern || !canPlaySlice) return;
                  if (playingOnce || playingLoop) onStopPattern?.();
                  onPlaySlice(activePattern, patternContext.tethered ? blockAnchor : null, 'loop');
                }}
                dangerouslySetInnerHTML={{ __html: icon(slicePlayingLoop ? 'stop' : 'arrow-path') }}
              />
            </div>
          )}

          <label
            className="bb-tracker-panel__check"
            title="Audition a note, sustain, or hit when its cell is clicked, and notes entered from the keyboard or palette"
          >
            <input
              type="checkbox"
              aria-label="Hear cell on click"
              checked={auditionOnClick}
              onChange={(e) => {
                const next = e.target.checked;
                setAuditionOnClick(next);
                try {
                  localStorage.setItem(CELL_AUDITION_STORAGE_KEY, next ? '1' : '0');
                } catch {
                  /* preference stays in memory for this view */
                }
              }}
            />
            Hear on click
          </label>
        </div>
      </div>

      {scope === 'together' && matrix && (
        <DesktopSliceMatrix matrix={matrix}
          chip={(song as { chip?: string }).chip ?? ast?.chip ?? 'gameboy'}
          channels={channelInfo}
          // No cell picked in the matrix yet: fall back to the tethered grid
          // block's row, so the channel we started from stays visibly marked.
          selected={validSlicePick
            ? slicePick
            : (patternContext.tethered && blockAnchor && blockAnchor.patName === activePattern
              ? { channelId: blockAnchor.channelId, songStep: blockAnchor.startStep }
              : null)}
          playhead={songStep}
          patternPlayhead={audition && audition.mode !== 'song' && audition.stepIndex != null && audition.patternName
            ? { patName: audition.patternName, localStep: audition.stepIndex }
            : null}
          cellWidth={minW}
          cellHeight={minH}
          tokenAt={(cell) => sliceModels.get(cell.patName)?.steps[cell.localStep]?.token ?? '—'}
          tagAt={(cell) => sliceCellTags.get(`${cell.channelId}:${cell.songStep}`) ?? null}
          onCellDrag={(anchor, target) => {
            // Spec 134: drag-range on the editing row only; cross-channel and
            // ghost/read-only targets stay out of scope.
            if (!editingInMatrix || anchor.channelId !== editingInMatrix.channelId) return;
            if (target && (target.channelId !== anchor.channelId || target.isGhostRepeat || target.readOnlyReason)) return;
            const sel = selectionRef.current;
            if (!sel.has(anchor.localStep)) {
              sel.select(anchor.localStep);
              setSelectedStep(anchor.localStep);
              bumpSelection();
            }
            if (target) {
              sel.extend(target.localStep);
              bumpSelection();
            }
          }}
          onPick={(cell, ev) => {
            setConfirmClone(null);
            if (cell.isGhostRepeat) {
              setPendingSharedEdit(null);
              setGhostPick(cell);
              return;
            }
            setGhostPick(null);
            // Spec 134: modifier clicks on the editing row extend/toggle the
            // local-step selection (cross-channel selection stays out of scope).
            // activateSliceCell must not re-anchor the selection first, or
            // Shift+click would collapse to the clicked cell.
            const extend = Boolean(ev?.shiftKey);
            const toggle = !extend && Boolean(ev?.ctrlKey || ev?.metaKey);
            activateSliceCell(cell, false, extend || toggle);
            if (extend) {
              selectionRef.current.extend(cell.localStep);
              setSelectedStep(cell.localStep);
              bumpSelection();
            } else if (toggle) {
              selectionRef.current.toggle(cell.localStep);
              bumpSelection();
            }
          }}
          editing={editingInMatrix && model && editingLanes ? {
            channelId: editingInMatrix.channelId,
            isLocalSelected: (local) => selectionRef.current.has(local),
            fxLane: editingLanes.fxLane,
            instLane: editingLanes.instLane,
            onOpenEffects: (local, focus) => {
              setSelectedStep(local);
              setEffectDialogStep(local);
              setEffectDialogFocus(focus ?? null);
            },
            onOpenInstrument: (local) => {
              setSelectedStep(local);
              setInstrumentDialogStep(local);
            },
          } : null} />
      )}
      {matrix && ghostPick && (
        <TrackerDialogFrame
          title="Repeat editing options"
          onCancel={() => setGhostPick(null)}
          footer={<>
            <button type="button" className="bb-tracker-dialog__btn" onClick={() => {
              setGhostPick(null);
              activateSliceCell(ghostPick, true);
            }}>Edit primary step</button>
            <button type="button" className="bb-tracker-dialog__btn" onClick={() => {
              setGhostPick(null);
              const anchor = timelineBlocks?.get(ghostPick.channelId)?.find((block) =>
                block.patName === ghostPick.patName && block.startStep <= ghostPick.songStep && ghostPick.songStep < block.endStep);
              if (!anchor) return;
              runCloneUnique(undefined, anchor, ghostPick);
            }}>Clone / Unroll</button>
            <button type="button" className="bb-tracker-dialog__btn" onClick={() => setGhostPick(null)}>Cancel</button>
          </>}
        >
          <p>{ghostPick.patName} · repeat pass {ghostPick.passIndex + 1}</p>
        </TrackerDialogFrame>
      )}
      {confirmClone && (
        <TrackerDialogFrame
          title="Expand repeated arrangement"
          onCancel={() => setConfirmClone(null)}
          footer={<>
            <button type="button" className="bb-tracker-dialog__btn bb-tracker-dialog__btn--primary" onClick={confirmClone}>Expand</button>
            <button type="button" className="bb-tracker-dialog__btn" onClick={() => setConfirmClone(null)}>Cancel</button>
          </>}
        >
          <p>Expand repeated blocks to clone this slot?</p>
        </TrackerDialogFrame>
      )}

      {pendingSharedEdit && (
        <TrackerDialogFrame
          title="Shared pattern"
          role="alertdialog"
          testId="tracker-make-unique-dialog"
          onCancel={() => setPendingSharedEdit(null)}
          footer={<>
            <button
              type="button"
              aria-label="Make unique for this block"
              className="bb-tracker-dialog__btn bb-tracker-dialog__btn--primary"
              onClick={() => {
                const pending = pendingSharedEdit;
                setPendingSharedEdit(null);
                runCloneUnique(pending.replay);
              }}
            >
              Make unique for this block
            </button>
            <button
              type="button"
              aria-label="Edit all linked uses"
              className="bb-tracker-dialog__btn"
              onClick={() => {
                if (pendingSharedEdit.pendingEdit.model.statementKey) {
                  confirmedEditAllKeysRef.current.add(pendingSharedEdit.pendingEdit.model.statementKey);
                }
                const edit = pendingSharedEdit.pendingEdit;
                setPendingSharedEdit(null);
                commitEdit(edit);
              }}
            >
              Edit all ×{patternContext.usageCount}
            </button>
            <button
              type="button"
              className="bb-tracker-dialog__btn"
              onClick={() => setPendingSharedEdit(null)}
            >
              Cancel
            </button>
          </>}
        >
          <p>
            <strong>{activePattern}</strong> is used ×{patternContext.usageCount}. Make this block unique, or edit every linked use?
          </p>
        </TrackerDialogFrame>
      )}

      {statusMessage && (
        <TrackerDialogFrame
          title={statusMessage.tone === 'error' ? 'Error' : 'Notice'}
          onCancel={() => setStatusMessage(null)}
          footer={
            <button
              type="button"
              aria-label="Dismiss status"
              title="Dismiss"
              className="bb-tracker-dialog__btn bb-tracker-dialog__btn--primary"
              onClick={() => setStatusMessage(null)}
            >
              Dismiss
            </button>
          }
        >
          <div role={statusMessage.tone === 'error' ? 'alert' : 'status'}>
            <div style={{ fontWeight: 600 }}>{statusMessage.title}</div>
            {statusMessage.detail && <div>{statusMessage.detail}</div>}
          </div>
        </TrackerDialogFrame>
      )}

      {contextMenu && model && (
        <div
          className="bb-tracker-contextmenu"
          role="menu"
          aria-label="Bulk edit selection"
          data-testid="tracker-bulk-menu"
          style={{ left: `${contextMenu.x}px`, top: `${contextMenu.y}px` }}
        >
          <div className="bb-tracker-contextmenu__title">
            {selectionIndices.length} step{selectionIndices.length === 1 ? '' : 's'} selected
          </div>
          <button
            type="button"
            role="menuitem"
            className="bb-tracker-contextmenu__item"
            disabled={bulkActionsDisabled}
            onClick={() => { setContextMenu(null); handleBulkEdit({ kind: 'rest', value: '.' }); }}
          >
            Set rest <span className="bb-tracker-contextmenu__key">Del</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="bb-tracker-contextmenu__item"
            disabled={bulkActionsDisabled}
            title={`Set every selected cell to ${lastPitchClass}${octave}`}
            onClick={() => { setContextMenu(null); handleBulkEdit({ kind: 'note', value: `${lastPitchClass}${octave}` }); }}
          >
            Set note {lastPitchClass}{octave}
          </button>
          <button
            type="button"
            role="menuitem"
            className="bb-tracker-contextmenu__item"
            disabled={bulkActionsDisabled}
            onClick={() => { setContextMenu(null); handleBulkEdit({ kind: 'sustain' }); }}
          >
            Clear (sustain _) <span className="bb-tracker-contextmenu__key">_</span>
          </button>
        </div>
      )}

      <div
        className={`bb-tracker-panel__editor bb-tracker-panel__editor--${knobLayoutSetting}`}
        data-knob-layout={knobLayoutSetting}
        data-step-rows={stepRowLayout}
      >
      <div className="bb-tracker-panel__canvas">
      {model && editingEnabled && !ghostPick && !confirmClone ? (
        <>
          {/* Together mode edits the picked row in place inside the matrix (with
            * its FX/INST lanes) — the step rows are not duplicated below. */}
          {!editingInMatrix && (
          <div
            className={`bb-tracker-panel__steps${activeSilence?.silence ? ' bb-tracker-panel__steps--silence' : ''}`}
            style={{
              '--bb-channel': channelColor,
              '--bb-cell-w': `${minW}px`,
              '--bb-cell-h': `${minH}px`,
            } as CSSProperties}
            data-testid="tracker-step-pages"
          >
            {stepPages.map((page, pageIndex) => {
            const showAppend = pageIndex === stepPages.length - 1 && !!model && !model.readOnly;
            // The append '+' cell occupies a real grid column so it never wraps to a second row.
            const cellCols = page.length + (showAppend ? 1 : 0);
            return (
            <div key={pageIndex} data-step-page={pageIndex} className="bb-stepper">
              <div className="bb-steprow bb-steprow--ruler">
                <div className="bb-steprow__label" />
                <div
                  className="bb-stepruler"
                  style={{ gridTemplateColumns: `repeat(${page.length}, var(--bb-cell-w))` }}
                >
                  {page.map((step) => (
                    <span key={step.stepIndex}>{step.stepIndex + 1}</span>
                  ))}
                </div>
              </div>
              <div className="bb-steprow">
                <div
                  className="bb-steprow__label"
                  title={`${activePattern ?? ''} · Ch ${patternContext.channelId ?? '–'} · editable`}
                >
                  <span className="bb-chnum">{patternContext.channelId ?? '–'}</span>
                </div>
                <div
                  className="bb-steprow__cells"
                  style={{ gridTemplateColumns: `repeat(${cellCols}, var(--bb-cell-w))` }}
                >
                {page.map((step) => {
                  // Spec 134 FR-002: every selected cell carries the selected
                  // class. The highlight comes only from the selection set, so
                  // a Ctrl/Cmd-deselected anchor cell loses it (bulk actions
                  // follow the same set).
                  const isSelected = selectionRef.current.has(step.stepIndex);
                  const isPlaying = step.stepIndex === playingStep;
                  const ownsEffects = (step.kind === 'note' || step.kind === 'hit')
                    && step.spanOffset === 0
                    && step.effects.length > 0;
                  const covering = instrumentMarkerCoveringStep(model, step.stepIndex);
                  // The INS corner tag only marks the head step where the
                  // instrument starts — held steps are shown by the INST lane
                  // tie line, not by an INS tag on every cell.
                  const isInstHead = !!covering && covering.stepIndex === step.stepIndex;
                  const kindClass = step.kind === 'sustain' ? 'sustain'
                    : step.kind === 'rest' ? 'rest' : 'note';
                  return (
                    <div
                      key={step.stepIndex}
                      className={
                        `bb-stepcell bb-stepcell--${kindClass}`
                        + (step.stepIndex % 4 === 0 ? ' bb-stepcell--beat' : '')
                        + (isSelected ? ' bb-stepcell--selected' : '')
                        + (isPlaying ? ' bb-stepcell--playing' : '')
                      }
                    >
                      <button
                        type="button"
                        className="bb-stepcell__face"
                        data-step={step.stepIndex + 1}
                        data-playhead={isPlaying ? 'true' : undefined}
                        aria-current={isPlaying ? 'step' : undefined}
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          // Fix #318: ensure the panel root has focus so keyboard
                          // shortcuts work after selection, even if focus was
                          // previously on a checkbox/select inside the panel.
                          rootRef.current?.focus();
                          if (e.shiftKey) {
                            selectionRef.current.extend(step.stepIndex);
                            setSelectedStep(step.stepIndex);
                            bumpSelection();
                            return;
                          }
                          if (e.ctrlKey || e.metaKey) return; // toggle happens on click
                          selectionRef.current.select(step.stepIndex);
                          setSelectedStep(step.stepIndex);
                          bumpSelection();
                          beginCellDrag(e);
                        }}
                        onContextMenu={(e) => {
                          if (!editingEnabled || model.readOnly) return;
                          e.preventDefault();
                          if (!selectionRef.current.has(step.stepIndex)) {
                            selectionRef.current.select(step.stepIndex);
                            setSelectedStep(step.stepIndex);
                            bumpSelection();
                          }
                          setContextMenu({ x: e.clientX, y: e.clientY });
                        }}
                        onClick={(e) => {
                          if (e.ctrlKey || e.metaKey) {
                            // Toggle in/out without moving the focus anchor, so a
                            // removed cell loses its highlight immediately.
                            selectionRef.current.toggle(step.stepIndex);
                            bumpSelection();
                            return;
                          }
                          if (e.shiftKey) return; // range handled on pointerdown
                          selectionRef.current.select(step.stepIndex);
                          setSelectedStep(step.stepIndex);
                          bumpSelection();
                          if (!auditionOnClick || !model || !ast) return;
                          const audition = resolveTrackerCellAudition(model, step.stepIndex, ast);
                          if (audition) onAuditionCell?.(audition);
                        }}
                      >
                        <span className="bb-stepcell__token">{step.kind === 'rest' ? '·' : step.token}</span>
                      </button>
                      {isInstHead && covering && (
                        <button
                          type="button"
                          className="bb-stepcell__inst"
                          aria-label={`Instrument on step ${step.stepIndex + 1}`}
                          title={covering.kind === 'temp-inst' && covering.duration
                            ? `inst(${covering.name},${covering.duration})`
                            : `inst ${covering.name}`}
                          onClick={() => {
                            setSelectedStep(covering.stepIndex);
                            setInstrumentDialogStep(covering.stepIndex);
                          }}
                        >
                          INS
                        </button>
                      )}
                      {ownsEffects && (
                        <button
                          type="button"
                          className="bb-stepcell__fx"
                          aria-label={`Effects on step ${step.stepIndex + 1}`}
                          title={step.effects.join(' ')}
                          onClick={() => {
                            setSelectedStep(step.stepIndex);
                            setEffectDialogStep(step.stepIndex);
                            setEffectDialogFocus(null);
                          }}
                        >
                          FX
                        </button>
                      )}
                    </div>
                  );
                })}
                {showAppend && (
                  <div className="bb-stepcell bb-stepcell--append">
                    <button
                      type="button"
                      className="bb-stepcell__face"
                      onClick={() => handleSetStep(model.steps.length, { kind: 'rest', value: '.' })}
                      title="Append rest step"
                    >
                      +
                    </button>
                  </div>
                )}
                </div>
              </div>
              <div className="bb-steprow bb-fxlane">
                {/* Full word where the label column is wide (Together shares the
                  * matrix's 96px track); the Alone label column is chip-width, so
                  * the short form stays there. */}
                <div className="bb-steprow__label"><small>{scope === 'together' ? 'Effects' : 'FX'}</small></div>
                <div
                  className="bb-steprow__cells"
                  style={{ gridTemplateColumns: `repeat(${page.length}, var(--bb-cell-w))` }}
                >
                  {page.map((step) => {
                    // Same ownership rule as the cell FX chip: the note/hit head lists its
                    // effects; sustain steps hold them — shown as a tie line, like INST.
                    const owner = effectOwnerStep(model, step.stepIndex);
                    const ownerEffects = owner != null ? (model.steps[owner]?.effects ?? []) : [];
                    const isHead = owner === step.stepIndex;
                    const laneEffects = isHead ? ownerEffects : [];
                    const heldFx = !isHead && owner != null && ownerEffects.length > 0;
                    return (
                      <div
                        key={step.stepIndex}
                        className="bb-stepcell"
                        title={laneEffects.length > 0
                          ? laneEffects.join(' ')
                          : (heldFx ? `${ownerEffects.join(' ')} — held from step ${owner! + 1}` : undefined)}
                        onClick={() => {
                          // Clicking the cell (even empty) opens the Effects dialog on the
                          // owning note/hit, so a new effect can be created from the lane.
                          if (owner != null) {
                            setSelectedStep(owner);
                            setEffectDialogStep(owner);
                            setEffectDialogFocus(null);
                          } else {
                            setSelectedStep(step.stepIndex);
                          }
                        }}
                      >
                        {laneEffects.map((fx) => (
                          <span
                            key={fx}
                            className="bb-fxchip"
                            role="button"
                            tabIndex={-1}
                            aria-label={`Effect ${fx} on step ${step.stepIndex + 1}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedStep(step.stepIndex);
                              setEffectDialogStep(step.stepIndex);
                              setEffectDialogFocus(fx);
                            }}
                          >
                            {fx}
                          </span>
                        ))}
                        {heldFx && ownerEffects.map((fx) => (
                          <span
                            key={fx}
                            className="bb-fxline"
                            role="button"
                            tabIndex={-1}
                            aria-label={`Effect ${fx} held from step ${owner! + 1}`}
                            title={`${fx} — held from step ${owner! + 1}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedStep(owner!);
                              setEffectDialogStep(owner!);
                              setEffectDialogFocus(fx);
                            }}
                          />
                        ))}
                        {laneEffects.length === 0 && !heldFx && (
                          <span className="bb-laneadd" aria-hidden="true">+</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="bb-steprow bb-instlane">
                <div className="bb-steprow__label"><small>{scope === 'together' ? 'Instrument' : 'INST'}</small></div>
                <div
                  className="bb-steprow__cells"
                  style={{ gridTemplateColumns: `repeat(${page.length}, var(--bb-cell-w))` }}
                >
                  {page.map((step) => {
                    const covering = instrumentMarkerCoveringStep(model, step.stepIndex);
                    const isHead = !!covering && covering.stepIndex === step.stepIndex;
                    const headTitle = covering
                      ? (covering.kind === 'temp-inst' && covering.duration
                        ? `inst(${covering.name},${covering.duration})`
                        : `inst ${covering.name}`)
                      : undefined;
                    return (
                      <div
                        key={step.stepIndex}
                        className="bb-stepcell"
                        title={isHead ? headTitle : (covering ? `${headTitle} — held from step ${covering.stepIndex + 1}` : undefined)}
                        onClick={() => {
                          // Clicking an empty INST cell opens the Instrument dialog so a new
                          // instrument can be set from the lane (note/hit/rest steps only).
                          setSelectedStep(step.stepIndex);
                          if (step.kind !== 'sustain') setInstrumentDialogStep(step.stepIndex);
                        }}
                      >
                        {covering ? (
                          isHead ? (
                            <span
                              className="bb-instchip"
                              role="button"
                              tabIndex={-1}
                              aria-label={`Instrument ${covering.name} on step ${step.stepIndex + 1}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedStep(covering.stepIndex);
                                setInstrumentDialogStep(covering.stepIndex);
                              }}
                            >
                              {covering.kind === 'temp-inst' && covering.duration
                                ? `${covering.name}×${covering.duration}`
                                : covering.name}
                            </span>
                          ) : (
                            // Held steps show a tie line (like a sustained note), not the name again.
                            <span
                              className="bb-instchip--cont"
                              role="button"
                              tabIndex={-1}
                              aria-label={`Instrument ${covering.name} held from step ${covering.stepIndex + 1}`}
                              title={`${covering.kind === 'temp-inst' && covering.duration
                                ? `inst(${covering.name},${covering.duration})`
                                : `inst ${covering.name}`} — held from step ${covering.stepIndex + 1}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedStep(covering.stepIndex);
                                setInstrumentDialogStep(covering.stepIndex);
                              }}
                            />
                          )
                        ) : (
                          <span className="bb-laneadd" aria-hidden="true">+</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
            );
            })}
          </div>
          )}

          {!model.readOnly && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span>Oct</span>
                <select
                  aria-label="Tracker octave"
                  value={octave}
                  onChange={(e) => setOctave(Number(e.target.value))}
                  style={{
                    background: T.surface,
                    color: T.fg,
                    border: `1px solid ${T.border}`,
                    borderRadius: '4px',
                    padding: '2px 4px',
                  }}
                >
                  {OCTAVES.map((oct) => (
                    <option key={oct} value={oct}>{oct}</option>
                  ))}
                </select>
              </label>

              {NOTE_NAMES.map((note) => (
                <button
                  key={note}
                  type="button"
                  onClick={() => enterNoteAtSelected(note)}
                  style={{
                    minWidth: '28px',
                    minHeight: '28px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    border: `1px solid ${T.border}`,
                    background: T.surface2,
                    color: T.fg,
                    cursor: 'pointer',
                    fontFamily: 'monospace',
                  }}
                >
                  {note}
                </button>
              ))}

              <button
                type="button"
                onClick={() => handleSetStep(selectedStep, { kind: 'rest', value: '.' })}
                style={{
                  minHeight: '28px',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  border: `1px solid ${T.border}`,
                  background: T.surface2,
                  color: T.fg,
                  cursor: 'pointer',
                }}
              >
                Rest (.)
              </button>
              <button
                type="button"
                onClick={() => handleSetStep(selectedStep, { kind: 'sustain' })}
                style={{
                  minHeight: '28px',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  border: `1px solid ${T.border}`,
                  background: T.surface2,
                  color: T.fg,
                  cursor: 'pointer',
                }}
              >
                Sustain (_)
              </button>
              <button
                type="button"
                disabled={!canEditEffects}
                title={canEditEffects ? 'Edit effects on this note or hit' : 'Effects are edited on the note or hit'}
                onClick={() => {
                  if (!canEditEffects) return;
                  setEffectDialogStep(selectedStep);
                  setEffectDialogFocus(null);
                }}
                style={{
                  minHeight: '28px',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  border: `1px solid ${T.border}`,
                  background: T.surface2,
                  color: T.fg,
                  cursor: canEditEffects ? 'pointer' : 'default',
                  opacity: canEditEffects ? 1 : 0.45,
                }}
              >
                Effects
              </button>
              <button
                type="button"
                disabled={!canEditInstrument}
                title={canEditInstrument ? 'Set the instrument from this step' : 'An instrument starts on a note, hit, or rest'}
                onClick={() => {
                  if (!canEditInstrument) return;
                  setInstrumentDialogStep(selectedStep);
                }}
                style={{
                  minHeight: '28px',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  border: `1px solid ${T.border}`,
                  background: T.surface2,
                  color: T.fg,
                  cursor: canEditInstrument ? 'pointer' : 'default',
                  opacity: canEditInstrument ? 1 : 0.45,
                }}
              >
                Instrument
              </button>
            </div>
          )}
        </>
      ) : (
        <div style={{ color: T.muted }}>{matrix ? 'Select an editable cell to edit its pattern.' : 'Select or parse a pattern to edit steps.'}</div>
      )}
      </div>

      {model && activePattern && eventBus && scope === 'alone' && (
        <DesktopKnobBar
          chip={(song as { chip?: string } | null)?.chip ?? ast?.chip ?? 'gameboy'}
          ast={ast}
          source={source}
          model={model}
          selectedStep={selectedStep}
          indeterminate={selectionHeterogeneous}
          selectedCount={selectionIndices.length}
          eventBus={eventBus}
          commitEdit={commitEdit}
          gateSharedEdit={gateSharedEdit}
        />
      )}
      </div>

      {model && effectDialogStep != null && (
        <TrackerEffectDialog
          stepNumber={effectDialogStep + 1}
          effects={effectsOnSelectedStep(model, effectDialogStep)}
          namedEffects={namedEffects}
          focusEffect={effectDialogFocus ?? undefined}
          onCancel={() => { setEffectDialogStep(null); setEffectDialogFocus(null); }}
          onApply={({ effects, noteCount, named }) => {
            const step = effectDialogStep;
            const applyNamed = (
              editRes: PatternEditResult,
            ): PatternEditResult => {
              if (editRes.ok && named) {
                return {
                  ...editRes,
                  nextSource: insertNamedEffect(editRes.nextSource, named.name, named.body),
                };
              }
              return editRes;
            };
            const res = applyNamed(setEffectsOnNotes(source, model, step, effects, noteCount));
            gateSharedEdit(res, (src, nextModel) => applyNamed(
              setEffectsOnNotes(src, nextModel, step, effects, noteCount),
            ));
            if (res.ok) { setEffectDialogStep(null); setEffectDialogFocus(null); }
          }}
        />
      )}
      {model && instrumentDialogStep != null && (
        <TrackerInstrumentDialog
          stepNumber={instrumentDialogStep + 1}
          instruments={instrumentNames}
          initial={(() => {
            const marker = model.instMarkers.find((item) => item.stepIndex === instrumentDialogStep)
              ?? instrumentMarkerCoveringStep(model, instrumentDialogStep);
            if (!marker) return null;
            return {
              name: marker.name,
              notes: marker.kind === 'temp-inst' ? marker.duration ?? 1 : null,
            };
          })()}
          onCancel={() => setInstrumentDialogStep(null)}
          onApply={(value) => {
            const step = instrumentDialogStep;
            const res = setInstrumentAtStep(source, model, step, value);
            gateSharedEdit(res, (src, nextModel) => setInstrumentAtStep(src, nextModel, step, value));
            if (res.ok) setInstrumentDialogStep(null);
          }}
        />
      )}
      {newPatternOpen && (
        <TrackerNewPatternDialog
          channels={newPatternChannels}
          onCancel={() => setNewPatternOpen(false)}
          onCreate={(name, channelId, placement) => {
            const res = createPatternOnChannel(source, ast, name, channelId, placement);
            if (!res.ok) {
              return res.reason ?? 'Could not create the pattern.';
            }
            if (applySource(res.nextSource, source) === false) {
              return 'The text changed. Wait for the song to reparse before trying again.';
            }
            setSource(res.nextSource);
            try {
              setAst(parse(res.nextSource));
            } catch {
              setAst(null);
            }
            if (res.notice) {
              setStatusMessage({ tone: 'notice', title: res.notice.title, detail: res.notice.detail });
            } else {
              setStatusMessage(null);
            }
            setSelectedPattern(res.patternName);
            setSelectedStep(0);
            setNewPatternOpen(false);
            return null;
          }}
        />
      )}
    </div>
  );
}

export function createDesktopTrackerPanel(
  container: HTMLElement,
  options: DesktopTrackerPanelOptions,
): DesktopTrackerPanelHandle {
  let root: Root | null = null;
  let currentHandle: DesktopTrackerPanelHandle | null = null;
  const queuedParse: { source: string; ast: AST | null; song?: unknown }[] = [];
  let queuedSelect: string | null = null;
  let queuedVisible: boolean | null = null;
  let queuedPlayhead: PatternPreviewPlayhead | null | undefined;
  let queuedBlockAnchor: TrackerBlockAnchor | null | undefined;
  let queuedSlicePlaying: { playing: boolean; mode?: 'once' | 'loop' } | undefined;
  let queuedPatternPreview: { patternName: string; mode: 'once' | 'loop' } | null | undefined;
  let queuedSectionWindow: SliceWindow | null | undefined;
  let queuedSongStep: number | null | undefined;
  let queuedAllChannels: boolean | undefined;
  let queuedScope: EditScope | undefined;
  let queuedSplitterEnabled: boolean | undefined;

  const refCallback: RefCallback<DesktopTrackerPanelHandle> = (handle) => {
    currentHandle = handle;
    if (!handle) return;
    if (queuedVisible !== null) {
      if (queuedVisible) handle.show();
      else handle.hide();
      queuedVisible = null;
    }
    if (queuedAllChannels !== undefined) {
      handle.setAllChannels(queuedAllChannels);
      queuedAllChannels = undefined;
    }
    if (queuedScope !== undefined) {
      handle.setScope(queuedScope);
      queuedScope = undefined;
    }
    if (queuedSplitterEnabled !== undefined) {
      handle.setSplitterEnabled(queuedSplitterEnabled);
      queuedSplitterEnabled = undefined;
    }
    while (queuedParse.length > 0) {
      const next = queuedParse.shift()!;
      handle.setParseState(next.source, next.ast, next.song);
    }
    if (queuedSelect !== null) {
      handle.selectPattern(queuedSelect);
      queuedSelect = null;
    }
    if (queuedPlayhead !== undefined) {
      handle.setPlayhead(queuedPlayhead);
      queuedPlayhead = undefined;
    }
    if (queuedBlockAnchor !== undefined) {
      handle.setBlockAnchor(queuedBlockAnchor);
      queuedBlockAnchor = undefined;
    }
    if (queuedSlicePlaying !== undefined) {
      handle.setSlicePlaying(queuedSlicePlaying.playing, queuedSlicePlaying.mode);
      queuedSlicePlaying = undefined;
    }
    if (queuedPatternPreview !== undefined) {
      handle.setPatternPreview(queuedPatternPreview);
      queuedPatternPreview = undefined;
    }
    if (queuedSectionWindow !== undefined) {
      handle.setSectionWindow(queuedSectionWindow);
      queuedSectionWindow = undefined;
    }
    if (queuedSongStep !== undefined) {
      handle.setSongStep(queuedSongStep);
      queuedSongStep = undefined;
    }
  };

  root = mountReactRoot(container);
  root.render(
    <DesktopTrackerPanelView
      panelRef={refCallback}
      applySource={options.applySource}
      onVisibilityChange={options.onVisibilityChange}
      onActivePatternChange={options.onActivePatternChange}
      onPlayPattern={options.onPlayPattern}
      onStopPattern={options.onStopPattern}
      onPlaySlice={options.onPlaySlice}
      onStopSlice={options.onStopSlice}
      onAuditionCell={options.onAuditionCell}
      onPatternCloned={options.onPatternCloned}
      eventBus={options.eventBus}
    />,
  );

  return {
    setParseState(source, ast, song) {
      if (currentHandle) currentHandle.setParseState(source, ast, song);
      else queuedParse.push({ source, ast, song });
    },
    selectPattern(patternName) {
      if (currentHandle) currentHandle.selectPattern(patternName);
      else queuedSelect = patternName;
    },
    getSelectedPattern() {
      return currentHandle?.getSelectedPattern() ?? queuedSelect;
    },
    setPlayhead(playhead) {
      if (currentHandle) currentHandle.setPlayhead(playhead);
      else queuedPlayhead = playhead;
    },
    setBlockAnchor(anchor) {
      if (currentHandle) currentHandle.setBlockAnchor(anchor);
      else queuedBlockAnchor = anchor;
    },
    setSectionWindow(window) {
      if (currentHandle) currentHandle.setSectionWindow(window);
      else queuedSectionWindow = window;
    },
    setSongStep(step) {
      if (currentHandle) currentHandle.setSongStep(step);
      else queuedSongStep = step;
    },
    setSlicePlaying(playing, mode) {
      if (currentHandle) currentHandle.setSlicePlaying(playing, mode);
      else queuedSlicePlaying = { playing, mode };
    },
    setPatternPreview(preview) {
      if (currentHandle) currentHandle.setPatternPreview(preview);
      else queuedPatternPreview = preview;
    },
    show() {
      if (currentHandle) currentHandle.show();
      else queuedVisible = true;
    },
    hide() {
      if (currentHandle) currentHandle.hide();
      else queuedVisible = false;
    },
    isVisible() {
      return currentHandle?.isVisible() ?? Boolean(queuedVisible);
    },
    setAllChannels(on) {
      if (currentHandle) currentHandle.setAllChannels(on);
      else queuedAllChannels = on;
    },
    setScope(next) {
      if (currentHandle) currentHandle.setScope(next);
      else queuedScope = next;
    },
    setSplitterEnabled(enabled) {
      if (currentHandle) currentHandle.setSplitterEnabled(enabled);
      else queuedSplitterEnabled = enabled;
    },
    dispose() {
      unmountReactRoot(container, root);
      root = null;
      currentHandle = null;
    },
  };
}
