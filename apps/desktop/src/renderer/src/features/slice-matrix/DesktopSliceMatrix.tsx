import { useEffect, useMemo, useRef, type CSSProperties, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';

import { getChannelColor } from '@beatbax/ui-tokens/channel-meta';
import {
  isChannelAudible, toggleChannelMuted, toggleChannelSoloed, type ChannelInfo,
} from '@beatbax/app-core/stores/channel.store';
import type { SliceStepCell, SliceStepMatrix } from '@beatbax/app-core/editor/slice-step-matrix';

/** Matrix columns wrap in pages of 16, like the step editor (117 mockup 03). */
const STEP_PAGE = 16;

export function DesktopSliceMatrix({
  matrix, chip, channels, selected, playhead, patternPlayhead, cellWidth, cellHeight, onPick, onCellDrag, tokenAt, tagAt, editing,
}: {
  matrix: SliceStepMatrix;
  chip: string;
  channels: Record<number, ChannelInfo>;
  selected: { channelId: number; songStep: number } | null;
  /** Absolute song step under the transport playhead. */
  playhead: number | null;
  /**
   * Local pattern step that is sounding (pattern preview, or the cell under
   * `playhead`). Matching cells — including later linked / ghost passes — light up too.
   */
  patternPlayhead?: { patName: string; localStep: number } | null;
  /** Grid track size from the zoom control; cells fill their track at every SM/MD/LG size. */
  cellWidth: number;
  cellHeight: number;
  onPick: (cell: SliceStepCell, event?: ReactMouseEvent<HTMLButtonElement>) => void;
  /**
   * Spec 134: drag-range selection on the editing row. Fired with the drag
   * anchor and the cell currently under the pointer (null when off-grid).
   * The parent decides whether the target joins the selection (same row, not
   * ghost/read-only); cross-channel drag stays out of scope.
   */
  onCellDrag?: (anchor: SliceStepCell, target: SliceStepCell | null) => void;
  tokenAt: (cell: SliceStepCell) => string;
  /**
   * Corner tags per cell — same head-step rule as the Alone editor cells: FX chip
   * where the cell's effects start, INS chip where the instrument marker
   * starts (held steps carry no tag). Null when the cell has neither.
   */
  tagAt?: (cell: SliceStepCell) => { fx: string[] | null; inst: string | null } | null;
  /**
   * In-place editing (mockup 03 Together): the picked row is the editable row —
   * its cells stay editable and the FX/INST lanes render directly beneath it,
   * instead of duplicating the row in a separate editor below the matrix.
   */
  editing?: {
    channelId: number;
    /** Spec 134: multi-cell selection on the editing row (local step indices). */
    isLocalSelected?: (localStep: number) => boolean;
    /** Per local step of the edited pattern: owning step + effects (head chips vs held ties). */
    fxLane: Array<{ owner: number | null; isHead: boolean; effects: string[] }>;
    /** Per local step of the edited pattern: instrument head/held marker, or null. */
    instLane: Array<{ owner: number; name: string; held: boolean; temp?: number } | null>;
    onOpenEffects: (localStep: number, focus?: string | null) => void;
    onOpenInstrument: (localStep: number) => void;
  } | null;
}) {
  const songHeadByChannel = new Map<number, SliceStepCell>();
  if (playhead != null) {
    for (const row of matrix.rows) {
      const cell = row.cells.find((entry) => entry.songStep === playhead);
      if (cell) songHeadByChannel.set(row.channelId, cell);
    }
  }

  // Spec 134: drag-range gesture over the matrix. Window-level pointermove +
  // elementFromPoint, so implicit pointer capture on the pointerdown cell
  // (touch) cannot starve the other cells.
  const cellByKey = useMemo(() => {
    const map = new Map<string, SliceStepCell>();
    for (const row of matrix.rows) {
      for (const cell of row.cells) map.set(`${row.channelId}:${cell.songStep}`, cell);
    }
    return map;
  }, [matrix]);
  const dragRef = useRef<{ cleanup: () => void } | null>(null);
  useEffect(() => () => dragRef.current?.cleanup(), []);
  const startCellDrag = (anchor: SliceStepCell, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!onCellDrag) return;
    dragRef.current?.cleanup();
    const pointerId = event.pointerId;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      // Fix #317: do not guard on ev.buttons here. WSLg/Linux can report
      // buttons=0 mid-drag even while the button is held, which silently
      // killed the gesture. The gesture ends only on pointerup/pointercancel.
      const el = document.elementFromPoint?.(ev.clientX, ev.clientY)
        ?.closest('button[data-channel][data-song-step]') ?? null;
      const target = el
        ? cellByKey.get(`${el.getAttribute('data-channel')}:${el.getAttribute('data-song-step')}`) ?? null
        : null;
      onCellDrag(anchor, target);
    };
    const finish = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      cleanup();
    };
    const cleanup = () => {
      globalThis.removeEventListener('pointermove', move);
      globalThis.removeEventListener('pointerup', finish);
      globalThis.removeEventListener('pointercancel', finish);
      if (dragRef.current?.cleanup === cleanup) dragRef.current = null;
    };
    dragRef.current = { cleanup };
    globalThis.addEventListener('pointermove', move);
    globalThis.addEventListener('pointerup', finish);
    globalThis.addEventListener('pointercancel', finish);
  };

  // Wrap columns in pages of 16 like the step editor (117 mockup 03: "wrapped in
  // rows of 16"); each page header shows its song-step range so it is clear where
  // a 32-step block starts and ends.
  const stepPages: { step: number; index: number }[][] = [];
  for (let i = 0; i < matrix.steps.length; i += STEP_PAGE) {
    stepPages.push(matrix.steps.slice(i, i + STEP_PAGE).map((step, k) => ({ step, index: i + k })));
  }

  return (
    <div className="bb-tracker-slice" role="region" aria-label="All Channels step matrix"
      style={{ '--bb-cell-w': `${cellWidth}px`, '--bb-cell-h': `${cellHeight}px` } as CSSProperties}>
      {stepPages.map((page, pageIndex) => (
      <div className="bb-tracker-slice__grid" key={pageIndex} data-step-page={pageIndex}
        style={{ gridTemplateColumns: `var(--bb-rowlabel-w, 96px) repeat(${page.length}, ${cellWidth}px)` }}>
        <div className="bb-tracker-slice__label">
          {pageIndex === 0 ? 'Channel' : `Steps ${page[0].step + 1}–${page[page.length - 1].step + 1}`}
        </div>
        {page.map(({ step, index }) => (
          <div className="bb-tracker-slice__step" title={`Song step ${step + 1}`} key={step}>
            {String(index + 1).padStart(2, '0')}
          </div>
        ))}
        {matrix.rows.flatMap((row) => {
          const byStep = new Map(row.cells.map((cell) => [cell.songStep, cell]));
          const transforms = [...new Set(row.cells.flatMap((cell) => cell.transforms))];
          const audible = isChannelAudible(channels, row.channelId);
          const color = getChannelColor(chip, row.channelId);
          const songHead = songHeadByChannel.get(row.channelId);
          const rowIsSelected = selected != null && selected.channelId === row.channelId;
          const isEditingRow = !!editing && editing.channelId === row.channelId;
          // FX / INST lane items rendered directly beneath the editable row, as
          // grid items of the same page so they align with the step columns.
          const laneItems = (): ReactNode[] => {
            if (!isEditingRow || !editing) return [];
            const fxLabel = (
              <div className="bb-tracker-slice__label bb-tracker-slice__lane-label--fx" key="fx-label"><small>Effects</small></div>
            );
            const fxCells = page.map(({ step }) => {
              const local = byStep.get(step)?.localStep;
              const entry = local != null ? editing.fxLane[local] : undefined;
              const effects = entry?.effects ?? [];
              const owner = entry?.owner ?? null;
              const isHead = !!entry?.isHead;
              return (
                <div
                  key={`fx-${step}`}
                  className="bb-tracker-slice__cell bb-stepcell bb-fxlane-cell"
                  title={effects.length > 0
                    ? effects.join(' ')
                    : undefined}
                  onClick={() => { if (local != null) editing.onOpenEffects(owner ?? local); }}
                >
                  {isHead && effects.map((fx) => (
                    <span
                      key={fx}
                      className="bb-fxchip"
                      role="button"
                      tabIndex={-1}
                      aria-label={`Effect ${fx} on step ${local! + 1}`}
                      onClick={(e) => { e.stopPropagation(); editing.onOpenEffects(local!, fx); }}
                    >
                      {fx}
                    </span>
                  ))}
                  {!isHead && owner != null && effects.map((fx) => (
                    <span
                      key={fx}
                      className="bb-fxline"
                      role="button"
                      tabIndex={-1}
                      aria-label={`Effect ${fx} held from step ${owner + 1}`}
                      title={`${fx} — held from step ${owner + 1}`}
                      onClick={(e) => { e.stopPropagation(); editing.onOpenEffects(owner, fx); }}
                    />
                  ))}
                  {effects.length === 0 && local != null && (
                    <span className="bb-laneadd" aria-hidden="true">+</span>
                  )}
                </div>
              );
            });
            const instLabel = (
              <div className="bb-tracker-slice__label bb-tracker-slice__lane-label" key="inst-label"><small>Instrument</small></div>
            );
            const instCells = page.map(({ step }) => {
              const local = byStep.get(step)?.localStep;
              const entry = local != null ? editing.instLane[local] : undefined;
              const headTitle = entry && !entry.held
                ? (entry.temp ? `inst(${entry.name},${entry.temp})` : `inst ${entry.name}`)
                : undefined;
              return (
                <div
                  key={`inst-${step}`}
                  className="bb-tracker-slice__cell bb-stepcell bb-instlane-cell"
                  title={entry
                    ? (entry.held ? `${headTitle} — held from step ${entry.owner + 1}` : headTitle)
                    : undefined}
                  onClick={() => { if (local != null) editing.onOpenInstrument(entry?.owner ?? local); }}
                >
                  {entry && !entry.held && (
                    <span
                      className="bb-instchip"
                      role="button"
                      tabIndex={-1}
                      aria-label={`Instrument ${entry.name} on step ${local! + 1}`}
                      onClick={(e) => { e.stopPropagation(); editing.onOpenInstrument(entry.owner); }}
                    >
                      {entry.temp ? `${entry.name}×${entry.temp}` : entry.name}
                    </span>
                  )}
                  {entry && entry.held && (
                    <span
                      className="bb-instchip--cont"
                      role="button"
                      tabIndex={-1}
                      aria-label={`Instrument ${entry.name} held from step ${entry.owner + 1}`}
                      title={`${headTitle} — held from step ${entry.owner + 1}`}
                      onClick={(e) => { e.stopPropagation(); editing.onOpenInstrument(entry.owner); }}
                    />
                  )}
                  {!entry && local != null && (
                    <span className="bb-laneadd" aria-hidden="true">+</span>
                  )}
                </div>
              );
            });
            // INST lane first (the cell's INS tag is the primary marker), FX below it.
            return [instLabel, ...instCells, fxLabel, ...fxCells];
          };
          return [
            <div
              className={'bb-tracker-slice__label'
                + (rowIsSelected
                  ? ' bb-tracker-slice__label--selected'
                  : (selected ? ' bb-tracker-slice__label--dimmed' : ''))}
              key={`label-${row.channelId}`}
              style={{ '--bb-channel': color, borderInlineStart: `3px solid ${color}` } as CSSProperties}
              title={`Channel ${row.channelId}${rowIsSelected ? ' — editing this channel' : ''}${row.instrument ? ` · inst ${row.instrument}` : ''}`}
            >
              <span>Ch {row.channelId}</span>
              <button type="button" className="bb-tracker-panel__btn" aria-label={`Mute channel ${row.channelId} in tracker`}
                aria-pressed={!!channels[row.channelId]?.muted} onClick={() => toggleChannelMuted(row.channelId)}>M</button>
              <button type="button" className="bb-tracker-panel__btn" aria-label={`Solo channel ${row.channelId} in tracker`}
                aria-pressed={!!channels[row.channelId]?.soloed} onClick={() => toggleChannelSoloed(row.channelId)}>S</button>
              {transforms.length > 0 && (
                <span className="bb-tracker-panel__chip bb-tracker-panel__chip--mod"
                  title="Sequence transforms are shown here. Pitch offsets do not change the raw pattern tokens below.">
                  :{transforms.join(':')}
                </span>
              )}
            </div>,
            ...page.map(({ step }) => {
              const cell = byStep.get(step);
              const key = `${row.channelId}:${step}`;
              if (!cell) {
                const tail = row.endsEarly && step >= row.channelEndStep;
                const firstTail = tail && step === Math.max(matrix.window.startStep, row.channelEndStep);
                return <span key={key} className="bb-tracker-slice__tail" aria-label={firstTail ? `Channel ${row.channelId} ends here` : undefined}>{firstTail ? 'End' : '—'}</span>;
              }
              // Mark where a pattern run starts, so short patterns repeating
              // inside a longer window are legible.
              const prevCell = byStep.get(step - 1);
              const runStart = !prevCell || prevCell.patName !== cell.patName
                || prevCell.passIndex !== cell.passIndex
                || (!prevCell.isGhostRepeat && cell.isGhostRepeat);
              const isSelected = selected?.channelId === row.channelId && selected.songStep === step;
              const playingSong = playhead === step;
              // Echo the sounding local step onto later linked / ghost passes of the same pat.
              const playingLinked = songHead != null
                && cell.patName === songHead.patName
                && cell.localStep === songHead.localStep;
              const playingPattern = patternPlayhead != null
                && cell.patName === patternPlayhead.patName
                && cell.localStep === patternPlayhead.localStep;
              const playing = playingSong || playingLinked || playingPattern;
              // Spec 121 FR-005: same cell vocabulary as the Alone editor — kind from the
              // token, beat emphasis from the window start, desaturated read-only rows,
              // hatched repeat passes with a restart marker. (The `continues N more`
              // marker was removed in QA: low value next to the page wrap.)
              const token = tokenAt(cell);
              const tag = tagAt?.(cell) ?? null;
              const kindClass = token === '.' ? 'rest' : token === '_' ? 'sustain' : 'note';
              return (
                <button key={key} type="button"
                  className={
                    'bb-tracker-slice__cell bb-stepcell'
                    + ` bb-stepcell--${kindClass}`
                    + ((step - matrix.window.startStep) % 4 === 0 ? ' bb-stepcell--beat' : '')
                    + (!rowIsSelected || cell.readOnlyReason ? ' bb-stepcell--readonly' : '')
                    + (cell.isGhostRepeat ? ' bb-stepcell--repeat' : '')
                    + (runStart ? ' bb-stepcell--runstart' : '')
                    + (isEditingRow && editing?.isLocalSelected?.(cell.localStep)
                      ? ' bb-stepcell--selected' : '')
                  }
                  aria-label={`Channel ${row.channelId}, song step ${step + 1}: ${cell.patName}, pattern step ${cell.localStep + 1}${cell.isGhostRepeat ? ', repeat' : ''}${cell.readOnlyReason ? ', read-only' : ''}${tag?.fx ? `, effects ${tag.fx.join(' ')}` : ''}${tag?.inst ? `, instrument ${tag.inst}` : ''}`}
                  aria-pressed={isSelected} aria-current={playing ? 'step' : undefined}
                  data-playhead={playing ? 'true' : undefined}
                  data-ghost={cell.isGhostRepeat ? 'true' : undefined}
                  data-run-start={runStart ? 'true' : undefined}
                  data-muted={audible ? undefined : 'true'}
                  data-channel={row.channelId}
                  data-song-step={step}
                  disabled={!!cell.readOnlyReason}
                  style={{ '--bb-channel': color } as CSSProperties}
                  title={cell.readOnlyReason ?? `${runStart ? 'Pattern starts here · ' : ''}${cell.patName} · step ${cell.localStep + 1}${cell.isGhostRepeat ? ` · repeat pass ${cell.passIndex + 1}` : ''}${cell.transforms.length ? ` · :${cell.transforms.join(':')} (raw tokens shown)` : ''}`}
                  onPointerDown={(e) => {
                    if (e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey) startCellDrag(cell, e);
                  }}
                  onClick={(e) => onPick(cell, e)}
                >
                  {runStart && cell.passIndex > 0 && (
                    <span className="bb-stepcell__restart" aria-hidden="true">↻</span>
                  )}
                  {tag?.inst && (
                    <span className="bb-stepcell__inst" aria-hidden="true" title={`inst ${tag.inst}`}>INS</span>
                  )}
                  {tag?.fx && (
                    <span className="bb-stepcell__fx" aria-hidden="true" title={tag.fx.join(' ')}>FX</span>
                  )}
                  <span className="bb-stepcell__token">{token}</span>
                </button>
              );
            }),
            ...laneItems(),
          ];
        })}
      </div>
      ))}
    </div>
  );
}
