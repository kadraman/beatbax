import { useEffect, useMemo, useState, type ReactNode } from 'react';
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

function DialogFrame({
  title,
  children,
  onCancel,
}: {
  title: string;
  children: ReactNode;
  onCancel: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onCancel();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel]);

  return createPortal(
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9200,
        background: 'rgba(0, 0, 0, 0.55)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          width: 'min(560px, 92vw)',
          maxHeight: 'min(640px, 86vh)',
          overflow: 'auto',
          padding: '16px',
          background: '#161b22',
          border: '1px solid #30363d',
          borderRadius: '8px',
          boxShadow: '0 16px 48px rgba(0,0,0,0.55)',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          color: '#e6edf3',
          fontSize: '13px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
          <strong>{title}</strong>
          <button type="button" onClick={onCancel} style={buttonStyle}>Cancel</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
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
  onCancel,
  onApply,
}: {
  stepNumber: number;
  effects: string[];
  namedEffects: Array<{ name: string; body: string }>;
  onCancel: () => void;
  onApply: (result: EffectDialogApply) => void;
}) {
  const [rows, setRows] = useState<string[]>(effects.length > 0 ? effects : ['']);
  const [active, setActive] = useState(0);
  const [noteCount, setNoteCount] = useState(1);
  const [presetName, setPresetName] = useState('');
  const [error, setError] = useState<string | null>(null);

  const parsed = parseEffectBody(rows[active] ?? '');
  const entry = EFFECT_CATALOG.find((item) => item.id === parsed.catalogId) ?? null;

  const typeValue = parsed.catalogId ?? (parsed.presetName ? `preset:${parsed.presetName}` : '');

  const values = useMemo(() => {
    if (!entry) return [];
    return entry.params.map((_, index) => parsed.values[index] ?? '');
  }, [entry, parsed.values]);

  const writeValues = (catalogId: string, nextValues: string[]): void => {
    const body = draftEffectBody(catalogId, nextValues);
    if (!body) return;
    setRows((current) => current.map((row, index) => (index === active ? body : row)));
  };

  return (
    <DialogFrame title={`Effects on step ${stepNumber}`} onCancel={onCancel}>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {rows.map((row, index) => (
          <button
            key={index}
            type="button"
            onClick={() => setActive(index)}
            style={{ ...buttonStyle, background: index === active ? '#1f6feb' : '#21262d' }}
          >
            {row || 'New effect'}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setRows((current) => [...current, '']);
            setActive(rows.length);
          }}
          style={buttonStyle}
        >
          Add effect
        </button>
        {rows.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setRows((current) => current.filter((_, index) => index !== active));
              setActive(0);
            }}
            style={buttonStyle}
          >
            Remove
          </button>
        )}
      </div>

      <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
        <span>Effect</span>
        <select
          aria-label="Effect type"
          value={typeValue}
          onChange={(event) => {
            const value = event.target.value;
            if (value.startsWith('preset:')) {
              const name = value.slice('preset:'.length);
              setRows((current) => current.map((row, index) => (index === active ? name : row)));
              return;
            }
            const chosen = EFFECT_CATALOG.find((item) => item.id === value);
            if (!chosen) return;
            const blanks = chosen.params.map(() => '');
            const body = draftEffectBody(chosen.id, blanks) ?? '';
            setRows((current) => current.map((row, index) => (index === active ? body : row)));
          }}
          style={fieldStyle}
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
      </label>

      {entry && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {entry.params.map((param, index) => (
            <label key={param.name} style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
              <span>{param.label}</span>
              {param.options ? (
                <select
                  aria-label={param.label}
                  value={values[index] ?? ''}
                  onChange={(event) => {
                    const next = [...values];
                    next[index] = event.target.value;
                    writeValues(entry.id, next);
                  }}
                  style={fieldStyle}
                >
                  <option value="">{param.required ? 'Choose' : 'Default'}</option>
                  {param.options.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              ) : (
                <input
                  aria-label={param.label}
                  value={values[index] ?? ''}
                  placeholder={param.placeholder}
                  onChange={(event) => {
                    const next = [...values];
                    next[index] = event.target.value;
                    writeValues(entry.id, next);
                  }}
                  style={{ ...fieldStyle, width: '90px' }}
                />
              )}
            </label>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <label style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
          <span>Notes</span>
          <input
            aria-label="Effect note count"
            type="number"
            min={1}
            value={noteCount}
            onChange={(event) => setNoteCount(Math.max(1, Number(event.target.value) || 1))}
            style={{ ...fieldStyle, width: '56px' }}
          />
        </label>
        <label style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
          <span>Save as</span>
          <input
            aria-label="Named effect"
            value={presetName}
            placeholder="wobble"
            onChange={(event) => setPresetName(event.target.value)}
            style={{ ...fieldStyle, width: '100px' }}
          />
        </label>
        <button
          type="button"
          style={{ ...buttonStyle, background: '#238636', color: '#fff' }}
          onClick={() => {
            const bodies = rows.map((row) => row.trim()).filter(Boolean);
            for (const body of bodies) {
              const parsedBody = parseEffectBody(body);
              if (parsedBody.catalogId && !formatEffectBody(parsedBody.catalogId, parsedBody.values)) {
                setError('Fill the required parameters before applying.');
                return;
              }
            }
            const current = rows[active]?.trim() ?? '';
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
            const effectsOut = named
              ? bodies.map((body, index) => (index === active ? name : body))
              : bodies;
            setError(null);
            onApply({ effects: effectsOut, noteCount, named });
          }}
        >
          Apply
        </button>
      </div>
      {error && <div style={{ color: '#f85149' }}>{error}</div>}
    </DialogFrame>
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
    <DialogFrame title={`Instrument on step ${stepNumber}`} onCancel={onCancel}>
      <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
        <span>Instrument</span>
        <select aria-label="Override instrument" value={name} onChange={(event) => setName(event.target.value)} style={fieldStyle}>
          {instruments.length === 0 ? <option value="">No instruments</option> : null}
          {instruments.map((inst) => (
            <option key={inst} value={inst}>{inst}</option>
          ))}
        </select>
      </label>
      <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
        <input
          type="checkbox"
          aria-label="Instrument lasts for several notes"
          checked={span}
          onChange={(event) => setSpan(event.target.checked)}
        />
        Next
        <input
          aria-label="Instrument note count"
          type="number"
          min={1}
          value={notes}
          disabled={!span}
          onChange={(event) => setNotes(Math.max(1, Number(event.target.value) || 1))}
          style={{ ...fieldStyle, width: '56px' }}
        />
        notes
      </label>
      <div style={{ display: 'flex', gap: '6px' }}>
        <button
          type="button"
          style={{ ...buttonStyle, background: '#238636', color: '#fff' }}
          onClick={() => onApply({ name, notes: span ? notes : null })}
        >
          Apply
        </button>
        <button type="button" style={buttonStyle} onClick={() => onApply(null)}>
          Clear override
        </button>
      </div>
    </DialogFrame>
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
    <DialogFrame title="New pattern" onCancel={onCancel}>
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
    </DialogFrame>
  );
}
