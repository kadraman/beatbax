import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  EFFECT_CATALOG,
  formatEffectBody,
  parseEffectBody,
  draftEffectBody,
} from '@beatbax/app-core/editor/tracker-effect-catalog';
import type { NewPatternChannel, PatternPlacement } from '@beatbax/app-core/editor/tracker-new-pattern';

const fieldStyle = {
  background: '#0d1117',
  color: '#e6edf3',
  border: '1px solid #30363d',
  borderRadius: '4px',
  padding: '2px 6px',
  fontFamily: 'monospace',
} as const;

const buttonStyle = {
  minHeight: '28px',
  padding: '2px 8px',
  borderRadius: '4px',
  border: '1px solid #30363d',
  background: '#21262d',
  color: '#e6edf3',
  cursor: 'pointer',
} as const;

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function TrackerDialogFrame({
  title,
  children,
  footer,
  onCancel,
  role = 'dialog',
  testId,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  onCancel: () => void;
  /** 'alertdialog' for blocking prompts (e.g. make-unique); 'dialog' otherwise. */
  role?: 'dialog' | 'alertdialog';
  testId?: string;
}) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  useEffect(() => {
    const previous = document.activeElement;
    triggerRef.current = previous instanceof HTMLElement ? previous : null;

    const inerted: Array<{ el: HTMLElement; wasInert: boolean }> = [];
    for (const child of Array.from(document.body.children)) {
      if (!(child instanceof HTMLElement)) continue;
      if (child.classList.contains('bb-tracker-dialog-backdrop')) continue;
      inerted.push({ el: child, wasInert: child.inert });
      child.inert = true;
    }

    const focusFirst = (): void => {
      const root = dialogRef.current;
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter((el) => !el.hasAttribute('disabled') && el.tabIndex !== -1);
      (focusables[0] ?? root).focus();
    };
    focusFirst();

    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCancelRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const focusables = Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR))
        .filter((el) => !el.hasAttribute('disabled') && el.getClientRects().length > 0);
      if (focusables.length === 0) {
        event.preventDefault();
        root.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !root.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !root.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      for (const { el, wasInert } of inerted) {
        el.inert = wasInert;
      }
      const trigger = triggerRef.current;
      if (trigger && document.contains(trigger)) {
        trigger.focus();
      }
    };
  }, []);

  return createPortal(
    <div
      className="bb-tracker-dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="bb-tracker-dialog"
        role={role}
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        {...(testId ? { 'data-testid': testId } : {})}
      >
        <div className="bb-tracker-dialog__header">
          <div className="bb-tracker-dialog__title">{title}</div>
          <button type="button" className="bb-tracker-dialog__close" aria-label="Close" onClick={onCancel}>×</button>
        </div>
        <div className="bb-tracker-dialog__body">{children}</div>
        {footer ? <div className="bb-tracker-dialog__footer">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

function effectTagLabel(body: string): string {
  const text = body.trim();
  if (!text) return 'New';
  const parsedBody = parseEffectBody(text);
  const item = EFFECT_CATALOG.find((entry) => entry.id === parsedBody.catalogId);
  if (!item) return text;
  const filled = parsedBody.values.map((value) => value.trim()).filter(Boolean);
  return filled.length > 0 ? `${item.label} ${filled.join(',')}` : item.label;
}

function missingRequired(body: string): { label: string; missing: string[] } | null {
  const parsedBody = parseEffectBody(body);
  if (!parsedBody.catalogId) return null;
  const item = EFFECT_CATALOG.find((entry) => entry.id === parsedBody.catalogId);
  if (!item) return null;
  const missing = item.params
    .filter((param, index) => param.required && !(parsedBody.values[index] ?? '').trim())
    .map((param) => param.label);
  if (missing.length === 0) return null;
  return { label: item.label, missing };
}

function joinLabels(labels: string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(', ')}, and ${labels[labels.length - 1]}`;
}

export interface EffectDialogApply {
  effects: string[];
  noteCount: number;
  named?: { name: string; body: string };
}

export function TrackerEffectDialog({
  stepNumber,
  effects,
  namedEffects,
  focusEffect,
  onCancel,
  onApply,
}: {
  stepNumber: number;
  effects: string[];
  namedEffects: Array<{ name: string; body: string }>;
  /** Body of the effect chip that was clicked — opens the dialog on that row. */
  focusEffect?: string;
  onCancel: () => void;
  onApply: (result: EffectDialogApply) => void;
}) {
  const [rows, setRows] = useState<string[]>(effects.length > 0 ? effects : ['']);
  const [active, setActive] = useState(() => {
    const index = focusEffect ? effects.indexOf(focusEffect) : -1;
    return index >= 0 ? index : 0;
  });
  const [noteCount, setNoteCount] = useState(1);
  const [presetName, setPresetName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const safeActive = rows.length === 0 ? 0 : Math.min(active, rows.length - 1);
  const hasBlank = rows.some((row) => row.trim() === '');
  const parsed = parseEffectBody(rows[safeActive] ?? '');
  const entry = EFFECT_CATALOG.find((item) => item.id === parsed.catalogId) ?? null;

  const typeValue = parsed.catalogId ?? (parsed.presetName ? `preset:${parsed.presetName}` : '');

  const values = useMemo(() => {
    if (!entry) return [];
    return entry.params.map((_, index) => parsed.values[index] ?? '');
  }, [entry, parsed.values]);

  const writeValues = (catalogId: string, nextValues: string[]): void => {
    const body = draftEffectBody(catalogId, nextValues);
    if (!body) return;
    setRows((current) => current.map((row, index) => (index === safeActive ? body : row)));
  };

  const addEffect = (): void => {
    const blank = rows.findIndex((row) => row.trim() === '');
    if (blank >= 0) {
      setActive(blank);
      return;
    }
    setRows((current) => [...current, '']);
    setActive(rows.length);
  };

  const removeAt = (index: number): void => {
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
    setActive((current) => {
      if (current > index) return current - 1;
      if (current === index) return Math.max(0, index - 1);
      return current;
    });
  };

  const apply = (): void => {
    for (let index = 0; index < rows.length; index++) {
      const body = rows[index].trim();
      if (!body) continue;
      const missing = missingRequired(body);
      if (missing) {
        setActive(index);
        setError(`${missing.label} needs ${joinLabels(missing.missing)}.`);
        return;
      }
      const parsedBody = parseEffectBody(body);
      if (parsedBody.catalogId && !formatEffectBody(parsedBody.catalogId, parsedBody.values)) {
        setActive(index);
        setError(`${effectTagLabel(body)} needs its required fields.`);
        return;
      }
    }
    const current = rows[safeActive]?.trim() ?? '';
    const name = presetName.trim();
    if (name && !/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
      setError('Name the effect with a letter or underscore first.');
      return;
    }
    if (name && !current) {
      setError('Choose the effect to save before naming it.');
      return;
    }
    const named = name && current ? { name, body: current } : undefined;
    const effectsOut: string[] = [];
    for (let index = 0; index < rows.length; index++) {
      const body = rows[index].trim();
      if (!body) continue;
      effectsOut.push(named && index === safeActive ? name : body);
    }
    setError(null);
    onApply({ effects: effectsOut, noteCount, named });
  };

  return (
    <TrackerDialogFrame
      title={`Effects on step ${stepNumber}`}
      onCancel={onCancel}
      footer={(
        <>
          <button type="button" className="bb-tracker-dialog__btn" onClick={onCancel}>Cancel</button>
          <button type="button" className="bb-tracker-dialog__btn bb-tracker-dialog__btn--primary" onClick={apply}>Apply</button>
        </>
      )}
    >
      <div className="bb-tracker-dialog__tags">
        {rows.map((row, index) => (
          <span
            key={index}
            className={index === safeActive ? 'bb-tracker-dialog__tag bb-tracker-dialog__tag--active' : 'bb-tracker-dialog__tag'}
          >
            <button type="button" className="bb-tracker-dialog__tag-name" onClick={() => setActive(index)}>
              {effectTagLabel(row)}
            </button>
            <button
              type="button"
              className="bb-tracker-dialog__tag-x"
              aria-label={`Remove effect ${index + 1}`}
              onClick={() => removeAt(index)}
            >
              ×
            </button>
          </span>
        ))}
        <button
          type="button"
          className="bb-tracker-dialog__tag-add"
          disabled={hasBlank}
          title={hasBlank ? 'Choose this effect before adding another' : 'Add another effect'}
          onClick={addEffect}
        >
          Add effect
        </button>
      </div>

      {rows.length > 0 && (
        <>
          <label className="bb-tracker-dialog__field bb-tracker-dialog__field--wide">
            <span className="bb-tracker-dialog__field-label">Effect</span>
            <select
              aria-label="Effect type"
              className="bb-tracker-dialog__control"
              value={typeValue}
              onChange={(event) => {
                setError(null);
                const value = event.target.value;
                if (value.startsWith('preset:')) {
                  const name = value.slice('preset:'.length);
                  setRows((current) => current.map((row, index) => (index === safeActive ? name : row)));
                  return;
                }
                const chosen = EFFECT_CATALOG.find((item) => item.id === value);
                if (!chosen) return;
                const blanks = chosen.params.map(() => '');
                const body = draftEffectBody(chosen.id, blanks) ?? '';
                setRows((current) => current.map((row, index) => (index === safeActive ? body : row)));
              }}
            >
              <option value="">Choose an effect</option>
              {EFFECT_CATALOG.map((item) => (
                <option key={item.id} value={item.id}>{item.label}</option>
              ))}
              {namedEffects.map((preset) => (
                <option key={preset.name} value={`preset:${preset.name}`}>
                  {preset.name} ({preset.body})
                </option>
              ))}
            </select>
            {entry?.summary && <span className="bb-tracker-dialog__field-help">{entry.summary}</span>}
          </label>

          {entry && (
            <div className="bb-tracker-dialog__fields">
              {entry.params.map((param, index) => {
                const empty = !(values[index] ?? '').trim();
                const missing = Boolean(error && param.required && empty);
                return (
                  <label
                    key={param.name}
                    className={param.options ? 'bb-tracker-dialog__field bb-tracker-dialog__field--wide' : 'bb-tracker-dialog__field'}
                  >
                    <span className="bb-tracker-dialog__field-label">
                      {param.label}
                      {param.required ? <span className="bb-tracker-dialog__req">Required</span> : null}
                    </span>
                    {param.options ? (
                      <select
                        aria-label={param.label}
                        className={missing ? 'bb-tracker-dialog__control bb-tracker-dialog__control--missing' : 'bb-tracker-dialog__control'}
                        value={values[index] ?? ''}
                        onChange={(event) => {
                          const next = [...values];
                          next[index] = event.target.value;
                          setError(null);
                          writeValues(entry.id, next);
                        }}
                      >
                        <option value="">{param.required ? 'Choose' : 'Default'}</option>
                        {param.options.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        aria-label={param.label}
                        className={missing ? 'bb-tracker-dialog__control bb-tracker-dialog__control--missing' : 'bb-tracker-dialog__control'}
                        value={values[index] ?? ''}
                        onChange={(event) => {
                          const next = [...values];
                          next[index] = event.target.value;
                          setError(null);
                          writeValues(entry.id, next);
                        }}
                      />
                    )}
                    {param.help && <span className="bb-tracker-dialog__field-help">{param.help}</span>}
                  </label>
                );
              })}
            </div>
          )}
        </>
      )}

      <div className="bb-tracker-dialog__fields">
        <label className="bb-tracker-dialog__field">
          <span className="bb-tracker-dialog__field-label">Apply to</span>
          <input
            aria-label="Effect note count"
            className="bb-tracker-dialog__control bb-tracker-dialog__control--short"
            type="number"
            min={1}
            value={noteCount}
            onChange={(event) => setNoteCount(Math.max(1, Number(event.target.value) || 1))}
          />
          <span className="bb-tracker-dialog__field-help">How many notes get these effects, counting this one. 1 is this note only. It does not change how long the effect lasts.</span>
        </label>
        <label className="bb-tracker-dialog__field">
          <span className="bb-tracker-dialog__field-label">Save as</span>
          <input
            aria-label="Named effect"
            className="bb-tracker-dialog__control"
            value={presetName}
            onChange={(event) => setPresetName(event.target.value)}
          />
          <span className="bb-tracker-dialog__field-help">Optional. Writes an effect line and uses that name on the note.</span>
        </label>
      </div>
      {error && <div className="bb-tracker-dialog__error">{error}</div>}
    </TrackerDialogFrame>
  );
}

export function TrackerInstrumentDialog({
  stepNumber,
  instruments,
  initial,
  onCancel,
  onApply,
}: {
  stepNumber: number;
  instruments: string[];
  initial: { name: string; notes: number | null } | null;
  onCancel: () => void;
  onApply: (value: { name: string; notes: number | null } | null) => void;
}) {
  const [name, setName] = useState(initial?.name ?? instruments[0] ?? '');
  const [span, setSpan] = useState(initial?.notes != null);
  const [notes, setNotes] = useState(initial?.notes ?? 1);

  return (
    <TrackerDialogFrame
      title={`Instrument on step ${stepNumber}`}
      onCancel={onCancel}
      footer={(
        <>
          <button type="button" className="bb-tracker-dialog__btn bb-tracker-dialog__footer-gap" onClick={() => onApply(null)}>
            Clear override
          </button>
          <button type="button" className="bb-tracker-dialog__btn" onClick={onCancel}>Cancel</button>
          <button
            type="button"
            className="bb-tracker-dialog__btn bb-tracker-dialog__btn--primary"
            onClick={() => onApply({ name, notes: span ? notes : null })}
          >
            Apply
          </button>
        </>
      )}
    >
      <div className="bb-tracker-dialog__heading">Instrument</div>
      <label className="bb-tracker-dialog__row">
        <span className="bb-tracker-dialog__label">Instrument</span>
        <select
          aria-label="Override instrument"
          className="bb-tracker-dialog__control"
          value={name}
          onChange={(event) => setName(event.target.value)}
        >
          {instruments.length === 0 ? <option value="">No instruments</option> : null}
          {instruments.map((inst) => (
            <option key={inst} value={inst}>{inst}</option>
          ))}
        </select>
      </label>
      <div className="bb-tracker-dialog__row">
        <span className="bb-tracker-dialog__label">Next notes</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
          <input
            type="checkbox"
            aria-label="Instrument lasts for several notes"
            checked={span}
            onChange={(event) => setSpan(event.target.checked)}
          />
          <input
            aria-label="Instrument note count"
            className="bb-tracker-dialog__control bb-tracker-dialog__control--short"
            type="number"
            min={1}
            value={notes}
            disabled={!span}
            onChange={(event) => setNotes(Math.max(1, Number(event.target.value) || 1))}
          />
        </span>
      </div>
      <p className="bb-tracker-dialog__hint">Leave this off to keep the instrument from this step on. Turn it on to cover only the next notes.</p>
    </TrackerDialogFrame>
  );
}

const createButtonStyle = {
  ...buttonStyle,
  alignSelf: 'flex-start',
  flex: '0 0 auto',
  width: 'auto',
  height: '22px',
  minHeight: '22px',
  padding: '0 8px',
  fontSize: '12px',
  lineHeight: '20px',
  background: '#238636',
  color: '#fff',
} as const;

export function TrackerNewPatternDialog({
  channels,
  onCancel,
  onCreate,
}: {
  channels: NewPatternChannel[];
  onCancel: () => void;
  /** Returns an error to show in the dialog, or null when the pattern was created. */
  onCreate: (name: string, channelId: number | null, placement?: PatternPlacement) => string | null;
}) {
  const [channelId, setChannelId] = useState<number | null>(channels[0]?.id ?? null);
  const [name, setName] = useState(channels[0]?.suggestedName ?? '');
  const [nameEdited, setNameEdited] = useState(false);
  const [target, setTarget] = useState<'existing' | 'new'>('existing');
  const [section, setSection] = useState<string | null>(null);
  const [sectionName, setSectionName] = useState<string | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const channel = channels.find((item) => item.id === channelId) ?? null;
  const form = channel?.form ?? null;
  const chosenSection = form
    ? (section && form.sections.includes(section) ? section : form.sections[form.sections.length - 1])
    : null;
  const chosenSectionName = sectionName ?? form?.suggestedSectionName ?? '';
  const chosenPosition = form ? Math.min(position ?? form.formSections.length, form.formSections.length) : 0;
  const newSectionAllowed = form?.canCreateSection ?? false;
  const useNewSection = form != null && target === 'new' && newSectionAllowed;

  const chooseChannel = (nextId: number): void => {
    setChannelId(nextId);
    setError(null);
    setSection(null);
    setPosition(null);
    if (!nameEdited) {
      const next = channels.find((item) => item.id === nextId);
      if (next) setName(next.suggestedName);
    }
  };

  const create = (): void => {
    let placement: PatternPlacement | undefined;
    if (form && chosenSection) {
      placement = useNewSection
        ? { kind: 'new-section', sectionName: chosenSectionName, formIndex: chosenPosition }
        : { kind: 'existing-section', section: chosenSection };
    }
    setError(onCreate(name, channelId, placement));
  };

  const radioLabel = { display: 'inline-flex', gap: '6px', alignItems: 'center' } as const;

  return (
    <TrackerDialogFrame title="New pattern" onCancel={onCancel}>
      {channels.length > 0 && (
        <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
          <span>Channel</span>
          <select
            aria-label="Pattern channel"
            value={channelId ?? ''}
            onChange={(event) => chooseChannel(Number(event.target.value))}
            style={fieldStyle}
          >
            {channels.map((channel) => (
              <option key={channel.id} value={channel.id}>{channel.label}</option>
            ))}
          </select>
        </label>
      )}
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
          <span>Name</span>
          <input
            aria-label="New pattern name"
            value={name}
            placeholder="melody_pat"
            onChange={(event) => {
              setNameEdited(true);
              setName(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') create();
            }}
            style={fieldStyle}
          />
        </label>
        <button type="button" style={createButtonStyle} onClick={create}>
          Create
        </button>
      </div>
      {form && (
        <fieldset
          style={{ border: '1px solid #30363d', borderRadius: '4px', padding: '8px 10px', display: 'flex', flexDirection: 'column', gap: '8px' }}
        >
          <legend style={{ padding: '0 4px', color: '#8b949e' }}>
            Channel {channelId} plays the {form.role} role. Where should the pattern go?
          </legend>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={radioLabel}>
              <input
                type="radio"
                aria-label="Add to an existing section"
                checked={!useNewSection}
                onChange={() => setTarget('existing')}
              />
              Add to section
            </label>
            <select
              aria-label="Pattern section"
              value={chosenSection ?? ''}
              disabled={useNewSection}
              onChange={(event) => setSection(event.target.value)}
              style={fieldStyle}
            >
              {form.sections.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            <label style={radioLabel}>
              <input
                type="radio"
                aria-label="Start a new section"
                checked={useNewSection}
                disabled={!newSectionAllowed}
                onChange={() => setTarget('new')}
              />
              New section
            </label>
            <input
              aria-label="New section name"
              value={chosenSectionName}
              disabled={!useNewSection}
              onChange={(event) => setSectionName(event.target.value)}
              style={{ ...fieldStyle, width: '120px' }}
            />
            <select
              aria-label="Section position in form"
              value={chosenPosition}
              disabled={!useNewSection}
              onChange={(event) => setPosition(Number(event.target.value))}
              style={fieldStyle}
            >
              <option value={0}>at the start of {form.formName}</option>
              {form.formSections.map((item, i) => (
                <option key={`${item}-${i}`} value={i + 1}>
                  {i + 1 === form.formSections.length ? `at the end, after ${item}` : `after ${item}`}
                </option>
              ))}
            </select>
          </div>
          <div style={{ color: '#8b949e', fontSize: '12px', lineHeight: 1.4 }}>
            {useNewSection
              ? `The new section repeats ${form.otherRoles.map((item) => `${item.role}: ${item.pattern}`).join(', ')}.`
              : `Only the ${form.role} line changes. The other roles in that section stay as they are, so this channel runs a different length there.`}
            {!newSectionAllowed && form.newSectionBlockedReason ? ` ${form.newSectionBlockedReason}` : ''}
          </div>
        </fieldset>
      )}
      {error && (
        <div role="alert" style={{ color: '#ffd7d5', background: '#3d1418', border: '1px solid #f85149', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}>
          {error}
        </div>
      )}
    </TrackerDialogFrame>
  );
}
