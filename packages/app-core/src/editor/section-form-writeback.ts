/**
 * Platform-agnostic writeback for authored `form` section lists and `section`
 * role item lines (spec 113). Uses AST `loc` spans (listStatementSpans does not
 * cover section/form). Shares Beginner `use` → block conversion with
 * tracker-new-pattern placement.
 */

import type { AST, SequenceItem } from '@beatbax/engine';
import { listStatementSpans, normalizeLock, parse } from '@beatbax/engine/parser';
import { extractStatementText, insertPatternDefinition, lineColToOffset } from './pattern-editor-model.js';
import { suggestClonePatternName } from './pattern-naming.js';
import { insertSeqDefinition } from './arrangement-transaction.js';

/** Minimal source span used by section/form AST nodes. */
export interface SourceSpan {
  start: { line: number; column: number; offset?: number };
  end: { line: number; column: number; offset?: number };
}

export interface FormEditItem {
  name: string;
}

export interface FormEditorModel {
  formName: string;
  readOnly: boolean;
  readOnlyReason?: string;
  statementKey: string;
  loc: SourceSpan | null;
  /** Authored separator style between section names (`", "` or `" > "` etc.). */
  separator: string;
  items: FormEditItem[];
}

export interface FormEditResult {
  ok: boolean;
  reason?: string;
  model: FormEditorModel;
  nextSource: string;
  statementKey: string;
}

export interface SectionRoleEditItem {
  name: string;
  modifiers: string[];
}

export interface SectionRoleEditorModel {
  sectionName: string;
  role: string;
  readOnly: boolean;
  readOnlyReason?: string;
  statementKey: string;
  /** Whole `section` statement location. */
  loc: SourceSpan | null;
  roleLoc?: SourceSpan;
  /** True when the authored form is `section name use …`. */
  isBeginnerUse: boolean;
  items: SectionRoleEditItem[];
  /** All roles in declaration order (needed when converting `use` → block). */
  allRoles: Array<{ role: string; items: SectionRoleEditItem[] }>;
}

export interface SectionRoleEditResult {
  ok: boolean;
  reason?: string;
  model: SectionRoleEditorModel;
  nextSource: string;
  statementKey: string;
  newPatternName?: string;
}

function rangeOf(source: string, loc: SourceSpan): { start: number; end: number } {
  return {
    start: lineColToOffset(source, loc.start.line, loc.start.column),
    end: lineColToOffset(source, loc.end.line, loc.end.column),
  };
}

function lineStartOf(source: string, offset: number): number {
  if (offset <= 0) return 0;
  return source.lastIndexOf('\n', offset - 1) + 1;
}

function extractByLoc(source: string, loc: SourceSpan): string {
  const { start, end } = rangeOf(source, loc);
  return source.slice(start, end);
}

function serializeSeqModifier(mod: NonNullable<SequenceItem['transforms']>[number]): string {
  if (mod.raw) return mod.raw;
  if (mod.value !== undefined && mod.value !== null && String(mod.value).length > 0) {
    return `${mod.kind}(${mod.value})`;
  }
  return mod.kind;
}

function expandRoleItems(rawItems: SequenceItem[] | undefined): SectionRoleEditItem[] {
  const out: SectionRoleEditItem[] = [];
  for (const item of rawItems ?? []) {
    const mods = (item.transforms ?? []).map(serializeSeqModifier);
    const rep = Math.max(1, Math.floor(item.repeat ?? 1));
    for (let r = 0; r < rep; r++) {
      out.push({ name: item.name, modifiers: [...mods] });
    }
  }
  return out;
}

function formatRoleItem(item: SectionRoleEditItem): string {
  return item.modifiers.length > 0
    ? `${item.name}:${item.modifiers.join(':')}`
    : item.name;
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

function emptyFormModel(formName: string, reason: string, loc: SourceSpan | null = null): FormEditorModel {
  return {
    formName,
    readOnly: true,
    readOnlyReason: reason,
    statementKey: `form:${formName}`,
    loc,
    separator: ', ',
    items: [],
  };
}

function failForm(
  source: string,
  model: FormEditorModel,
  reason: string,
): FormEditResult {
  return {
    ok: false,
    reason,
    model,
    nextSource: source,
    statementKey: model.statementKey,
  };
}

function rebuildFormList(names: string[], seps: string[], fallbackSep: string): string {
  if (names.length === 0) return '';
  let out = names[0]!;
  for (let i = 1; i < names.length; i++) {
    out += (seps[i - 1] ?? fallbackSep) + names[i];
  }
  return out;
}

function rewriteFormList(
  source: string,
  model: FormEditorModel,
  nextNames: string[],
  nextSeps?: string[],
): FormEditResult {
  if (!model.loc) {
    return failForm(source, model, model.readOnlyReason ?? 'Form location unavailable.');
  }
  const { start, end } = rangeOf(source, model.loc);
  const text = source.slice(start, end);
  const head = /^form\s+[A-Za-z_][A-Za-z0-9_-]*\s*=\s*/.exec(text);
  if (!head) {
    return failForm(source, model, `Form ${model.formName} could not be read.`);
  }
  const afterHead = text.slice(head[0].length);
  const lineEnd = afterHead.search(/\n|#|\/\//);
  const listText = (lineEnd >= 0 ? afterHead.slice(0, lineEnd) : afterHead).replace(/\s+$/, '');
  const trailing = lineEnd >= 0 ? afterHead.slice(lineEnd) : '';
  const { seps } = parseFormList(listText);
  const rebuilt = rebuildFormList(nextNames, nextSeps ?? seps, model.separator);
  const replacement = text.slice(0, head[0].length) + rebuilt + trailing;
  return {
    ok: true,
    model: {
      ...model,
      items: nextNames.map((name) => ({ name })),
    },
    nextSource: source.slice(0, start) + replacement + source.slice(end),
    statementKey: model.statementKey,
  };
}

export function inspectFormTarget(source: string, ast: AST, formName: string): FormEditorModel {
  const statementKey = `form:${formName}`;
  const form = ast.forms?.[formName];
  if (!form?.loc) {
    return emptyFormModel(formName, `Form '${formName}' is missing or has no source location.`);
  }
  const stmtText = extractByLoc(source, form.loc);
  const eqIdx = stmtText.indexOf('=');
  if (eqIdx < 0) {
    return emptyFormModel(formName, `Form '${formName}' has no section list.`, form.loc);
  }
  const afterEq = stmtText.slice(eqIdx + 1);
  const lineEnd = afterEq.search(/\n|#|\/\//);
  const listText = (lineEnd >= 0 ? afterEq.slice(0, lineEnd) : afterEq).replace(/\s+$/, '');
  const { names, seps } = parseFormList(listText);
  const separator = seps[0] ?? (listText.includes('>') ? ' > ' : ', ');
  const fromAst = form.sectionNames ?? [];
  const items = (names.length > 0 ? names : fromAst).map((name) => ({ name }));
  return {
    formName,
    readOnly: false,
    statementKey,
    loc: form.loc,
    separator,
    items,
  };
}

export function moveFormSection(
  source: string,
  model: FormEditorModel,
  fromIndex: number,
  toIndex: number,
): FormEditResult {
  if (model.readOnly) return failForm(source, model, model.readOnlyReason ?? 'Form is read-only.');
  if (
    fromIndex < 0 || fromIndex >= model.items.length
    || toIndex < 0 || toIndex >= model.items.length
    || fromIndex === toIndex
  ) {
    return failForm(source, model, 'Move indices out of range or unchanged.');
  }
  const names = model.items.map((it) => it.name);
  const [moved] = names.splice(fromIndex, 1);
  names.splice(toIndex, 0, moved!);
  return rewriteFormList(source, model, names);
}

export function duplicateFormSection(
  source: string,
  model: FormEditorModel,
  index: number,
): FormEditResult {
  if (model.readOnly) return failForm(source, model, model.readOnlyReason ?? 'Form is read-only.');
  if (index < 0 || index >= model.items.length) {
    return failForm(source, model, `Index ${index} out of range.`);
  }
  const names = model.items.map((it) => it.name);
  names.splice(index + 1, 0, names[index]!);
  return rewriteFormList(source, model, names);
}

export function deleteFormSection(
  source: string,
  model: FormEditorModel,
  index: number,
): FormEditResult {
  if (model.readOnly) return failForm(source, model, model.readOnlyReason ?? 'Form is read-only.');
  if (index < 0 || index >= model.items.length) {
    return failForm(source, model, `Index ${index} out of range.`);
  }
  if (model.items.length <= 1) {
    return failForm(source, model, 'Cannot delete the last section in a form.');
  }
  const names = model.items.map((it) => it.name);
  names.splice(index, 1);
  return rewriteFormList(source, model, names);
}

function existingPatNames(source: string): string[] {
  const names: string[] = [];
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'pat') names.push(span.name);
  }
  return names;
}

function existingSeqNames(source: string): string[] {
  const names: string[] = [];
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'seq') names.push(span.name);
  }
  return names;
}

function isDefinedArrangementItem(source: string, name: string): boolean {
  return existingPatNames(source).includes(name) || existingSeqNames(source).includes(name);
}

function existingSectionNames(ast: AST): string[] {
  return Object.keys(ast.sections ?? {});
}

function suggestSectionCloneName(base: string, existing: string[]): string {
  const taken = new Set(existing);
  if (!taken.has(`${base}_copy`)) return `${base}_copy`;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}_copy${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}_copy_${existing.length + 1}`;
}

/**
 * Copy an authored `section` block (or convert `use` to a block), insert the copy
 * above the form, and reference it after the selected form slot (spec 113 Clone Section).
 */
export function cloneSectionInForm(
  source: string,
  ast: AST,
  formModel: FormEditorModel,
  index: number,
  options?: { newSectionName?: string; replaceSlot?: boolean },
): FormEditResult {
  if (formModel.readOnly) {
    return failForm(source, formModel, formModel.readOnlyReason ?? 'Form is read-only.');
  }
  if (index < 0 || index >= formModel.items.length) {
    return failForm(source, formModel, `Index ${index} out of range.`);
  }
  if (!formModel.loc) {
    return failForm(source, formModel, 'Form location unavailable.');
  }

  const sourceSection = formModel.items[index]!.name;
  const sectionAst = ast.sections?.[sourceSection];
  if (!sectionAst?.loc) {
    return failForm(source, formModel, `Section '${sourceSection}' is missing or has no location.`);
  }

  const existing = existingSectionNames(ast);
  const roles = (sectionAst.roles ?? []).map((entry) => entry.role);
  const requested = options?.newSectionName?.trim();
  const newName = requested && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(requested)
    ? requested
    : suggestSectionCloneName(sourceSection, existing);
  if (existing.includes(newName)) {
    return failForm(source, formModel, `Section '${newName}' already exists.`);
  }
  const clash = roles.find((role) => {
    const generated = `${newName}_${role}`;
    return generated in (ast.seqs ?? {}) || generated in (ast.sequenceItems ?? {});
  });
  if (clash) {
    return failForm(source, formModel, `'${newName}_${clash}' is already a sequence name.`);
  }

  const body = extractByLoc(source, sectionAst.loc);
  let clonedBlock: string;
  if (/^section\s+[A-Za-z_][A-Za-z0-9_-]*\s+use\b/.test(body)) {
    const hash = body.search(/#|\/\//);
    const code = hash >= 0 ? body.slice(0, hash) : body;
    const comment = hash >= 0 ? body.slice(hash).trim() : '';
    const names = code.replace(/^section\s+\S+\s+use\s+/, '').trim().split(/\s+/).filter(Boolean);
    if (names.length !== roles.length) {
      return failForm(source, formModel, `Section '${sourceSection}' could not be cloned as a block.`);
    }
    const lines = roles.map((role, i) => `  ${role} = ${names[i]}`);
    clonedBlock = `section ${newName} {\n${lines.join('\n')}\n}${comment ? ` ${comment}` : ''}`;
  } else {
    clonedBlock = body.replace(
      /^section\s+[A-Za-z_][A-Za-z0-9_-]*/,
      `section ${newName}`,
    );
  }

  const formRange = rangeOf(source, formModel.loc);
  const insertAt = lineStartOf(source, formRange.start);
  const names = formModel.items.map((it) => it.name);
  if (options?.replaceSlot) names[index] = newName;
  else names.splice(index + 1, 0, newName);
  const result = rewriteFormList(source, formModel, names);
  if (!result.ok) return result;
  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  return {
    ...result,
    nextSource: result.nextSource.slice(0, insertAt)
      + `${clonedBlock.replace(/\r?\n/g, eol)}${eol}${eol}` + result.nextSource.slice(insertAt),
  };
}

function emptyRoleModel(
  sectionName: string,
  role: string,
  reason: string,
  loc: SourceSpan | null = null,
): SectionRoleEditorModel {
  return {
    sectionName,
    role,
    readOnly: true,
    readOnlyReason: reason,
    statementKey: `section:${sectionName}:${role}`,
    loc,
    isBeginnerUse: false,
    items: [],
    allRoles: [],
  };
}

function failRole(
  source: string,
  model: SectionRoleEditorModel,
  reason: string,
): SectionRoleEditResult {
  return {
    ok: false,
    reason,
    model,
    nextSource: source,
    statementKey: model.statementKey,
  };
}

export function inspectSectionRoleTarget(
  source: string,
  ast: AST,
  sectionName: string,
  role: string,
): SectionRoleEditorModel {
  const statementKey = `section:${sectionName}:${role}`;
  const section = ast.sections?.[sectionName];
  if (!section?.loc) {
    return emptyRoleModel(sectionName, role, `Section '${sectionName}' is missing or has no location.`);
  }
  const text = extractByLoc(source, section.loc);
  const isBeginnerUse = /^section\s+[A-Za-z_][A-Za-z0-9_-]*\s+use\b/.test(text);
  const roleLoc = section.roles.find((entry) => entry.role === role)?.loc;
  const allRoles = (section.roles ?? []).map((entry) => ({
    role: entry.role,
    items: expandRoleItems(entry.items),
  }));
  const roleEntry = allRoles.find((entry) => entry.role === role);
  if (!roleEntry) {
    return emptyRoleModel(sectionName, role, `Section '${sectionName}' has no '${role}' role.`, section.loc);
  }
  return {
    sectionName,
    role,
    readOnly: false,
    statementKey,
    loc: section.loc,
    roleLoc,
    isBeginnerUse,
    items: roleEntry.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] })),
    allRoles,
  };
}

function rewriteSectionRoles(
  source: string,
  model: SectionRoleEditorModel,
  nextRoles: Array<{ role: string; items: SectionRoleEditItem[] }>,
): SectionRoleEditResult {
  if (!model.loc) {
    return failRole(source, model, model.readOnlyReason ?? 'Section location unavailable.');
  }
  const nextItems = nextRoles.find((entry) => entry.role === model.role)?.items
    ?? model.items;
  const keepUse = model.isBeginnerUse && nextRoles.every(({ items }) =>
    items.length === 1 && items[0]!.modifiers.length === 0);
  const loc = model.isBeginnerUse ? model.loc : model.roleLoc;
  if (!loc) return failRole(source, model, 'Section role location unavailable.');
  const { start, end } = rangeOf(source, loc);
  const original = source.slice(start, end);
  let replacement: string;
  if (keepUse) {
    const header = /^section\s+\S+\s+use\s+/.exec(original)?.[0];
    if (!header) return failRole(source, model, 'Beginner section header unavailable.');
    replacement = header + nextRoles.map(({ items }) => items[0]!.name).join(' ');
  } else if (model.isBeginnerUse) {
    const eol = source.includes('\r\n') ? '\r\n' : '\n';
    const lines = nextRoles.map(({ role, items }) => `  ${role} = ${items.map(formatRoleItem).join(' ')}`);
    replacement = [`section ${model.sectionName} {`, ...lines, '}'].join(eol);
  } else {
    const header = /^[^=]+=\s*/.exec(original)?.[0];
    if (!header) return failRole(source, model, 'Section role header unavailable.');
    replacement = header + nextItems.map(formatRoleItem).join(' ');
  }
  return {
    ok: true,
    model: {
      ...model,
      isBeginnerUse: keepUse,
      items: nextItems.map((it) => ({ name: it.name, modifiers: [...it.modifiers] })),
      allRoles: nextRoles.map((entry) => ({
        role: entry.role,
        items: entry.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] })),
      })),
    },
    nextSource: source.slice(0, start) + replacement + source.slice(end),
    statementKey: model.statementKey,
  };
}

function withMutatedRoleItems(
  model: SectionRoleEditorModel,
  mutate: (items: SectionRoleEditItem[]) => SectionRoleEditItem[] | { error: string },
): { roles?: Array<{ role: string; items: SectionRoleEditItem[] }>; error?: string } {
  const roles = model.allRoles.map((entry) => ({
    role: entry.role,
    items: entry.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] })),
  }));
  const target = roles.find((entry) => entry.role === model.role);
  if (!target) return { error: `Role '${model.role}' not found.` };
  const result = mutate(target.items);
  if ('error' in result) return { error: result.error };
  target.items = result;
  return { roles };
}

export function moveSectionRoleItem(
  source: string,
  model: SectionRoleEditorModel,
  fromIndex: number,
  toIndex: number,
): SectionRoleEditResult {
  if (model.readOnly) return failRole(source, model, model.readOnlyReason ?? 'Section role is read-only.');
  const mutated = withMutatedRoleItems(model, (items) => {
    if (
      fromIndex < 0 || fromIndex >= items.length
      || toIndex < 0 || toIndex >= items.length
      || fromIndex === toIndex
    ) {
      return { error: 'Move indices out of range or unchanged.' };
    }
    const next = items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved!);
    return next;
  });
  if (mutated.error || !mutated.roles) return failRole(source, model, mutated.error ?? 'Rewrite failed.');
  return rewriteSectionRoles(source, model, mutated.roles);
}

export function swapSectionRoleItem(
  source: string,
  model: SectionRoleEditorModel,
  index: number,
  newPatternName: string,
): SectionRoleEditResult {
  if (model.readOnly) return failRole(source, model, model.readOnlyReason ?? 'Section role is read-only.');
  const name = newPatternName.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) {
    return failRole(source, model, 'Item name must start with a letter or underscore.');
  }
  if (!isDefinedArrangementItem(source, name)) {
    return failRole(source, model, `Pattern or sequence '${name}' is not defined.`);
  }
  const mutated = withMutatedRoleItems(model, (items) => {
    if (index < 0 || index >= items.length) return { error: `Index ${index} out of range.` };
    const next = items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
    next[index] = { name, modifiers: [...next[index]!.modifiers] };
    return next;
  });
  if (mutated.error || !mutated.roles) return failRole(source, model, mutated.error ?? 'Rewrite failed.');
  return rewriteSectionRoles(source, model, mutated.roles);
}

export function insertSectionRoleItem(
  source: string,
  model: SectionRoleEditorModel,
  patternName: string,
  afterIndex: number | null = null,
): SectionRoleEditResult {
  if (model.readOnly) return failRole(source, model, model.readOnlyReason ?? 'Section role is read-only.');
  const name = patternName.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) {
    return failRole(source, model, 'Item name must start with a letter or underscore.');
  }
  if (!isDefinedArrangementItem(source, name)) {
    return failRole(source, model, `Pattern or sequence '${name}' is not defined.`);
  }
  const mutated = withMutatedRoleItems(model, (items) => {
    const next = items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
    const insertAt = afterIndex == null || afterIndex < 0
      ? next.length
      : Math.min(afterIndex + 1, next.length);
    next.splice(insertAt, 0, { name, modifiers: [] });
    return next;
  });
  if (mutated.error || !mutated.roles) return failRole(source, model, mutated.error ?? 'Rewrite failed.');
  return rewriteSectionRoles(source, model, mutated.roles);
}

/**
 * Insert `patternName` before the absolute gap `insertAt` (0..items.length).
 * Unlike `insertSectionRoleItem` (after-index), this supports the front of the
 * list. Spec 127 FR-005 (Sequence-page drag-and-drop on section roles).
 */
export function insertSectionRoleItemAtGap(
  source: string,
  model: SectionRoleEditorModel,
  patternName: string,
  insertAt: number,
): SectionRoleEditResult {
  if (model.readOnly) return failRole(source, model, model.readOnlyReason ?? 'Section role is read-only.');
  const name = patternName.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) {
    return failRole(source, model, 'Item name must start with a letter or underscore.');
  }
  if (!isDefinedArrangementItem(source, name)) {
    return failRole(source, model, `Pattern or sequence '${name}' is not defined.`);
  }
  const next = model.items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
  next.splice(Math.max(0, Math.min(insertAt, next.length)), 0, { name, modifiers: [] });
  return rewriteSectionRoleItems(source, model, next);
}

export function deleteSectionRoleItem(
  source: string,
  model: SectionRoleEditorModel,
  index: number,
): SectionRoleEditResult {
  if (model.readOnly) return failRole(source, model, model.readOnlyReason ?? 'Section role is read-only.');
  const mutated = withMutatedRoleItems(model, (items) => {
    if (index < 0 || index >= items.length) return { error: `Index ${index} out of range.` };
    if (items.length <= 1) return { error: 'Cannot delete the last item in a section role.' };
    const next = items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
    next.splice(index, 1);
    return next;
  });
  if (mutated.error || !mutated.roles) return failRole(source, model, mutated.error ?? 'Rewrite failed.');
  return rewriteSectionRoles(source, model, mutated.roles);
}

/** Rewrite one role's item list to exactly `nextItems` (exported for compound gestures such as group-into-sequence). */
export function rewriteSectionRoleItems(
  source: string,
  model: SectionRoleEditorModel,
  nextItems: SectionRoleEditItem[],
): SectionRoleEditResult {
  if (model.readOnly) return failRole(source, model, model.readOnlyReason ?? 'Section role is read-only.');
  if (nextItems.length === 0) {
    return failRole(source, model, 'Cannot empty a section role.');
  }
  const mutated = withMutatedRoleItems(model, () =>
    nextItems.map((it) => ({ name: it.name, modifiers: [...it.modifiers] })));
  if (mutated.error || !mutated.roles) return failRole(source, model, mutated.error ?? 'Rewrite failed.');
  return rewriteSectionRoles(source, model, mutated.roles);
}

/**
 * All definition names that could collide with a new `<pattern>_seq` wrapper:
 * authored pats, authored seqs, and generated `<section>_<role>` names
 * (spec 133 T003 — extends `suggestFreeSeqName`'s taken set).
 */
function allTakenDefinitionNames(source: string, ast: AST): Set<string> {
  const taken = new Set<string>();
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'pat' || span.kind === 'seq') taken.add(span.name);
  }
  for (const [sectionName, section] of Object.entries(ast.sections ?? {})) {
    for (const role of section.roles ?? []) {
      taken.add(`${sectionName}_${role.role}`);
    }
  }
  return taken;
}

/**
 * Suggest a collision-free `<pattern>_seq` wrapper name (spec 133 T003,
 * decision 4): smallest available numeric suffix, avoiding authored pats,
 * authored seqs, and generated `<section>_<role>` names.
 */
function suggestWrapperSeqName(patternName: string, source: string, ast: AST): string {
  const base = `${patternName}_seq`;
  const taken = allTakenDefinitionNames(source, ast);
  if (!taken.has(base)) return base;
  for (let n = 2; n < 10000; n++) {
    const candidate = `${base}${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}_copy`;
}

export interface AssignBankDropResult extends SectionRoleEditResult {
  /** Name of the `<pattern>_seq` wrapper created for a pattern drop. */
  newSeqName?: string;
}

/**
 * Assign a bank drop to a section role (spec 133 T003, decision 4 / FR-002):
 * the role's item list becomes exactly the dropped reference — a sequence drop
 * assigns that sequence; a pattern drop first creates a one-pattern
 * `<pattern>_seq` wrapper, then assigns it. Replaced items' definitions are
 * never deleted. All changes compose into ONE `nextSource` (one undoable edit).
 */
export function assignBankDropToRole(
  source: string,
  ast: AST,
  model: SectionRoleEditorModel,
  payload: { item: 'pat' | 'seq'; name: string },
): AssignBankDropResult {
  if (model.readOnly) return failRole(source, model, model.readOnlyReason ?? 'Section role is read-only.');
  const name = payload.name.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(name)) {
    return failRole(source, model, 'Item name must start with a letter or underscore.');
  }
  if (!isDefinedArrangementItem(source, name)) {
    return failRole(source, model, `Pattern or sequence '${name}' is not defined.`);
  }

  let assignedName = name;
  let newSeqName: string | undefined;
  let workingSource = source;

  if (payload.item === 'pat') {
    const wrapperName = suggestWrapperSeqName(name, source, ast);
    workingSource = insertSeqDefinition(source, wrapperName, name);
    assignedName = wrapperName;
    newSeqName = wrapperName;
    // Re-parse so the role model reflects the updated source.
    let nextAst: AST;
    try {
      nextAst = parse(workingSource);
    } catch {
      return failRole(source, model, 'Wrapper insertion produced invalid source.');
    }
    const freshModel = inspectSectionRoleTarget(workingSource, nextAst, model.sectionName, model.role);
    if (freshModel.readOnly) return failRole(source, model, freshModel.readOnlyReason ?? 'Section role is read-only.');
    const rewritten = rewriteSectionRoleItems(workingSource, freshModel, [{ name: assignedName, modifiers: [] }]);
    if (!rewritten.ok) return { ...rewritten, newSeqName };
    return { ...rewritten, newSeqName };
  }

  const rewritten = rewriteSectionRoleItems(workingSource, model, [{ name: assignedName, modifiers: [] }]);
  if (!rewritten.ok) return rewritten;
  return { ...rewritten, newSeqName };
}

function extractPatRhs(source: string, patternName: string): string | null {
  for (const span of listStatementSpans(source)) {
    if (span.kind !== 'pat' || span.name !== patternName) continue;
    const { start, end } = rangeOf(source, span.loc);
    const stmtText = source.slice(start, end);
    const eqIdx = stmtText.indexOf('=');
    if (eqIdx < 0) return null;
    return stmtText.slice(eqIdx + 1).trim() || '.';
  }
  return null;
}

export function cloneSectionRoleItem(
  source: string,
  model: SectionRoleEditorModel,
  index: number,
  options?: { newName?: string },
): SectionRoleEditResult {
  if (model.readOnly) return failRole(source, model, model.readOnlyReason ?? 'Section role is read-only.');
  if (index < 0 || index >= model.items.length) {
    return failRole(source, model, `Index ${index} out of range.`);
  }
  const item = model.items[index]!;
  const rhs = extractPatRhs(source, item.name);
  if (rhs === null) {
    return failRole(source, model, `Pattern '${item.name}' is not a classic pat definition.`);
  }
  const existing = existingPatNames(source);
  const newPatternName = (options?.newName?.trim() && /^[A-Za-z_][A-Za-z0-9_-]*$/.test(options.newName.trim())
    ? options.newName.trim()
    : suggestClonePatternName(item.name, existing));
  if (existing.includes(newPatternName)) {
    return failRole(source, model, `Pattern '${newPatternName}' already exists.`);
  }

  const mutated = withMutatedRoleItems(model, (items) => {
    const next = items.map((it) => ({ name: it.name, modifiers: [...it.modifiers] }));
    next[index] = { name: newPatternName, modifiers: [...item.modifiers] };
    return next;
  });
  if (mutated.error || !mutated.roles) return failRole(source, model, mutated.error ?? 'Rewrite failed.');
  const rewritten = rewriteSectionRoles(source, model, mutated.roles);
  if (!rewritten.ok) return rewritten;
  return {
    ...rewritten,
    nextSource: insertPatternDefinition(rewritten.nextSource, newPatternName, rhs),
    newPatternName,
  };
}

interface SectionRenameResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
}

function splitLines(source: string): string[] {
  return source.split(/\r\n|\r|\n/);
}

function newlineOf(source: string): string {
  return source.includes('\r\n') ? '\r\n' : '\n';
}

interface ColumnEdit {
  line: number;
  col: number;
  len: number;
  text: string;
}

function applyColumnEdits(source: string, edits: ColumnEdit[]): string {
  const lines = splitLines(source);
  const byLine = new Map<number, ColumnEdit[]>();
  for (const edit of edits) {
    const arr = byLine.get(edit.line) ?? [];
    arr.push(edit);
    byLine.set(edit.line, arr);
  }
  for (const [line, arr] of byLine) {
    arr.sort((a, b) => b.col - a.col);
    let text = lines[line - 1]!;
    for (const edit of arr) {
      const start = edit.col - 1;
      if (start < 0 || start + edit.len > text.length) continue;
      text = text.slice(0, start) + edit.text + text.slice(start + edit.len);
    }
    lines[line - 1] = text;
  }
  return lines.join(newlineOf(source));
}

function defaultRoleNames(ast: AST): string[] {
  return String(ast.chip ?? '').toLowerCase() === 'nes'
    ? ['mel', 'harm', 'bass', 'perc', 'dmc']
    : ['mel', 'harm', 'bass', 'perc'];
}

function freeName(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; n < 10000; n++) {
    const candidate = `${base}${n}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}_copy`;
}

function allDefinitionNames(ast: AST): Set<string> {
  const names = new Set<string>();
  for (const key of Object.keys(ast.pats ?? {})) names.add(key);
  for (const key of Object.keys(ast.seqs ?? {})) names.add(key);
  return names;
}

interface CreateSectionResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
  sectionName?: string;
  formName?: string;
}

/**
 * Create a valid first section for a classic (no `form`) song. Because 008
 * rejects empty sections, roles are scaffolded with collision-free rest
 * patterns; a new `form` references the section once. Existing classic channel
 * bindings are left untouched.
 */
export function createFirstSectionScaffold(
  source: string,
  ast: AST,
  options: { sectionName?: string; formName?: string } = {},
): CreateSectionResult {
  if (Object.keys(ast.forms ?? {}).length > 0) {
    return { ok: false, reason: 'Song already has a form; add the section to it instead.', nextSource: source };
  }

  const roles = existingSectionNames(ast).length > 0
    ? (ast.sections?.[existingSectionNames(ast)[0]!]?.roles.map((role) => role.role) ?? defaultRoleNames(ast))
    : defaultRoleNames(ast);

  const taken = allDefinitionNames(ast);
  const sectionName = freeName(
    options.sectionName?.trim() || 'intro',
    new Set(existingSectionNames(ast)),
  );
  const formName = freeName(options.formName?.trim() || 'main', new Set(Object.keys(ast.forms ?? {})));
  const restName = freeName(`${sectionName}_rest`, taken);

  const eol = source.includes('\r\n') ? '\r\n' : '\n';
  const roleLines = roles.map((role) => `  ${role} = ${restName}`);
  const sectionBlock = [`section ${sectionName} {`, ...roleLines, '}'].join(eol);
  const formLine = `form ${formName} = ${sectionName}`;

  const lines = source.split(/\r\n|\r|\n/);
  let anchor = -1;
  let patLine = -1;
  for (const span of listStatementSpans(source)) {
    if (span.kind === 'pat') patLine = Math.max(patLine, span.loc.end.line);
    if (span.kind === 'channel' && anchor === -1) anchor = span.loc.start.line;
  }
  if (anchor === -1) anchor = lines.length + 1;
  if (patLine === -1) {
    // Insert the rest pattern before the section/form anchor.
    lines.splice(anchor - 1, 0, `pat ${restName} = .`, sectionBlock, formLine);
    return { ok: true, nextSource: lines.join(eol), sectionName, formName };
  }
  lines.splice(anchor - 1, 0, sectionBlock, formLine);
  lines.splice(patLine, 0, `pat ${restName} = .`);
  return { ok: true, nextSource: lines.join(eol), sectionName, formName };
}

/**
 * Rename a section header and every `form` reference to it.
 */
export function renameSection(
  source: string,
  ast: AST,
  oldName: string,
  newName: string,
): SectionRenameResult {
  const section = ast.sections?.[oldName];
  if (!section?.loc) return { ok: false, reason: `Section '${oldName}' is not defined.`, nextSource: source };
  const clean = newName.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(clean)) {
    return { ok: false, reason: 'Name must start with a letter or underscore.', nextSource: source };
  }
  if (clean !== oldName && existingSectionNames(ast).includes(clean)) {
    return { ok: false, reason: `Section '${clean}' already exists.`, nextSource: source };
  }

  const stmt = extractStatementText(source, { loc: section.loc } as never);
  const head = stmt.match(/^section\s+[A-Za-z_][A-Za-z0-9_-]*/);
  const nameIndex = head ? head[0].lastIndexOf(oldName) : 0;

  const edits: ColumnEdit[] = [{
    line: section.loc.start.line,
    col: section.loc.start.column + nameIndex,
    len: oldName.length,
    text: clean,
  }];

  // Rewrite only exact section-reference tokens on each form declaration's RHS;
  // the form identifier, unrelated hyphenated names (e.g. `intro-alt`) and
  // comments stay untouched.
  const lines = source.split(/\r\n|\r|\n/);
  for (const form of Object.values(ast.forms ?? {})) {
    if (!form.loc || !form.sectionNames.includes(oldName)) continue;
    const lineText = lines[form.loc.start.line - 1];
    if (!lineText) continue;
    const eq = lineText.indexOf('=');
    if (eq < 0) continue;
    const rhs = lineText.slice(eq + 1);
    const commentAt = rhs.search(/#|\/\//);
    const code = commentAt >= 0 ? rhs.slice(0, commentAt) : rhs;
    const re = /[A-Za-z_][A-Za-z0-9_-]*/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(code)) !== null) {
      if (match[0] === oldName) {
        edits.push({ line: form.loc.start.line, col: eq + 1 + match.index + 1, len: oldName.length, text: clean });
      }
    }
  }
  return { ok: true, nextSource: applyColumnEdits(source, edits) };
}

export interface SectionDeleteResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
  sectionName: string;
  /** Forms the section was removed from, with the number of references removed. */
  removedFromForms?: Array<{ formName: string; count: number }>;
}

/**
 * Delete a `section` definition and every `form` reference to it in one compound
 * edit (117 US2 scenario 3). Refused when the section would be the last entry of
 * any form (the 008/113 posture: a form cannot become empty).
 */
export function deleteSection(
  source: string,
  ast: AST,
  sectionName: string,
): SectionDeleteResult {
  const fail = (reason: string): SectionDeleteResult => ({
    ok: false, reason, nextSource: source, sectionName,
  });
  const section = ast.sections?.[sectionName];
  if (!section?.loc) return fail(`Section '${sectionName}' is not defined.`);

  const referencingForms = Object.entries(ast.forms ?? {})
    .filter(([, form]) => (form.sectionNames ?? []).includes(sectionName));
  for (const [formName, form] of referencingForms) {
    if ((form.sectionNames ?? []).length <= 1) {
      return fail(`Cannot delete the last section in form '${formName}'.`);
    }
  }

  // 1. Remove every form reference, one form per pass with a re-parse in between
  //    so later spans stay valid.
  let current = source;
  let currentAst = ast;
  const removedFromForms: Array<{ formName: string; count: number }> = [];
  for (const [formName, form] of referencingForms) {
    const before = (form.sectionNames ?? []).length;
    const names = (form.sectionNames ?? []).filter((name) => name !== sectionName);
    const model = inspectFormTarget(current, currentAst, formName);
    if (model.readOnly) return fail(model.readOnlyReason ?? `Form '${formName}' is read-only.`);
    const res = rewriteFormList(current, model, names);
    if (!res.ok) return fail(res.reason ?? `Could not update form '${formName}'.`);
    current = res.nextSource;
    removedFromForms.push({ formName, count: before - names.length });
    try {
      currentAst = parse(current);
    } catch {
      return fail('Form edit produced invalid source.');
    }
  }

  // 2. Remove the section definition block (whole lines).
  const nextSection = currentAst.sections?.[sectionName];
  if (!nextSection?.loc) return fail(`Section '${sectionName}' could not be located after form edits.`);
  const range = rangeOf(current, nextSection.loc);
  const start = lineStartOf(current, range.start);
  const newlineAt = current.indexOf('\n', range.end);
  const end = newlineAt === -1 ? current.length : newlineAt + 1;
  const nextSource = current.slice(0, start) + current.slice(end);

  return { ok: true, nextSource, sectionName, removedFromForms };
}

export interface ChannelInstrumentResult {
  ok: boolean;
  reason?: string;
  nextSource: string;
}

/**
 * Locate the `inst X` clause in a channel statement RHS using the same clause
 * walk as the engine parser (parseChannelRhs): keyword tokens consume their
 * value tokens, so an `inst` that appears as a clause *value* — e.g. the role
 * name in `role inst form main` — is not an instrument clause. Returns the
 * character range of the `inst` keyword through its value token within
 * `code`, or null when the RHS has no instrument clause.
 */
function findChannelInstClause(code: string): { start: number; end: number } | null {
  const tokens = [...code.matchAll(/\S+/g)].map((m) => ({
    text: m[0],
    start: m.index,
    end: m.index + m[0].length,
  }));
  const texts = tokens.map((t) => t.text);
  // Mirror of the engine's isChannelSeqPatBoundary.
  const isBoundary = (index: number): boolean => {
    const t = texts[index];
    if (t === undefined) return false;
    if (t === 'inst' || t === 'pat' || t === 'seq' || t === 'bpm' || t === 'speed' || t === 'role' || t === 'form') {
      return true;
    }
    if (t.startsWith('bpm=') || t.startsWith('speed=') || t.startsWith('lock=')) return true;
    if (t === 'lock') {
      const next = texts[index + 1];
      return next !== undefined && normalizeLock(next.replace(/^=/, '').trim()) !== undefined;
    }
    return false;
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = texts[i]!;
    if (t === 'inst' && texts[i + 1] !== undefined) {
      return { start: tokens[i]!.start, end: tokens[i + 1]!.end };
    }
    if ((t === 'role' || t === 'form') && texts[i + 1] !== undefined) {
      i++;
    } else if ((t === 'pat' || t === 'seq') && texts[i + 1] !== undefined) {
      while (i + 1 < tokens.length && !isBoundary(i + 1)) i++;
    } else if (t === 'speed' && texts[i + 1] !== undefined) {
      if (!isNaN(parseFloat(texts[i + 1]!.replace(/x$/i, '')))) i++;
    } else if (t === 'lock' && texts[i + 1] !== undefined) {
      if (normalizeLock(texts[i + 1]!.replace(/^=/, '').trim()) !== undefined) i++;
    }
  }
  return null;
}

/**
 * Assign (or change) the instrument on a `channel N => …` statement
 * (spec 133 decision 14 — instrument dropdown on the Song page's vertical
 * channel list). When the channel statement exists, the `inst X` token is
 * replaced in place (or inserted when missing). When no statement exists for
 * the channel, a new `channel N => inst X` line is appended after the last
 * existing channel statement (or at the end of the source). Passing an empty
 * instrument name removes the `inst X` token.
 */
export function assignInstrumentToChannel(
  source: string,
  ast: AST,
  channelId: number,
  instrumentName: string,
): ChannelInstrumentResult {
  const clean = instrumentName.trim();
  if (clean && !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(clean)) {
    return { ok: false, reason: 'Instrument name must start with a letter or underscore.', nextSource: source };
  }
  if (clean && !Object.keys(ast.insts ?? {}).includes(clean)) {
    return { ok: false, reason: `Instrument '${clean}' is not defined.`, nextSource: source };
  }

  const lines = splitLines(source);
  const newline = newlineOf(source);
  const channelRe = new RegExp(`^(\\s*channel\\s+${channelId}\\s*=>)(.*)$`);

  // Find the existing channel statement line.
  let targetLine = -1;
  for (let i = 0; i < lines.length; i++) {
    if (channelRe.test(lines[i]!)) {
      targetLine = i;
      break;
    }
  }

  if (targetLine >= 0) {
    const line = lines[targetLine]!;
    const match = line.match(channelRe)!;
    const prefix = match[1]!;
    let rhs = match[2]!;

    // Strip comment for editing, preserve it for reattachment.
    const commentAt = rhs.search(/#|\/\//);
    const code = commentAt >= 0 ? rhs.slice(0, commentAt) : rhs;
    const comment = commentAt >= 0 ? rhs.slice(commentAt) : '';

    const instClause = findChannelInstClause(code);
    let nextCode: string;
    if (clean) {
      nextCode = instClause
        ? code.slice(0, instClause.start) + `inst ${clean}` + code.slice(instClause.end)
        : code.replace(/\s*$/, '') + ` inst ${clean}`;
    } else if (instClause) {
      // Remove the clause plus one preceding whitespace, as the old regex did.
      const removeStart =
        instClause.start > 0 && /\s/.test(code[instClause.start - 1]!) ? instClause.start - 1 : instClause.start;
      nextCode = code.slice(0, removeStart) + code.slice(instClause.end);
    } else {
      nextCode = code;
    }
    lines[targetLine] = prefix + nextCode.replace(/\s+$/, '') + (comment ? ' ' + comment.replace(/^\s+/, '') : '');
    return { ok: true, nextSource: lines.join(newline) };
  }

  // No existing statement — append after the last channel statement, or at
  // the end of the source when there are none.
  if (!clean) {
    return { ok: false, reason: `Channel ${channelId} has no statement to clear.`, nextSource: source };
  }
  let lastChannelLine = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*channel\s+\d+\s*=>/.test(lines[i]!)) lastChannelLine = i;
  }
  const newLine = `channel ${channelId} => inst ${clean}`;
  if (lastChannelLine >= 0) {
    lines.splice(lastChannelLine + 1, 0, newLine);
  } else {
    // Append at the end, ensuring a trailing newline before the new line.
    while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
    lines.push(newLine);
  }
  return { ok: true, nextSource: lines.join(newline) };
}
