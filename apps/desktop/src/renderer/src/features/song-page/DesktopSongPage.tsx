import { useCallback, useEffect, useImperativeHandle, useRef, useState, type DragEvent as ReactDragEvent, type MouseEvent as ReactMouseEvent, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { parse, listStatementSpans } from '@beatbax/engine/parser';
import type { AST } from '@beatbax/engine';
import {
  assignBankDropToRole,
  cloneSectionInForm,
  createFirstSectionScaffold,
  deleteFormSection,
  deleteSectionRoleItem,
  duplicateFormSection,
  insertSectionRoleItem,
  inspectFormTarget,
  inspectSectionRoleTarget,
  moveFormSection,
  moveSectionRoleItem,
  renameSection,
  deleteSection,
} from '@beatbax/app-core/editor/section-form-writeback';
import { readSongPageModel, type SongPageModel, type SongPageRole } from '@beatbax/app-core/editor/song-page-model';
import { getChannelColor } from '@beatbax/ui-tokens/channel-meta';
import { VisualSelection } from '@beatbax/app-core/editor/visual-selection';
import { groupSelectedBlocksIntoSequence, type LaneBlockSelection } from '@beatbax/app-core/editor/group-selection';
import { readArrangeDrag, type ArrangeDragEvent } from '../../lib/arrangement-drag';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';

export interface DesktopSongPageHandle {
  update: (source: string, ast: unknown) => void;
  dispose: () => void;
}

export interface EditSequenceInfo {
  section: string;
  role: string;
  sequence: string;
}

interface DesktopSongPageProps {
  songRef: Ref<DesktopSongPageHandle>;
  onApplySource: (next: string, previous: string) => boolean | void;
  onEditSequence?: (info: EditSequenceInfo) => void;
}

function parseQuiet(source: string): ReturnType<typeof parse> | null {
  try {
    return parse(source);
  } catch {
    return null;
  }
}

type LocalDrag = { kind: 'form'; index: number } | { kind: 'role'; role: string; index: number };

function roleSteps(role: SongPageRole): number {
  return role.items.reduce((sum, item) => sum + Math.max(1, item.steps || 1), 0);
}

function gapIndex(track: HTMLElement, clientX: number): number {
  const clips = [...track.querySelectorAll<HTMLElement>('[data-song-clip]')];
  for (let i = 0; i < clips.length; i++) {
    const rect = clips[i]!.getBoundingClientRect();
    if (clientX < rect.left + rect.width / 2) return i;
  }
  return clips.length;
}

/**
 * Form chip-gap index from a drag event (spec 133 UX follow-up): walks the
 * form chips row by row (flex-wrap) and returns the gap whose midpoint the
 * pointer has not yet passed. Handles wrapped rows by checking both axes.
 */
function formGapIndex(container: HTMLElement, clientX: number, clientY: number): number {
  const chips = [...container.querySelectorAll<HTMLElement>('[data-form-index]')];
  for (let i = 0; i < chips.length; i++) {
    const rect = chips[i]!.getBoundingClientRect();
    const midX = rect.left + rect.width / 2;
    const midY = rect.top + rect.height / 2;
    // Same row: compare X. Pointer on a row above this chip's row: insert before.
    if (clientY < rect.top) return i;
    if (clientY <= rect.bottom && clientX < midX) return i;
    if (clientY < midY && clientY >= rect.top) return i;
  }
  return chips.length;
}

const EMPTY_MODEL: SongPageModel = { sections: {}, forms: {}, roleChannels: {}, roleInstruments: {} };

function DesktopSongPage({ songRef, onApplySource, onEditSequence }: DesktopSongPageProps): React.JSX.Element {
  const [source, setSource] = useState('');
  const [chip, setChip] = useState('gameboy');
  const [model, setModel] = useState<SongPageModel>(EMPTY_MODEL);
  const [ast, setAst] = useState<AST | null>(null);
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const modelRef = useRef(model);
  modelRef.current = model;
  const localDrag = useRef<LocalDrag | null>(null);
  const [formMenu, setFormMenu] = useState<{ index: number; name: string; x: number; y: number } | null>(null);
  const [formDropAt, setFormDropAt] = useState<number | null>(null);
  const [roleMenu, setRoleMenu] = useState<{ role: string; index: number; x: number; y: number } | null>(null);
  const [insertChooser, setInsertChooser] = useState<{ role: string; gapIndex: number; x: number; y: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const selectionsRef = useRef<Map<string, VisualSelection>>(new Map());
  const [, setSelTick] = useState(0);
  const [sectionMenu, setSectionMenu] = useState<{ name: string; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const renamingRef = useRef<string | null>(null);
  renamingRef.current = renaming;

  const update = useCallback((nextSource: string, nextAst: unknown) => {
    if (!nextSource.trim()) {
      // Authoritative empty document (cleared or closed file): reset the page
      // instead of keeping stale sections, clips and selection.
      selectionsRef.current.clear();
      setSource(nextSource);
      setChip('gameboy');
      setModel(EMPTY_MODEL);
      setAst(null);
      setSelectedSection(null);
      return;
    }
    // Retain the last good model only when the document does not parse at all.
    // A valid document with zero sections (classic song, or all sections removed
    // in Code mode) must update the model and source.
    const parsed = parseQuiet(nextSource);
    if (!parsed && Object.keys(modelRef.current.sections).length > 0) {
      return;
    }
    const next = readSongPageModel(nextSource, parsed ?? nextAst);
    selectionsRef.current.clear();
    setSource(nextSource);
    setChip(parsed?.chip ?? (nextAst as { chip?: string } | null)?.chip ?? 'gameboy');
    setModel(next);
    setAst(parsed ?? (nextAst as AST | null) ?? null);
    setSelectedSection((current) => {
      if (current && next.sections[current]) return current;
      const order = Object.values(next.forms)[0]?.sectionNames ?? [];
      return order.find((name) => next.sections[name]) ?? Object.keys(next.sections)[0] ?? null;
    });
  }, []);

  useImperativeHandle(songRef, () => ({ update, dispose: () => undefined }), [update]);

  const sections = model.sections;
  const formName = Object.keys(model.forms)[0] ?? null;
  const formSections: string[] = formName ? (model.forms[formName]?.sectionNames ?? []) : [];
  const seenSections = new Set<string>();
  const sectionNames: string[] = [];
  for (const name of [...formSections, ...Object.keys(sections)]) {
    if (!sections[name] || seenSections.has(name)) continue;
    seenSections.add(name);
    sectionNames.push(name);
  }
  const repeats = new Map<string, number>();
  for (const name of formSections) repeats.set(name, (repeats.get(name) ?? 0) + 1);

  const commit = (next: string) => {
    if (onApplySource(next, sourceRef.current) === false) {
      setNotice('The text changed; parse and try again.');
      return;
    }
    selectionsRef.current.clear();
    setSource(next);
    setModel(readSongPageModel(next, null));
    setAst(parseQuiet(next));
    setNotice(null);
  };

  const withAst = () => {
    const ast = parseQuiet(sourceRef.current);
    if (!ast) setNotice('Could not read the song.');
    return ast;
  };

  const focusClip = (selector: string) => {
    const focus = () => { rootRef.current?.querySelector<HTMLElement>(selector)?.focus(); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focus);
    else focus();
  };

  const createFirstSection = () => {
    const ast = parseQuiet(sourceRef.current);
    if (!ast) {
      setNotice('Could not read the song.');
      return;
    }
    const res = createFirstSectionScaffold(sourceRef.current, ast);
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not create a section.');
      return;
    }
    const applied = onApplySource(res.nextSource, sourceRef.current);
    if (applied === false) {
      setNotice('The text changed; parse and try again.');
      return;
    }
    setSource(res.nextSource);
    setModel(readSongPageModel(res.nextSource, null));
    setAst(parseQuiet(res.nextSource));
    setSelectedSection(res.sectionName ?? null);
    setNotice(null);
  };

  const reorderForm = (from: number, to: number) => {
    if (!formName || from === to) return;
    const ast = withAst();
    if (!ast) return;
    const model = inspectFormTarget(sourceRef.current, ast, formName);
    const res = moveFormSection(sourceRef.current, model, from, to);
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not reorder the form.');
      return;
    }
    commit(res.nextSource);
  };

  const onFormMenu = (index: number, action: 'dup' | 'del') => {
    if (!formName) return;
    const ast = withAst();
    if (!ast) return;
    const model = inspectFormTarget(sourceRef.current, ast, formName);
    const res = action === 'dup'
      ? duplicateFormSection(sourceRef.current, model, index)
      : deleteFormSection(sourceRef.current, model, index);
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not edit the form.');
      return;
    }
    commit(res.nextSource);
  };

  const editRole = (_role: SongPageRole, edit: (source: string, ast: NonNullable<ReturnType<typeof parseQuiet>>) => { ok: boolean; reason?: string; nextSource: string } | null) => {
    if (!selectedSection) return;
    const ast = withAst();
    if (!ast) return;
    const res = edit(sourceRef.current, ast);
    if (!res) return;
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not edit the role.');
      return;
    }
    commit(res.nextSource);
  };

  const insertOnRole = (role: SongPageRole, name: string, index: number) => {
    editRole(role, (source, ast) => {
      const target = inspectSectionRoleTarget(source, ast, selectedSection!, role.role);
      const inserted = insertSectionRoleItem(source, target, name, null);
      if (!inserted.ok || index >= target.items.length) return inserted;
      const nextAst = parseQuiet(inserted.nextSource);
      if (!nextAst) return { ok: false, reason: 'Could not place the item.', nextSource: source };
      const movedTarget = inspectSectionRoleTarget(inserted.nextSource, nextAst, selectedSection!, role.role);
      return moveSectionRoleItem(inserted.nextSource, movedTarget, movedTarget.items.length - 1, index);
    });
  };

  const moveOnRole = (role: SongPageRole, from: number, to: number) => {
    if (from === to) return;
    editRole(role, (source, ast) => {
      const target = inspectSectionRoleTarget(source, ast, selectedSection!, role.role);
      const dest = from < to ? to - 1 : to;
      if (dest === from) return null;
      return moveSectionRoleItem(source, target, from, dest);
    });
  };

  const deleteOnRole = (role: SongPageRole, index: number) => {
    editRole(role, (source, ast) => {
      const target = inspectSectionRoleTarget(source, ast, selectedSection!, role.role);
      return deleteSectionRoleItem(source, target, index);
    });
  };

  const selKey = (role: string) => `${selectedSection ?? ''}/${role}`;
  const readSel = (role: string): VisualSelection | undefined => selectionsRef.current.get(selKey(role));
  const selectionFor = (role: string): VisualSelection => {
    const key = selKey(role);
    let sel = selectionsRef.current.get(key);
    if (!sel) {
      sel = new VisualSelection();
      selectionsRef.current.set(key, sel);
    }
    return sel;
  };
  const isClipSelected = (role: string, index: number): boolean => readSel(role)?.has(index) ?? false;
  const bumpSelection = () => setSelTick((tick) => tick + 1);

  const onClipClick = (role: string, index: number, event: ReactMouseEvent) => {
    event.stopPropagation();
    const sel = selectionFor(role);
    if (event.shiftKey) sel.extend(index);
    else if (event.ctrlKey || event.metaKey) sel.toggle(index);
    else {
      selectionsRef.current.forEach((other) => other.clear());
      sel.select(index);
    }
    bumpSelection();
  };

  /** Group the current clip selection into a new seq (117 T022/T023). */
  const groupIntoSequence = () => {
    if (!selectedSection) return;
    const ast = withAst();
    if (!ast) return;
    const active = modelRef.current.sections[selectedSection];
    if (!active) return;
    const lanes: LaneBlockSelection[] = active.roles.map((role) => ({
      target: { kind: 'role', sectionName: selectedSection, role: role.role },
      selection: selectionFor(role.role),
    }));
    let base = 'group';
    for (const lane of lanes) {
      if (lane.selection.size === 0) continue;
      const target = lane.target as { kind: 'role'; role: string };
      const first = lane.selection.indices()[0]!;
      const item = active.roles.find((entry) => entry.role === target.role)?.items[first];
      if (item?.name) base = `${item.name}_seq`;
      break;
    }
    const res = groupSelectedBlocksIntoSequence(sourceRef.current, ast, lanes, base);
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not group the selection.');
      return;
    }
    if (onApplySource(res.nextSource, sourceRef.current) === false) {
      setNotice('The text changed; parse and try again.');
      return;
    }
    selectionsRef.current.clear();
    setSource(res.nextSource);
    setModel(readSongPageModel(res.nextSource, null));
    setAst(parseQuiet(res.nextSource));
    setNotice(`Grouped into seq ${res.newSeqName}. It is listed in the Sequence Bank; rename it there.`);
  };

  const deleteSectionByName = (name: string) => {
    const ast = withAst();
    if (!ast) return;
    const res = deleteSection(sourceRef.current, ast, name);
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not delete the section.');
      return;
    }
    if (onApplySource(res.nextSource, sourceRef.current) === false) {
      setNotice('The text changed; parse and try again.');
      return;
    }
    const next = readSongPageModel(res.nextSource, null);
    setSource(res.nextSource);
    setModel(next);
    setAst(parseQuiet(res.nextSource));
    setSelectedSection((current) => (current === name ? (Object.keys(next.sections)[0] ?? null) : current));
    const from = res.removedFromForms ?? [];
    setNotice(`Deleted section ${name}${from.length > 0 ? ` (removed from ${from.map((entry) => `${entry.formName} ×${entry.count}`).join(', ')})` : ''}.`);
  };

  const commitSectionRename = () => {
    const current = renamingRef.current;
    if (!current) return;
    renamingRef.current = null;
    setRenaming(null);
    const ast = withAst();
    if (!ast) return;
    const res = renameSection(sourceRef.current, ast, current, renameValue.trim());
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not rename the section.');
      return;
    }
    if (onApplySource(res.nextSource, sourceRef.current) === false) {
      setNotice('The text changed; parse and try again.');
      return;
    }
    setSource(res.nextSource);
    setModel(readSongPageModel(res.nextSource, null));
    setAst(parseQuiet(res.nextSource));
    setSelectedSection((prev) => (prev === current ? renameValue.trim() : prev));
    setNotice(null);
  };

  // Close any open menu on outside click.
  useEffect(() => {
    if (!formMenu && !roleMenu && !insertChooser && !sectionMenu) return;
    const onDown = (event: MouseEvent) => {
      if (!(event.target as Element | null)?.closest?.('.bb-song-page__menu')) {
        setFormMenu(null);
        setRoleMenu(null);
        setInsertChooser(null);
        setSectionMenu(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [formMenu, roleMenu, insertChooser, sectionMenu]);

  /** Move an item to a concrete item index within its own role (keyboard semantics). */
  const moveRoleItem = (role: SongPageRole, from: number, to: number) => {
    editRole(role, (source, ast) => {
      const target = inspectSectionRoleTarget(source, ast, selectedSection!, role.role);
      if (from < 0 || from >= target.items.length || to < 0 || to >= target.items.length || from === to) {
        return null;
      }
      return moveSectionRoleItem(source, target, from, to);
    });
  };

  /**
   * Move an item from one role to another in a single source edit. Returns the
   * destination index (or null when refused). `toIndex` is a desired item index;
   * values at or beyond the destination length append to the end.
   */
  const transferRoleItem = (fromRole: string, fromIndex: number, toRole: string, toIndex: number): number | null => {
    if (!selectedSection) return null;
    const ast = withAst();
    if (!ast) return null;
    const name = modelRef.current.sections[selectedSection]?.roles
      .find((entry) => entry.role === fromRole)?.items[fromIndex]?.name;
    if (!name) return null;
    const removed = deleteSectionRoleItem(
      sourceRef.current,
      inspectSectionRoleTarget(sourceRef.current, ast, selectedSection, fromRole),
      fromIndex,
    );
    if (!removed.ok) {
      setNotice(removed.reason ?? 'Could not move the item.');
      return null;
    }
    const nextAst = parseQuiet(removed.nextSource);
    if (!nextAst) {
      setNotice('Could not place the item.');
      return null;
    }
    const dest = inspectSectionRoleTarget(removed.nextSource, nextAst, selectedSection, toRole);
    const preLength = dest.items.length;
    let inserted = insertSectionRoleItem(removed.nextSource, dest, name, null);
    let destIndex = preLength;
    if (inserted.ok && toIndex >= 0 && toIndex < preLength) {
      const placedAst = parseQuiet(inserted.nextSource);
      if (placedAst) {
        const placed = inspectSectionRoleTarget(inserted.nextSource, placedAst, selectedSection, toRole);
        const moved = moveSectionRoleItem(inserted.nextSource, placed, preLength, toIndex);
        if (moved.ok) {
          inserted = moved;
          destIndex = toIndex;
        }
      }
    }
    if (!inserted.ok) {
      setNotice(inserted.reason ?? 'Could not move the item.');
      return null;
    }
    commit(inserted.nextSource);
    return destIndex;
  };

  const addSection = () => {
    if (!formName || !selectedSection) return;
    const ast = withAst();
    if (!ast) return;
    const formModel = inspectFormTarget(sourceRef.current, ast, formName);
    const index = formModel.items.findIndex((item) => item.name === selectedSection);
    if (index < 0) {
      setNotice('The selected section is not in the form.');
      return;
    }
    const res = cloneSectionInForm(sourceRef.current, ast, formModel, index);
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not add a section.');
      return;
    }
    const before = new Set(Object.keys(modelRef.current.sections));
    const next = readSongPageModel(res.nextSource, null);
    const added = Object.keys(next.sections).find((name) => !before.has(name)) ?? null;
    if (onApplySource(res.nextSource, sourceRef.current) === false) {
      setNotice('The text changed; parse and try again.');
      return;
    }
    setSource(res.nextSource);
    setModel(next);
    setAst(parseQuiet(res.nextSource));
    if (added) setSelectedSection(added);
    setNotice(null);
  };

  /**
   * Drop on a role card (spec 133 T014, decision 4): bank payloads assign —
   * the role's item list becomes exactly the dropped reference (a pattern drop
   * first creates the `<pattern>_seq` wrapper). One `onApplySource` call = one
   * undo. Local drags (reorder/transfer) keep their existing chip-gap paths.
   */
  const onCardDrop = (role: SongPageRole) => (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    const local = localDrag.current;
    localDrag.current = null;

    // Local drags within/between needs-conversion cards keep positional semantics.
    if (local?.kind === 'role') {
      const index = gapIndex(event.currentTarget, event.clientX);
      if (local.role === role.role) {
        moveOnRole(role, local.index, index);
        return;
      }
      if (selectedSection) {
        transferRoleItem(local.role, local.index, role.role, index);
        return;
      }
    }

    const payload = readArrangeDrag(event as unknown as ArrangeDragEvent);
    if (payload?.kind !== 'bank' || !selectedSection) return;
    const ast = withAst();
    if (!ast) return;
    const target = inspectSectionRoleTarget(sourceRef.current, ast, selectedSection, role.role);
    const res = assignBankDropToRole(sourceRef.current, ast, target, {
      item: payload.item,
      name: payload.name,
    });
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not assign the dropped item.');
      return;
    }
    if (onApplySource(res.nextSource, sourceRef.current) === false) {
      setNotice('The text changed; parse and try again.');
      return;
    }
    selectionsRef.current.clear();
    setSource(res.nextSource);
    setModel(readSongPageModel(res.nextSource, null));
    setAst(parseQuiet(res.nextSource));
    setNotice(
      res.newSeqName
        ? `Created seq ${res.newSeqName} from ${payload.name} and assigned it to ${role.role}.`
        : `Assigned ${payload.name} to ${role.role}.`,
    );
  };

  const onSectionKeyDown = (index: number) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const delta = event.key === 'ArrowLeft' ? -1 : 1;
    const next = (index + delta + sectionNames.length) % sectionNames.length;
    const name = sectionNames[next];
    if (!name) return;
    setSelectedSection(name);
    focusClip(`[data-section-name="${name}"]`);
  };

  const onFormClipKeyDown = (index: number) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const mod = event.metaKey || event.ctrlKey;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (index > 0) {
        reorderForm(index, index - 1);
        focusClip(`[data-form-index="${index - 1}"]`);
      }
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (index < formSections.length - 1) {
        reorderForm(index, index + 1);
        focusClip(`[data-form-index="${index + 1}"]`);
      }
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      onFormMenu(index, 'del');
      focusClip(`[data-form-index="${Math.min(index, formSections.length - 2)}"]`);
      return;
    }
    if (mod && event.key.toLowerCase() === 'd') {
      event.preventDefault();
      onFormMenu(index, 'dup');
      return;
    }
    if ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu') {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      setFormMenu({ index, name: formSections[index] ?? '', x: rect.left, y: rect.bottom });
    }
  };

  const onRoleClipKeyDown = (role: SongPageRole, index: number) => (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      if (index > 0) {
        moveRoleItem(role, index, index - 1);
        focusClip(`[data-song-clip-role="${role.role}"][data-song-clip-index="${index - 1}"]`);
      }
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      if (index < role.items.length - 1) {
        moveRoleItem(role, index, index + 1);
        focusClip(`[data-song-clip-role="${role.role}"][data-song-clip-index="${index + 1}"]`);
      }
      return;
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault();
      const roles = selectedSection ? sections[selectedSection]?.roles ?? [] : [];
      const roleIndex = roles.findIndex((entry) => entry.role === role.role);
      const target = event.key === 'ArrowUp' ? roles[roleIndex - 1] : roles[roleIndex + 1];
      if (!target) return;
      const destIndex = transferRoleItem(role.role, index, target.role, index);
      if (destIndex != null) focusClip(`[data-song-clip-role="${target.role}"][data-song-clip-index="${destIndex}"]`);
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      const willDelete = role.items.length > 1;
      deleteOnRole(role, index);
      if (willDelete) focusClip(`[data-song-clip-role="${role.role}"][data-song-clip-index="${Math.min(index, role.items.length - 2)}"]`);
      return;
    }
    if ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu') {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      setRoleMenu({ role: role.role, index, x: rect.left, y: rect.bottom });
    }
  };

  // ── Metadata + settings panel data (spec 133 T012, decision 6 — display only) ──
  const metadata = ast?.metadata;
  const metaName = metadata?.name ?? '';
  const metaArtist = metadata?.artist ?? '';
  const metaTags = (metadata?.tags ?? []).join(', ');
  const metaDescription = metadata?.description ?? '';
  const settingBpm = ast?.bpm;
  const settingStepsPerBar = ast?.stepsPerBar;
  const settingScale = ast?.scale;
  const settingChip = ast?.chip ?? chip;
  const settingRegion = ast?.chipRegion;
  const chipLower = (settingChip ?? '').toLowerCase();
  const showRegion = chipLower === 'nes' || chipLower === 'sms';

  /** Overview column: metadata + settings panels (display state, spec 133 decision 6). */
  const overviewPanels = (
    <div className="bb-song-page__overview">
      <section className="bb-song-page__metadata-panel" aria-label="Song metadata">
        <div className="bb-song-page__panel-heading">
          <div className="bb-song-page__label">Song metadata</div>
        </div>
        <div className="bb-song-page__metadata-fields">
          <span><b>Name</b> <span data-metadata-value="name">{metaName}</span></span>
          <span><b>Artist</b> <span data-metadata-value="artist">{metaArtist}</span></span>
          <span><b>Tags</b> <span data-metadata-value="tags">{metaTags}</span></span>
          <span className="bb-song-page__metadata-description">
            <b>Description</b>{' '}
            <span data-metadata-value="description">{metaDescription}</span>
          </span>
        </div>
      </section>
      <section className="bb-song-page__settings-panel" aria-label="Song settings">
        <div className="bb-song-page__settings-heading">
          <div className="bb-song-page__label" id="bb-song-settings-title">Song settings</div>
          <div className="bb-song-page__settings-summary">
            {settingBpm != null ? <span><b>Tempo</b> {settingBpm} BPM</span> : null}
            {settingStepsPerBar != null ? <span><b>Steps per bar</b> <span data-setting-value="steps">{settingStepsPerBar}</span></span> : null}
            {settingScale ? (
              <span><b>Scale</b> <span data-setting-value="scale">{settingScale.root} {settingScale.mode} ({settingScale.enforcement})</span></span>
            ) : null}
            <span><b>Chip</b> {settingChip}</span>
            {showRegion && settingRegion ? (
              <span><b>Region</b> <span data-setting-value="region">{settingRegion.toUpperCase()}</span></span>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );

  if (sectionNames.length === 0) {
    return (
      <div className="bb-song-page" ref={rootRef}>
        {overviewPanels}
        <div className="bb-song-page__empty">
          <div className="bb-song-page__label">Classic song without sections</div>
          <div className="bb-song-page__empty-notice" role="note">
            <span className="bb-song-page__empty-icon" aria-hidden="true">ⓘ</span>
            <span>This song arranges patterns per channel and has no sections yet. Sections group what every channel plays into named parts such as Verse and Chorus. Nothing is converted automatically.</span>
            <button type="button" className="bb-song-page__empty-action" onClick={createFirstSection}>Create first section</button>
          </div>
          {notice ? <p className="bb-song-page__notice">{notice}</p> : null}
        </div>
      </div>
    );
  }

  const active = selectedSection && sections[selectedSection] ? sections[selectedSection] : null;

  /**
   * True when the role is a single-sequence role (exactly one item, kind 'seq')
   * — renders the mockup-02 card. Everything else is a needs-conversion card.
   */
  const isSingleSequenceRole = (role: SongPageRole): boolean =>
    role.items.length === 1 && role.items[0]?.kind === 'seq';

  return (
    <div className="bb-song-page" ref={rootRef}>
      {overviewPanels}
      <div className="bb-song-page__block">
        <div className="bb-song-page__label">Sections <span>the parts of this song. Pick one to see what every channel plays in it.</span></div>
        <div className="bb-song-page__sections" role="tablist" aria-label="Sections">
          {sectionNames.map((name, index) => {
            const steps = sections[name] ? Math.max(0, ...sections[name].roles.map(roleSteps)) : 0;
            const times = repeats.get(name) ?? 0;
            return (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={selectedSection === name}
                tabIndex={selectedSection === name ? 0 : -1}
                data-section-name={name}
                className={`bb-song-page__section${selectedSection === name ? ' bb-song-page__section--active' : ''}`}
                onClick={() => { selectionsRef.current.clear(); setSelectedSection(name); }}
                onKeyDown={onSectionKeyDown(index)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setSectionMenu({ name, x: event.clientX, y: event.clientY });
                }}
              >
                {times > 1 ? <span className="bb-song-page__section-repeat-tag">×{times}</span> : null}
                {name}
                <small>{steps > 0 ? `${steps} st` : '—'}</small>
              </button>
            );
          })}
          {renaming && sectionNames.includes(renaming) ? (
            <input
              className="bb-song-page__rename"
              autoFocus
              value={renameValue}
              aria-label={`Rename section ${renaming}`}
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') commitSectionRename();
                if (event.key === 'Escape') { renamingRef.current = null; setRenaming(null); }
              }}
              onBlur={commitSectionRename}
            />
          ) : null}
          {formName ? (
            <button type="button" className="bb-song-page__section bb-song-page__section--add" onClick={addSection} title="Copy the selected section and place that copy next in the form">
              + New section
            </button>
          ) : null}
        </div>
      </div>
      {formName ? (
        <div className="bb-song-page__block">
          <div className="bb-song-page__label">Form {formName} <span>the order the parts play. The same part can appear more than once. Drag to reorder · right-click to duplicate or remove.</span></div>
          <div
            className="bb-song-page__form"
            aria-label={`Form ${formName}`}
            onDragOver={(event) => {
              if (localDrag.current?.kind !== 'form') return;
              event.preventDefault();
              setFormDropAt(formGapIndex(event.currentTarget, event.clientX, event.clientY));
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                setFormDropAt(null);
              }
            }}
          >
            {formSections.map((name, index) => (
              <div key={`${name}:${index}`} className="bb-song-page__form-chip-wrap">
                {formDropAt === index && localDrag.current?.kind === 'form' ? (
                  <span className="bb-song-page__form-insert-marker" aria-hidden="true" />
                ) : null}
                <button
                  type="button"
                  className={`bb-song-page__form-clip${name === selectedSection ? ' is-current' : ''}`}
                  data-form-index={index}
                  draggable
                  title={`${name}. Drag to reorder. Right-click to duplicate or remove.`}
                  onClick={() => { if (sections[name]) setSelectedSection(name); }}
                  onKeyDown={onFormClipKeyDown(index)}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    setFormMenu({ index, name, x: event.clientX, y: event.clientY });
                  }}
                  onDragStart={() => { localDrag.current = { kind: 'form', index }; }}
                  onDragEnd={() => { localDrag.current = null; setFormDropAt(null); }}
                  onDrop={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    const from = localDrag.current?.kind === 'form' ? localDrag.current.index : null;
                    const gap = formDropAt ?? index;
                    localDrag.current = null;
                    setFormDropAt(null);
                    if (from != null) {
                      // moveFormSection's toIndex is post-removal: a gap at or
                      // after the source shifts down by one.
                      const to = from < gap ? gap - 1 : gap;
                      reorderForm(from, to);
                    }
                  }}
                >
                  {name}
                </button>
              </div>
            ))}
            {formDropAt === formSections.length && localDrag.current?.kind === 'form' ? (
              <span className="bb-song-page__form-insert-marker" aria-hidden="true" />
            ) : null}
          </div>
        </div>
      ) : null}
      {active && selectedSection ? (
        <div className="bb-song-page__block">
          <div className="bb-song-page__label">
            Section {selectedSection} · roles
            <span>one sequence per role · edit its patterns on the Sequence page. Drop from Banks to assign.</span>
          </div>
          <div className="bb-song-page__role-cards">
            {active.roles.map((role, roleIndex) => {
              const channel = model.roleChannels[role.role] ?? roleIndex + 1;
              // FR-014: single per-chip channel colour source.
              const color = getChannelColor(chip, channel);
              const instrument = model.roleInstruments[role.role];
              const single = isSingleSequenceRole(role);
              const seqItem = single ? role.items[0]! : null;

              if (single && seqItem) {
                // ── Mockup-02 single-sequence card ──
                return (
                  <article
                    key={role.role}
                    className="bb-song-page__role-card"
                    data-role={role.role}
                    style={{ ['--bb-channel' as string]: color }}
                    onDragOver={(event) => { event.preventDefault(); }}
                    onDrop={onCardDrop(role)}
                  >
                    <div className="bb-song-page__role-card-name">
                      <span className="bb-song-page__channel-chip">{channel}</span>
                      <b>{role.role}</b>
                    </div>
                    <div className="bb-song-page__sequence-ref">
                      <b>{seqItem.name}</b>
                      <small>
                        {seqItem.patternCount != null ? `${seqItem.patternCount} patterns · ` : ''}
                        {seqItem.steps} steps
                      </small>
                      {instrument ? (
                        <small className="bb-song-page__instrument-label">{instrument}</small>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="bb-song-page__edit-sequence"
                      onClick={() => onEditSequence?.({
                        section: selectedSection,
                        role: role.role,
                        sequence: seqItem.name,
                      })}
                    >
                      Edit sequence
                    </button>
                  </article>
                );
              }

              // ── Needs-conversion card (legacy role: direct pats / multiple items) ──
              return (
                <article
                  key={role.role}
                  className="bb-song-page__role-card bb-song-page__role-card--needs-conversion"
                  data-role={role.role}
                  style={{ ['--bb-channel' as string]: color }}
                  onDragOver={(event) => { event.preventDefault(); }}
                  onDrop={onCardDrop(role)}
                >
                  <div className="bb-song-page__role-card-name">
                    <span className="bb-song-page__channel-chip">{channel}</span>
                    <b>{role.role}</b>
                  </div>
                  <div className="bb-song-page__item-chips">
                    {role.items.map((item, index) => (
                      <div
                        key={`${item.name}:${index}`}
                        data-song-clip=""
                        data-song-clip-role={role.role}
                        data-song-clip-index={index}
                        role="button"
                        tabIndex={0}
                        aria-label={`${item.name} · ${item.steps} steps in ${role.role}`}
                        aria-selected={isClipSelected(role.role, index)}
                        className={`bb-song-page__item-chip${item.kind === 'seq' ? ' is-seq' : ''}${isClipSelected(role.role, index) ? ' is-selected' : ''}`}
                        draggable
                        title={`${item.name} · ${item.steps} st. Drag to reorder. Click to select · Shift+click for a range · Ctrl/Cmd+click to toggle · right-click for actions.`}
                        onClick={(event) => onClipClick(role.role, index, event)}
                        onDragStart={(event) => {
                          event.stopPropagation();
                          localDrag.current = { kind: 'role', role: role.role, index };
                        }}
                        onDragEnd={() => { localDrag.current = null; }}
                        onKeyDown={onRoleClipKeyDown(role, index)}
                        onContextMenu={(event) => {
                          event.preventDefault();
                          const sel = selectionFor(role.role);
                          if (!sel.has(index)) {
                            selectionsRef.current.forEach((other) => other.clear());
                            sel.select(index);
                            bumpSelection();
                          }
                          setRoleMenu({ role: role.role, index, x: event.clientX, y: event.clientY });
                        }}
                      >
                        <span className="bb-song-page__item-chip-name">{item.name}</span>
                        <span className="bb-song-page__item-chip-len">{item.steps} st</span>
                        {role.items.length > 1 ? (
                          <button
                            type="button"
                            className="bb-song-page__item-chip-remove"
                            aria-label={`Remove ${item.name} from ${role.role}`}
                            onClick={(event) => { event.stopPropagation(); deleteOnRole(role, index); }}
                          >
                            ×
                          </button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : null}
      {notice ? <p className="bb-song-page__notice">{notice}</p> : null}
      {formMenu ? (
        <div className="bb-song-page__menu" style={{ left: formMenu.x, top: formMenu.y }} role="menu">
          <button type="button" onClick={() => { onFormMenu(formMenu.index, 'dup'); setFormMenu(null); }}>Duplicate</button>
          <button type="button" onClick={() => { onFormMenu(formMenu.index, 'del'); setFormMenu(null); }}>Remove</button>
          <button type="button" onClick={() => setFormMenu(null)}>Cancel</button>
        </div>
      ) : null}
      {roleMenu && active ? (() => {
        const menuRole = active.roles.find((entry) => entry.role === roleMenu.role);
        if (!menuRole) return null;
        const atStart = roleMenu.index === 0;
        const atEnd = roleMenu.index === menuRole.items.length - 1;
        return (
          <div className="bb-song-page__menu" style={{ left: roleMenu.x, top: roleMenu.y }} role="menu">
            <button
              type="button"
              title="Create a new seq from a contiguous selection in one lane (refused across lanes or on cycles)"
              onClick={() => { groupIntoSequence(); setRoleMenu(null); }}
            >
              Group into sequence
            </button>
            <button type="button" onClick={() => { setInsertChooser({ role: roleMenu.role, gapIndex: roleMenu.index, x: roleMenu.x, y: roleMenu.y }); setRoleMenu(null); }}>Insert before…</button>
            <button type="button" onClick={() => { setInsertChooser({ role: roleMenu.role, gapIndex: roleMenu.index + 1, x: roleMenu.x, y: roleMenu.y }); setRoleMenu(null); }}>Insert after…</button>
            <button type="button" disabled={atStart} onClick={() => { moveRoleItem(menuRole, roleMenu.index, roleMenu.index - 1); setRoleMenu(null); }}>Move left</button>
            <button type="button" disabled={atEnd} onClick={() => { moveRoleItem(menuRole, roleMenu.index, roleMenu.index + 1); setRoleMenu(null); }}>Move right</button>
            <button type="button" disabled={menuRole.items.length <= 1} onClick={() => { deleteOnRole(menuRole, roleMenu.index); setRoleMenu(null); }}>Remove</button>
            <button type="button" onClick={() => setRoleMenu(null)}>Cancel</button>
          </div>
        );
      })() : null}
      {insertChooser && active ? (() => {
        const menuRole = active.roles.find((entry) => entry.role === insertChooser.role);
        if (!menuRole) return null;
        let chooserItems: Array<{ name: string; kind: 'pat' | 'seq' }> = [];
        try {
          chooserItems = listStatementSpans(source)
            .filter((span) => span.kind === 'pat' || span.kind === 'seq')
            .map((span) => ({ name: span.name, kind: span.kind as 'pat' | 'seq' }));
        } catch {
          chooserItems = [];
        }
        return (
          <div className="bb-song-page__menu" style={{ left: insertChooser.x, top: insertChooser.y }} role="dialog" aria-label="Insert into role">
            <select
              autoFocus
              aria-label="Insert pattern or sequence"
              value=""
              onChange={(event) => {
                const name = event.currentTarget.value;
                if (!name) return;
                insertOnRole(menuRole, name, insertChooser.gapIndex);
                setInsertChooser(null);
              }}
            >
              <option value="">Insert pattern or sequence…</option>
              {chooserItems.map((item) => (
                <option key={item.name} value={item.name}>{item.name}{item.kind === 'seq' ? ' (sequence)' : ''}</option>
              ))}
            </select>
            <button type="button" onClick={() => setInsertChooser(null)}>Cancel</button>
          </div>
        );
      })() : null}
      {sectionMenu ? (
        <div className="bb-song-page__menu" style={{ left: sectionMenu.x, top: sectionMenu.y }} role="menu">
          <button
            type="button"
            onClick={() => {
              setRenaming(sectionMenu.name);
              setRenameValue(sectionMenu.name);
              setSectionMenu(null);
            }}
          >
            Rename…
          </button>
          <button
            type="button"
            title="Delete the section definition and every form reference (refused when it is a form's last section)"
            onClick={() => { deleteSectionByName(sectionMenu.name); setSectionMenu(null); }}
          >
            Delete
          </button>
          <button type="button" onClick={() => setSectionMenu(null)}>Cancel</button>
        </div>
      ) : null}
    </div>
  );
}

export function createDesktopSongPage(
  container: HTMLElement,
  options: {
    onApplySource: (next: string, previous: string) => boolean | void;
    onEditSequence?: (info: EditSequenceInfo) => void;
  },
): DesktopSongPageHandle {
  const handleRef: { current: DesktopSongPageHandle | null } = { current: null };
  const root = mountReactRoot(container);
  flushSync(() => {
    root.render(
      <DesktopSongPage
        songRef={(handle) => { handleRef.current = handle; }}
        onApplySource={options.onApplySource}
        onEditSequence={options.onEditSequence}
      />,
    );
  });
  return {
    update: (source, ast) => handleRef.current?.update(source, ast),
    dispose: () => unmountReactRoot(container, root),
  };
}
