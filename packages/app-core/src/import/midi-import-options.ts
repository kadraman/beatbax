import { defaultConvertOptions, SUPPORTED_MIDI_IMPORT_CHIPS, type MidiImportConfig, type resolveConvertOptions } from '@beatbax/engine/import';

type MidiDefaults = ReturnType<typeof defaultConvertOptions>;

export interface MidiDialogValues {
  chip: MidiDefaults['chip'];
  quantize: MidiDefaults['quantize']['mode'];
  grid: MidiDefaults['quantize']['grid'];
  sectionBars: number;
  arrangement: MidiDefaults['arrangement'];
  title: string;
  strict: boolean;
  annotate: boolean;
}

export type MidiDialogEdits = Partial<MidiDialogValues>;
export type RememberedMidiValues = Omit<MidiDialogEdits, 'title'>;
export type MidiFieldSource = 'user' | 'config' | 'remembered' | 'default';
type MidiDialogField<T> = { value: T | undefined; source: MidiFieldSource };
type MidiDialogFields = { [K in keyof MidiDialogValues]: MidiDialogField<MidiDialogValues[K]> };

export { companionConfigName, midiImportBasename } from './midi-import-filenames.js';

export function resolveMidiDialogFields({
  userSet,
  remembered,
  config,
}: {
  userSet: MidiDialogEdits;
  remembered: RememberedMidiValues;
  config?: MidiImportConfig | null;
}): MidiDialogFields {
  function field<K extends keyof MidiDialogValues>(
    key: K,
    configValue?: MidiDialogValues[K],
    rememberedValue?: MidiDialogValues[K],
    defaultValue?: MidiDialogValues[K],
  ): MidiDialogField<MidiDialogValues[K]> {
    const user = userSet[key];
    if (user !== undefined) return { value: user, source: 'user' };
    if (configValue !== undefined) return { value: configValue, source: 'config' };
    if (rememberedValue !== undefined) return { value: rememberedValue, source: 'remembered' };
    return { value: defaultValue, source: 'default' };
  }

  const chip = field('chip', config?.chip, remembered.chip);
  // Engine defaults can be displayed before chip selection, without selecting a chip.
  const defaults = defaultConvertOptions(chip.value ?? SUPPORTED_MIDI_IMPORT_CHIPS[0]!);
  return {
    chip,
    quantize: field('quantize', config?.quantize?.mode, remembered.quantize, defaults.quantize.mode),
    grid: field('grid', config?.quantize?.grid, remembered.grid, defaults.quantize.grid),
    sectionBars: field('sectionBars', config?.sectionBars, remembered.sectionBars, defaults.sectionBars),
    arrangement: field('arrangement', config?.arrangement, remembered.arrangement, defaults.arrangement),
    title: field('title', config?.title),
    strict: field('strict', undefined, remembered.strict, defaults.strict),
    annotate: field('annotate', config?.annotate, remembered.annotate, defaults.annotate),
  };
}

export function buildMidiConvertArgs(
  fields: MidiDialogFields,
  config?: MidiImportConfig | null,
): Parameters<typeof resolveConvertOptions>[0] {
  const args: Parameters<typeof resolveConvertOptions>[0] = config === undefined ? {} : { config };
  function add<K extends keyof MidiDialogValues>(key: K) {
    const { value, source } = fields[key];
    if (source === 'user' || source === 'remembered') args[key] = value;
  }
  for (const key of Object.keys(fields) as (keyof MidiDialogValues)[]) add(key);
  return args;
}

export function nextRememberedValues(remembered: RememberedMidiValues, userSet: MidiDialogEdits): RememberedMidiValues {
  const { title: _title, ...choices } = userSet;
  return { ...remembered, ...choices };
}
