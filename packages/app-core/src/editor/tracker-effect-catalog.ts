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
}

export interface EffectCatalogEntry {
  id: string;
  label: string;
  /** `colon` → `id:a,b`. `assign` → `pan=-1`. `gb-pan` → `gb:pan:L`. */
  syntax: 'colon' | 'assign' | 'gb-pan';
  params: readonly EffectParamField[];
}

export const EFFECT_CATALOG: readonly EffectCatalogEntry[] = [
  {
    id: 'vib',
    label: 'Vibrato',
    syntax: 'colon',
    params: [
      { name: 'depth', label: 'Depth', required: true, placeholder: '4' },
      { name: 'rate', label: 'Rate', required: true, placeholder: '6' },
      { name: 'waveform', label: 'Waveform', options: ['triangle', 'sine', 'saw', 'sawup', 'sawdown', 'square'] },
      { name: 'durationRows', label: 'Rows', placeholder: 'whole note' },
      { name: 'delayRows', label: 'Delay rows' },
    ],
  },
  {
    id: 'port',
    label: 'Portamento',
    syntax: 'colon',
    params: [
      { name: 'target', label: 'Target', required: true, placeholder: 'G4 or +12' },
      { name: 'speed', label: 'Speed', placeholder: '0-255' },
    ],
  },
  {
    id: 'arp',
    label: 'Arpeggio',
    syntax: 'colon',
    params: [
      { name: 'offsets', label: 'Semitone offsets', required: true, placeholder: '4,7' },
    ],
  },
  {
    id: 'volSlide',
    label: 'Volume slide',
    syntax: 'colon',
    params: [
      { name: 'delta', label: 'Delta', required: true, placeholder: '+3' },
      { name: 'steps', label: 'Steps' },
    ],
  },
  {
    id: 'trem',
    label: 'Tremolo',
    syntax: 'colon',
    params: [
      { name: 'depth', label: 'Depth', required: true, placeholder: '8' },
      { name: 'rate', label: 'Rate', placeholder: '6' },
      { name: 'waveform', label: 'Waveform', options: ['sine', 'triangle', 'square', 'saw'] },
      { name: 'duration', label: 'Rows' },
    ],
  },
  {
    id: 'cut',
    label: 'Note cut',
    syntax: 'colon',
    params: [
      { name: 'ticks', label: 'Ticks', required: true, placeholder: '2' },
    ],
  },
  {
    id: 'retrig',
    label: 'Retrigger',
    syntax: 'colon',
    params: [
      { name: 'interval', label: 'Interval', required: true, placeholder: '2' },
      { name: 'volume', label: 'Volume change', placeholder: '0' },
    ],
  },
  {
    id: 'bend',
    label: 'Pitch bend',
    syntax: 'colon',
    params: [
      { name: 'semitones', label: 'Semitones', required: true, placeholder: '+2' },
      { name: 'curve', label: 'Curve', options: ['linear', 'exp', 'log', 'sine'] },
    ],
  },
  {
    id: 'sweep',
    label: 'Pitch sweep',
    syntax: 'colon',
    params: [
      { name: 'time', label: 'Time', required: true, placeholder: '4' },
      { name: 'direction', label: 'Direction', options: ['down', 'up'] },
      { name: 'shift', label: 'Shift', placeholder: '1' },
    ],
  },
  {
    id: 'echo',
    label: 'Echo',
    syntax: 'colon',
    params: [
      { name: 'delay', label: 'Delay', required: true, placeholder: '0.25' },
      { name: 'feedback', label: 'Feedback', placeholder: '50' },
      { name: 'mix', label: 'Mix', placeholder: '30' },
    ],
  },
  {
    id: 'pan',
    label: 'Pan',
    syntax: 'assign',
    params: [
      { name: 'position', label: 'Position', required: true, placeholder: '-1 to 1' },
    ],
  },
  {
    id: 'gb:pan',
    label: 'Game Boy pan',
    syntax: 'gb-pan',
    params: [
      { name: 'terminal', label: 'Terminal', required: true, options: ['L', 'C', 'R'] },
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
