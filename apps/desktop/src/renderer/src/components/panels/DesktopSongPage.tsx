import { useCallback, useEffect, useImperativeHandle, useRef, useState, type DragEvent as ReactDragEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { parse } from '@beatbax/engine/parser';
import {
  cloneSectionInForm,
  createFirstSectionScaffold,
  deleteFormSection,
  deleteSectionRoleItem,
  duplicateFormSection,
  insertSectionRoleItem,
  inspectFormTarget,
  inspectSectionRoleTarget,
  deleteSection,
  moveFormSection,
  moveSectionRoleItem,
  renameSection,
} from '@beatbax/app-core/editor/section-form-writeback';
import { readSongPageModel, type SongPageModel, type SongPageRole } from '@beatbax/app-core/editor/song-page-model';
import { VisualSelection } from '@beatbax/app-core/editor/visual-selection';
import { groupSelectedBlocksIntoSequence, type LaneBlockSelection } from '@beatbax/app-core/editor/group-selection';
import { readArrangeDrag, type ArrangeDragEvent } from '../../lib/arrangement-drag';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';

export interface DesktopSongPageHandle {
  update: (source: string, ast: unknown) => void;
  dispose: () => void;
}

interface DesktopSongPageProps {
  songRef: Ref<DesktopSongPageHandle>;
  onApplySource: (next: string, previous: string) => boolean | void;
}

function parseQuiet(source: string): ReturnType<typeof parse> | null {
  try {
    return parse(source);
  } catch {
    return null;
  }
}

type LocalDrag = { kind: 'form'; index: number } | { kind: 'role'; role: string; index: number };

const STEP_PX = 11;
const STEPS_PER_BAR = 16;
const CHANNEL_COLORS = ['#569cd6', '#9cdcfe', '#4ec9b0', '#ce9178', '#dcdcaa', '#c586c0', '#6a9955', '#f44747'];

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

function DesktopSongPage({ songRef, onApplySource }: DesktopSongPageProps): React.JSX.Element {
  const [source, setSource] = useState('');
  const [model, setModel] = useState<SongPageModel>({ sections: {}, forms: {}, roleChannels: {} });
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const modelRef = useRef(model);
  modelRef.current = model;
  const localDrag = useRef<LocalDrag | null>(null);
  const [dropAt, setDropAt] = useState<{ role: string; index: number; name?: string } | null>(null);
  const [formMenu, setFormMenu] = useState<{ index: number; name: string; x: number; y: number } | null>(null);
  const selectionsRef = useRef<Map<string, VisualSelection>>(new Map());
  const [, setSelTick] = useState(0);
  const [clipMenu, setClipMenu] = useState<{ x: number; y: number; role: string; index: number } | null>(null);
  const [sectionMenu, setSectionMenu] = useState<{ name: string; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const renamingRef = useRef<string | null>(null);
  renamingRef.current = renaming;

  const update = useCallback((nextSource: string, nextAst: unknown) => {
    const next = readSongPageModel(nextSource, nextAst);
    const kept = modelRef.current;
    if (Object.keys(next.sections).length === 0 && !nextSource.trim() && Object.keys(kept.sections).length > 0) {
      return;
    }
    selectionsRef.current.clear();
    setSource(nextSource);
    setModel(next);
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
    setNotice(null);
  };

  const withAst = () => {
    const ast = parseQuiet(sourceRef.current);
    if (!ast) setNotice('Could not read the song.');
    return ast;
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

  const editRole = (role: SongPageRole, edit: (source: string, ast: NonNullable<ReturnType<typeof parseQuiet>>) => { ok: boolean; reason?: string; nextSource: string } | null) => {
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

  const onClipContextMenu = (role: string, index: number, event: ReactMouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const sel = selectionFor(role);
    if (!sel.has(index)) {
      selectionsRef.current.forEach((other) => other.clear());
      sel.select(index);
      bumpSelection();
    }
    setClipMenu({ x: event.clientX, y: event.clientY, role, index });
  };

  const onClipKey = (role: SongPageRole, index: number, event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const sel = selectionFor(role.role);
      if (sel.moveFocus(event.key === 'ArrowLeft' ? -1 : 1, 0, role.items.length - 1) != null) bumpSelection();
      return;
    }
    if (event.key === 'F10' && event.shiftKey) {
      event.preventDefault();
      const sel = selectionFor(role.role);
      if (!sel.has(index)) {
        selectionsRef.current.forEach((other) => other.clear());
        sel.select(index);
        bumpSelection();
      }
      const rect = event.currentTarget.getBoundingClientRect();
      setClipMenu({ x: rect.left, y: rect.bottom, role: role.role, index });
    }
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
    setSelectedSection((prev) => (prev === current ? renameValue.trim() : prev));
    setNotice(null);
  };

  // Close any open menu on outside click.
  useEffect(() => {
    if (!clipMenu && !sectionMenu && !formMenu) return;
    const onDown = (event: MouseEvent) => {
      if (!(event.target as Element | null)?.closest?.('.bb-song-page__menu')) {
        setClipMenu(null);
        setSectionMenu(null);
        setFormMenu(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [clipMenu, sectionMenu, formMenu]);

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
    if (added) setSelectedSection(added);
    setNotice(null);
  };

  const onLaneDrop = (role: SongPageRole) => (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDropAt(null);
    const index = gapIndex(event.currentTarget, event.clientX);
    const local = localDrag.current;
    localDrag.current = null;
    if (local?.kind === 'role' && local.role === role.role) {
      moveOnRole(role, local.index, index);
      return;
    }
    if (local?.kind === 'role' && selectedSection) {
      const name = modelRef.current.sections[selectedSection]?.roles.find((entry) => entry.role === local.role)?.items[local.index]?.name;
      const ast = withAst();
      if (!name || !ast) return;
      const removed = deleteSectionRoleItem(sourceRef.current, inspectSectionRoleTarget(sourceRef.current, ast, selectedSection, local.role), local.index);
      if (!removed.ok) {
        setNotice(removed.reason ?? 'Could not move the item.');
        return;
      }
      const nextAst = parseQuiet(removed.nextSource);
      if (!nextAst) {
        setNotice('Could not place the item.');
        return;
      }
      const dest = inspectSectionRoleTarget(removed.nextSource, nextAst, selectedSection, role.role);
      let inserted = insertSectionRoleItem(removed.nextSource, dest, name, null);
      if (inserted.ok && index < dest.items.length) {
        const placedAst = parseQuiet(inserted.nextSource);
        if (!placedAst) {
          setNotice('Could not place the item.');
          return;
        }
        const placed = inspectSectionRoleTarget(inserted.nextSource, placedAst, selectedSection, role.role);
        inserted = moveSectionRoleItem(inserted.nextSource, placed, placed.items.length - 1, index);
      }
      if (!inserted.ok) {
        setNotice(inserted.reason ?? 'Could not move the item.');
        return;
      }
      commit(inserted.nextSource);
      return;
    }
    const payload = readArrangeDrag(event as unknown as ArrangeDragEvent);
    if (payload?.kind === 'bank') insertOnRole(role, payload.name, index);
  };

  if (sectionNames.length === 0) {
    return (
      <div className="bb-song-page">
        <div className="bb-song-page__empty">
          <p>This song arranges patterns per channel and has no sections yet. Sections group what every channel plays into named parts. Nothing is converted automatically.</p>
          <button type="button" onClick={createFirstSection}>Create first section</button>
          {notice ? <p className="bb-song-page__notice">{notice}</p> : null}
        </div>
      </div>
    );
  }

  const active = selectedSection && sections[selectedSection] ? sections[selectedSection] : null;
  const timelineSteps = Math.max(STEPS_PER_BAR, ...(active?.roles.map(roleSteps) ?? [0]));
  const barCount = Math.ceil(timelineSteps / STEPS_PER_BAR);
  const pendingName = dropAt?.name;

  return (
    <div className="bb-song-page">
      <div className="bb-song-page__block">
        <div className="bb-song-page__label">Sections <span>the parts of this song. Pick one to see what every channel plays in it.</span></div>
        <div className="bb-song-page__sections" role="tablist" aria-label="Sections">
          {sectionNames.map((name) => {
            const steps = sections[name] ? Math.max(0, ...sections[name].roles.map(roleSteps)) : 0;
            const times = repeats.get(name) ?? 0;
            return (
              renaming === name ? (
                <input
                  key={name}
                  className="bb-song-page__rename"
                  autoFocus
                  value={renameValue}
                  aria-label={`Rename section ${name}`}
                  onChange={(event) => setRenameValue(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') commitSectionRename();
                    if (event.key === 'Escape') { renamingRef.current = null; setRenaming(null); }
                  }}
                  onBlur={commitSectionRename}
                />
              ) : (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={selectedSection === name}
                className={`bb-song-page__section${selectedSection === name ? ' bb-song-page__section--active' : ''}`}
                onClick={() => { selectionsRef.current.clear(); setSelectedSection(name); }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setSectionMenu({ name, x: event.clientX, y: event.clientY });
                }}
              >
                {name}
                <small>{steps > 0 ? `${steps} st` : '—'}{times > 0 ? ` · ×${times}` : ''}</small>
              </button>
              )
            );
          })}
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
          <div className="bb-song-page__form" aria-label={`Form ${formName}`}>
            {formSections.map((name, index) => (
              <button
                key={`${name}:${index}`}
                type="button"
                className={`bb-song-page__form-clip${name === selectedSection ? ' is-current' : ''}`}
                draggable
                title={`${name}. Drag to reorder. Right-click to duplicate or remove.`}
                onClick={() => { if (sections[name]) setSelectedSection(name); }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setFormMenu({ index, name, x: event.clientX, y: event.clientY });
                }}
                onDragStart={() => { localDrag.current = { kind: 'form', index }; }}
                onDragOver={(event) => { event.preventDefault(); }}
                onDrop={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  const from = localDrag.current?.kind === 'form' ? localDrag.current.index : null;
                  localDrag.current = null;
                  if (from != null) reorderForm(from, index);
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      {active && selectedSection ? (
        <div className="bb-song-page__block bb-song-page__block--lanes">
          <div className="bb-song-page__label">
            Section {selectedSection} · role lanes
            <span>time runs left to right. One row per channel. Drop a pattern or sequence from Banks. Click clips to select (Shift range, Ctrl/Cmd toggle); right-click for Group into sequence.</span>
          </div>
          <div className="bb-song-page__timeline">
            <div className="bb-song-page__ruler" style={{ width: 120 + timelineSteps * STEP_PX }}>
              {Array.from({ length: barCount }, (_, bar) => (
                <span key={bar} style={{ left: 120 + bar * STEPS_PER_BAR * STEP_PX }}>{bar + 1}</span>
              ))}
            </div>
            {active.roles.map((role, roleIndex) => {
              const channel = model.roleChannels[role.role] ?? roleIndex + 1;
              const color = CHANNEL_COLORS[(channel - 1) % CHANNEL_COLORS.length] ?? CHANNEL_COLORS[0];
              let cursor = 0;
              const marker = dropAt?.role === role.role
                ? role.items.slice(0, dropAt.index).reduce((sum, item) => sum + Math.max(1, item.steps || 1), 0) * STEP_PX
                : null;
              return (
                <div key={role.role} className="bb-song-page__lane" data-role={role.role} style={{ ['--ch' as string]: color }}>
                  <div className="bb-song-page__lane-name">
                    <b>{role.role}</b>
                    <small>ch {channel}</small>
                  </div>
                  <div
                    className="bb-song-page__lane-track"
                    style={{ width: timelineSteps * STEP_PX }}
                    onDragOver={(event) => {
                      event.preventDefault();
                      const index = gapIndex(event.currentTarget, event.clientX);
                      const local = localDrag.current;
                      const payload = readArrangeDrag(event as unknown as ArrangeDragEvent);
                      const fromBank = payload?.kind === 'bank' ? payload.name : undefined;
                      const fromOther = local?.kind === 'role' && local.role !== role.role
                        ? active.roles.find((entry) => entry.role === local.role)?.items[local.index]?.name
                        : undefined;
                      setDropAt({ role: role.role, index, name: fromBank ?? fromOther });
                    }}
                    onDrop={onLaneDrop(role)}
                  >
                    {marker != null ? <span className="bb-song-page__insert" style={{ left: marker }} /> : null}
                    {role.items.map((item, index) => {
                      const left = cursor * STEP_PX;
                      const width = Math.max(1, item.steps || 1) * STEP_PX - 4;
                      cursor += Math.max(1, item.steps || 1);
                      return (
                        <div
                          key={`${item.name}:${index}`}
                          data-song-clip=""
                          className={`bb-song-page__clip${item.kind === 'seq' ? ' is-seq' : ''}${isClipSelected(role.role, index) ? ' is-selected' : ''}`}
                          style={{ left, width }}
                          draggable
                          tabIndex={0}
                          role="button"
                          aria-selected={isClipSelected(role.role, index)}
                          title={`${item.name} · ${item.steps} st. Drag along the lane. Click to select · Shift+click for a range · Ctrl/Cmd+click to toggle · right-click or Shift+F10 for actions.`}
                          onClick={(event) => onClipClick(role.role, index, event)}
                          onContextMenu={(event) => onClipContextMenu(role.role, index, event)}
                          onKeyDown={(event) => onClipKey(role, index, event)}
                          onDragStart={(event) => {
                            event.stopPropagation();
                            localDrag.current = { kind: 'role', role: role.role, index };
                          }}
                          onDragEnd={() => { localDrag.current = null; setDropAt(null); }}
                        >
                          <span className="bb-song-page__clip-name">{item.name}</span>
                          <span className="bb-song-page__clip-len">{item.steps} st</span>
                          {item.contour.length > 0 ? (
                            <span className="bb-song-page__roll" aria-hidden="true">
                              {item.contour.map((sample, sampleIndex) => (
                                <i key={sampleIndex} style={{ height: sample < 0 ? 0 : `${Math.max(15, Math.round(sample * 100))}%` }} />
                              ))}
                            </span>
                          ) : null}
                          {role.items.length > 1 ? (
                            <button
                              type="button"
                              className="bb-song-page__clip-remove"
                              aria-label={`Remove ${item.name} from ${role.role}`}
                              onClick={(event) => { event.stopPropagation(); deleteOnRole(role, index); }}
                            >
                              ×
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
      {active && selectedSection ? (
        <div className="bb-song-page__block">
          <div className="bb-song-page__label">Song text <span>the lanes are this section. The form underneath is the play order.</span></div>
          <pre className="bb-song-page__code">{`section ${selectedSection} {\n${active.roles.map((role) => {
            const names = role.items.map((item) => item.name);
            if (dropAt?.role === role.role && pendingName) names.splice(Math.min(dropAt.index, names.length), 0, pendingName);
            return `  ${role.role} = ${names.join(' ')}`;
          }).join('\n')}\n}${(() => {
            const formLine = sourceRef.current.split('\n').find((line) => /^\s*form\s+/.test(line))?.trim();
            return formLine ? `\n${formLine}` : '';
          })()}`}</pre>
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
      {clipMenu ? (
        <div className="bb-song-page__menu" style={{ left: clipMenu.x, top: clipMenu.y }} role="menu">
          <button
            type="button"
            title="Create a new seq from a contiguous selection in one lane (refused across lanes or on cycles)"
            onClick={() => { groupIntoSequence(); setClipMenu(null); }}
          >
            Group into sequence
          </button>
          <button
            type="button"
            onClick={() => {
              const role = active?.roles.find((entry) => entry.role === clipMenu.role);
              if (role) deleteOnRole(role, clipMenu.index);
              setClipMenu(null);
            }}
          >
            Remove
          </button>
          <button type="button" onClick={() => setClipMenu(null)}>Cancel</button>
        </div>
      ) : null}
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
  options: { onApplySource: (next: string, previous: string) => boolean | void },
): DesktopSongPageHandle {
  const handleRef: { current: DesktopSongPageHandle | null } = { current: null };
  const root = mountReactRoot(container);
  flushSync(() => {
    root.render(
      <DesktopSongPage
        songRef={(handle) => { handleRef.current = handle; }}
        onApplySource={options.onApplySource}
      />,
    );
  });
  return {
    update: (source, ast) => handleRef.current?.update(source, ast),
    dispose: () => unmountReactRoot(container, root),
  };
}
