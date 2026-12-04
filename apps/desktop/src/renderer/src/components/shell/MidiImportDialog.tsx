import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { chipRegistry } from '@beatbax/engine/chips';
import {
  SUPPORTED_MIDI_IMPORT_CHIPS, convertMidiToBax, inspectMidiBytes, parseImportConfig, resolveConvertOptions,
  type MidiConvertResult, type MidiImportConfig, type MidiInspectReport,
} from '@beatbax/engine/import';
import {
  buildMidiConvertArgs, resolveMidiDialogFields,
  type MidiDialogEdits, type MidiDialogValues, type MidiFieldSource, type RememberedMidiValues,
} from '@beatbax/app-core/import/midi-import-options';
import type { DesktopFilePayload, DesktopMidiImportPayload } from '../../../../shared/electron-api';
import { stripIpcErrorPrefix } from '../../../../shared/ipc-error';

type WizardStep = 1 | 2 | 3 | 4;

/** Quiet badges — omit engine `default` (spec 114 FR-004). */
const SOURCE_BADGE: Partial<Record<MidiFieldSource, string>> = {
  user: 'you changed this',
  config: 'from config',
  remembered: 'last used',
};

const ARRANGEMENT_CARDS: ReadonlyArray<{
  value: NonNullable<MidiDialogValues['arrangement']>;
  title: string;
  promise: string;
  example: string;
}> = [
  {
    value: 'seqs',
    title: 'Sequences',
    promise: 'Classic BeatBax: seq lists on each channel. Safest default.',
    example: 'channel 1 => inst lead seq s01 s02',
  },
  {
    value: 'form',
    title: 'Sections + form',
    promise: 'Editable song form: section / form main / role. Same patterns, clearer structure.',
    example: 'form main = bars_1_8, bars_9_16',
  },
  {
    value: 'beginner',
    title: 'Beginner Mode',
    promise: 'section … use + one channel auto. Needs a full chip profile; otherwise import fails — use Sections + form.',
    example: 'channel auto form main inst=…|…|…|…',
  },
];

const QUANTIZE_LABELS: Record<MidiDialogValues['quantize'], string> = {
  nearest: 'nearest',
  floor: 'floor',
  ceil: 'ceil',
  strict: 'strict (flag off-grid)',
};

const STEP_LABELS = ['File & chip', 'Song shape', 'Timing', 'Confirm'] as const;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function chipLabel(id: string): string {
  const wizard = chipRegistry.get(id)?.newSongWizard;
  return wizard?.consoleVariants?.find((variant) => variant.chipId === id)?.metadata.chipDisplayName
    ?? wizard?.metadata.chipDisplayName
    ?? id;
}

function TracksReport({ report }: { report: MidiInspectReport }): React.JSX.Element {
  return (
    <div className="bb-midi-import__tracks">
      <p>{report.name || '(untitled)'} — PPQ {report.ppq}, {report.trackCount} track(s), {report.bars} bar(s)</p>
      <p>Time signatures: {report.timeSignatures.map((t) => `${t.numerator}/${t.denominator} @ bar ${t.bar}`).join(', ') || '4/4 (none in file)'}</p>
      <p>Tempos: {report.tempos.map((t) => `${t.bpm} @ bar ${t.bar}`).join(', ') || '120 (none in file)'}</p>
      <p>First tempo: {report.firstBpm} bpm; longest-held tempo: {report.longestBpm} bpm</p>
      {report.tracks.length ? (
        <table>
          <thead><tr>{['Track', 'Ch', 'Program', 'Name', 'Notes', 'Range', 'Bars', `Activity/${report.activityBlockBars} bars`]
            .map((heading) => <th key={heading} scope="col">{heading}</th>)}</tr></thead>
          <tbody>{report.tracks.map((t) => (
            <tr key={t.id}>
              <th scope="row">{t.id}</th><td>{t.channel}</td><td>{t.program} {t.programName}</td>
              <td>{t.name || '–'}</td><td>{t.notes}</td>
              <td>{t.lowPitch === t.highPitch ? t.lowNote : `${t.lowNote}–${t.highNote}`}</td>
              <td>{t.firstBar === t.lastBar ? t.firstBar : `${t.firstBar}–${t.lastBar}`}</td>
              <td>{t.activity.join(' ')}{t.duplicateOf ? ` (duplicate of ${t.duplicateOf})` : ''}</td>
            </tr>
          ))}</tbody>
        </table>
      ) : <p>No tracks with notes.</p>}
    </div>
  );
}

interface MidiImportDialogProps {
  payload: DesktopMidiImportPayload;
  remembered: RememberedMidiValues;
  chooseConfig: () => Promise<DesktopFilePayload | null>;
  onCancel: () => void;
  onImport: (result: MidiConvertResult, userSet: MidiDialogEdits) => void;
}

export function MidiImportDialog({ payload, remembered, chooseConfig, onCancel, onImport }: MidiImportDialogProps): React.JSX.Element {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const operationRef = useRef(false);
  const { midi, companionConfig } = payload;
  const [step, setStep] = useState<WizardStep>(1);
  const stepRef = useRef<WizardStep>(1);
  const [selectedConfig, setSelectedConfig] = useState<DesktopFilePayload | undefined>(companionConfig);
  const [userSet, setUserSet] = useState<MidiDialogEdits>({});
  const [sectionBarsInput, setSectionBarsInput] = useState<string>();
  const [busy, setBusy] = useState<'browse' | 'import' | null>(null);
  const [error, setError] = useState<string>();
  const [tracks, setTracks] = useState<{ report: MidiInspectReport } | { error: string }>();

  useEffect(() => {
    const dialog = dialogRef.current!;
    if (!dialog.open) dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  function goToStep(next: WizardStep) {
    stepRef.current = next;
    setStep(next);
  }

  const { config, configError } = useMemo((): { config?: MidiImportConfig; configError?: string } => {
    if (!selectedConfig) return {};
    try {
      const json = new TextDecoder('utf-8', { ignoreBOM: true }).decode(selectedConfig.data);
      return { config: parseImportConfig(JSON.parse(json)) };
    } catch (error) {
      return { configError: `Failed to parse config: ${messageOf(error)}` };
    }
  }, [selectedConfig]);
  const fields = useMemo(() => resolveMidiDialogFields({ userSet, config, remembered }), [userSet, config, remembered]);
  const sectionBarsValid = sectionBarsInput === undefined
    || (sectionBarsInput !== '' && Number.isInteger(Number(sectionBarsInput)) && Number(sectionBarsInput) >= 0);
  const canClose = busy === null;
  const chipReady = !!fields.chip.value;
  const canImport = busy === null && chipReady && !configError && sectionBarsValid;
  const arrangement = fields.arrangement.value ?? 'seqs';

  function edit<K extends keyof MidiDialogValues>(key: K, value: MidiDialogValues[K] | undefined) {
    setUserSet((previous) => ({ ...previous, [key]: value }));
    setError(undefined);
  }

  function requestClose() {
    if (canClose) onCancel();
  }

  function goNext() {
    if (configError) return;
    if (step === 1) {
      if (!chipReady) return;
      goToStep(2);
      return;
    }
    if (step === 2) {
      if (!sectionBarsValid) return;
      goToStep(3);
      return;
    }
    if (step === 3) goToStep(4);
  }

  function goBack() {
    if (step === 2) goToStep(1);
    else if (step === 3) goToStep(2);
    else if (step === 4) goToStep(3);
  }

  async function browse() {
    if (operationRef.current) return;
    operationRef.current = true;
    setBusy('browse');
    setError(undefined);
    try {
      const file = await chooseConfig();
      if (file) setSelectedConfig(file);
    } catch (error) {
      setError(stripIpcErrorPrefix(messageOf(error)));
    } finally {
      operationRef.current = false;
      setBusy(null);
    }
  }

  /** Never use type=submit for Import — swapping Next→submit under the same click imports early. */
  async function runImport() {
    if (stepRef.current !== 4 || operationRef.current || !canImport) return;
    operationRef.current = true;
    setError(undefined);
    setBusy('import');
    await new Promise<void>((ready) => requestAnimationFrame(() => requestAnimationFrame(() => ready())));
    let result: MidiConvertResult;
    try {
      const options = resolveConvertOptions(buildMidiConvertArgs(fields, config));
      result = convertMidiToBax(midi.data, options, midi.name);
    } catch (error) {
      setError(`MIDI conversion failed: ${messageOf(error)}`);
      return;
    } finally {
      operationRef.current = false;
      setBusy(null);
    }
    onImport(result, userSet);
  }

  function onFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // Enter in a field must not import until Confirm.
    if (stepRef.current === 4) void runImport();
  }

  function inspect() {
    if (tracks) return;
    try {
      setTracks({ report: inspectMidiBytes(midi.data) });
    } catch (error) {
      setTracks({ error: `MIDI inspect failed: ${messageOf(error)}` });
    }
  }

  function fieldSource(key: keyof MidiDialogValues): MidiFieldSource {
    return key === 'sectionBars' && sectionBarsInput !== undefined ? 'user' : fields[key].source;
  }

  function sourceBadge(key: keyof MidiDialogValues, sourceId: string) {
    const label = SOURCE_BADGE[fieldSource(key)];
    if (!label) return null;
    return <span id={sourceId} className="bb-midi-import__field-source">{label}</span>;
  }

  function field(
    key: keyof MidiDialogValues,
    label: string,
    render: (inputId: string, describedBy: string | undefined) => ReactNode,
    options?: { help?: string; wide?: boolean },
  ) {
    const inputId = `${id}-${key}`;
    const sourceId = `${inputId}-source`;
    const helpId = options?.help ? `${inputId}-help` : undefined;
    const badge = sourceBadge(key, sourceId);
    const describedBy = [badge ? sourceId : null, helpId].filter(Boolean).join(' ') || undefined;
    return (
      <div
        className={options?.wide ? 'bb-midi-import__field bb-midi-import__field--wide' : 'bb-midi-import__field'}
        data-field={key}
      >
        <label className="bb-midi-import__field-label" htmlFor={inputId}>{label}</label>
        {render(inputId, describedBy)}
        {options?.help ? <span id={helpId} className="bb-midi-import__field-help">{options.help}</span> : null}
        {badge}
      </div>
    );
  }

  function select<K extends 'quantize' | 'grid'>(
    key: K,
    label: string,
    choices: readonly MidiDialogValues[K][],
    optionLabel: (choice: MidiDialogValues[K]) => string,
    help?: string,
  ) {
    return field(key, label, (inputId, describedBy) => (
      <select
        id={inputId}
        className="bb-midi-import__control"
        aria-describedby={describedBy}
        value={fields[key].value}
        onChange={(e) => edit(key, e.target.value as MidiDialogValues[K])}
      >
        {choices.map((choice) => (
          <option key={choice} value={choice}>{optionLabel(choice)}</option>
        ))}
      </select>
    ), { help });
  }

  function checkbox(key: 'strict' | 'annotate', label: string, help: string) {
    const inputId = `${id}-${key}`;
    const sourceId = `${inputId}-source`;
    const helpId = `${inputId}-help`;
    const badge = sourceBadge(key, sourceId);
    return (
      <div className="bb-midi-import__field" data-field={key}>
        <label className="bb-midi-import__check" htmlFor={inputId}>
          <input
            id={inputId}
            aria-describedby={[helpId, badge ? sourceId : null].filter(Boolean).join(' ') || undefined}
            type="checkbox"
            checked={fields[key].value === true}
            onChange={(e) => edit(key, e.target.checked)}
          />
          <span className="bb-midi-import__field-label">{label}</span>
        </label>
        <span id={helpId} className="bb-midi-import__field-help">{help}</span>
        {badge}
      </div>
    );
  }

  const configBanner = (
    <div className="bb-midi-import__banner" data-field="config">
      <div className="bb-midi-import__banner-text">
        <p className="bb-midi-import__config-path">
          Config: {selectedConfig?.name ?? 'None (automatic mapping)'}
        </p>
        {selectedConfig && selectedConfig === companionConfig ? (
          <span className="bb-midi-import__field-help">found next to the MIDI file</span>
        ) : (
          <span className="bb-midi-import__field-help">
            {selectedConfig ? 'Selected JSON mapping for this import.' : 'Tracks map automatically unless you browse to a config.'}
          </span>
        )}
      </div>
      <div className="bb-midi-import__config-actions">
        <button type="button" className="bb-midi-import__btn" disabled={busy !== null} onClick={() => void browse()}>
          Browse…
        </button>
        <button
          type="button"
          className="bb-midi-import__btn"
          disabled={!selectedConfig || busy !== null}
          onClick={() => { setSelectedConfig(undefined); setError(undefined); }}
        >
          Clear
        </button>
      </div>
    </div>
  );

  return (
    <dialog
      ref={dialogRef}
      className="bb-midi-import"
      aria-labelledby={`${id}-heading`}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <form className="bb-midi-import__form" onSubmit={onFormSubmit} aria-busy={busy !== null}>
        <header className="bb-midi-import__header">
          <div className="bb-midi-import__header-text">
            <h2 id={`${id}-heading`} className="bb-midi-import__title">Import MIDI</h2>
            <p className="bb-midi-import__filename" title={midi.name}>{midi.name}</p>
          </div>
          <button
            type="button"
            className="bb-midi-import__close"
            aria-label="Close"
            disabled={!canClose}
            onClick={requestClose}
          >
            ×
          </button>
        </header>

        <nav className="bb-midi-import__steps" aria-label="Import steps">
          {STEP_LABELS.map((label, index) => {
            const n = (index + 1) as WizardStep;
            const state = n === step ? 'current' : n < step ? 'done' : 'todo';
            return (
              <div key={label} className={`bb-midi-import__step bb-midi-import__step--${state}`} aria-current={n === step ? 'step' : undefined}>
                <span className="bb-midi-import__step-num">{n}</span>
                <span className="bb-midi-import__step-label">{label}</span>
              </div>
            );
          })}
        </nav>

        <div className="bb-midi-import__body">
          <fieldset className="bb-midi-import__fieldset" disabled={busy !== null}>
            {step === 1 ? (
              <>
                {configBanner}
                {field('chip', 'Chip', (inputId, describedBy) => (
                  <select
                    id={inputId}
                    className="bb-midi-import__control"
                    aria-describedby={describedBy}
                    required
                    value={fields.chip.value ?? ''}
                    onChange={(e) => edit('chip', e.target.value as MidiDialogValues['chip'])}
                  >
                    <option value="" disabled>Select a chip</option>
                    {SUPPORTED_MIDI_IMPORT_CHIPS.map((chip) => (
                      <option key={chip} value={chip}>{chipLabel(chip)}</option>
                    ))}
                  </select>
                ), { help: 'Required. Target chip for packing and instruments.', wide: true })}
                <details
                  className="bb-midi-import__tracks-details"
                  onToggle={(event) => { if (event.currentTarget.open) inspect(); }}
                >
                  <summary>Tracks</summary>
                  {tracks && ('report' in tracks
                    ? <TracksReport report={tracks.report} />
                    : <p className="bb-midi-import__error" role="alert">{tracks.error}</p>)}
                </details>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <div className="bb-midi-import__field bb-midi-import__field--wide" data-field="arrangement">
                  <span className="bb-midi-import__field-label" id={`${id}-arrangement-label`}>Arrangement</span>
                  <p className="bb-midi-import__field-help">
                    Same patterns and bar slices — only the written `.bax` syntax changes.
                  </p>
                  <div
                    className="bb-midi-import__cards"
                    role="radiogroup"
                    aria-labelledby={`${id}-arrangement-label`}
                  >
                    {ARRANGEMENT_CARDS.map((card) => {
                      const inputId = `${id}-arrangement-${card.value}`;
                      const selected = arrangement === card.value;
                      return (
                        <label
                          key={card.value}
                          className={`bb-midi-import__card${selected ? ' bb-midi-import__card--selected' : ''}`}
                          htmlFor={inputId}
                        >
                          <input
                            id={inputId}
                            type="radio"
                            name={`${id}-arrangement`}
                            value={card.value}
                            checked={selected}
                            onChange={() => edit('arrangement', card.value)}
                          />
                          <span className="bb-midi-import__card-title">{card.title}</span>
                          <span className="bb-midi-import__card-promise">{card.promise}</span>
                          <code className="bb-midi-import__card-example">{card.example}</code>
                        </label>
                      );
                    })}
                  </div>
                  {sourceBadge('arrangement', `${id}-arrangement-source`)}
                </div>
                <div className="bb-midi-import__fields">
                  {field('sectionBars', 'Section bars', (inputId, describedBy) => (
                    <input
                      id={inputId}
                      className="bb-midi-import__control"
                      aria-describedby={describedBy}
                      type="number"
                      min={0}
                      step={1}
                      required
                      title="0 = one monolithic section"
                      value={sectionBarsInput ?? fields.sectionBars.value ?? ''}
                      onChange={(e) => {
                        setSectionBarsInput(e.target.value);
                        edit(
                          'sectionBars',
                          Number.isInteger(e.target.valueAsNumber) && e.target.valueAsNumber >= 0
                            ? e.target.valueAsNumber
                            : undefined,
                        );
                      }}
                    />
                  ), { help: 'Bars per section (0 = one section for the whole song).' })}
                  {field('title', 'Title', (inputId, describedBy) => (
                    <input
                      id={inputId}
                      className="bb-midi-import__control"
                      aria-describedby={describedBy}
                      placeholder="From MIDI or filename"
                      value={fields.title.value ?? ''}
                      onChange={(e) => edit('title', e.target.value)}
                    />
                  ))}
                </div>
              </>
            ) : null}

            {step === 3 ? (
              <div className="bb-midi-import__fields">
                {select(
                  'quantize',
                  'Quantize mode',
                  ['nearest', 'floor', 'ceil', 'strict'],
                  (choice) => QUANTIZE_LABELS[choice],
                  'How note starts snap to the grid. “strict” records off-grid notes as errors; it does not abort by itself.',
                )}
                {select('grid', 'Grid', ['1/4', '1/8', '1/16', '1/32'], (choice) => choice)}
                {checkbox(
                  'strict',
                  'Fail on errors',
                  'Abort import when conversion reports errors (including off-grid notes if Quantize mode is strict).',
                )}
                {checkbox(
                  'annotate',
                  'Add arrangement notes',
                  'Prepend a comment block listing mappings kept/dropped. Does not change playback.',
                )}
              </div>
            ) : null}

            {step === 4 ? (
              <div className="bb-midi-import__review" data-field="review">
                <p className="bb-midi-import__field-help">
                  Review your choices, then confirm to convert into an unsaved song.
                </p>
                <dl className="bb-midi-import__review-list">
                  <div><dt>MIDI</dt><dd>{midi.name}</dd></div>
                  <div><dt>Config</dt><dd>{selectedConfig?.name ?? 'None (automatic mapping)'}</dd></div>
                  <div><dt>Chip</dt><dd>{chipLabel(fields.chip.value ?? '')}</dd></div>
                  <div>
                    <dt>Arrangement</dt>
                    <dd>{ARRANGEMENT_CARDS.find((c) => c.value === arrangement)?.title ?? arrangement}</dd>
                  </div>
                  <div><dt>Section bars</dt><dd>{fields.sectionBars.value ?? '—'}</dd></div>
                  <div><dt>Title</dt><dd>{fields.title.value?.trim() ? fields.title.value : '(from MIDI / filename)'}</dd></div>
                  <div><dt>Quantize</dt><dd>{QUANTIZE_LABELS[fields.quantize.value ?? 'nearest']}</dd></div>
                  <div><dt>Grid</dt><dd>{fields.grid.value ?? '—'}</dd></div>
                  <div><dt>Fail on errors</dt><dd>{fields.strict.value ? 'Yes' : 'No'}</dd></div>
                  <div><dt>Arrangement notes</dt><dd>{fields.annotate.value ? 'Yes' : 'No'}</dd></div>
                </dl>
              </div>
            ) : null}
          </fieldset>

          {configError && <p className="bb-midi-import__error" role="alert">{configError}</p>}
          {error && <p className="bb-midi-import__error" role="alert">{error}</p>}
          {step === 1 && !chipReady ? (
            <p className="bb-midi-import__field-help">Select a chip to continue.</p>
          ) : null}
        </div>

        <footer className="bb-midi-import__footer">
          <button type="button" className="bb-midi-import__btn" disabled={!canClose} onClick={requestClose}>
            Cancel
          </button>
          <span className="bb-midi-import__footer-gap" />
          {step > 1 ? (
            <button type="button" className="bb-midi-import__btn" disabled={busy !== null} onClick={goBack}>
              Back
            </button>
          ) : null}
          {step < 4 ? (
            <button
              type="button"
              className="bb-midi-import__btn bb-midi-import__btn--primary"
              disabled={
                busy !== null
                || !!configError
                || (step === 1 && !chipReady)
                || (step === 2 && !sectionBarsValid)
              }
              onClick={goNext}
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              className="bb-midi-import__btn bb-midi-import__btn--primary"
              disabled={!canImport}
              onClick={() => void runImport()}
            >
              {busy === 'import' ? 'Importing…' : 'Confirm import'}
            </button>
          )}
        </footer>
      </form>
    </dialog>
  );
}
