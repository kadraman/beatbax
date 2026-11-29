/**
 * New-pattern naming and placement for the tracker (spec 105).
 * A new `pat` is appended, then referenced at the end of the chosen channel's
 * classic `seq` or `pat` list. Repeats and groups on that statement stay as written.
 * A channel that gets its patterns from `section` / `form` takes the new name on its
 * role line in one section, or in a new section added to the form (spec 105 FR-013).
 */

import type { AST } from '@beatbax/engine';
import { listStatementSpans, type StatementSpan } from '@beatbax/engine/parser';
import { appendPattern, lineColToOffset } from './pattern-editor-model.js';
import { seqTokenBase } from './preview-channel-resolve.js';
import { inspectSequenceTarget } from './sequence-editor-writeback.js';

/** Where a channel that is driven by `section` / `form` can take a new pattern. */
export interface NewPatternFormInfo {
  /** Section role this channel plays (`mel`, `harm`, …). */
  role: string;
  /** Form that lists this channel's sections, or null when the song has none. */
  formName: string | null;
  /** Sections that define the role, in form order. */
  sections: string[];
  /** Section names in the form, in order. Used for the position choice. */
  formSections: string[];
  /** Free section name for a new section (`part`, `part2`, …). */
  suggestedSectionName: string;
  /** A new section must name every role; false when some role has nothing to repeat. */
  canCreateSection: boolean;
  newSectionBlockedReason?: string;
  /** Roles other than this channel's, with the pattern a new section repeats on each. */
  otherRoles: Array<{ role: string; pattern: string | null }>;
}

export interface NewPatternChannel {
  id: number;
  inst: string | null;
  /** `1 · lead`, or `Channel 3` when the channel has no instrument. */
  label: string;
  suggestedName: string;
  /** Set when the channel gets its patterns from sections and a form. */
  form: NewPatternFormInfo | null;
}

/** Where to put the new pattern on a section-driven channel. */
export type PatternPlacement =
  | { kind: 'existing-section'; section: string }
  | {
      kind: 'new-section';
      sectionName: string;
      /** 0 = before the first section in the form, `formSections.length` = after the last. */
      formIndex: number;
    };

export interface PatternCreateNotice {
  /** Short result, for example that the pattern exists but is not on the timeline. */
  title: string;
  /** What to do next. */
  detail: string;
}

export interface CreatePatternOnChannelResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
  patternName: string;
  /** True when the new name was added to that channel's arrangement. */
  placed: boolean;
  /** Other channels that play the same `seq`, excluding the one just edited. */
  alsoOnChannels: number[];
  /** Set when the author should be told something after a successful create. */
  notice?: PatternCreateNotice;
}

type ChannelLike = {
  id?: unknown;
  inst?: unknown;
  seqSpecTokens?: unknown;
};

function existingPatternNames(source: string): string[] {
  const names: string[] = [];
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'pat') names.push(span.name);
  }
  return names;
}

function identifierStem(raw: string): string | null {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]/g, '').replace(/^[^A-Za-z_]+/, '');
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(cleaned)) return null;
  return cleaned;
}

/** Stem used before `_pat`: `lead_pat`, `lead2_pat`, `lead_alt_pat`, or `phrase_a`. */
export function patternNameStem(name: string): string | null {
  const base = seqTokenBase(name);
  if (!base) return null;
  if (base.endsWith('_pat')) {
    const stem = base.slice(0, -4).replace(/_alt$/i, '').replace(/\d+$/, '').replace(/_+$/, '');
    return identifierStem(stem);
  }
  const stem = base.replace(/_alt$/i, '').replace(/_[a-z]$/i, '').replace(/\d+$/, '').replace(/_+$/, '');
  return identifierStem(stem);
}

/** First free `stem_pat`, then `stem2_pat`, `stem3_pat`, … */
export function suggestPatternName(stem: string, existing: Iterable<string>): string {
  const taken = new Set(existing);
  const base = `${stem}_pat`;
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${stem}${n}_pat`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${stem}_${taken.size}_pat`;
}

function channelList(ast: AST | null): ChannelLike[] {
  const channels = ast?.channels;
  if (!Array.isArray(channels)) return [];
  return channels as ChannelLike[];
}

function patternsOnChannel(ast: AST, channel: ChannelLike): string[] {
  const tokens = Array.isArray(channel.seqSpecTokens) ? channel.seqSpecTokens.map((token) => String(token)) : [];
  const seqs = ast.seqs ?? {};
  const names: string[] = [];
  const seenSeq = new Set<string>();

  const walk = (token: string, depth: number): void => {
    const base = seqTokenBase(token);
    if (!base || depth > 8) return;
    if (Object.prototype.hasOwnProperty.call(seqs, base) && !seenSeq.has(base)) {
      seenSeq.add(base);
      const items = seqs[base];
      if (Array.isArray(items)) {
        for (const item of items) walk(String(item), depth + 1);
      }
      return;
    }
    names.push(base);
  };

  for (const token of tokens) walk(token, 0);
  return names;
}

function stemForChannel(inst: string | null, patternNames: string[], channelId: number): string {
  const counts = new Map<string, number>();
  for (const name of patternNames) {
    const stem = patternNameStem(name);
    if (!stem) continue;
    counts.set(stem, (counts.get(stem) ?? 0) + 1);
  }
  let best: string | null = null;
  let bestCount = 0;
  let tie = false;
  for (const [stem, count] of counts) {
    if (count > bestCount) {
      best = stem;
      bestCount = count;
      tie = false;
    } else if (count === bestCount) {
      tie = true;
    }
  }
  if (best && !tie) return best;
  if (inst) {
    const fromInst = identifierStem(inst);
    if (fromInst) return fromInst;
  }
  if (best) return best;
  return `ch${channelId}`;
}

export function listNewPatternChannels(source: string, ast: AST | null): NewPatternChannel[] {
  const existing = existingPatternNames(source);
  const channels = channelList(ast)
    .filter((channel): channel is ChannelLike & { id: number } => typeof channel.id === 'number')
    .sort((a, b) => a.id - b.id);
  if (!ast) return [];
  return channels.map((channel) => {
    const inst = typeof channel.inst === 'string' && channel.inst.length > 0 ? channel.inst : null;
    const stem = stemForChannel(inst, patternsOnChannel(ast, channel), channel.id);
    return {
      id: channel.id,
      inst,
      label: inst ? `${channel.id} · ${inst}` : `Channel ${channel.id}`,
      suggestedName: suggestPatternName(stem, existing),
      form: formInfoForChannel(ast, channel.id),
    };
  });
}

function appendNameToSpan(source: string, loc: StatementSpan['loc'], patternName: string): string {
  const start = lineColToOffset(source, loc.start.line, loc.start.column);
  const end = lineColToOffset(source, loc.end.line, loc.end.column);
  const text = source.slice(start, end);
  const hash = text.indexOf('#');
  const code = hash >= 0 ? text.slice(0, hash) : text;
  const comment = hash >= 0 ? text.slice(hash) : '';
  const trimmedCode = code.replace(/\s+$/, '');
  const rebuilt = comment
    ? `${trimmedCode} ${patternName} ${comment.trimStart()}`
    : `${trimmedCode} ${patternName}`;
  const after = source.slice(end);
  const glue = !comment && /^#|^\/\//.test(after) ? ' ' : '';
  return source.slice(0, start) + rebuilt + glue + after;
}

function englishList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} or ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, or ${items[items.length - 1]}`;
}

function roleForChannel(ast: AST, channelId: number): string | null {
  const channel = ast.channels.find((item) => item.id === channelId) as {
    role?: string;
    seqSpecTokens?: string[];
  } | undefined;
  if (!channel) return null;
  if (typeof channel.role === 'string' && channel.role.length > 0) return channel.role;
  const tokens = Array.isArray(channel.seqSpecTokens) ? channel.seqSpecTokens.map((token) => String(token)) : [];
  const sections = ast.sections ?? {};
  for (const token of tokens) {
    const base = seqTokenBase(token);
    for (const [sectionName, section] of Object.entries(sections)) {
      for (const entry of section.roles ?? []) {
        if (base === `${sectionName}_${entry.role}`) return entry.role;
      }
    }
  }
  return null;
}

function sectionsForRole(ast: AST, role: string): string[] {
  const ordered = Object.values(ast.forms ?? {}).flatMap((form) => form.sectionNames ?? []);
  const names = ordered.length > 0 ? ordered : Object.keys(ast.sections ?? {});
  const found: string[] = [];
  for (const name of names) {
    if (found.includes(name)) continue;
    if (ast.sections?.[name]?.roles?.some((entry) => entry.role === role)) found.push(name);
  }
  return found;
}

/** What to tell the author when a new pattern cannot be inserted into a section-driven channel. */
export function compositionPlacementNotice(
  patternName: string,
  channelId: number,
  ast: AST | null,
): PatternCreateNotice {
  const title = `Created ${patternName}. It is not on the timeline yet.`;
  const role = ast ? roleForChannel(ast, channelId) : null;
  if (!role) {
    return {
      title,
      detail: `Channel ${channelId} is filled by the song sections, not a seq line. Add ${patternName} in the section that plays that channel.`,
    };
  }
  const sections = ast ? sectionsForRole(ast, role) : [];
  const where = sections.length > 0
    ? ` in ${englishList(sections.map((name) => `section ${name}`))}`
    : '';
  return {
    title,
    detail: `Channel ${channelId} plays the ${role} role. Add ${patternName} on the ${role} line${where}. In a section block that line is \`${role} = …\`. In \`section name use …\`, put it in the ${role} slot.`,
  };
}

type SectionMap = NonNullable<AST['sections']>;

function channelSectionNames(ast: AST, channelId: number, role: string): string[] {
  const channel = ast.channels.find((item) => item.id === channelId) as { seqSpecTokens?: string[] } | undefined;
  const tokens = Array.isArray(channel?.seqSpecTokens) ? channel.seqSpecTokens.map((token) => String(token)) : [];
  const names: string[] = [];
  for (const token of tokens) {
    const base = seqTokenBase(token);
    for (const sectionName of Object.keys(ast.sections ?? {})) {
      if (base === `${sectionName}_${role}` && !names.includes(sectionName)) names.push(sectionName);
    }
  }
  return names;
}

/** The form that lists this channel's sections, falling back to the only form in the song. */
function formForChannel(
  ast: AST,
  channelId: number,
  role: string,
): { name: string; sectionNames: string[]; loc?: StatementSpan['loc'] } | null {
  const forms = Object.entries(ast.forms ?? {});
  if (forms.length === 0) return null;
  const used = channelSectionNames(ast, channelId, role);
  const match = forms.find(([, form]) => used.some((name) => (form.sectionNames ?? []).includes(name)))
    ?? forms[0];
  return { name: match[0], sectionNames: [...(match[1].sectionNames ?? [])], loc: match[1].loc };
}

function allRolesInOrder(sections: SectionMap): string[] {
  const roles: string[] = [];
  for (const section of Object.values(sections)) {
    for (const entry of section.roles ?? []) {
      if (!roles.includes(entry.role)) roles.push(entry.role);
    }
  }
  return roles;
}

/** Name of the last pattern on `role`, looking at the form's sections from the end first. */
function lastPatternOnRole(sections: SectionMap, role: string, formSections: string[]): string | null {
  const order = [
    ...[...formSections].reverse(),
    ...Object.keys(sections).reverse(),
  ];
  for (const name of order) {
    const entry = sections[name]?.roles?.find((item) => item.role === role);
    const last = entry?.items?.[entry.items.length - 1];
    if (last && last.name) return last.name;
  }
  return null;
}

function suggestSectionName(ast: AST, roles: string[]): string {
  const sections = ast.sections ?? {};
  const taken = (candidate: string): boolean =>
    candidate in sections
    || roles.some((role) => {
      const generated = `${candidate}_${role}`;
      return generated in (ast.seqs ?? {}) || generated in (ast.sequenceItems ?? {});
    });
  if (!taken('part')) return 'part';
  for (let n = 2; n < 1000; n++) {
    if (!taken(`part${n}`)) return `part${n}`;
  }
  return `part_${Object.keys(sections).length + 1}`;
}

function formInfoForChannel(ast: AST, channelId: number): NewPatternFormInfo | null {
  const sections = ast.sections;
  if (!sections || Object.keys(sections).length === 0) return null;
  const role = roleForChannel(ast, channelId);
  if (!role) return null;
  const form = formForChannel(ast, channelId, role);
  const formSections = form?.sectionNames ?? [];
  const ordered = formSections.length > 0 ? formSections : Object.keys(sections);
  const withRole: string[] = [];
  for (const name of ordered) {
    if (withRole.includes(name)) continue;
    if (sections[name]?.roles?.some((entry) => entry.role === role)) withRole.push(name);
  }
  if (withRole.length === 0) return null;

  const roles = allRolesInOrder(sections);
  const otherRoles = roles
    .filter((item) => item !== role)
    .map((item) => ({ role: item, pattern: lastPatternOnRole(sections, item, formSections) }));
  let blocked: string | undefined;
  if (!form) blocked = 'This song has no form, so there is no place to list a new section.';
  else if (!form.loc) blocked = `Form ${form.name} cannot be located in the editor.`;
  else {
    const missing = otherRoles.find((item) => item.pattern === null);
    if (missing) blocked = `A new section needs a pattern on every role, and ${missing.role} has none to repeat.`;
  }
  return {
    role,
    formName: form?.name ?? null,
    sections: withRole,
    formSections,
    suggestedSectionName: suggestSectionName(ast, roles),
    canCreateSection: blocked === undefined,
    newSectionBlockedReason: blocked,
    otherRoles,
  };
}

interface TextEdit {
  start: number;
  end: number;
  text: string;
}

function applyEdits(source: string, edits: TextEdit[]): string {
  let out = source;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, edit.start) + edit.text + out.slice(edit.end);
  }
  return out;
}

function rangeOf(source: string, loc: StatementSpan['loc']): { start: number; end: number } {
  return {
    start: lineColToOffset(source, loc.start.line, loc.start.column),
    end: lineColToOffset(source, loc.end.line, loc.end.column),
  };
}

function lineStartOf(source: string, offset: number): number {
  if (offset <= 0) return 0;
  return source.lastIndexOf('\n', offset - 1) + 1;
}

/** One shape for both outcomes so callers need no type narrowing. */
interface FormPlacement {
  ok: boolean;
  nextSource: string;
  notice?: PatternCreateNotice;
  reason?: string;
}

function placementFailed(reason: string): FormPlacement {
  return { ok: false, nextSource: '', reason };
}

/** Add `patternName` to the end of `role` inside one section, rewriting `section … use` as a block. */
function placeInExistingSection(
  source: string,
  ast: AST,
  info: NewPatternFormInfo,
  channelId: number,
  patternName: string,
  sectionName: string,
): FormPlacement {
  if (!info.sections.includes(sectionName)) {
    return placementFailed(`Section ${sectionName} does not have a ${info.role} line.`);
  }
  const section = ast.sections?.[sectionName];
  if (!section?.loc) {
    return placementFailed(`Section ${sectionName} cannot be located in the editor.`);
  }
  const { start, end } = rangeOf(source, section.loc);
  const text = source.slice(start, end);
  const isUse = /^section\s+[A-Za-z_][A-Za-z0-9_-]*\s+use\b/.test(text);
  let nextSource: string;
  let rewrote = false;

  if (isUse) {
    const hash = text.search(/#|\/\//);
    const code = hash >= 0 ? text.slice(0, hash) : text;
    const comment = hash >= 0 ? text.slice(hash).trim() : '';
    const names = code.replace(/^section\s+\S+\s+use\s+/, '').trim().split(/\s+/).filter(Boolean);
    const roles = (section.roles ?? []).map((entry) => entry.role);
    if (names.length !== roles.length || !roles.includes(info.role)) {
      return placementFailed(`Section ${sectionName} could not be rewritten as a block.`);
    }
    const lines = roles.map((role, i) => `  ${role} = ${names[i]}${role === info.role ? ` ${patternName}` : ''}`);
    const block = `section ${sectionName} {\n${lines.join('\n')}\n}${comment ? ` ${comment}` : ''}`;
    nextSource = source.slice(0, start) + block + source.slice(end);
    rewrote = true;
  } else {
    const entry = section.roles?.find((item) => item.role === info.role);
    if (!entry?.loc) {
      return placementFailed(`Section ${sectionName} does not have a ${info.role} line.`);
    }
    const roleEnd = rangeOf(source, entry.loc).end;
    nextSource = source.slice(0, roleEnd) + ` ${patternName}` + source.slice(roleEnd);
  }

  return {
    ok: true,
    nextSource,
    notice: {
      title: `Created ${patternName}. Added to section ${sectionName}.`,
      detail: `It is on the ${info.role} line only (channel ${channelId}), so that role is now a different length from the other roles in ${sectionName}, and later sections on channel ${channelId} start at a different time. Add matching patterns on the other lines if you want them to stay lined up.${rewrote ? ` The one-line "section ${sectionName} use …" was rewritten as a section block with the same patterns.` : ''}`,
    },
  };
}

/** Split `a > b, c` into names and the separators between them. */
function parseFormList(listText: string): { names: string[]; seps: string[] } {
  const names: string[] = [];
  const seps: string[] = [];
  const re = /([A-Za-z_][A-Za-z0-9_-]*)|([ \t]*[,>][ \t]*)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(listText)) !== null) {
    if (match[1]) names.push(match[1]);
    else if (match[2]) seps.push(match[2]);
  }
  return { names, seps };
}

/** Add a section made of the new pattern on this role and a repeat of the last pattern on every other role. */
function placeInNewSection(
  source: string,
  ast: AST,
  info: NewPatternFormInfo,
  channelId: number,
  patternName: string,
  sectionName: string,
  formIndex: number,
): FormPlacement {
  if (!info.canCreateSection) {
    return placementFailed(info.newSectionBlockedReason ?? 'A new section cannot be added here.');
  }
  const name = sectionName.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) {
    return placementFailed('Use a section name that starts with a letter or underscore.');
  }
  const roles = allRolesInOrder(ast.sections ?? {});
  if (name in (ast.sections ?? {})) {
    return placementFailed(`Section '${name}' already exists.`);
  }
  const clash = roles.find((role) => {
    const generated = `${name}_${role}`;
    return generated in (ast.seqs ?? {}) || generated in (ast.sequenceItems ?? {});
  });
  if (clash) {
    return placementFailed(`'${name}_${clash}' is already a sequence name. Pick another section name.`);
  }
  const form = formForChannel(ast, channelId, info.role);
  if (!form?.loc) {
    return placementFailed(info.newSectionBlockedReason ?? 'The form cannot be located in the editor.');
  }

  const formRange = rangeOf(source, form.loc);
  const formText = source.slice(formRange.start, formRange.end);
  const head = /^form\s+[A-Za-z_][A-Za-z0-9_-]*\s*=\s*/.exec(formText);
  if (!head) {
    return placementFailed(`Form ${form.name} could not be read.`);
  }
  const afterHead = formText.slice(head[0].length);
  const lineEnd = afterHead.search(/\n|#|\/\//);
  const listText = (lineEnd >= 0 ? afterHead.slice(0, lineEnd) : afterHead).replace(/\s+$/, '');
  const { names, seps } = parseFormList(listText);
  if (names.length === 0) {
    return placementFailed(`Form ${form.name} could not be read.`);
  }
  const index = Math.max(0, Math.min(formIndex, names.length));
  const sep = seps[Math.min(index, seps.length - 1)] ?? ', ';
  const nextNames = [...names.slice(0, index), name, ...names.slice(index)];
  const nextSeps = [...seps.slice(0, Math.min(index, seps.length)), sep, ...seps.slice(Math.min(index, seps.length))];
  let rebuilt = nextNames[0];
  for (let i = 1; i < nextNames.length; i++) rebuilt += nextSeps[i - 1] + nextNames[i];

  const listStart = formRange.start + head[0].length;
  const listEnd = listStart + listText.length;
  const repeats = new Map(info.otherRoles.map((item) => [item.role, item.pattern] as const));
  const lines = roles.map((role) => `  ${role} = ${role === info.role ? patternName : repeats.get(role)}`);
  const block = `section ${name} {\n${lines.join('\n')}\n}\n\n`;

  const nextSource = applyEdits(source, [
    { start: listStart, end: listEnd, text: rebuilt },
    { start: lineStartOf(source, formRange.start), end: lineStartOf(source, formRange.start), text: block },
  ]);

  const where = index === 0
    ? 'at the start'
    : index >= names.length
      ? 'at the end'
      : `after ${names[index - 1]}`;
  const repeated = info.otherRoles
    .map((item) => `${item.role} repeats ${item.pattern}`)
    .join(', ');
  return {
    ok: true,
    nextSource,
    notice: {
      title: `Created ${patternName} in new section ${name}.`,
      detail: `Section ${name} was added to form ${form.name} ${where}. ${info.role} plays ${patternName}${repeated ? `; ${repeated}` : ''}.`,
    },
  };
}

function createdOnly(
  nextSource: string,
  patternName: string,
  notice?: PatternCreateNotice,
): CreatePatternOnChannelResult {
  return {
    ok: true,
    reason: notice?.detail,
    nextSource,
    patternName,
    placed: false,
    alsoOnChannels: [],
    notice,
  };
}

/**
 * Append `pat name = .` and, when `channelId` is a classic channel, add that
 * name at the end of the channel's sequence or `pat` list.
 */
export function createPatternOnChannel(
  source: string,
  ast: AST | null,
  name: string,
  channelId: number | null,
  placement?: PatternPlacement,
): CreatePatternOnChannelResult {
  const created = appendPattern(source, name);
  if (!created.ok) {
    return {
      ok: false,
      reason: created.reason,
      nextSource: source,
      patternName: created.patternName,
      placed: false,
      alsoOnChannels: [],
    };
  }
  if (channelId == null || !ast) {
    return createdOnly(created.nextSource, created.patternName);
  }

  const channelModel = inspectSequenceTarget(created.nextSource, ast, { kind: 'channel', channelId });
  if (channelModel.readOnly || !channelModel.span || !channelModel.channelListKeyword) {
    const composition = !channelModel.span || channelModel.readOnlyReason?.includes('composition') || channelModel.readOnlyReason?.includes('channel auto');
    const info = composition ? formInfoForChannel(ast, channelId) : null;
    if (info && placement) {
      const placed = placement.kind === 'existing-section'
        ? placeInExistingSection(created.nextSource, ast, info, channelId, created.patternName, placement.section)
        : placeInNewSection(
            created.nextSource,
            ast,
            info,
            channelId,
            created.patternName,
            placement.sectionName,
            placement.formIndex,
          );
      if (!placed.ok) {
        return {
          ok: false,
          reason: placed.reason,
          nextSource: source,
          patternName: created.patternName,
          placed: false,
          alsoOnChannels: [],
        };
      }
      return {
        ok: true,
        nextSource: placed.nextSource,
        patternName: created.patternName,
        placed: true,
        alsoOnChannels: [],
        notice: placed.notice,
      };
    }
    return createdOnly(
      created.nextSource,
      created.patternName,
      composition
        ? compositionPlacementNotice(created.patternName, channelId, ast)
        : {
            title: `Created ${created.patternName}. It is not on the timeline yet.`,
            detail: `Channel ${channelId} has no seq or pat list. Add ${created.patternName} on that channel's line in the editor.`,
          },
    );
  }

  let targetSpan: StatementSpan | null = channelModel.span;
  let alsoOnChannels: number[] = [];
  if (channelModel.channelListKeyword === 'seq') {
    const last = channelModel.items[channelModel.items.length - 1];
    if (!last) {
      return createdOnly(created.nextSource, created.patternName, {
        title: `Created ${created.patternName}. It is not on the timeline yet.`,
        detail: `Channel ${channelId}'s sequence is empty. Add ${created.patternName} at the end of that seq line in the editor.`,
      });
    }
    const seqModel = inspectSequenceTarget(created.nextSource, ast, { kind: 'seq', seqName: last.name });
    if (seqModel.readOnly || !seqModel.span) {
      const usesCat = seqModel.readOnlyReason?.includes('cat()') ?? false;
      return createdOnly(created.nextSource, created.patternName, {
        title: `Created ${created.patternName}. It is not on the timeline yet.`,
        detail: usesCat
          ? `Sequence '${last.name}' uses cat(), so it was left unchanged. Add ${created.patternName} inside that cat() in the editor.`
          : `Sequence '${last.name}' cannot be changed from here. Add ${created.patternName} on that seq line in the editor.`,
      });
    }
    targetSpan = seqModel.span;
    alsoOnChannels = seqModel.sharedConsumers.filter((id) => id !== channelId);
  }

  if (!targetSpan) {
    return createdOnly(created.nextSource, created.patternName, {
      title: `Created ${created.patternName}. It is not on the timeline yet.`,
      detail: `Channel ${channelId} has no sequence to add the pattern to. Add ${created.patternName} on that channel's line in the editor.`,
    });
  }

  const shared = alsoOnChannels.length > 0
    ? {
        title: `Created ${created.patternName}.`,
        detail: `It was added at the end of the sequence. ${englishList(alsoOnChannels.map((id) => `Channel ${id}`))} also plays that sequence, so the pattern shows there too.`,
      }
    : undefined;

  return {
    ok: true,
    nextSource: appendNameToSpan(created.nextSource, targetSpan.loc, created.patternName),
    patternName: created.patternName,
    placed: true,
    alsoOnChannels,
    notice: shared,
  };
}
