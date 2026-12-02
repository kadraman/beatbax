import { parse as peggyParse } from './generated/parser.js';
import { expandPattern, transposePattern } from '../../patterns/expand.js';
import { chipRegistry } from '../../chips/registry.js';
import {
  AST,
  ChannelNode,
  ParseError,
  ParseResult,
  InstMap,
  ParseDiagnostic,
  PatternEvent,
  PatternEventMap,
  PlayNode,
  SequenceItem,
  SequenceItemMap,
  SequenceTransform,
  SeqMap,
  ScaleDirective,
  ScaleLock,
  SourceLocation,
  SongMetadata,
  SubPatternDef,
  SubPatternRow,
} from '../ast.js';
import {
  RawSeqItem,
  RawSeqModifier,
  materializeSequenceItems,
  normalizeSeqItems,
  parseSeqTransforms,
  patternEventsToTokens,
} from '../structured.js';
import { parseSweep } from '../../chips/gameboy/pulse.js';
import { warn } from '../../util/diag.js';
import { applyModsToTokens } from '../../expand/refExpander.js';
import { splitTopLevel } from '../../expand/splitTopLevel.js';
import {
  expandComposition,
  sectionFromBeginnerUse,
  sequenceItemsFromRaw,
  type AliasDecl,
  type CatOperand,
  type FormDecl,
  type SectionDecl,
} from '../../expand/compositionExpand.js';
import { createLogger } from '../../util/logger.js';
import { parseEffectsInline } from '../../song/effectsInline.js';
import { normalizeScaleDirective, normalizeLock, validateScaleLocks } from '../scale-awareness.js';
import { tokenizeInstRhs } from '../inst-rhs.js';

const log = createLogger('parser');

// Reset per-parse run; `parseWithPeggy` will reset this at start of each parse.
let _csvNormalizationWarned = false;

const isInstNormalizationEnabled = (): boolean => {
  try {
    const env = typeof process !== 'undefined' && (process as any)?.env ? (process as any).env : undefined;
    const val = env?.BEATBAX_PEGGY_NORMALIZE_INST_PROPS ?? env?.beatbax_peggy_normalize_inst_props;
    if (val === undefined || val === null) return false; // default off for parity
    const s = String(val).toLowerCase();
    if (s === '0' || s === 'false' || s === 'no' || s === 'off') return false;
    return s === '1' || s === 'true' || s === 'yes' || s === 'on';
  } catch {
    return false;
  }
};

function parseEnvelopeValue(v: any, vendorParam?: string): any | null {
  if (v == null) return null;
  // Already an object
  if (typeof v === 'object') {
    const level = Number(v.level ?? v.l ?? v[0]);
    const dir = (v.direction || v.dir || v[1] || 'none');
    const period = Number(v.period ?? v.p ?? v[2] ?? 0);
    if (!Number.isNaN(level)) {
      const direction = dir === 'up' ? 'up' : dir === 'down' ? 'down' : 'none';
      const out: any = { level: Math.max(0, Math.min(15, Math.floor(level))), direction, period: Math.max(0, Math.floor(period)) };
      if (vendorParam) out.format = vendorParam;
      return out;
    }
    return null;
  }

  // CSV-ish string like "15,down,7" or just "10,down"
  if (typeof v === 'string') {
    let s = v.trim();
    // detect vendor prefix on value (e.g., 'gb:12,down,1')
    let vendor = vendorParam || null;
    const pref = s.match(/^([a-z]+):/i);
    if (pref) { vendor = String(pref[1]).toLowerCase(); s = s.replace(/^[a-z]+:/i, '').trim(); }
    if (s.indexOf(',') >= 0) {
      const parts = s.split(',').map(p => p.trim()).filter(Boolean);
      const level = parts[0] ? parseInt(parts[0], 10) : NaN;
      const dir = parts[1] ? parts[1].toLowerCase() : 'none';
      const period = parts[2] ? parseInt(parts[2], 10) : 0;
      if (!Number.isNaN(level)) {
        if (!_csvNormalizationWarned) {
          warn('parser', `Deprecated: env=${s} parsed and normalized to object. Prefer env={"level":${level},"direction":"${dir}","period":${period}}`);
          _csvNormalizationWarned = true;
        }
        const direction = dir === 'up' ? 'up' : dir === 'down' ? 'down' : 'none';
        const out: any = { level: Math.max(0, Math.min(15, Math.floor(level))), direction, period: Math.max(0, Math.floor(period)) };
        if (vendor) out.format = vendor;
        return out;
      }
    }
  }
  return null;
}

function parseNoiseValue(v: any, vendorParam?: string): any | null {
  if (v == null) return null;
  if (typeof v === 'object') {
    const out = Object.assign({}, v);
    if (vendorParam) out.format = vendorParam;
    return out;
  }
  if (typeof v === 'string') {
    let s = v.trim();
    let vendor = vendorParam || null;
    const pref = s.match(/^([a-z]+):/i);
    if (pref) { vendor = String(pref[1]).toLowerCase(); s = s.replace(/^[a-z]+:/i, '').trim(); }
      if (s.indexOf(',') >= 0) {
      const parts = s.split(',').map(p => p.trim()).filter(Boolean);
      const clockShift = parts[0] ? parseInt(parts[0], 10) : undefined;
      const widthMode = parts[1] ? Number(parts[1]) : undefined;
      const divisor = parts[2] ? parseInt(parts[2], 10) : undefined;
      if (!_csvNormalizationWarned) {
        warn('parser', `Deprecated: noise=${s} parsed and normalized to object.`);
        _csvNormalizationWarned = true;
      }
      const out: any = {};
      if (!Number.isNaN(clockShift)) out.clockShift = clockShift;
      if (widthMode === 7 || widthMode === 15) out.widthMode = widthMode as 7 | 15;
      if (!Number.isNaN(divisor)) out.divisor = divisor;
      if (vendor) out.format = vendor;
      return out;
    }
  }
  return null;
}

interface BaseStmt { nodeType: string; loc?: SourceLocation }
interface ChipStmt extends BaseStmt { nodeType: 'ChipStmt'; chip: string; region?: string }
interface BpmStmt extends BaseStmt { nodeType: 'BpmStmt'; bpm: number }
interface VolumeStmt extends BaseStmt { nodeType: 'VolumeStmt'; volume: number }
interface TimeStmt extends BaseStmt { nodeType: 'TimeStmt'; time: number }
interface StepsPerBarStmt extends BaseStmt { nodeType: 'StepsPerBarStmt'; stepsPerBar: number }
interface TicksPerStepStmt extends BaseStmt { nodeType: 'TicksPerStepStmt'; ticksPerStep: number }
interface ScaleStmt extends BaseStmt { nodeType: 'ScaleStmt'; root: string; mode: string; enforcement?: string }
interface SongMetaStmt extends BaseStmt { nodeType: 'SongMetaStmt'; key: string; value: string }
interface ImportStmt extends BaseStmt { nodeType: 'ImportStmt'; source: string }
interface InstStmt extends BaseStmt { nodeType: 'InstStmt'; name: string; rhs: string }
interface EffectStmt extends BaseStmt { nodeType: 'EffectStmt'; name: string; rhs?: string }
interface SubPatRowAst {
  empty?: boolean;
  offset?: number | null;
  vol?: number;
  jump?: number;
  halt?: boolean;
  fx?: { code: number; param: number };
  timbre?: number;
}
interface SubPatStmt extends BaseStmt {
  nodeType: 'SubPatStmt';
  name: string;
  rows: SubPatRowAst[];
}
interface PatStmt extends BaseStmt { nodeType: 'PatStmt'; name: string; rhsEvents?: PatternEvent[]; rhsTokens?: string[]; rhs?: string }
interface SeqStmt extends BaseStmt {
  nodeType: 'SeqStmt';
  name: string;
  rhsItems?: RawSeqItem[];
  rhsTokens?: string[];
  rhs?: string;
  catOperands?: import('../../expand/compositionExpand.js').CatOperand[];
}
interface AliasStmt extends BaseStmt { nodeType: 'AliasStmt'; name: string; rhsItems?: RawSeqItem[] }
interface SectionRoleAst { role: string; items?: RawSeqItem[]; loc?: SourceLocation }
interface SectionStmt extends BaseStmt {
  nodeType: 'SectionStmt';
  name: string;
  beginner?: boolean;
  beginnerUse?: string[];
  roles?: SectionRoleAst[];
}
interface FormStmt extends BaseStmt {
  nodeType: 'FormStmt';
  name: string;
  sectionNames: string[];
  defaults?: { instruments: string[] };
}
interface ChannelAutoStmt extends BaseStmt { nodeType: 'ChannelAutoStmt'; rhs: string }
interface ChannelStmt extends BaseStmt { nodeType: 'ChannelStmt'; channel: number; rhs: string }
interface PlayStmt extends BaseStmt { nodeType: 'PlayStmt'; args: string }
interface ExportStmt extends BaseStmt { nodeType: 'ExportStmt'; format: string; path: string }
interface ErrorStmt extends BaseStmt { nodeType: 'ErrorStmt'; raw: string }

type Statement =
  | ChipStmt
  | BpmStmt
  | VolumeStmt
  | TimeStmt
  | StepsPerBarStmt
  | TicksPerStepStmt
  | ScaleStmt
  | SongMetaStmt
  | ImportStmt
  | InstStmt
  | EffectStmt
  | SubPatStmt
  | AliasStmt
  | SectionStmt
  | FormStmt
  | PatStmt
  | SeqStmt
  | ChannelAutoStmt
  | ChannelStmt
  | PlayStmt
  | ExportStmt
  | ErrorStmt;

interface ProgramNode {
  nodeType: 'Program';
  body: Statement[];
}

/** `pat X:rev = …` declares pattern `X`; the declaration modifiers only transform its body. */
const patternBaseName = (nameSpec: string): string => nameSpec.split(':')[0];

export type DefinitionKeyword = 'pat' | 'seq' | 'inst' | 'effect';

export interface TopLevelDefinition {
  keyword: DefinitionKeyword;
  /** Name the definition is stored under (`X` for `pat X:rev = …`). */
  name: string;
  /** 1-based source line of the definition. */
  line: number;
}

function definitionOf(stmt: Statement): { keyword: DefinitionKeyword; name: string } | null {
  switch (stmt.nodeType) {
    case 'PatStmt': return { keyword: 'pat', name: patternBaseName(stmt.name) };
    case 'SeqStmt': return { keyword: 'seq', name: stmt.name };
    case 'InstStmt': return { keyword: 'inst', name: stmt.name };
    case 'EffectStmt': return { keyword: 'effect', name: stmt.name };
    default: return null;
  }
}

/**
 * Top-level `pat` / `seq` / `inst` / `effect` definitions in source order, as the grammar reads them:
 * including shorthand patterns (`name = …`), hyphenated names and pattern declaration modifiers.
 * Returns an empty list when the source does not parse at all.
 */
export function listTopLevelDefinitions(source: string): TopLevelDefinition[] {
  let program: ProgramNode;
  try {
    program = peggyParse(source.replace(/\r\n/g, '\n').replace(/\r/g, '\n'), {}) as ProgramNode;
  } catch {
    return [];
  }
  const out: TopLevelDefinition[] = [];
  for (const stmt of program.body) {
    const def = definitionOf(stmt);
    const line = stmt.loc?.start.line;
    if (def && line !== undefined) out.push({ ...def, line });
  }
  return out;
}

export type StatementSpan =
  | {
      kind: 'pat';
      name: string;
      hasDeclarationModifier: boolean;
      shorthand: boolean;
      loc: SourceLocation;
    }
  | {
      kind: 'seq';
      name: string;
      isCat: boolean;
      loc: SourceLocation;
    }
  | {
      kind: 'channel';
      channel: number;
      loc: SourceLocation;
    }
  | {
      kind: 'channel-auto';
      loc: SourceLocation;
    };

/**
 * Read-only list of `pat` (including shorthand `name = …`), `seq`, `channel`,
 * and `channel auto` statement spans in source order.
 * `loc` positions refer to the LF-normalized input; returns `[]` on parse failure.
 */
export function listStatementSpans(source: string): StatementSpan[] {
  const normalized = source.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  let program: ProgramNode;
  try {
    program = peggyParse(normalized, {}) as ProgramNode;
  } catch {
    return [];
  }
  const out: StatementSpan[] = [];
  for (const stmt of program.body) {
    if (!stmt.loc) continue;
    switch (stmt.nodeType) {
      case 'PatStmt': {
        const rawHead = normalized.slice(stmt.loc.start.offset, stmt.loc.start.offset + 4);
        const shorthand = !/^pat(?![A-Za-z0-9_-])/.test(rawHead);
        out.push({
          kind: 'pat',
          name: patternBaseName(stmt.name),
          hasDeclarationModifier: stmt.name.includes(':'),
          shorthand,
          loc: stmt.loc,
        });
        break;
      }
      case 'SeqStmt':
        out.push({
          kind: 'seq',
          name: stmt.name,
          isCat: Boolean(stmt.catOperands),
          loc: stmt.loc,
        });
        break;
      case 'ChannelStmt':
        out.push({
          kind: 'channel',
          channel: stmt.channel,
          loc: stmt.loc,
        });
        break;
      case 'ChannelAutoStmt':
        out.push({
          kind: 'channel-auto',
          loc: stmt.loc,
        });
        break;
      default:
        break;
    }
  }
  return out;
}

const warnProblematicPatternName = (name: string, loc?: SourceLocation | null): void => {
  const isSingleLetterNote = /^[A-Ga-g]$/.test(name);
  const isNoteWithOctave = /^[A-Ga-g][#b]?-?\d+$/.test(name);

  if (isSingleLetterNote || isNoteWithOctave) {
    warn('parser', `Pattern name '${name}' may be confused with a note name. Consider using a more descriptive name like '${name}_pattern' or '${name}_pat'.`, { loc });
  }
};
const parseInstRhs = (name: string, rhs: string, insts: InstMap, loc?: SourceLocation | null): void => {
  const rest = rhs.trim();
  const parts = tokenizeInstRhs(rest);
  const props: Record<string, any> = {};
  const vendors: Record<string, string | null> = {};
  for (const p of parts) {
    const eq = p.indexOf('=');
    if (eq >= 0) {
      let k: string = p.slice(0, eq);
      let v: string = p.slice(eq + 1);
      // detect vendor prefix on key (e.g. gb:env or gb:width)
      const km = String(k).match(/^([a-z]+):(.*)$/i);
      if (km) {
        vendors[km[2]] = String(km[1]).toLowerCase();
        k = km[2];
      } else {
        vendors[k] = null;
      }
      if (v.startsWith('{') && v.endsWith('}')) {
        try {
          props[k] = JSON.parse(v);
        } catch (e) {
          props[k] = v;
        }
      } else {
        // Strip surrounding quotes so dmc_sample="@nes/bass" and dmc_sample=@nes/bass are equivalent
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          v = v.slice(1, -1);
        }
        props[k] = v;
      }
    } else if (p.trim()) {
      props[p] = 'true';
    }
  }
  // Preserve previous behavior: always parse/normalize `sweep` (backcompat).
  try {
    if (props.sweep) {
      // strip vendor prefix on sweep value if present before parsing
      if (typeof props.sweep === 'string') {
        const m = String(props.sweep).match(/^([a-z]+):/i);
        if (m) props.sweep = String(props.sweep).replace(/^[a-z]+:/i, '');
      }
      const parsed = parseSweep(props.sweep as any);
      if (parsed) props.sweep = parsed as any;
    }
  } catch (e) {
    // keep original value
  }

  // Normalize long-form `envelope` => `env` so the AST uses the canonical key.
  try {
    if (props.envelope && props.env === undefined) {
      props.env = props.envelope;
      delete props.envelope;
    }
  } catch (e) {
    // keep original
  }

  // Normalize `env` and `noise` when explicit instrument normalization flag is set.
  if (isInstNormalizationEnabled()) {
    try {
      if (props.env) {
        const vendor = vendors['env'] ?? null;
        const parsed = parseEnvelopeValue(props.env as any, vendor ?? undefined);
        if (parsed) props.env = parsed;
      }
    } catch (e) {
      // keep original
    }

    try {
      if (props.noise) {
        const vendor = vendors['noise'] ?? null;
        const parsed = parseNoiseValue(props.noise as any, vendor ?? undefined);
        if (parsed) props.noise = parsed;
      }
    } catch (e) {
      // keep original
    }
    // Handle `width` vendor prefix on key/value (e.g., gb:width=7 or width=gb:7)
    try {
      if (props.width) {
        const vendor = vendors['width'] ?? null;
        if (typeof props.width === 'string') {
          let s = props.width;
          const m = String(s).match(/^([a-z]+):/i);
          if (m) {
            const vf = String(m[1]).toLowerCase();
            s = s.replace(/^[a-z]+:/i, '').trim();
            const n = parseInt(s, 10);
            if (!Number.isNaN(n)) props.width = { value: n, format: vf };
          } else if (vendor) {
            const n = parseInt(s, 10);
            if (!Number.isNaN(n)) props.width = { value: n, format: vendor };
          } else if (/^\d+$/.test(s)) {
            props.width = parseInt(s, 10);
          }
        } else if (typeof props.width === 'object' && vendor) {
          props.width.format = props.width.format || vendor;
        }
      }
    } catch (e) {
      // keep original
    }
  }

  if (loc) props.__loc = loc;
  insts[name] = props;
};

const expandPatternSpec = (nameSpec: string, rhsRaw?: string, rhsTokens?: string[], rhsEvents?: PatternEvent[], loc?: SourceLocation | null): { name: string; tokens: string[] } => {
  let tokens = rhsTokens ? rhsTokens.slice() : undefined;
  if (!tokens && rhsEvents && rhsEvents.length > 0) {
    tokens = patternEventsToTokens(rhsEvents);
  }

  let rhs = rhsRaw ? rhsRaw.trim() : '';
  if (tokens === undefined) {
    if ((rhs.startsWith('"') && rhs.endsWith('"')) || (rhs.startsWith("'") && rhs.endsWith("'"))) {
      rhs = rhs.slice(1, -1);
    }
  }

  const parts = nameSpec.split(':');
  const baseName = patternBaseName(nameSpec);
  const mods = parts.slice(1);

  warnProblematicPatternName(baseName, loc);

  try {
    let expanded = tokens ?? expandPattern(rhs);
    if (mods.length > 0) {
      let semitones = 0;
      let octaves = 0;
      for (const mod of mods) {
        const mOct = mod.match(/^oct\(([+-]?\d+)\)$/i);
        if (mOct) {
          octaves += parseInt(mOct[1], 10);
          continue;
        }
        if (/^rev$/i.test(mod)) {
          expanded = expanded.slice().reverse();
          continue;
        }
        if (/^slow(?:\((\d+)\))?$/i.test(mod)) {
          const mSlow = mod.match(/^slow(?:\((\d+)\))?$/i);
          const factor = mSlow && mSlow[1] ? parseInt(mSlow[1], 10) : 2;
          const out: string[] = [];
          for (const t of expanded) for (let r = 0; r < factor; r++) out.push(t);
          expanded = out;
          continue;
        }
        if (/^fast(?:\((\d+)\))?$/i.test(mod)) {
          const mFast = mod.match(/^fast(?:\((\d+)\))?$/i);
          const factor = mFast && mFast[1] ? parseInt(mFast[1], 10) : 2;
          expanded = expanded.filter((_, idx) => idx % factor === 0);
          continue;
        }
        const mTrans = mod.match(/^([+-]?\d+)$/);
        if (mTrans) {
          semitones += parseInt(mTrans[1], 10);
          continue;
        }
        const mSem = mod.match(/^semitone\((-?\d+)\)$/i) || mod.match(/^st\((-?\d+)\)$/i) || mod.match(/^trans\((-?\d+)\)$/i);
        if (mSem) {
          semitones += parseInt(mSem[1], 10);
          continue;
        }
      }
      if (semitones !== 0 || octaves !== 0) {
        expanded = transposePattern(expanded, { semitones, octaves });
      }
    }
    return { name: baseName, tokens: expanded };
  } catch (err) {
    return { name: baseName, tokens: [rhs] };
  }
};

type ChannelParseExtras = {
  seqSpecTokens?: string[];
  channelRhs?: string;
  lockRaw?: string;
  role?: string;
  formRef?: string;
};

/** True when a token starts a channel option, not a seq/pat name in a list. */
const isChannelSeqPatBoundary = (tokens: string[], index: number): boolean => {
  const token = tokens[index];
  if (
    token === 'inst' ||
    token === 'pat' ||
    token === 'seq' ||
    token === 'bpm' ||
    token === 'speed' ||
    token === 'role' ||
    token === 'form'
  ) {
    return true;
  }
  if (token.startsWith('bpm=') || token.startsWith('speed=') || token.startsWith('lock=')) {
    return true;
  }
  // Bare `lock` is only the scale-lock option when followed by a valid lock value.
  // Otherwise it may be a pattern/sequence name (lock is not grammar-reserved).
  if (token === 'lock') {
    const next = tokens[index + 1];
    if (next !== undefined) {
      const lockVal = String(next).replace(/^=/, '').trim();
      if (normalizeLock(lockVal)) return true;
    }
  }
  return false;
};

/**
 * Channel RHS is split on whitespace, so `lead_seq * 3` and `lead_seq* 3`
 * arrive as separate tokens. Glue a repeat suffix back onto the name it
 * modifies. `verse*2` beside another name stays its own token.
 */
function groupChannelRefTokens(tokens: string[]): string[] {
  const flat = tokens.flatMap((token) => token.split(',')).map((token) => token.trim()).filter(Boolean);
  const items: string[] = [];
  for (let i = 0; i < flat.length; i++) {
    const token = flat[i];
    const next = flat[i + 1];
    const after = flat[i + 2];
    if (next === '*' && after && /^\d+$/.test(after)) {
      items.push(`${token} * ${after}`);
      i += 2;
      continue;
    }
    if (next && /^\*\d+$/.test(next)) {
      items.push(`${token}${next}`);
      i += 1;
      continue;
    }
    if (/\*$/.test(token) && next && /^\d+$/.test(next)) {
      items.push(`${token}${next}`);
      i += 1;
      continue;
    }
    items.push(token);
  }
  return items;
}

const parseChannelRhs = (
  id: number,
  rhs: string,
  pats: Record<string, string[]>,
  loc?: SourceLocation,
): ChannelNode & ChannelParseExtras => {
  const tokens = rhs.split(/\s+/);

  const ch: {
    id: number;
    inst?: string;
    pat?: string | string[];
    speed?: number;
    lock?: ScaleLock;
    lockRaw?: string;
    seqSpecTokens?: string[];
    channelRhs?: string;
    role?: string;
    formRef?: string;
    loc?: SourceLocation;
  } = { id, loc, channelRhs: rhs };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t === 'inst' && tokens[i + 1]) {
      ch.inst = tokens[i + 1];
      i++;
    } else if (t === 'role' && tokens[i + 1]) {
      ch.role = tokens[i + 1];
      i++;
    } else if (t === 'form' && tokens[i + 1]) {
      ch.formRef = tokens[i + 1];
      i++;
    } else if (t === 'pat' && tokens[i + 1]) {
      const restTokens: string[] = [];
      for (let j = i + 1; j < tokens.length; j++) {
        if (isChannelSeqPatBoundary(tokens, j)) break;
        restTokens.push(tokens[j]);
      }
      const rest = restTokens.join(' ');
      let patSpec = (rest.startsWith('"') || rest.startsWith("'")) ? rest.replace(/^['"]|['"]$/g, '') : rest;
      ch.pat = patSpec.trim();
      ch.seqSpecTokens = groupChannelRefTokens(restTokens);
      i += restTokens.length;
    } else if (t === 'seq' && tokens[i + 1]) {
      const restTokens: string[] = [];
      for (let j = i + 1; j < tokens.length; j++) {
        if (isChannelSeqPatBoundary(tokens, j)) break;
        restTokens.push(tokens[j]);
      }
      const rest = restTokens.join(' ');
      let seqSpec = (rest.startsWith('"') || rest.startsWith("'")) ? rest.replace(/^['"]|['"]$/g, '') : rest;
      ch.pat = seqSpec.trim();
      ch.seqSpecTokens = groupChannelRefTokens(restTokens);
      i += restTokens.length;
    } else if (t.startsWith('bpm=')) {
      const v = t.slice(4);
      throw new Error(
        `channel ${id}: channel-level 'bpm' is not supported (found 'bpm=${v}'). ` +
        `Use a top-level 'bpm' directive or sequence transforms (fast/slow) instead.`
      );
    } else if (t === 'bpm') {
      const v = tokens[i + 1];
      throw new Error(
        `channel ${id}: channel-level 'bpm' is not supported (found 'bpm ${v}'). ` +
        `Use a top-level 'bpm' directive or sequence transforms (fast/slow) instead.`
      );
    } else if (t.startsWith('speed=')) {
      let v = t.slice(6);
      v = String(v).replace(/x$/i, '');
      const n = parseFloat(v);
      if (!isNaN(n)) ch.speed = n;
    } else if (t === 'speed' && tokens[i + 1]) {
      let v = tokens[i + 1];
      v = String(v).replace(/x$/i, '');
      const n = parseFloat(v);
      if (!isNaN(n)) { ch.speed = n; i++; }
    } else if (t.startsWith('lock=')) {
      const lockVal = t.slice(5).trim();
      if (lockVal) ch.lockRaw = lockVal;
      const normalizedLock = normalizeLock(lockVal);
      if (normalizedLock) ch.lock = normalizedLock;
    } else if (t === 'lock' && tokens[i + 1]) {
      const lockVal = String(tokens[i + 1]).replace(/^=/, '').trim();
      const normalizedLock = normalizeLock(lockVal);
      if (normalizedLock) {
        ch.lockRaw = lockVal;
        ch.lock = normalizedLock;
        i++;
      }
    }
  }

  if (typeof ch.pat === 'string') {
    const parts = ch.pat.split(':');
    const base = parts[0];
    const mods = parts.slice(1);
    if (pats[base]) {
      const res = applyModsToTokens(pats[base].slice(), mods);
      if (res.instOverride) ch.inst = res.instOverride;
      ch.pat = res.tokens;
    }
  }

  return ch;
};

const parsePlay = (args: string): PlayNode => {
  const flagsRaw = args ? args.trim() : '';
  const flags = flagsRaw ? flagsRaw.split(/\s+/) : [];
  return {
    flags,
    auto: flags.includes('auto'),
    repeat: flags.includes('repeat'),
  };
};

const VALID_KEYWORDS = [
  'chip', 'bpm', 'volume', 'time', 'stepsPerBar', 'ticksPerStep', 'scale',
  'song', 'import', 'inst', 'effect', 'subpat', 'pat', 'seq',
  'alias', 'section', 'form',
  'channel', 'play', 'export',
];

function isValidTopLevelKeyword(word: string): boolean {
  const lower = word.toLowerCase();
  return VALID_KEYWORDS.some((kw) => kw.toLowerCase() === lower);
}

function unknownKeywordMessage(word: string, suggestion?: string | null): string {
  return suggestion
    ? `Unknown keyword '${word}'. Did you mean '${suggestion}'?`
    : `Unknown keyword '${word}'. Valid keywords: ${VALID_KEYWORDS.join(', ')}.`;
}

/**
 * Enhance Peggy parse error messages for common cases
 */
function enhanceParseError(error: any, source: string): Error {
  if (!error.location || !error.location.start) {
    return error;
  }

  let message = error.message || String(error);
  const lines = source.split('\n');
  const errorLine = lines[error.location.start.line - 1];

  if (errorLine) {
    const lineStart = errorLine.trim();
    const firstWord = lineStart.split(/\s+/)[0];
    const foundChar = error.found;

    // Unknown top-level keywords outrank bar-separator hints on the same line
    // (e.g. removed `arrange main = lead | bass` should report 'arrange', not '|').
    if (
      firstWord
      && !isValidTopLevelKeyword(firstWord)
      && !/^[A-Z]/.test(firstWord)
      && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(firstWord)
    ) {
      message = unknownKeywordMessage(firstWord);
      error.message = message;
      return error;
    }

    // Common AI hallucination: bar separators with '|' (tracker-style) in pat/seq.
    if (
      foundChar === '|'
      || (lineStart.includes('|') && /^(pat|seq)\b/i.test(lineStart))
    ) {
      message = "Bar separator '|' is not valid in BeatBax. Pattern and sequence tokens are whitespace-separated only — e.g. `pat bass = (C2 E2 G2) * 2 (F2 A2 C3) * 2`, not `(C2 E2) * 2 | (F2 A2) * 2`.";
      error.message = message;
      return error;
    }

    // Check if error is at end of line (found carriage return/newline) - likely unknown keyword
    if (!foundChar || foundChar === '\r' || foundChar === '\n') {
      if (firstWord && !isValidTopLevelKeyword(firstWord) && !/^[A-Z]/.test(firstWord)) {
        message = unknownKeywordMessage(firstWord);
        error.message = message;
      }
    }
  }

  return error;
}

function toSourceLocation(loc: any): SourceLocation | undefined {
  if (!loc?.start) return undefined;
  return {
    start: {
      offset: Number(loc.start.offset ?? 0),
      line: Number(loc.start.line ?? 1),
      column: Number(loc.start.column ?? 1),
    },
    end: {
      offset: Number(loc.end?.offset ?? loc.start.offset ?? 0),
      line: Number(loc.end?.line ?? loc.start.line ?? 1),
      column: Number(loc.end?.column ?? loc.start.column ?? 1),
    },
  };
}

function createEmptyAST(): AST {
  return { pats: {}, insts: {}, seqs: {}, channels: [] };
}

function levenshtein(a: string, b: string): number {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost,
      );
    }
  }
  return dp[a.length][b.length];
}

function suggestKeyword(word: string): string | null {
  const lower = word.toLowerCase();
  let best: { keyword: string; distance: number } | null = null;
  for (const kw of VALID_KEYWORDS) {
    const distance = levenshtein(lower, kw.toLowerCase());
    if (!best || distance < best.distance) best = { keyword: kw, distance };
  }
  return best && best.distance <= 2 ? best.keyword : null;
}

const VALID_TRANSFORM_NAMES = [
  'oct', 'rot', 'rotate', 'rev', 'pal', 'palindrome', 'slow', 'fast', 'arp',
  'clamp', 'fold', 'mute', 'rest', 'inst', 'pan', 'semitone', 'st', 'trans', 'transpose',
  'invert', 'inv', 'every', 'off', 'lag', 'pick', 'chunk', 'shuffle',
];

const TRANSFORM_HELP =
  'oct(N), rot(N)/rotate(N), rev, pal/palindrome, slow(N), fast(N), transpose(N)/+N/-N, arp(...), clamp(min,max), fold(min,max), mute/rest, inst(name), pan(value), invert/inv, every(N,MOD), off(N)/lag(N), pick(...), chunk(N), shuffle(seed).';

function suggestTransformName(word: string): string | null {
  const lower = word.toLowerCase();
  let best: { name: string; distance: number } | null = null;
  for (const name of VALID_TRANSFORM_NAMES) {
    const distance = levenshtein(lower, name.toLowerCase());
    if (!best || distance < best.distance) best = { name, distance };
  }
  return best && best.distance <= 3 ? best.name : null;
}

function suggestTransformRaw(raw: string): string | null {
  const m = raw.match(/^([^(]+)(\(.*\))?$/);
  if (!m) return null;
  const suggested = suggestTransformName(m[1].trim());
  if (!suggested) return null;
  return suggested + (m[2] ?? '');
}

type DiagFn = (
  level: ParseDiagnostic['level'],
  component: string,
  message: string,
  loc?: SourceLocation,
) => void;

function reportUnknownTransform(
  diagFn: DiagFn,
  context: string,
  itemName: string,
  tr: SequenceTransform,
  loc?: SourceLocation,
) {
  const raw = tr.raw ?? '';
  const suggestion = suggestTransformRaw(raw);
  const hint = suggestion ? ` Did you mean '${suggestion}'?` : '';
  diagFn(
    'warning',
    'parser',
    `Unknown transform '${raw}' on '${itemName}'${context}.${hint} Supported transforms: ${TRANSFORM_HELP}`,
    loc ?? tr.loc,
  );
}

/** Narrow squiggle to a modifier substring on a sequence item line. */
function locForSequenceItemModifier(
  item: SequenceItem,
  modRaw: string,
): SourceLocation | undefined {
  const base = item.loc;
  if (!base?.start) return undefined;
  const raw = item.raw ?? item.name;
  const colon = raw.indexOf(':');
  if (colon < 0) return base;
  const modStart = raw.indexOf(modRaw, colon + 1);
  if (modStart < 0) return base;
  const startColumn = base.start.column + modStart;
  const endColumn = startColumn + modRaw.length;
  return {
    start: { line: base.start.line, column: startColumn, offset: base.start.offset },
    end: {
      line: base.end?.line ?? base.start.line,
      column: endColumn,
      offset: base.end?.offset ?? base.start.offset,
    },
  };
}

/** Loc for `name:badmod` on a channel `=> inst … seq …` line (uses stored channelRhs + stmt loc). */
function locForChannelSeqModifier(
  ch: ChannelNode & ChannelParseExtras,
  tok: string,
  modRaw: string,
): SourceLocation | undefined {
  const base = ch.loc;
  if (!base?.start) return undefined;

  const rhs = ch.channelRhs?.trim();
  if (!rhs) return base;

  let modStartInRhs = -1;
  const tokPos = rhs.indexOf(tok);
  if (tokPos >= 0) {
    const colon = tok.indexOf(':');
    const modInTok = colon >= 0 ? tok.indexOf(modRaw, colon + 1) : -1;
    if (modInTok >= 0) modStartInRhs = tokPos + modInTok;
  }
  if (modStartInRhs < 0) {
    const needle = `:${modRaw}`;
    const i = rhs.indexOf(needle);
    if (i >= 0) modStartInRhs = i + 1;
  }
  if (modStartInRhs < 0) return base;

  const line = base.start.line;
  const rhsStartColumn = base.end.column - rhs.length;
  if (rhsStartColumn < base.start.column) return base;

  const startColumn = rhsStartColumn + modStartInRhs;
  const endColumn = startColumn + modRaw.length;
  return {
    start: { line, column: startColumn, offset: base.start.offset },
    end: { line, column: endColumn, offset: base.end.offset },
  };
}

/** True when a bare modifier name matches a defined `effect name = …` preset (spec 033). */
function isNamedEffectPresetModifier(
  raw: string | undefined,
  effectPresets: Record<string, string> | undefined,
): boolean {
  if (!raw || !effectPresets) return false;
  // Parametric forms like `wobble(1)` are not preset application syntax.
  if (raw.includes('(')) return false;
  return Object.prototype.hasOwnProperty.call(effectPresets, raw);
}

function validateUnknownSequenceTransforms(
  diagFn: DiagFn,
  sequenceItems: SequenceItemMap | undefined,
  channels: ChannelNode[],
  effectPresets?: Record<string, string>,
) {
  for (const [seqName, items] of Object.entries(sequenceItems ?? {})) {
    for (const item of items) {
      for (const tr of item.transforms ?? []) {
        if (tr.kind !== 'unknown') continue;
        // Named effect presets are applied by the expander; they are not unknown transforms.
        if (isNamedEffectPresetModifier(tr.raw, effectPresets)) continue;
        const loc =
          tr.loc ?? locForSequenceItemModifier(item, tr.raw ?? '');
        reportUnknownTransform(
          diagFn,
          ` in sequence '${seqName}'`,
          item.name,
          tr,
          loc,
        );
      }
    }
  }

  for (const ch of channels) {
    const chExt = ch as ChannelNode & ChannelParseExtras;
    const tokens = chExt.seqSpecTokens;
    if (!tokens?.length) continue;
    for (const tok of tokens) {
      const parts = splitTopLevel(tok, ':');
      if (parts.length <= 1) continue;
      const itemName = parts[0];
      for (const modRaw of parts.slice(1)) {
        const modLoc = locForChannelSeqModifier(chExt, tok, modRaw);
        const transforms = parseSeqTransforms([{ raw: modRaw, loc: modLoc ?? ch.loc }]);
        for (const tr of transforms) {
          if (tr.kind !== 'unknown') continue;
          if (isNamedEffectPresetModifier(tr.raw, effectPresets)) continue;
          reportUnknownTransform(
            diagFn,
            ` on channel ${ch.id}`,
            itemName,
            tr,
            modLoc ?? ch.loc,
          );
        }
      }
    }
  }
}

function parseRecoveryError(stmt: ErrorStmt): ParseError {
  const raw = String(stmt.raw ?? '').trim();
  const firstWord = raw.split(/\s+/)[0] ?? '';
  let message = `Invalid statement syntax: '${raw || '<empty>'}'.`;

  if (firstWord && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(firstWord) && !isValidTopLevelKeyword(firstWord)) {
    const suggestion = suggestKeyword(firstWord);
    message = unknownKeywordMessage(firstWord, suggestion);
  } else if (raw.includes('|') || /^\|/.test(raw)) {
    message = "Bar separator '|' is not valid in BeatBax. Pattern and sequence tokens are whitespace-separated only — e.g. `pat bass = (C2 E2 G2) * 2 (F2 A2 C3) * 2`, not `(C2 E2) * 2 | (F2 A2) * 2`.";
  } else if (/^channel\b/i.test(raw) && !raw.includes('=>')) {
    message = `Channel statement is missing '=>'. Expected: channel <n> => ...`;
  } else if (/^inst\b/i.test(raw) && /=\s*$/.test(raw)) {
    message = `Instrument statement is incomplete: missing value after '='.`;
  } else if (/^seq\b/i.test(raw) && /=\s*$/.test(raw)) {
    message = `Sequence statement is incomplete: missing sequence content after '='.`;
  } else if (/^pat\b/i.test(raw) && /=\s*$/.test(raw)) {
    message = `Pattern statement is incomplete: missing pattern content after '='.`;
  }

  return { message, loc: stmt.loc, type: 'recovery' };
}

export function parseWithPeggy(source: string): ParseResult {
  // reset per-parse-run warning flag
  _csvNormalizationWarned = false;

  log.debug('Parsing source code', { length: source.length });

  let program: ProgramNode;
  const parseErrors: ParseError[] = [];
  try {
    program = peggyParse(source, {}) as ProgramNode;
    log.debug('Peggy parse complete', { statements: program.body.length });
  } catch (e: any) {
    const enhanced = enhanceParseError(e, source) as any;
    const loc = toSourceLocation(e?.location ?? enhanced?.location);
    parseErrors.push({
      message: enhanced?.message ?? String(e),
      loc,
      type: 'syntax',
      expected: Array.isArray(e?.expected) ? e.expected : undefined,
      found: e?.found ?? null,
    });
    return { ast: createEmptyAST(), errors: parseErrors, hasErrors: true };
  }
  const pats: Record<string, string[]> = {};
  const insts: InstMap = {};
  const seqs: SeqMap = {};
  const effects: Record<string, string> = {};
  const subpatterns: Record<string, SubPatternDef> = {};
  const channels: ChannelNode[] = [];
  const metadata: SongMetadata = {};
  const imports: { source: string; loc?: SourceLocation }[] = [];

  // Structured Peggy events are enabled by default; always provide containers
  // for structured fields so the parser populates them during parse.
  const patternEvents: PatternEventMap | undefined = {};
  const sequenceItems: SequenceItemMap | undefined = {};

  let topBpm: number | undefined = undefined;
  let topTime: number | undefined = undefined;
  let topStepsPerBar: number | undefined = undefined;
  let chipName: string | undefined = undefined;
  let chipRegion: string | undefined = undefined;
  let chipLoc: SourceLocation | undefined = undefined;
  let scaleDirective: ScaleDirective | undefined = undefined;
  let topVolume: number | undefined = undefined;
  let playNode: PlayNode | undefined = undefined;
  let playLoc: SourceLocation | undefined = undefined;
  const diagnostics: ParseDiagnostic[] = [];

  // Same-file redefinitions stay last-wins but are reported (spec 092).
  // Cross-file overrides are handled by the import resolver and never reach this set.
  const definedNames: Record<'pat' | 'seq' | 'inst' | 'effect', Set<string>> = {
    pat: new Set(),
    seq: new Set(),
    inst: new Set(),
    effect: new Set(),
  };
  const noteDefinition = (keyword: 'pat' | 'seq' | 'inst' | 'effect', name: string, loc?: SourceLocation) => {
    const seen = definedNames[keyword];
    if (seen.has(name)) {
      diagnostics.push({
        level: 'warning',
        component: 'parser',
        message: `${keyword} '${name}' redefined; using the later definition.`,
        loc,
      });
    }
    seen.add(name);
  };

  const aliasDecls = new Map<string, AliasDecl>();
  const sectionDecls = new Map<string, SectionDecl>();
  const formDecls = new Map<string, FormDecl>();
  const pendingCats = new Map<string, CatOperand[]>();
  const channelAutos: Array<{ rhs: string; loc?: SourceLocation }> = [];
  const explicitSeqNames = new Set<string>();

  try {
  for (const stmt of program.body) {
    switch (stmt.nodeType) {
      case 'SongMetaStmt': {
        const val = stmt.value ?? '';
        if (stmt.key === 'tags') {
          const tags = val.split(/[\,\n\r]+/).map(t => t.trim()).filter(Boolean);
          metadata.tags = (metadata.tags || []).concat(tags);
        } else if (stmt.key === 'name') {
          metadata.name = val;
        } else if (stmt.key === 'artist') {
          metadata.artist = val;
        } else if (stmt.key === 'description') {
          metadata.description = val;
        }
        break;
      }
      case 'BpmStmt': {
        topBpm = stmt.bpm;
        break;
      }
      case 'TimeStmt': {
        const t = (stmt as TimeStmt).time;
        topTime = t;
        if (topStepsPerBar === undefined) {
          topStepsPerBar = t;
        }
        diagnostics.push({
          level: 'warning',
          component: 'parser',
          message: '`time` is deprecated; use `stepsPerBar` instead.',
          loc: stmt.loc,
        });
        break;
      }
      case 'StepsPerBarStmt': {
        topStepsPerBar = (stmt as StepsPerBarStmt).stepsPerBar;
        break;
      }
      case 'TicksPerStepStmt': {
        diagnostics.push({
          level: 'warning',
          component: 'parser',
          message: '`ticksPerStep` is deprecated and has no effect; the engine uses a fixed tick resolution.',
          loc: stmt.loc,
        });
        break;
      }
      case 'ScaleStmt': {
        const scale = normalizeScaleDirective((stmt as ScaleStmt).root, (stmt as ScaleStmt).mode, (stmt as ScaleStmt).enforcement);
        if (!scale) {
          diagnostics.push({
            level: 'error',
            component: 'scale-lock',
            message: `Invalid scale directive. Expected: scale <root> <mode> [warn|error|off].`,
            loc: stmt.loc,
          });
          break;
        }
        scaleDirective = scale;
        break;
      }
      case 'VolumeStmt': {
        topVolume = Math.max(0, Math.min(1, (stmt as VolumeStmt).volume));
        break;
      }
      case 'ChipStmt': {
        chipName = stmt.chip;
        chipRegion = stmt.region ? String(stmt.region).toLowerCase() : undefined;
        chipLoc = stmt.loc;
        break;
      }
      case 'ImportStmt': {
        imports.push({ source: stmt.source, loc: stmt.loc });
        break;
      }
      case 'InstStmt': {
        noteDefinition('inst', stmt.name, stmt.loc);
        parseInstRhs(stmt.name, stmt.rhs, insts, stmt.loc);
        break;
      }
      case 'EffectStmt': {
        noteDefinition('effect', stmt.name, stmt.loc);
        // store raw RHS for named effect presets (e.g. `effect wobble = vib:4,6`)
        const rhs = (stmt as any).rhs ? String((stmt as any).rhs).trim() : '';
        if (rhs) effects[stmt.name] = rhs;
        break;
      }
      case 'SubPatStmt': {
        const sp = stmt as SubPatStmt;
        if (subpatterns[sp.name]) {
          diagnostics.push({
            level: 'warning',
            component: 'parser',
            message: `subpat '${sp.name}' redefined; using the later definition.`,
            loc: sp.loc,
          });
        }
        const rows: SubPatternRow[] = (sp.rows || []).map((r) => ({
          empty: r.empty,
          offset: r.offset,
          vol: r.vol,
          jump: r.jump,
          halt: r.halt,
          fx: r.fx,
          timbre: r.timbre,
        }));
        if (rows.length === 0) {
          diagnostics.push({
            level: 'error',
            component: 'parser',
            message: `subpat '${sp.name}' has no rows.`,
            loc: sp.loc,
          });
        }
        subpatterns[sp.name] = { name: sp.name, rows, loc: sp.loc };
        break;
      }
      case 'PatStmt': {
        const { name, tokens } = expandPatternSpec(stmt.name, (stmt as any).rhs, (stmt as any).rhsTokens, stmt.rhsEvents, stmt.loc);
        noteDefinition('pat', name, stmt.loc);
        if (patternEvents && stmt.rhsEvents && stmt.rhsEvents.length > 0) {
          patternEvents[name] = stmt.rhsEvents;
        }
        pats[name] = tokens;
        break;
      }
      case 'AliasStmt': {
        const a = stmt as AliasStmt;
        if (aliasDecls.has(a.name)) {
          diagnostics.push({
            level: 'error',
            component: 'composition',
            message: `alias '${a.name}' redefined.`,
            loc: a.loc,
          });
        }
        aliasDecls.set(a.name, {
          name: a.name,
          items: sequenceItemsFromRaw(a.rhsItems),
          loc: a.loc,
        });
        break;
      }
      case 'SectionStmt': {
        const s = stmt as SectionStmt;
        if (sectionDecls.has(s.name)) {
          diagnostics.push({
            level: 'error',
            component: 'composition',
            message: `section '${s.name}' redefined.`,
            loc: s.loc,
          });
        }
        if (s.beginner && s.beginnerUse && s.beginnerUse.length > 0) {
          sectionDecls.set(s.name, sectionFromBeginnerUse(s.name, s.beginnerUse, s.loc));
        } else {
          sectionDecls.set(s.name, {
            name: s.name,
            loc: s.loc,
            roles: (s.roles || []).map((r) => ({
              role: r.role,
              items: sequenceItemsFromRaw(r.items),
              loc: r.loc,
            })),
          });
        }
        break;
      }
      case 'FormStmt': {
        const f = stmt as FormStmt;
        if (formDecls.has(f.name)) {
          diagnostics.push({
            level: 'error',
            component: 'composition',
            message: `form '${f.name}' redefined.`,
            loc: f.loc,
          });
        }
        formDecls.set(f.name, {
          name: f.name,
          sectionNames: f.sectionNames || [],
          defaults: f.defaults,
          loc: f.loc,
        });
        break;
      }
      case 'SeqStmt': {
        noteDefinition('seq', stmt.name, stmt.loc);
        explicitSeqNames.add(stmt.name);
        if (stmt.catOperands) {
          pendingCats.set(stmt.name, stmt.catOperands);
          sequenceItems[stmt.name] = [];
          seqs[stmt.name] = [];
          break;
        }
        const rhs = stmt.rhs ? stmt.rhs.trim() : '';
        const items = normalizeSeqItems(stmt.rhsItems, rhs, stmt.rhsTokens);
        if (items.length === 0) {
          warn('parser', `sequence '${stmt.name}' has no RHS content (empty). Define patterns after '=' or remove the empty 'seq ${stmt.name} =' line.`);
          seqs[stmt.name] = [];
          break;
        }
        if (sequenceItems) {
          sequenceItems[stmt.name] = items;
        }
        seqs[stmt.name] = materializeSequenceItems(items);
        break;
      }
      case 'ChannelAutoStmt': {
        channelAutos.push({ rhs: (stmt as ChannelAutoStmt).rhs.trim(), loc: stmt.loc });
        break;
      }
      case 'ChannelStmt': {
        channels.push(parseChannelRhs(stmt.channel, stmt.rhs.trim(), pats, stmt.loc));
        break;
      }
      case 'PlayStmt': {
        playNode = parsePlay(stmt.args);
        playLoc = stmt.loc;
        break;
      }
      case 'ErrorStmt': {
        parseErrors.push(parseRecoveryError(stmt as ErrorStmt));
        break;
      }
      default:
        // ignore unhandled top-level stmts (e.g. export)
        break;
    }
  }

  if (chipName === 'gameboy' || !chipName) {
    for (const [name, props] of Object.entries(insts)) {
      const p = props as any;
      if (p.sweep && p.type !== 'pulse1') {
        warn('parser', `Instrument '${name}' has a 'sweep' property but is not type 'pulse1'. Sweep is only supported on Pulse 1.`);
      }

      if (p.type && String(p.type).toLowerCase() === 'wave') {
        const raw = p.volume !== undefined ? p.volume : (p.vol !== undefined ? p.vol : undefined);
        if (raw === undefined) {
          p.volume = 100;
        } else {
          let s = String(raw).trim();
          if (s.endsWith('%')) s = s.slice(0, -1).trim();
          const vNum = parseInt(s, 10);
          if (![0, 25, 50, 100].includes(vNum)) {
            throw new Error(`Invalid wave volume ${raw} for instrument "${name}". Must be 0, 25, 50, or 100`);
          }
          p.volume = vNum;
        }
      }
    }
  }

  // --- Composition expansion (spec 008): alias / cat / section / form / role ---
  if (
    aliasDecls.size > 0 ||
    sectionDecls.size > 0 ||
    formDecls.size > 0 ||
    pendingCats.size > 0 ||
    channelAutos.length > 0 ||
    channels.some((c: any) => c.role || c.formRef)
  ) {
    expandComposition({
      aliases: aliasDecls,
      sections: sectionDecls,
      forms: formDecls,
      pendingCats,
      sequenceItems: sequenceItems || {},
      seqs,
      channels: channels as any,
      channelAutos,
      chip: chipName,
      diagnostics,
      explicitSeqNames,
    });
  }

  // --- Semantic validation pass: populate ast.diagnostics ---
  const diag = (level: ParseDiagnostic['level'], component: string, message: string, loc?: SourceLocation) =>
    diagnostics.push({ level, component, message, loc });

  // Chip name validation — consult the live registry so plugin-registered chips are accepted
  const requestedChip = String(chipName || '').toLowerCase();
  const canonicalChip = requestedChip ? chipRegistry.resolve(requestedChip) : '';
  const registeredChips = chipRegistry.list();
  const chipIsKnown = !chipName || chipRegistry.has(requestedChip);
  if (chipName && !chipIsKnown) {
    diag('error', 'parser', `Unknown chip '${chipName}'. Supported chips: ${registeredChips.join(', ')}.`, chipLoc);
  }
  if (chipRegion) {
    const regionSupportedChips = ['sms', 'nes'];
    if (regionSupportedChips.includes(canonicalChip)) {
      if (chipRegion !== 'ntsc' && chipRegion !== 'pal') {
        const hint = chipRegion === 'ntcs' ? ` Did you mean 'ntsc'?` : '';
        diag('error', 'parser', `Invalid ${canonicalChip.toUpperCase()} region '${chipRegion}'. Valid values: ntsc, pal.${hint}`, chipLoc);
      }
    } else {
      const platformHint = canonicalChip === 'spectrum-128'
        ? ' Use chip cpc or chip amstrad-cpc for the Amstrad CPC platform.'
        : '';
      diag('error', 'parser', `Chip region qualifier '${chipRegion}' is only supported for 'chip sms', 'chip nes', and 'chip famicom'.${platformHint}`, chipLoc);
    }
  }

  // Play flag validation
  const VALID_PLAY_FLAGS = ['auto', 'repeat'];
  for (const flag of (playNode?.flags ?? [])) {
    if (!VALID_PLAY_FLAGS.includes(flag.toLowerCase())) {
      diag('error', 'parser', `'play' has unknown flag '${flag}'. Valid flags: ${VALID_PLAY_FLAGS.join(', ')}.`, playLoc);
    }
  }

  // Resolve inst `subpat=` onto `subpatRows` before plugin validation / lowering.
  for (const [instName, instDef] of Object.entries(insts)) {
    const p = instDef as any;
    const ref = p.subpat;
    if (ref === undefined || ref === null || ref === '') continue;
    const name = String(ref).trim();
    if (!name) continue;
    const def = subpatterns[name];
    if (!def) {
      const level = imports.length > 0 ? 'warning' : 'error';
      diag(
        level,
        'parser',
        `Instrument '${instName}': subpat='${name}' is not defined.`,
        p.__loc,
      );
      continue;
    }
    p.subpat = name;
    p.subpatRows = def.rows.map((r) => ({ ...r }));
  }

  // Instrument type and property validation.
  // When the song targets a registered chip plugin, delegate to its validateInstrument()
  // so the plugin can accept its own types (e.g. 'triangle', 'dmc' for NES) and
  // known properties (e.g. sweep_en, noise_period) without false warnings.
  // Skip entirely when `chip` is unknown — otherwise we fall back to Game Boy rules and
  // flood the editor with misleading instrument errors (e.g. NES triangle → unknown type).
  const activePlugin = chipIsKnown && chipName ? chipRegistry.get(requestedChip) : undefined;

  const VALID_INST_TYPES = ['pulse1', 'pulse2', 'wave', 'noise'];
  const INST_COMMON_PROPS = new Set([
    'type', 'volume', 'length', 'gm', 'note', 'env', 'envelope', 'speed', 'pan',
    'pitch_env', 'vol_env', 'duty_env', 'arp_env', 'subpat', 'uge_note',
  ]);
  const INST_TYPE_PROPS: Record<string, Set<string>> = {
    pulse1: new Set(['duty', 'sweep', 'width']),
    pulse2: new Set(['duty', 'width']),
    wave:   new Set(['wave']),
    noise:  new Set(['width', 'divisor', 'shift', 'lfsr']),
  };
  if (chipIsKnown) for (const [instName, instDef] of Object.entries(insts)) {
    const p = instDef as any;
    const instLoc: SourceLocation | undefined = p.__loc;
    const type: string | undefined = p.type;

    if (activePlugin) {
      // Delegate fully to the plugin — it knows its own valid types and properties
      const errors = activePlugin.validateInstrument(p as any);
      const subpatName = typeof p.subpat === 'string' ? String(p.subpat).trim() : '';
      const subpatMayComeFromImport = imports.length > 0 && !!subpatName && !subpatterns[subpatName];
      for (const e of errors) {
        // Parser already warned that subpat= is not in this file. Plugin "not resolved"
        // errors are the same fact before import bind; drop the duplicates. After
        // resolveImports, CLI/Desktop omit the leftover warning if the table bound.
        if (subpatMayComeFromImport && e.field === 'subpat') continue;
        // Type errors are hard errors; property errors are warnings (keep parity with GB behaviour)
        const level = e.field === 'type' ? 'error' : 'warning';
        diag(level, 'parser', `Instrument '${instName}': ${e.message}`, instLoc);
      }
      if (requestedChip === 'sms' && p.pan !== undefined) {
        diag(
          'warning',
          'parser',
          `Instrument '${instName}': plain 'pan' on 'chip sms' targets Game Gear stereo routing semantics. Prefer 'chip gg' or 'chip gamegear' for stereo-authored songs.`,
          instLoc,
        );
      }
    } else {
      // Fallback: built-in Game Boy validation
      const typeKey = type ? String(type).toLowerCase() : '';
      const allowedProps = new Set([
        ...INST_COMMON_PROPS,
        ...(INST_TYPE_PROPS[typeKey] ?? []),
      ]);
      if (type && !VALID_INST_TYPES.includes(String(type).toLowerCase())) {
        diag('error', 'parser', `Instrument '${instName}': unknown type '${type}'. Valid types: ${VALID_INST_TYPES.join(', ')}.`, instLoc);
      }
      for (const key of Object.keys(p)) {
        if (key === '__loc' || key === 'subpatRows') continue;
        const bare = key.includes(':') ? key.split(':').pop()! : key;
        if (!allowedProps.has(bare.toLowerCase())) {
          diag('warning', 'parser', `Instrument '${instName}': unknown property '${key}'.`, instLoc);
        }
      }
    }
  }

  // Song-level plugin validation (shared hardware resources).
  // Deferred when imports are present — merged instruments are validated post-import.
  if (activePlugin?.validateSong && imports.length === 0) {
    const songAst = {
      pats,
      insts,
      seqs,
      channels,
      bpm: topBpm,
      chip: chipName,
      chipRegion,
      time: topTime,
      stepsPerBar: topStepsPerBar,
      effects: Object.keys(effects).length ? effects : undefined,
      patternEvents,
      sequenceItems,
    };
    for (const e of activePlugin.validateSong({ instruments: insts, song: songAst as any })) {
      diag('warning', activePlugin.name || 'plugin', e.message);
    }
  }

  // Channel validation: detect and report duplicate channel IDs, then deduplicate
  {
    const channelIdsSeen = new Set<number>();
    const duplicateChannelIds = new Set<number>();
    for (const ch of channels) {
      if (channelIdsSeen.has(ch.id)) {
        duplicateChannelIds.add(ch.id);
      } else {
        channelIdsSeen.add(ch.id);
      }
    }
    if (duplicateChannelIds.size > 0) {
      // Emit an error for each duplicate occurrence (all after the first)
      const seenForError = new Set<number>();
      for (const ch of channels) {
        if (duplicateChannelIds.has(ch.id)) {
          if (seenForError.has(ch.id)) {
            diag('error', 'parser', `Duplicate channel ${ch.id}: each channel ID may only be declared once. Remove the extra declaration.`, ch.loc);
          } else {
            seenForError.add(ch.id);
          }
        }
      }
      // Keep only the first occurrence of each channel ID so downstream panels
      // don't render multiple controls for the same channel
      const seen = new Set<number>();
      const deduped = channels.filter(ch => {
        if (seen.has(ch.id)) return false;
        seen.add(ch.id);
        return true;
      });
      channels.splice(0, channels.length, ...deduped);
    }
  }

  // Channel validation: missing inst, unknown inst reference, missing seq/pat, unknown seq/pat reference
  for (const ch of channels) {
    const chLoc = ch.loc;
    const chAny = ch as any;
    if (!ch.inst) {
      diag('error', 'parser', `Channel ${ch.id}: no instrument assigned -- check for a typo in 'inst <name>'.`, chLoc);
    } else if (!insts[ch.inst]) {
      // Downgrade to a warning when imports are present: the instrument may be
      // supplied by an import that hasn't been resolved yet.
      const instDiagLevel = imports.length > 0 ? 'warning' : 'error';
      diag(instDiagLevel, 'parser', `Channel ${ch.id}: instrument '${ch.inst}' is not defined.`, chLoc);
    }
    const hasSeqSpec = chAny.seqSpecTokens && (chAny.seqSpecTokens as string[]).length > 0;
    const hasPat = ch.pat !== undefined;
    if (!hasSeqSpec && !hasPat) {
      diag('error', 'parser', `Channel ${ch.id}: no sequence or pattern assigned -- check for a typo in 'seq <name>'.`, chLoc);
    } else {
      // Check that each referenced seq/pat name exists
      const rawTokens: string[] = hasSeqSpec ? (chAny.seqSpecTokens as string[]) : [];
      if (rawTokens.length === 0 && typeof ch.pat === 'string') rawTokens.push(...ch.pat.split(/[\s,]+/));
      for (const tok of rawTokens) {
        const base = tok.split(':')[0].trim().replace(/\s*\*\s*\d+$/, '');
        if (base && !seqs[base] && !pats[base]) {
          diag('error', 'parser', `Channel ${ch.id}: sequence/pattern '${base}' is not defined.`, chLoc);
        }
      }
    }
    const chAnyWithLock = ch as any;
    const rawLock = chAnyWithLock.lockRaw ?? chAnyWithLock.lock;
    if (rawLock) {
      const normalized = normalizeLock(rawLock);
      if (!normalized) {
        diag('error', 'scale-lock', `Channel ${ch.id}: unknown lock '${rawLock}'. Valid locks: scale, root+fifth, chord, chord7, octaves.`, chLoc);
        delete chAnyWithLock.lockRaw;
        delete chAnyWithLock.lock;
      } else {
        chAnyWithLock.lock = normalized;
      }
      if (!scaleDirective) {
        diag('error', 'scale-lock', `Channel ${ch.id}: lock requires a scale declaration.`, chLoc);
      }
    }
  }

  // Pattern token validation: flag unrecognised tokens that are not notes/rests/inst-refs
  //   kind:'token' is the grammar's catch-all Identifier fallback — a plain word that matched
  //   nothing more specific.  If it isn't a note, a known inst/seq/pat name, or a transform
  //   call / effect reference, it is almost certainly a typo.
  const NOTE_RE = /^[A-Ga-g][#b]?-?[0-9]+$/;
  // Tokens produced by IdentWithCall (e.g. oct(-1)) or IdentWithEffects (e.g. name<vib>)
  // always contain '(' or '<', so a plain identifier with neither is the risky case.
  const isCallOrEffect = (v: string) => v.includes('(') || v.includes('<');
  if (patternEvents) {
    // Built-in inline effect names (generic handlers in effects/index.ts plus the
    // baked macro effects). Kept here to avoid importing audio code into the
    // parser; compared case-insensitively. Update if new effects are registered.
    const BUILTIN_EFFECT_NAMES = new Set<string>([
      'pan', 'vib', 'port', 'arp', 'pitch_env', 'volslide', 'trem',
      'cut', 'retrig', 'bend', 'sweep', 'echo',
      'vol_env', 'arp_env', 'noise_rate_env',
    ]);
    // Effects contributed by the active chip plugin (e.g. NES-specific effects).
    const chipEffectNames = new Set<string>();
    const pluginEffects = (activePlugin as any)?.effects;
    if (pluginEffects) for (const k of Object.keys(pluginEffects)) chipEffectNames.add(k.toLowerCase());

    // A named inline effect `NOTE<name>` only works if `name` is a defined
    // `effect name = ...` preset, a built-in, or a chip effect. Parametric
    // forms like `<vib:3,5>` carry their own args and reference a built-in type.
    const isEffectTypeKnown = (type: string): boolean => {
      if (!type) return true;
      if (Object.prototype.hasOwnProperty.call(effects, type)) return true;
      const lower = type.toLowerCase();
      return BUILTIN_EFFECT_NAMES.has(lower) || chipEffectNames.has(lower);
    };
    const unknownEffectTypes = (body: string): string[] => {
      if (!body || !body.trim()) return [];
      const parsed = parseEffectsInline(body);
      return parsed.effects
        .map((e) => e.type)
        .filter((type) => !isEffectTypeKnown(type));
    };
    const validateEffectBodies = (patName: string, bodies: string[] | undefined, loc: any): void => {
      if (!bodies || bodies.length === 0) return;
      // Skip when the chip is unknown (rules fall back to Game Boy and could misfire).
      // Imported `effect` presets are filtered after resolveImports (same as instruments).
      if (!chipIsKnown) return;
      for (const body of bodies) {
        for (const head of unknownEffectTypes(body)) {
          diag('warning', 'parser', `Pattern '${patName}': effect '${head}' is not defined and will be ignored — add an 'effect ${head} = ...' definition, or use a built-in inline effect such as <vib:3,5>.`, loc);
        }
      }
    };

    for (const [patName, events] of Object.entries(patternEvents)) {
      for (const ev of events) {
        if (!ev) continue;
        // Validate inline effects on note events, e.g. `C5<leadVib>`.
        if (ev.kind === 'note' && (ev as any).effects) {
          validateEffectBodies(patName, (ev as any).effects as string[], ev.loc);
        }
        if (ev.kind !== 'token') continue;
        const val = ev.value;
        // Validate inline effects embedded in an identifier token, e.g. `snare<foo>`.
        if (val && val.includes('<')) {
          const bodies = [...val.matchAll(/<([^>]*)>/g)].map((mm) => mm[1]);
          validateEffectBodies(patName, bodies, ev.loc);
        }
        if (!val || isCallOrEffect(val)) continue;
        // It's a plain identifier — valid if it's a note, rest char, or a known name
        if (NOTE_RE.test(val)) continue;
        if (val === '.' || val === '_' || val === '-') continue;
        if (insts[val] || pats[val] || seqs[val]) continue;
        // Skip when imports are present: the token may be a valid instrument
        // name that will be introduced by import resolution.
        if (imports.length > 0) continue;
        diag('warning', 'parser', `Pattern '${patName}': unknown token '${val}' — not a valid note, rest, or defined name.`, ev.loc);
      }
    }
  }

  // Sequence item reference validation: check each item name exists as a seq or pat
  for (const [seqName, items] of Object.entries(sequenceItems ?? {})) {
    for (const item of items) {
      const base = item.name.split(':')[0].trim().replace(/\s*\*\s*\d+$/, '');
      if (base && !seqs[base] && !pats[base]) {
        diag('error', 'parser', `Sequence '${seqName}': pattern/sequence '${base}' is not defined.`, item.loc);
      }
    }
  }

  validateUnknownSequenceTransforms(diag, sequenceItems, channels, effects);
  if (scaleDirective) {
    diagnostics.push(...validateScaleLocks({
      pats,
      insts,
      seqs,
      channels,
      patternEvents,
      sequenceItems,
      scale: scaleDirective,
    } as AST));
  }
  for (const ch of channels as any[]) {
    delete ch.channelRhs;
    delete ch.lockRaw;
  }
  } catch (e: any) {
    const loc = toSourceLocation((e as any)?.location ?? (e as any)?.loc);
    parseErrors.push({
      message: (e as any)?.message ?? String(e),
      loc,
      type: 'recovery',
    });
  }

  const includeStructured = true;

  const ast: AST = { pats, insts, seqs, channels, bpm: topBpm, chip: chipName, chipRegion, volume: topVolume, play: playNode, metadata,
    time: topTime, stepsPerBar: topStepsPerBar };
  if (scaleDirective) ast.scale = scaleDirective;
  if (diagnostics.length > 0) ast.diagnostics = diagnostics;
  if (Object.keys(effects).length) (ast as any).effects = effects;
  if (Object.keys(subpatterns).length) ast.subpatterns = subpatterns;
  if (imports.length > 0) ast.imports = imports;
  if (aliasDecls.size > 0) {
    ast.aliases = {};
    for (const [name, a] of aliasDecls) {
      ast.aliases[name] = { items: a.items, loc: a.loc };
    }
  }
  if (sectionDecls.size > 0) {
    ast.sections = {};
    for (const [name, s] of sectionDecls) {
      ast.sections[name] = { roles: s.roles, loc: s.loc };
    }
  }
  if (formDecls.size > 0) {
    ast.forms = {};
    for (const [name, f] of formDecls) {
      ast.forms[name] = { sectionNames: f.sectionNames, defaults: f.defaults, loc: f.loc };
    }
  }
  if (includeStructured) {
    if (patternEvents) ast.patternEvents = patternEvents;
    if (sequenceItems) ast.sequenceItems = sequenceItems;
  }

  log.debug('Parse complete', {
    patterns: Object.keys(pats).length,
    sequences: Object.keys(seqs).length,
    instruments: Object.keys(insts).length,
    channels: channels.length,
    imports: imports.length,
  });

  if (parseErrors.length > 0) {
    log.warn(`Parsed with ${parseErrors.length} error(s): ${Object.keys(pats).length} patterns, ${Object.keys(seqs).length} sequences, ${Object.keys(insts).length} instruments`);
  } else {
    log.info(`Parsed successfully: ${Object.keys(pats).length} patterns, ${Object.keys(seqs).length} sequences, ${Object.keys(insts).length} instruments`);
  }

  return { ast, errors: parseErrors, hasErrors: parseErrors.length > 0 };
}
