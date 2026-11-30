import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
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
  setEffectsOnNotes,
  setInstrumentAtStep,
  setStep,
  type PatternEditResult,
  type PatternEditorModel,
  type StepInput,
  type TrackerBlockAnchor,
  type TrackerCellAudition,
} from '@beatbax/app-core/editor/pattern-editor-model';
import { insertNamedEffect } from '@beatbax/app-core/editor/tracker-effect-catalog';
import {
  createPatternOnChannel,
  listNewPatternChannels,
} from '@beatbax/app-core/editor/tracker-new-pattern';
import type { PatternPreviewPlayhead } from '@beatbax/app-core/utils/event-bus';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';
import {
  TrackerEffectDialog,
  TrackerInstrumentDialog,
  TrackerNewPatternDialog,
} from './DesktopTrackerDialogs';

export interface DesktopTrackerPanelHandle {
  setParseState: (source: string, ast: AST | null) => void;
  selectPattern: (patternName: string | null) => void;
  /** Pattern currently shown, or null when the tracker has none. */
  getSelectedPattern: () => string | null;
  /** Pattern audition or song-transport playhead. `null` clears it. */
  setPlayhead: (playhead: PatternPreviewPlayhead | null) => void;
  /** Tether the tracker header and Slice action to a clicked Pattern Grid block. */
  setBlockAnchor: (anchor: TrackerBlockAnchor | null) => void;
  /** Reflect whether multi-channel arrangement slice playback is active. */
  setSlicePlaying: (playing: boolean) => void;
  show: () => void;
  hide: () => void;
  isVisible: () => boolean;
  dispose: () => void;
}

export interface DesktopTrackerPanelOptions {
  applySource: (nextSource: string) => void;
  onVisibilityChange?: (visible: boolean) => void;
  /** Notifies when the tracker's visible active pattern changes (`null` when hidden or empty). */
  onActivePatternChange?: (patternName: string | null) => void;
  /** Audition only the pattern open in the tracker. */
  onPlayPattern?: (patternName: string, mode: 'once' | 'loop') => void;
  onStopPattern?: () => void;
  /** Play all channels in the tethered Pattern Grid slice (or first channel occurrence). */
  onPlaySlice?: (patternName: string, anchor: TrackerBlockAnchor | null) => void;
  onStopSlice?: () => void;
  /** Audition one clicked cell. Omitted clicks still select the cell. */
  onAuditionCell?: (audition: TrackerCellAudition) => void;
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

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const OCTAVES = [2, 3, 4, 5, 6] as const;

interface PendingFlatten {
  statementKey: string;
  patternName: string;
  nextSource: string;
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
}: {
  panelRef: RefCallback<DesktopTrackerPanelHandle>;
  applySource: (nextSource: string) => void;
  onVisibilityChange?: (visible: boolean) => void;
  onActivePatternChange?: (patternName: string | null) => void;
  onPlayPattern?: (patternName: string, mode: 'once' | 'loop') => void;
  onStopPattern?: () => void;
  onPlaySlice?: (patternName: string, anchor: TrackerBlockAnchor | null) => void;
  onStopSlice?: () => void;
  onAuditionCell?: (audition: TrackerCellAudition) => void;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const confirmedFlattenKeysRef = useRef<Set<string>>(new Set());

  const [visible, setVisible] = useState(false);
  const [source, setSource] = useState('');
  const [ast, setAst] = useState<AST | null>(null);
  const [selectedPattern, setSelectedPattern] = useState<string | null>(null);
  const [selectedStep, setSelectedStep] = useState<number>(0);
  const [octave, setOctave] = useState<number>(4);
  const [cellZoom, setCellZoom] = useState<CellZoom>('md');
  const [pendingFlatten, setPendingFlatten] = useState<PendingFlatten | null>(null);
  const [statusMessage, setStatusMessage] = useState<TrackerStatus | null>(null);
  const [playhead, setPlayhead] = useState<PatternPreviewPlayhead | null>(null);
  const [blockAnchor, setBlockAnchor] = useState<TrackerBlockAnchor | null>(null);
  const [slicePlaying, setSlicePlaying] = useState(false);
  const [auditionOnClick, setAuditionOnClick] = useState(readAuditionOnClick);
  const [effectDialogStep, setEffectDialogStep] = useState<number | null>(null);
  const [instrumentDialogStep, setInstrumentDialogStep] = useState<number | null>(null);
  const [newPatternOpen, setNewPatternOpen] = useState(false);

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

  useEffect(() => {
    onActivePatternChange?.(visible ? activePattern : null);
  }, [visible, activePattern, onActivePatternChange]);

  useEffect(() => {
    if (!model) return;
    if (model.steps.length === 0) {
      if (selectedStep !== 0) setSelectedStep(0);
      return;
    }
    const clamped = Math.max(0, Math.min(selectedStep, model.steps.length - 1));
    if (clamped !== selectedStep) setSelectedStep(clamped);
  }, [model, selectedStep]);

  useEffect(() => {
    if (!visible || playhead?.stepIndex == null) return;
    const el = rootRef.current?.querySelector('[data-playhead="true"]');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [visible, playhead]);

  const updateVisibility = useCallback((next: boolean) => {
    setVisible(next);
    onVisibilityChange?.(next);
  }, [onVisibilityChange]);

  useImperativeHandle(panelRef, () => ({
    setParseState(nextSource, nextAst) {
      if (!nextAst) return;
      setSource(nextSource);
      setAst(nextAst);
    },
    selectPattern(patternName) {
      if (patternName) {
        setSelectedPattern(patternName);
        setSelectedStep(0);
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
    },
    setSlicePlaying(playing) {
      setSlicePlaying(playing);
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
    dispose() {
      // handled by unmountReactRoot
    },
  }), [updateVisibility, visible, activePattern]);

  const commitEdit = useCallback((res: PatternEditResult) => {
    if (!res.ok) {
      setStatusMessage({ tone: 'error', title: res.reason ?? 'Edit not allowed.' });
      return;
    }
    setStatusMessage(null);
    if (res.requiresFlattenConfirm && !confirmedFlattenKeysRef.current.has(res.statementKey)) {
      setPendingFlatten({
        statementKey: res.statementKey,
        patternName: res.model.patternName,
        nextSource: res.nextSource,
      });
      return;
    }
    applySource(res.nextSource);
  }, [applySource]);

  const handleSetStep = useCallback((stepIndex: number, input: StepInput) => {
    if (!model || !source) return;
    const res = setStep(source, model, stepIndex, input);
    commitEdit(res);
  }, [model, source, commitEdit]);

  const namedEffects = useMemo(() => {
    const table = (ast as { effects?: Record<string, string> } | null)?.effects ?? {};
    return Object.entries(table).map(([name, body]) => ({ name, body }));
  }, [ast]);

  const instrumentNames = useMemo(() => Object.keys(ast?.insts ?? {}), [ast]);
  const newPatternChannels = useMemo(
    () => listNewPatternChannels(source, ast),
    [source, ast],
  );

  const handleKeyDown = useCallback((e: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) {
      return;
    }
    if (!rootRef.current?.contains(document.activeElement)) return;
    if (!model) return;

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSelectedStep((s) => Math.min(Math.max(0, model.steps.length - 1), s + 1));
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSelectedStep((s) => Math.max(0, s - 1));
      return;
    }
    if (e.key === '.' || e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      handleSetStep(selectedStep, { kind: 'rest', value: '.' });
      return;
    }
    if (e.key === '_') {
      e.preventDefault();
      handleSetStep(selectedStep, { kind: 'sustain' });
      return;
    }
    const upper = e.key.toUpperCase();
    if (['C', 'D', 'E', 'F', 'G', 'A', 'B'].includes(upper) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      handleSetStep(selectedStep, { kind: 'note', value: `${upper}${octave}` });
    }
  }, [model, selectedStep, octave, handleSetStep]);

  if (!visible) return null;

  const audition = playhead?.active && playhead.patternName === activePattern ? playhead : null;
  const playingStep = audition && audition.stepIndex != null
    && model
    && audition.stepIndex < model.steps.length
    ? audition.stepIndex
    : null;
  const playingOnce = audition?.mode === 'once';
  const playingLoop = audition?.mode === 'loop';
  const canAudition = Boolean(activePattern && model && model.steps.length > 0);
  const canPlaySlice = Boolean(onPlaySlice && activePattern && patternContext.usageCount > 0);
  const songHasChannels = (ast?.channels?.length ?? 0) > 0;
  const contextParts: string[] = [];
  if (patternContext.channelId !== null) contextParts.push(`Ch ${patternContext.channelId}`);
  if (patternContext.seqName) contextParts.push(patternContext.seqName);
  if (patternContext.tethered && patternContext.stepWindow) {
    contextParts.push(`steps ${patternContext.stepWindow.start}–${patternContext.stepWindow.end}`);
  }
  if (patternContext.instrument) contextParts.push(`inst ${patternContext.instrument}`);
  const contextSummary = contextParts.join(' · ');

  const minW = CELL_MIN_WIDTH[cellZoom];
  const minH = CELL_MIN_HEIGHT[cellZoom];
  const selectedKind = model?.steps[selectedStep]?.kind;
  const canEditEffects = selectedKind === 'note' || selectedKind === 'hit';
  const canEditInstrument = selectedKind === 'note' || selectedKind === 'hit' || selectedKind === 'rest';

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      data-testid="desktop-tracker-panel"
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        padding: '8px 12px',
        background: '#161b22',
        borderTop: '1px solid #30363d',
        borderBottom: '1px solid #30363d',
        color: '#e6edf3',
        fontSize: '12px',
        outline: 'none',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          flexWrap: 'wrap',
          flexShrink: 0,
          position: 'sticky',
          top: 0,
          zIndex: 2,
          background: '#161b22',
          paddingBottom: '2px',
        }}
      >
        <strong style={{ fontSize: '12px', letterSpacing: '0.03em' }}>Pattern Tracker</strong>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
          <span>Pattern</span>
          <select
            aria-label="Tracker pattern"
            value={activePattern ?? ''}
            onChange={(e) => {
              setSelectedPattern(e.target.value || null);
              setSelectedStep(0);
            }}
            style={{
              background: '#0d1117',
              color: '#e6edf3',
              border: '1px solid #30363d',
              borderRadius: '4px',
              padding: '2px 6px',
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
        <button
          type="button"
          onClick={() => setNewPatternOpen(true)}
          style={{
            padding: '2px 8px',
            borderRadius: '4px',
            border: '1px solid #30363d',
            background: '#21262d',
            color: '#e6edf3',
            cursor: 'pointer',
          }}
        >
          New
        </button>

        <button
          type="button"
          aria-label={playingOnce ? 'Stop pattern' : 'Play pattern'}
          title={playingOnce ? 'Stop pattern playback' : 'Play only this pattern'}
          disabled={!canAudition}
          onClick={() => {
            if (!activePattern || !canAudition) return;
            if (playingOnce) onStopPattern?.();
            else onPlayPattern?.(activePattern, 'once');
          }}
          style={{
            padding: '2px 8px',
            borderRadius: '4px',
            border: '1px solid #30363d',
            background: playingOnce ? '#1f6feb' : '#21262d',
            color: '#e6edf3',
            cursor: canAudition ? 'pointer' : 'default',
            opacity: canAudition ? 1 : 0.5,
          }}
        >
          {playingOnce ? 'Stop' : 'Play'}
        </button>
        <button
          type="button"
          aria-label={playingLoop ? 'Stop pattern loop' : 'Loop pattern'}
          title={playingLoop ? 'Stop pattern playback' : 'Loop only this pattern'}
          disabled={!canAudition}
          onClick={() => {
            if (!activePattern || !canAudition) return;
            if (playingLoop) onStopPattern?.();
            else onPlayPattern?.(activePattern, 'loop');
          }}
          style={{
            padding: '2px 8px',
            borderRadius: '4px',
            border: '1px solid #30363d',
            background: playingLoop ? '#1f6feb' : '#21262d',
            color: '#e6edf3',
            cursor: canAudition ? 'pointer' : 'default',
            opacity: canAudition ? 1 : 0.5,
          }}
        >
          {playingLoop ? 'Stop' : 'Loop'}
        </button>
        {onPlaySlice && (
          <button
            type="button"
            aria-label={slicePlaying ? 'Stop slice' : 'Play slice'}
            title={
              slicePlaying
                ? 'Stop arrangement slice playback'
                : canPlaySlice
                  ? 'Play all channels at this pattern’s song slice'
                  : 'Place this pattern on a channel to hear it in song context'
            }
            disabled={!slicePlaying && !canPlaySlice}
            onClick={() => {
              if (slicePlaying) {
                onStopSlice?.();
                return;
              }
              if (!activePattern || !canPlaySlice) return;
              if (playingOnce || playingLoop) onStopPattern?.();
              onPlaySlice(activePattern, patternContext.tethered ? blockAnchor : null);
            }}
            style={{
              padding: '2px 8px',
              borderRadius: '4px',
              border: '1px solid #30363d',
              background: slicePlaying ? '#1f6feb' : '#21262d',
              color: '#e6edf3',
              cursor: slicePlaying || canPlaySlice ? 'pointer' : 'default',
              opacity: slicePlaying || canPlaySlice ? 1 : 0.5,
            }}
          >
            {slicePlaying ? 'Stop slice' : 'Slice'}
          </button>
        )}
        <label
          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}
          title="Play a note, sustain, or hit when its cell is clicked"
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

        {activePattern && (contextSummary || patternContext.modifiers.length > 0 || songHasChannels) && (
          <span
            data-testid="tracker-pattern-context"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}
          >
            {contextSummary && (
              <span
                title={
                  patternContext.tethered
                    ? 'Tethered to the selected Pattern Grid block'
                    : 'Resolved song channel and instrument for this pattern'
                }
                style={{
                  padding: '2px 6px',
                  borderRadius: '4px',
                  background: patternContext.tethered ? '#13283d' : '#21262d',
                  border: `1px solid ${patternContext.tethered ? '#2f6fad' : '#30363d'}`,
                  color: '#c9d1d9',
                  fontSize: '11px',
                }}
              >
                {contextSummary}
              </span>
            )}
            {patternContext.modifiers.length > 0 && (
              <span
                title="Sequence modifier active on this block — tracker cells show raw pattern tokens"
                style={{
                  padding: '2px 6px',
                  borderRadius: '4px',
                  background: '#2a1f3d',
                  border: '1px solid #8957e5',
                  color: '#d2a8ff',
                  fontSize: '11px',
                  fontFamily: 'monospace',
                }}
              >
                :{patternContext.modifiers.join(':')}
              </span>
            )}
            {songHasChannels && (
              <span
                title={
                  patternContext.usageCount === 0
                    ? 'This pattern is not placed on any channel timeline yet'
                    : `Placed ${patternContext.usageCount} time${patternContext.usageCount === 1 ? '' : 's'} across channel timelines`
                }
                style={{
                  padding: '2px 6px',
                  borderRadius: '4px',
                  background: patternContext.usageCount === 0 ? '#3a2f14' : '#21262d',
                  border: `1px solid ${patternContext.usageCount === 0 ? '#9e6a03' : '#30363d'}`,
                  color: patternContext.usageCount === 0 ? '#f0b849' : '#8b949e',
                  fontSize: '11px',
                }}
              >
                {patternContext.usageCount === 0 ? 'Unused' : `Used ×${patternContext.usageCount}`}
              </span>
            )}
          </span>
        )}

        {model?.readOnly && (
          <span
            style={{
              padding: '2px 6px',
              borderRadius: '4px',
              background: '#3b2e1a',
              color: '#f0b849',
            }}
          >
            Read-only: {model.readOnlyReason}
          </span>
        )}
        {model && !model.readOnly && model.isCompact && (
          <span
            style={{
              padding: '2px 6px',
              borderRadius: '4px',
              background: '#1f2d3d',
              color: '#79c0ff',
            }}
          >
            Repeats — first edit writes every step
          </span>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span>Cell size</span>
          {(['sm', 'md', 'lg'] as const).map((z) => (
            <button
              key={z}
              type="button"
              onClick={() => setCellZoom(z)}
              style={{
                padding: '2px 7px',
                borderRadius: '4px',
                border: '1px solid #30363d',
                background: cellZoom === z ? '#1f6feb' : '#21262d',
                color: '#e6edf3',
                cursor: 'pointer',
              }}
            >
              {z.toUpperCase()}
            </button>
          ))}
          <button
            type="button"
            onClick={() => updateVisibility(false)}
            style={{
              padding: '2px 8px',
              borderRadius: '4px',
              border: '1px solid #30363d',
              background: '#21262d',
              color: '#e6edf3',
              cursor: 'pointer',
            }}
          >
            Close
          </button>
        </div>
      </div>

      {pendingFlatten && (
        <div
          role="alertdialog"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '6px 10px',
            background: '#2d2211',
            border: '1px solid #9e6a03',
            borderRadius: '4px',
          }}
        >
          <span>
            Expand <strong>{pendingFlatten.patternName}</strong>? It is written with repeats or groups, so this edit writes every step into the file. Comments inside the pattern are removed. Cancel keeps the file unchanged.
          </span>
          <button
            type="button"
            onClick={() => {
              confirmedFlattenKeysRef.current.add(pendingFlatten.statementKey);
              const next = pendingFlatten.nextSource;
              setPendingFlatten(null);
              applySource(next);
            }}
            style={{
              padding: '3px 8px',
              borderRadius: '4px',
              border: 'none',
              background: '#d29922',
              color: '#0d1117',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Expand pattern
          </button>
          <button
            type="button"
            onClick={() => setPendingFlatten(null)}
            style={{
              padding: '3px 8px',
              borderRadius: '4px',
              border: '1px solid #30363d',
              background: '#21262d',
              color: '#e6edf3',
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
        </div>
      )}

      {statusMessage && (
        <div
          role={statusMessage.tone === 'error' ? 'alert' : 'status'}
          style={{
            padding: '6px 8px',
            borderRadius: '4px',
            fontSize: '12px',
            lineHeight: 1.4,
            color: statusMessage.tone === 'error' ? '#ffd7d5' : '#d2e3f5',
            background: statusMessage.tone === 'error' ? '#3d1418' : '#13283d',
            border: `1px solid ${statusMessage.tone === 'error' ? '#f85149' : '#2f6fad'}`,
          }}
        >
          <div style={{ fontWeight: 600 }}>{statusMessage.title}</div>
          {statusMessage.detail && <div>{statusMessage.detail}</div>}
        </div>
      )}

      {model ? (
        <>
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: '4px',
              overflowX: 'auto',
              paddingBottom: '4px',
              touchAction: 'none',
            }}
          >
            {model.steps.map((step) => {
              const isSelected = step.stepIndex === selectedStep;
              const isPlaying = step.stepIndex === playingStep;
              const ownsEffects = (step.kind === 'note' || step.kind === 'hit')
                && step.spanOffset === 0
                && step.effects.length > 0;
              const covering = instrumentMarkerCoveringStep(model, step.stepIndex);
              const corner: CSSProperties = {
                position: 'absolute',
                bottom: '2px',
                height: '11px',
                padding: '0 2px',
                borderRadius: '2px',
                border: '1px solid rgba(0, 0, 0, 0.35)',
                fontSize: '7px',
                fontWeight: 700,
                lineHeight: '9px',
                letterSpacing: '0.04em',
                color: '#0d1117',
                cursor: 'pointer',
              };
              return (
                <div
                  key={step.stepIndex}
                  style={{ position: 'relative', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}
                >
                  <button
                    type="button"
                    data-playhead={isPlaying ? 'true' : undefined}
                    aria-current={isPlaying ? 'step' : undefined}
                    onPointerDown={() => setSelectedStep(step.stepIndex)}
                    onClick={() => {
                      setSelectedStep(step.stepIndex);
                      if (!auditionOnClick || !model || !ast) return;
                      const audition = resolveTrackerCellAudition(model, step.stepIndex, ast);
                      if (audition) onAuditionCell?.(audition);
                    }}
                    style={{
                      minWidth: `${minW}px`,
                      minHeight: `${minH}px`,
                      padding: '3px 3px 13px',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'flex-start',
                      borderRadius: '4px',
                      border: isSelected ? '2px solid #58a6ff' : '1px solid #30363d',
                      boxShadow: isPlaying ? 'inset 0 0 0 2px #f0b849' : undefined,
                      background: isPlaying ? '#3a2f14' : isSelected ? '#1c2b3a' : '#0d1117',
                      color: step.kind === 'rest' ? '#8b949e' : '#e6edf3',
                      cursor: 'pointer',
                      fontFamily: 'monospace',
                    }}
                  >
                    <span style={{ fontSize: '10px', color: '#8b949e' }}>
                      {String(step.stepIndex + 1).padStart(2, '0')}
                    </span>
                    <span style={{ fontWeight: 600 }}>{step.token}</span>
                  </button>
                  {covering && (
                    <button
                      type="button"
                      aria-label={`Instrument on step ${step.stepIndex + 1}`}
                      title={covering.kind === 'temp-inst' && covering.duration
                        ? `inst(${covering.name},${covering.duration})`
                        : `inst ${covering.name}`}
                      onClick={() => {
                        setSelectedStep(covering.stepIndex);
                        setInstrumentDialogStep(covering.stepIndex);
                      }}
                      style={{ ...corner, left: '2px', background: '#79c0ff' }}
                    >
                      INS
                    </button>
                  )}
                  {ownsEffects && (
                    <button
                      type="button"
                      aria-label={`Effects on step ${step.stepIndex + 1}`}
                      title={step.effects.join(' ')}
                      onClick={() => {
                        setSelectedStep(step.stepIndex);
                        setEffectDialogStep(step.stepIndex);
                      }}
                      style={{ ...corner, right: '2px', background: '#d2a8ff' }}
                    >
                      FX
                    </button>
                  )}
                </div>
              );
            })}

            {!model.readOnly && (
              <button
                type="button"
                onClick={() => handleSetStep(model.steps.length, { kind: 'rest', value: '.' })}
                style={{
                  minWidth: `${minW}px`,
                  minHeight: `${minH}px`,
                  borderRadius: '4px',
                  border: '1px dashed #30363d',
                  background: 'transparent',
                  color: '#8b949e',
                  cursor: 'pointer',
                }}
                title="Append rest step"
              >
                +
              </button>
            )}
          </div>

          {!model.readOnly && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <span>Oct</span>
                <select
                  aria-label="Tracker octave"
                  value={octave}
                  onChange={(e) => setOctave(Number(e.target.value))}
                  style={{
                    background: '#0d1117',
                    color: '#e6edf3',
                    border: '1px solid #30363d',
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
                  onClick={() => handleSetStep(selectedStep, { kind: 'note', value: `${note}${octave}` })}
                  style={{
                    minWidth: '28px',
                    minHeight: '28px',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    border: '1px solid #30363d',
                    background: '#21262d',
                    color: '#e6edf3',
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
                  border: '1px solid #30363d',
                  background: '#21262d',
                  color: '#e6edf3',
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
                  border: '1px solid #30363d',
                  background: '#21262d',
                  color: '#e6edf3',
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
                }}
                style={{
                  minHeight: '28px',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  border: '1px solid #30363d',
                  background: '#21262d',
                  color: '#e6edf3',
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
                  border: '1px solid #30363d',
                  background: '#21262d',
                  color: '#e6edf3',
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
        <div style={{ color: '#8b949e' }}>Select or parse a pattern to edit steps.</div>
      )}

      {model && effectDialogStep != null && (
        <TrackerEffectDialog
          stepNumber={effectDialogStep + 1}
          effects={effectsOnSelectedStep(model, effectDialogStep)}
          namedEffects={namedEffects}
          onCancel={() => setEffectDialogStep(null)}
          onApply={({ effects, noteCount, named }) => {
            const res = setEffectsOnNotes(source, model, effectDialogStep, effects, noteCount);
            if (res.ok && named) {
              res.nextSource = insertNamedEffect(res.nextSource, named.name, named.body);
            }
            commitEdit(res);
            if (res.ok) setEffectDialogStep(null);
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
            const res = setInstrumentAtStep(source, model, instrumentDialogStep, value);
            commitEdit(res);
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
            if (res.notice) {
              setStatusMessage({ tone: 'notice', title: res.notice.title, detail: res.notice.detail });
            } else {
              setStatusMessage(null);
            }
            setSelectedPattern(res.patternName);
            setSelectedStep(0);
            setNewPatternOpen(false);
            applySource(res.nextSource);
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
  const queuedParse: { source: string; ast: AST | null }[] = [];
  let queuedSelect: string | null = null;
  let queuedVisible: boolean | null = null;
  let queuedPlayhead: PatternPreviewPlayhead | null | undefined;
  let queuedBlockAnchor: TrackerBlockAnchor | null | undefined;
  let queuedSlicePlaying: boolean | undefined;

  const refCallback: RefCallback<DesktopTrackerPanelHandle> = (handle) => {
    currentHandle = handle;
    if (!handle) return;
    if (queuedVisible !== null) {
      if (queuedVisible) handle.show();
      else handle.hide();
      queuedVisible = null;
    }
    while (queuedParse.length > 0) {
      const next = queuedParse.shift()!;
      handle.setParseState(next.source, next.ast);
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
      handle.setSlicePlaying(queuedSlicePlaying);
      queuedSlicePlaying = undefined;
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
    />,
  );

  return {
    setParseState(source, ast) {
      if (currentHandle) currentHandle.setParseState(source, ast);
      else queuedParse.push({ source, ast });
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
    setSlicePlaying(playing) {
      if (currentHandle) currentHandle.setSlicePlaying(playing);
      else queuedSlicePlaying = playing;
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
    dispose() {
      unmountReactRoot(container, root);
      root = null;
      currentHandle = null;
    },
  };
}
