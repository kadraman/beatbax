/**
 * Tempo editor popover (spec 125) — anchored to the strip's BPM button.
 * Numeric input only (no nudge steppers); committing writes the `bpm`
 * directive in one undoable source edit via the caller's write-back path.
 * Plain DOM (the transport strip is renderToStaticMarkup, not a live tree).
 */

export const TEMPO_MIN = 20;
export const TEMPO_MAX = 300;

/** Replace the existing `bpm N` line, or insert one into the header block. */
export function setBpmDirective(source: string, bpm: number): string {
  const line = `bpm ${bpm}`;
  const re = /^[ \t]*bpm[ \t]+\d+[ \t]*$/m;
  if (re.test(source)) return source.replace(re, line);
  const lines = source.split('\n');
  let insertAt = 0;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*$/.test(l)) continue; // blank lines don't move the insert point
    if (/^\s*#/.test(l) || /^\s*(chip|volume|stepsPerBar|time|scale|song)\b/.test(l)) {
      insertAt = i + 1;
      continue;
    }
    break;
  }
  lines.splice(insertAt, 0, line);
  return lines.join('\n');
}

export interface TempoEditorPopoverOptions {
  anchor: HTMLElement;
  currentBpm: number;
  getSource: () => string;
  onCommit: (nextSource: string) => void;
}

/** Opens the popover; returns a close function. Focus returns to the anchor. */
export function openTempoEditorPopover(options: TempoEditorPopoverOptions): () => void {
  const { anchor, currentBpm, getSource, onCommit } = options;

  const popover = document.createElement('div');
  popover.className = 'bb-tempo-popover';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', 'Tempo editor');

  const label = document.createElement('label');
  label.className = 'bb-tempo-popover__label';
  label.textContent = 'Tempo (BPM)';
  const input = document.createElement('input');
  input.className = 'bb-tempo-popover__input';
  input.type = 'number';
  input.min = String(TEMPO_MIN);
  input.max = String(TEMPO_MAX);
  input.step = '1';
  input.value = String(Math.round(currentBpm));
  label.appendChild(input);

  const actions = document.createElement('div');
  actions.className = 'bb-tempo-popover__actions';
  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'bb-btn bb-btn--ghost bb-btn--sm';
  cancelBtn.textContent = 'Cancel';
  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'bb-btn bb-btn--primary bb-btn--sm';
  saveBtn.textContent = 'Save';
  actions.append(cancelBtn, saveBtn);

  popover.append(label, actions);
  document.body.appendChild(popover);

  const rect = anchor.getBoundingClientRect();
  popover.style.left = `${Math.max(8, rect.left)}px`;
  popover.style.top = `${rect.bottom + 4}px`;

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('mousedown', onOutside, true);
    document.removeEventListener('keydown', onKey, true);
    popover.remove();
    anchor.focus();
  };

  const commit = () => {
    const parsed = Number(input.value);
    if (!Number.isFinite(parsed)) return;
    const bpm = Math.min(TEMPO_MAX, Math.max(TEMPO_MIN, Math.round(parsed)));
    onCommit(setBpmDirective(getSource(), bpm));
    close();
  };

  const onOutside = (e: MouseEvent) => {
    if (!popover.contains(e.target as Node) && e.target !== anchor) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      close();
    }
  };
  document.addEventListener('mousedown', onOutside, true);
  document.addEventListener('keydown', onKey, true);

  saveBtn.addEventListener('click', commit);
  cancelBtn.addEventListener('click', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    }
  });

  input.focus();
  input.select();
  return close;
}
