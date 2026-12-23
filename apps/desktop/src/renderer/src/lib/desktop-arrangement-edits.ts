import type { AST } from '@beatbax/engine';
import { extractStatementText } from '@beatbax/app-core/editor/pattern-editor-model';
import type { TimedSegment } from '@beatbax/app-core/editor/arrangement-slice';
import {
  clonePatternSlot, deleteItem, duplicateItem, insertSequenceItem,
  inspectSequenceTarget, moveItem, swapSequenceItem,
} from '@beatbax/app-core/editor/sequence-editor-writeback';
import {
  cloneSectionRoleItem, deleteSectionRoleItem, insertSectionRoleItem,
  inspectSectionRoleTarget, moveSectionRoleItem, swapSectionRoleItem,
} from '@beatbax/app-core/editor/section-form-writeback';

export function arrangementBlocks(segments: TimedSegment[]) {
  const counts = new Map<string, number>();
  const channelSlots = new Map<string, number>();
  return segments.map((segment) => {
    const key = `${segment.seqName}:${segment.channelItemIndex}:${segment.repeatIndex}`;
    const index = counts.get(key) ?? 0;
    counts.set(key, index + 1);
    // Direct channel lists are flattened by writeback. Count the preceding
    // top-level reference once even when it expands into several patterns.
    const channelKey = `${segment.channelItemIndex}:${segment.repeatIndex}`;
    if (!channelSlots.has(channelKey)) channelSlots.set(channelKey, channelSlots.size);
    return {
      ...segment,
      itemIndexInSeq: segment.seqName ? index : channelSlots.get(channelKey)!,
    };
  });
}

export type ArrangementBlock = ReturnType<typeof arrangementBlocks>[number];

/** Match the authored form/role to the *whole* lowered channel token list. */
export function formBinding(ast: AST, source: string, channelId: number) {
  const channel = ast.channels.find((ch) => ch.id === channelId) as
    | (AST['channels'][number] & { seqSpecTokens?: string[] })
    | undefined;
  const tokens = channel?.seqSpecTokens;
  if (!tokens?.length || !channel?.loc) return null;
  const line = source.split(/\r\n|\r|\n/)[channel.loc.start.line - 1] ?? '';
  const code = line.split(/#|\/\//, 1)[0]!;
  const formRef = /\bform\s+([A-Za-z_][\w-]*)/.exec(code)?.[1];
  if (!formRef) return null;
  const form = ast.forms?.[formRef];
  if (!form || form.sectionNames.length !== tokens.length) return null;
  const roles = ast.sections?.[form.sectionNames[0]!]?.roles ?? [];
  const matches = roles.filter(({ role }) =>
    form.sectionNames.every((section, index) => tokens[index] === `${section}_${role}`),
  );
  return matches.length === 1 ? { formName: formRef, form, role: matches[0]!.role } : null;
}

type BlockTarget = Pick<ArrangementBlock, 'channelId' | 'channelItemIndex' | 'seqName' | 'patName'>;

export function inspectArrangementTarget(source: string, ast: AST, block: BlockTarget) {
  const binding = formBinding(ast, source, block.channelId);
  const sectionName = block.channelItemIndex == null ? undefined : binding?.form.sectionNames[block.channelItemIndex];
  if (binding && sectionName && block.seqName === `${sectionName}_${binding.role}`) {
    const model = inspectSectionRoleTarget(source, ast, sectionName, binding.role);
    const alias = model.items.find((item) => ast.aliases?.[item.name]);
    const roleItems = ast.sections?.[sectionName]?.roles.find((entry) => entry.role === binding.role)?.items ?? [];
    const locations = roleItems.flatMap((item) => item.loc ? [item.loc.start.offset] : []);
    const nestedSeq = model.items.some((item) => ast.seqs[item.name]);
    return {
      kind: 'section' as const,
      model,
      reason: model.readOnlyReason ?? (alias ? 'This role uses an alias — read-only on the grid.'
        : nestedSeq ? 'This role uses a nested sequence — read-only on the grid.' : undefined),
      line: model.roleLoc?.start.line ?? model.loc?.start.line ?? null,
      compact: roleItems.some((item) => (item.repeat ?? 1) > 1) || new Set(locations).size < locations.length,
    };
  }
  const model = inspectSequenceTarget(source, ast, block.seqName
    ? { kind: 'seq', seqName: block.seqName }
    : { kind: 'channel', channelId: block.channelId });
  const aliases = Object.keys(ast.aliases ?? {});
  const statement = aliases.length && model.span ? extractStatementText(source, model.span) : '';
  const rhs = block.seqName ? statement.slice(statement.indexOf('=') + 1)
    : statement.split(/\b(?:seq|pat)\s+/).slice(1).join(' ');
  const words = new Set(rhs.split(/\r\n|\r|\n/).flatMap((line) => line.split(/#|\/\//, 1)[0]!
    .match(/[A-Za-z_][\w-]*/g) ?? []));
  const alias = (block.seqName && ast.aliases?.[block.seqName] ? block.seqName : null)
    ?? aliases.find((name) => words.has(name));
  const channel = ast.channels.find((ch) => ch.id === block.channelId);
  const section = Object.entries(ast.sections ?? {}).find(([name, entry]) =>
    entry.roles.some(({ role }) => `${name}_${role}` === block.seqName),
  )?.[1];
  return {
    kind: 'sequence' as const,
    model,
    reason: model.readOnlyReason ?? (alias ? 'This lane uses an alias — read-only on the grid.'
      : block.seqName && model.items.some((item) => ast.seqs[item.name])
        ? 'This lane uses a nested sequence — read-only on the grid.' : undefined),
    line: (alias ? ast.aliases?.[alias]?.loc?.start.line : undefined)
      ?? model.span?.loc.start.line ?? section?.loc?.start.line ?? channel?.loc?.start.line ?? null,
    compact: model.isCompact,
  };
}

export type ArrangementOperation = 'left' | 'right' | 'dup' | 'del' | 'swap' | 'insert' | 'clone';

export function editArrangement(
  source: string,
  target: ReturnType<typeof inspectArrangementTarget>,
  op: ArrangementOperation,
  index: number | null,
  pattern = '',
) {
  const idx = index ?? -1;
  const dest = idx + (op === 'left' ? -1 : 1);
  if (target.kind === 'section') {
    const { model } = target;
    const result = op === 'left' || op === 'right' ? moveSectionRoleItem(source, model, idx, dest)
      : op === 'del' ? deleteSectionRoleItem(source, model, idx)
      : op === 'clone' ? cloneSectionRoleItem(source, model, idx)
      : op === 'swap' ? swapSectionRoleItem(source, model, idx, pattern)
      : insertSectionRoleItem(source, model, pattern, index);
    return { ...result, requiresFlattenConfirm: target.compact, sharedConsumers: [] };
  }
  const { model } = target;
  const result = op === 'left' || op === 'right' ? moveItem(source, model, idx, dest)
    : op === 'dup' ? duplicateItem(source, model, idx)
    : op === 'del' ? deleteItem(source, model, idx)
    : op === 'clone' ? clonePatternSlot(source, model, idx)
    : op === 'swap' ? swapSequenceItem(source, model, idx, pattern)
    : insertSequenceItem(source, model, pattern, index);
  return {
    ...result,
    newPatternName: 'newPatternName' in result && typeof result.newPatternName === 'string'
      ? result.newPatternName : undefined,
  };
}
