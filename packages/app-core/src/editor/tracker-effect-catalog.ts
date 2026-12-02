/**
 * Built-in note-effect forms from spec 033. The tracker dialog edits these
 * bodies; it does not add effect syntax.
 */

export interface EffectParamField {
  name: string;
  label: string;
  required?: boolean;
  options?: readonly string[];
  placeholder?: string;
  /** One line shown under the field. Examples are not filled in. */
  help?: string;
}

export interface EffectCatalogEntry {
  id: string;
  label: string;
  /** One line shown under the effect menu. */
  summary?: string;
  /** `colon` → `id:a,b`. `assign` → `pan=-1`. `gb-pan` → `gb:pan:L`. */
  syntax: 'colon' | 'assign' | 'gb-pan';
  params: readonly EffectParamField[];
}

export const EFFECT_CATALOG: readonly EffectCatalogEntry[] = [
  {
    id: 'vib',
    label: 'Vibrato',
    summary: 'Pitch wobbles around the note.',
    syntax: 'colon',
    params: [
      { name: 'depth', label: 'Depth', required: true, help: 'Required. How wide the wobble is, about 0–15. Try 4.' },
      { name: 'rate', label: 'Rate', required: true, help: 'Required. How fast it wobbles. Try 6.' },
      { name: 'waveform', label: 'Waveform', options: ['triangle', 'sine', 'saw', 'sawup', 'sawdown', 'square'], help: 'Optional. Shape of the wobble. Blank uses the default.' },
      { name: 'durationRows', label: 'Rows', help: 'Optional. Pattern rows it lasts. Blank uses the whole note.' },
      { name: 'delayRows', label: 'Delay rows', help: 'Optional. Pattern rows to wait before it starts.' },
    ],
  },
  {
    id: 'port',
    label: 'Portamento',
    summary: 'Slides this note toward another pitch.',
    syntax: 'colon',
    params: [
      { name: 'target', label: 'Target', required: true, help: 'Required. A note such as G4, or semitones such as +12.' },
      { name: 'speed', label: 'Speed', help: 'Optional. 0–255. Higher slides faster.' },
    ],
  },
  {
    id: 'arp',
    label: 'Arpeggio',
    summary: 'Cycles this note with the semitone offsets.',
    syntax: 'colon',
    params: [
      { name: 'offsets', label: 'Semitone offsets', required: true, help: 'Required. Semitones above the note, such as 4,7.' },
    ],
  },
  {
    id: 'volSlide',
    label: 'Volume slide',
    summary: 'Raises or lowers the volume across the note.',
    syntax: 'colon',
    params: [
      { name: 'delta', label: 'Delta', required: true, help: 'Required. Positive fades in, negative fades out. Try +3.' },
      { name: 'steps', label: 'Steps', help: 'Optional. Number of steps. Blank is one smooth slide.' },
    ],
  },
  {
    id: 'trem',
    label: 'Tremolo',
    summary: 'Volume pulses around the note.',
    syntax: 'colon',
    params: [
      { name: 'depth', label: 'Depth', required: true, help: 'Required. How deep the pulse is, 0–15. Try 8.' },
      { name: 'rate', label: 'Rate', help: 'Optional. Speed in hertz. Blank uses 6.' },
      { name: 'waveform', label: 'Waveform', options: ['sine', 'triangle', 'square', 'saw'], help: 'Optional. Shape of the pulse. Blank uses sine.' },
      { name: 'duration', label: 'Rows', help: 'Optional. Pattern rows it lasts. Blank uses the whole note.' },
    ],
  },
  {
    id: 'cut',
    label: 'Note cut',
    summary: 'Silences the note after a few ticks.',
    syntax: 'colon',
    params: [
      { name: 'ticks', label: 'Ticks', required: true, help: 'Required. Ticks before the note goes silent. Try 2.' },
    ],
  },
  {
    id: 'retrig',
    label: 'Retrigger',
    summary: 'Restarts the note on a tick interval.',
    syntax: 'colon',
    params: [
      { name: 'interval', label: 'Interval', required: true, help: 'Required. Ticks between restarts. Try 2.' },
      { name: 'volume', label: 'Volume change', help: 'Optional. Envelope change per restart, from -15 to +15.' },
    ],
  },
  {
    id: 'bend',
    label: 'Pitch bend',
    summary: 'Bends the pitch by a number of semitones.',
    syntax: 'colon',
    params: [
      { name: 'semitones', label: 'Semitones', required: true, help: 'Required. Positive bends up, negative bends down. Try +2.' },
      { name: 'curve', label: 'Curve', options: ['linear', 'exp', 'log', 'sine'], help: 'Optional. How the bend accelerates. Blank uses linear.' },
    ],
  },
  {
    id: 'sweep',
    label: 'Pitch sweep',
    summary: 'Game Boy frequency sweep. On hardware this is Pulse 1 only.',
    syntax: 'colon',
    params: [
      { name: 'time', label: 'Time', required: true, help: 'Required. Step time 0–7. Higher is slower. Try 4.' },
      { name: 'direction', label: 'Direction', options: ['down', 'up'], help: 'Optional. Blank sweeps down.' },
      { name: 'shift', label: 'Shift', help: 'Optional. 0–7. Higher is a bigger jump. Try 1.' },
    ],
  },
  {
    id: 'echo',
    label: 'Echo',
    summary: 'Repeats the note after a delay.',
    syntax: 'colon',
    params: [
      { name: 'delay', label: 'Delay', required: true, help: 'Required. Under 10 is a fraction of a beat. 10 or more is seconds. Try 0.25.' },
      { name: 'feedback', label: 'Feedback', help: 'Optional. 0–100. Blank uses 50.' },
      { name: 'mix', label: 'Mix', help: 'Optional. Wet amount, 0–100. Blank uses 30.' },
    ],
  },
  {
    id: 'pan',
    label: 'Pan',
    summary: 'Places the note in the stereo field.',
    syntax: 'assign',
    params: [
      { name: 'position', label: 'Position', required: true, help: 'Required. -1 is left, 0 is center, 1 is right.' },
    ],
  },
  {
    id: 'gb:pan',
    label: 'Game Boy pan',
    summary: 'Routes the note to a Game Boy output.',
    syntax: 'gb-pan',
    params: [
      { name: 'terminal', label: 'Terminal', required: true, options: ['L', 'C', 'R'], help: 'Required. L, C, or R.' },
    ],
  },
];

export interface ParsedEffectBody {
  /** Catalog id, or null when `body` is a named preset. */
  catalogId: string | null;
  /** Named preset token when this is not a built-in form. */
  presetName: string | null;
  values: string[];
}

function splitParams(body: string): string[] {
  if (body === '') return [];
  return body.split(',').map((part) => part.trim());
}

export function parseEffectBody(body: string): ParsedEffectBody {
  const text = body.trim();
  const gb = text.match(/^gb:pan:([LCR])$/i);
  if (gb) return { catalogId: 'gb:pan', presetName: null, values: [gb[1].toUpperCase()] };
  const assigned = text.match(/^pan=(-?\d*\.?\d+)$/i);
  if (assigned) return { catalogId: 'pan', presetName: null, values: [assigned[1]] };
  const colon = text.match(/^([A-Za-z_][A-Za-z0-9_]*):(.*)$/);
  if (colon && EFFECT_CATALOG.some((entry) => entry.id === colon[1])) {
    const id = colon[1];
    if (id === 'arp') return { catalogId: id, presetName: null, values: [colon[2].trim()] };
    return { catalogId: id, presetName: null, values: splitParams(colon[2]) };
  }
  return { catalogId: null, presetName: text, values: [] };
}

export function formatEffectBody(catalogId: string, values: string[]): string | null {
  const drafted = draftEffectBody(catalogId, values);
  if (!drafted) return null;
  const entry = EFFECT_CATALOG.find((item) => item.id === catalogId);
  if (!entry) return null;
  const trimmed = values.map((value) => value.trim());
  for (let i = 0; i < entry.params.length; i++) {
    if (entry.params[i].required && !trimmed[i]) return null;
  }
  return drafted;
}

/** Partial body while a parameter field is still empty. */
export function draftEffectBody(catalogId: string, values: string[]): string | null {
  const entry = EFFECT_CATALOG.find((item) => item.id === catalogId);
  if (!entry) return null;
  const trimmed = values.map((value) => value.trim());
  while (trimmed.length > 0 && trimmed[trimmed.length - 1] === '') trimmed.pop();
  if (entry.syntax === 'assign') return `pan=${trimmed[0] ?? ''}`;
  if (entry.syntax === 'gb-pan') return `gb:pan:${trimmed[0] ?? ''}`;
  if (trimmed.length === 0) return `${entry.id}:`;
  return `${entry.id}:${trimmed.join(',')}`;
}

/** Insert or replace `effect name = body`. Does not invent syntax. */
export function insertNamedEffect(source: string, name: string, body: string): string {
  const line = `effect ${name} = ${body.trim()}`;
  const existing = new RegExp(`^\\s*effect\\s+${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=.*$`, 'm');
  if (existing.test(source)) return source.replace(existing, line);
  const matches = [...source.matchAll(/^\s*effect\s+\S+\s*=.*$/gm)];
  if (matches.length > 0) {
    const last = matches[matches.length - 1];
    const at = (last.index ?? 0) + last[0].length;
    return `${source.slice(0, at)}\n${line}${source.slice(at)}`;
  }
  const chip = source.match(/^\s*chip\s+\S+.*$/m);
  if (chip && chip.index !== undefined) {
    const at = chip.index + chip[0].length;
    return `${source.slice(0, at)}\n${line}${source.slice(at)}`;
  }
  return `${line}\n${source}`;
}
