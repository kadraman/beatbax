import type { CSSProperties } from 'react';

import { getChannelColor } from '@beatbax/ui-tokens/channel-meta';
import {
  isChannelAudible, toggleChannelMuted, toggleChannelSoloed, type ChannelInfo,
} from '@beatbax/app-core/stores/channel.store';
import type { SliceStepCell, SliceStepMatrix } from '@beatbax/app-core/editor/slice-step-matrix';

/** Matrix columns wrap in pages of 16, like the step editor (117 mockup 03). */
const STEP_PAGE = 16;

export function DesktopSliceMatrix({
  matrix, chip, channels, selected, playhead, patternPlayhead, cellWidth, onPick, tokenAt, continuesAt,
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
  cellWidth: number;
  onPick: (cell: SliceStepCell) => void;
  tokenAt: (cell: SliceStepCell) => string;
  /** Spec 121 FR-005: steps of the pattern still running past the window end, or null. */
  continuesAt?: (cell: SliceStepCell) => number | null;
}) {
  const songHeadByChannel = new Map<number, SliceStepCell>();
  if (playhead != null) {
    for (const row of matrix.rows) {
      const cell = row.cells.find((entry) => entry.songStep === playhead);
      if (cell) songHeadByChannel.set(row.channelId, cell);
    }
  }

  // Wrap columns in pages of 16 like the step editor (117 mockup 03: "wrapped in
  // rows of 16"); each page header shows its song-step range so it is clear where
  // a 32-step block starts and ends.
  const stepPages: { step: number; index: number }[][] = [];
  for (let i = 0; i < matrix.steps.length; i += STEP_PAGE) {
    stepPages.push(matrix.steps.slice(i, i + STEP_PAGE).map((step, k) => ({ step, index: i + k })));
  }

  return (
    <div className="bb-tracker-slice" role="region" aria-label="All Channels step matrix">
      {stepPages.map((page, pageIndex) => (
      <div className="bb-tracker-slice__grid" key={pageIndex} data-step-page={pageIndex}
        style={{ gridTemplateColumns: `max-content repeat(${page.length}, ${cellWidth}px)` }}>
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
          return [
            <div className="bb-tracker-slice__label" key={`label-${row.channelId}`} style={{ '--bb-channel': color, borderInlineStart: `3px solid ${color}` } as CSSProperties}>
              <span title={row.instrument ?? undefined}>Ch {row.channelId}</span>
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
              // hatched repeat passes with a restart marker, continues marker when the
              // window cuts the pattern.
              const token = tokenAt(cell);
              const kindClass = token === '.' ? 'rest' : token === '_' ? 'sustain' : 'note';
              const rowIsSelected = selected != null && selected.channelId === row.channelId;
              const isLastWindowCell = pageIndex === stepPages.length - 1 && step === page[page.length - 1].step;
              const continues = isLastWindowCell && continuesAt ? continuesAt(cell) : null;
              return (
                <button key={key} type="button"
                  className={
                    'bb-tracker-slice__cell bb-stepcell'
                    + ` bb-stepcell--${kindClass}`
                    + ((step - matrix.window.startStep) % 4 === 0 ? ' bb-stepcell--beat' : '')
                    + (!rowIsSelected || cell.readOnlyReason ? ' bb-stepcell--readonly' : '')
                    + (cell.isGhostRepeat ? ' bb-stepcell--repeat' : '')
                    + (runStart ? ' bb-stepcell--runstart' : '')
                    + (continues != null ? ' bb-tracker-slice__cell--cut' : '')
                  }
                  aria-label={`Channel ${row.channelId}, song step ${step + 1}: ${cell.patName}, pattern step ${cell.localStep + 1}${cell.isGhostRepeat ? ', repeat' : ''}${cell.readOnlyReason ? ', read-only' : ''}`}
                  aria-pressed={isSelected} aria-current={playing ? 'step' : undefined}
                  data-playhead={playing ? 'true' : undefined}
                  data-ghost={cell.isGhostRepeat ? 'true' : undefined}
                  data-run-start={runStart ? 'true' : undefined}
                  data-muted={audible ? undefined : 'true'}
                  disabled={!!cell.readOnlyReason}
                  style={{ '--bb-channel': color } as CSSProperties}
                  title={cell.readOnlyReason ?? `${runStart ? 'Pattern starts here · ' : ''}${cell.patName} · step ${cell.localStep + 1}${cell.isGhostRepeat ? ` · repeat pass ${cell.passIndex + 1}` : ''}${cell.transforms.length ? ` · :${cell.transforms.join(':')} (raw tokens shown)` : ''}`}
                  onClick={() => onPick(cell)}
                >
                  {runStart && cell.passIndex > 0 && (
                    <span className="bb-stepcell__restart" aria-hidden="true">↻</span>
                  )}
                  {token}
                  {continues != null && (
                    <span className="bb-stepcell__continues" aria-hidden="true">▶ continues {continues} more</span>
                  )}
                </button>
              );
            }),
          ];
        })}
      </div>
      ))}
    </div>
  );
}
