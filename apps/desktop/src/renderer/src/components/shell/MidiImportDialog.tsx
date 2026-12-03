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

const SOURCES: Record<MidiFieldSource, string> = {
  user: 'set in this dialog', config: 'from config', remembered: 'last used', default: 'default',
};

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

  const { config, configError } = useMemo((): { config?: MidiImportConfig; configError?: string } => {
    if (!selectedConfig) return {};
    try {
      // Preserve a BOM, as Node's UTF-8 read does in the CLI.
      const json = new TextDecoder('utf-8', { ignoreBOM: true }).decode(selectedConfig.data);
      return { config: parseImportConfig(JSON.parse(json)) };
    } catch (error) {
      return { configError: `Failed to parse config: ${messageOf(error)}` };
    }
  }, [selectedConfig]);
  const fields = useMemo(() => resolveMidiDialogFields({ userSet, config, remembered }), [userSet, config, remembered]);
  const sectionBarsValid = sectionBarsInput === undefined
    || (sectionBarsInput !== '' && Number.isInteger(Number(sectionBarsInput)) && Number(sectionBarsInput) >= 0);

  function edit<K extends keyof MidiDialogValues>(key: K, value: MidiDialogValues[K] | undefined) {
    setUserSet((previous) => ({ ...previous, [key]: value }));
    setError(undefined);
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (operationRef.current || configError || !fields.chip.value || !sectionBarsValid) return;
    operationRef.current = true;
    setError(undefined);
    setBusy('import');
    // Let the disabled form and busy label paint before synchronous conversion.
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

  function inspect() {
    if (tracks) return;
    try {
      setTracks({ report: inspectMidiBytes(midi.data) });
    } catch (error) {
      setTracks({ error: `MIDI inspect failed: ${messageOf(error)}` });
    }
  }

  function field(key: keyof MidiDialogValues, label: string, render: (inputId: string, sourceId: string) => ReactNode) {
    const inputId = `${id}-${key}`;
    const sourceId = `${inputId}-source`;
    return (
      <div className="bb-midi-import__field" data-field={key}>
        <label htmlFor={inputId}>{label}</label>
        {render(inputId, sourceId)}
        <small id={sourceId}>{SOURCES[key === 'sectionBars' && sectionBarsInput !== undefined ? 'user' : fields[key].source]}</small>
      </div>
    );
  }

  function select<K extends 'quantize' | 'grid' | 'arrangement'>(key: K, label: string, choices: readonly MidiDialogValues[K][]) {
    return field(key, label, (inputId, sourceId) => (
      <select id={inputId} aria-describedby={sourceId} value={fields[key].value} onChange={(e) => edit(key, e.target.value as MidiDialogValues[K])}>
        {choices.map((choice) => <option key={choice} value={choice}>{choice}</option>)}
      </select>
    ));
  }

  function checkbox(key: 'strict' | 'annotate', label: string) {
    return field(key, label, (inputId, sourceId) => (
      <input id={inputId} aria-describedby={sourceId} type="checkbox" checked={fields[key].value === true} onChange={(e) => edit(key, e.target.checked)} />
    ));
  }

  return (
    <dialog
      ref={dialogRef}
      className="bb-midi-import"
      aria-labelledby={`${id}-heading`}
      onCancel={(event) => {
        event.preventDefault();
        if (!operationRef.current) onCancel();
      }}
    >
      <form onSubmit={submit} aria-busy={busy !== null}>
        <h2 id={`${id}-heading`}>Import MIDI</h2>
        <p className="bb-midi-import__filename">{midi.name}</p>
        <fieldset disabled={busy !== null}>
          <div className="bb-midi-import__config">
            <div>
              <p>Config: {selectedConfig?.name ?? 'None (automatic mapping)'}</p>
              {selectedConfig && selectedConfig === companionConfig && <small>found next to the MIDI file</small>}
            </div>
            <button type="button" onClick={() => void browse()}>Browse…</button>
            <button type="button" disabled={!selectedConfig} onClick={() => { setSelectedConfig(undefined); setError(undefined); }}>Clear</button>
          </div>
          <div className="bb-midi-import__fields">
            {field('chip', 'Chip', (inputId, sourceId) => (
              <select id={inputId} aria-describedby={sourceId} required value={fields.chip.value ?? ''}
                onChange={(e) => edit('chip', e.target.value as MidiDialogValues['chip'])}>
                <option value="" disabled>Select a chip</option>
                {SUPPORTED_MIDI_IMPORT_CHIPS.map((chip) => <option key={chip} value={chip}>{chipLabel(chip)}</option>)}
              </select>
            ))}
            {select('arrangement', 'Arrangement', ['seqs', 'form', 'beginner'])}
            {select('quantize', 'Quantize mode', ['nearest', 'floor', 'ceil', 'strict'])}
            {select('grid', 'Grid', ['1/4', '1/8', '1/16', '1/32'])}
            {field('sectionBars', 'Section bars', (inputId, sourceId) => (
              <input id={inputId} aria-describedby={sourceId} type="number" min={0} step={1} required
                title="0 = one monolithic section" value={sectionBarsInput ?? fields.sectionBars.value ?? ''}
                onChange={(e) => {
                  setSectionBarsInput(e.target.value);
                  edit('sectionBars', Number.isInteger(e.target.valueAsNumber) && e.target.valueAsNumber >= 0 ? e.target.valueAsNumber : undefined);
                }} />
            ))}
            {field('title', 'Title', (inputId, sourceId) => (
              <input id={inputId} aria-describedby={sourceId} placeholder="From MIDI or filename"
                value={fields.title.value ?? ''} onChange={(e) => edit('title', e.target.value)} />
            ))}
            {checkbox('strict', 'Strict')}
            {checkbox('annotate', 'Annotate')}
          </div>
        </fieldset>
        <details onToggle={(event) => { if (event.currentTarget.open) inspect(); }}>
          <summary>Tracks</summary>
          {tracks && ('report' in tracks ? <TracksReport report={tracks.report} /> : <p role="alert">{tracks.error}</p>)}
        </details>
        {configError && <p className="bb-midi-import__error" role="alert">{configError}</p>}
        {error && <p className="bb-midi-import__error" role="alert">{error}</p>}
        <div className="bb-midi-import__actions">
          <button type="button" disabled={busy !== null} onClick={onCancel}>Cancel</button>
          <button type="submit" className="bb-midi-import__primary" disabled={busy !== null || !fields.chip.value || !!configError || !sectionBarsValid}>
            {busy === 'import' ? 'Importing…' : 'Import'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
