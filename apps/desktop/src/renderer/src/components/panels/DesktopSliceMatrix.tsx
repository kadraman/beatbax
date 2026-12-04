import { getChannelColor } from '@beatbax/ui-tokens/channel-meta';
import {
  isChannelAudible, toggleChannelMuted, toggleChannelSoloed, type ChannelInfo,
} from '@beatbax/app-core/stores/channel.store';
import type { SliceStepCell, SliceStepMatrix } from '@beatbax/app-core/editor/slice-step-matrix';

export function DesktopSliceMatrix({
  matrix, chip, channels, selected, playhead, patternPlayhead, cellWidth, onPick, tokenAt,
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
}) {
  const songHeadByChannel = new Map<number, SliceStepCell>();
  if (playhead != null) {
    for (const row of matrix.rows) {
      const cell = row.cells.find((entry) => entry.songStep === playhead);
      if (cell) songHeadByChannel.set(row.channelId, cell);
    }
  }

  return (
    <div className="bb-tracker-slice" role="region" aria-label="All Channels step matrix">
      <div className="bb-tracker-slice__grid" style={{ gridTemplateColumns: `max-content repeat(${matrix.steps.length}, ${cellWidth}px)` }}>
        <div className="bb-tracker-slice__label">Channel</div>
        {matrix.steps.map((step, index) => (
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
            <div className="bb-tracker-slice__label" key={`label-${row.channelId}`} style={{ borderInlineStart: `3px solid ${color}` }}>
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
            ...matrix.steps.map((step) => {
              const cell = byStep.get(step);
              const key = `${row.channelId}:${step}`;
              if (!cell) {
                const tail = row.endsEarly && step >= row.channelEndStep;
                const firstTail = tail && step === Math.max(matrix.window.startStep, row.channelEndStep);
                return <span key={key} className="bb-tracker-slice__tail" aria-label={firstTail ? `Channel ${row.channelId} ends here` : undefined}>{firstTail ? 'End' : '—'}</span>;
              }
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
              return (
                <button key={key} type="button" className="bb-tracker-slice__cell"
                  aria-label={`Channel ${row.channelId}, song step ${step + 1}: ${cell.patName}, pattern step ${cell.localStep + 1}${cell.isGhostRepeat ? ', repeat' : ''}${cell.readOnlyReason ? ', read-only' : ''}`}
                  aria-pressed={isSelected} aria-current={playing ? 'step' : undefined}
                  data-playhead={playing ? 'true' : undefined}
                  data-ghost={cell.isGhostRepeat ? 'true' : undefined}
                  data-muted={audible ? undefined : 'true'}
                  disabled={!!cell.readOnlyReason}
                  title={cell.readOnlyReason ?? `${cell.patName} · step ${cell.localStep + 1}${cell.isGhostRepeat ? ` · repeat pass ${cell.passIndex + 1}` : ''}${cell.transforms.length ? ` · :${cell.transforms.join(':')} (raw tokens shown)` : ''}`}
                  onClick={() => onPick(cell)}>{tokenAt(cell)}</button>
              );
            }),
          ];
        })}
      </div>
    </div>
  );
}
