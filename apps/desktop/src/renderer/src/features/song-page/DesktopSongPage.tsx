import { Fragment, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { flushSync } from 'react-dom';
import { parse } from '@beatbax/engine/parser';
import type { AST } from '@beatbax/engine';
import {
  assignInstrumentToChannel,
  cloneSectionInForm,
  createFirstSectionScaffold,
  deleteFormSection,
  duplicateFormSection,
  inspectFormTarget,
  moveFormSection,
  renameSection,
  deleteSection,
} from '@beatbax/app-core/editor/section-form-writeback';
import { upsertSongMeta, type SongMetaKey } from '@beatbax/app-core/editor/song-metadata-writeback';
import {
  setChipRegionDirective,
  setScaleDirective,
  setStepsPerBarDirective,
  type ChipRegionValue,
  type ScaleEnforcementValue,
} from '@beatbax/app-core/editor/song-settings-writeback';
import {
  buildSongChannelChips,
  readSongPageModel,
  type SongPageModel,
} from '@beatbax/app-core/editor/song-page-model';
import type { SongPagePlayback } from '@beatbax/app-core/editor/song-page-playback';
import { getAllChannelMeta, getChannelColor } from '@beatbax/ui-tokens/channel-meta';
import { Icon, Tooltip } from '../../design-system';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';

export interface DesktopSongPageHandle {
  update: (source: string, ast: unknown) => void;
  /** Spec 139: push the derived playback indicators (null clears them). */
  setPlayback: (state: SongPagePlayback | null) => void;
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
  /** Click a pattern chip: switch to the Pattern page and select that pattern. */
  onEditPattern?: (patternName: string) => void;
  /** Double-click a section/form chip: switch to Sequence page and focus that section. */
  onNavigateToSection?: (sectionName: string) => void;
  /** Spec 132 FR-002: route tempo edits to the transport strip's BPM editor. */
  onEditTempo?: () => void;
}

function parseQuiet(source: string): ReturnType<typeof parse> | null {
  try {
    return parse(source);
  } catch {
    return null;
  }
}

type LocalDrag = { kind: 'form'; index: number };

/**
 * Form chip-gap index from a drag event (spec 133 UX follow-up): walks the
 * form chips row by row (flex-wrap), skips rows above the pointer, and
 * returns the gap before the first chip in the pointer's row whose
 * horizontal midpoint the pointer has not yet passed.
 */
function formGapIndex(container: HTMLElement, clientX: number, clientY: number): number {
  const chips = [...container.querySelectorAll<HTMLElement>('[data-form-index]')];
  for (let i = 0; i < chips.length; i++) {
    const rect = chips[i]!.getBoundingClientRect();
    const midX = rect.left + rect.width / 2;
    if (clientY < rect.top) return i;
    if (clientY <= rect.bottom && clientX < midX) return i;
  }
  return chips.length;
}

const EMPTY_MODEL: SongPageModel = {
  sections: {},
  forms: {},
  roleChannels: {},
  roleInstruments: {},
  channelInstruments: {},
  channelRoles: {},
  instrumentNames: [],
};

/** Spec 140 FR-006: overview collapse state persistence key. Absent = collapsed (default). */
const OVERVIEW_EXPANDED_KEY = 'beatbax:song-page:overview-expanded';

/** Info icon with hover tooltip — replaces long inline helper text (spec 133 UX review).
 *  Rendered as an inline SVG (design-system Icon), not the ⓘ codepoint: macOS
 *  font fallback in Electron substitutes a question mark for U+24D8. The help
 *  text uses the design-system Tooltip rather than a native title attribute:
 *  native title tooltips do not reliably appear in Electron on macOS. */
function InfoIcon({ text }: { text: string }): React.JSX.Element {
  return (
    <Tooltip content={text}>
      <span className="bb-song-page__info-icon" aria-label={text} role="img">
        <Icon name="information-circle" className="bb-song-page__info-icon-svg" />
      </span>
    </Tooltip>
  );
}

/**
 * Scale editor options (spec 132 FR-004). Mirrors the parser's own tables
 * (packages/engine/src/parser/scale-awareness.ts SCALE_MODES and the
 * canonical sharp roots) — the parser remains the authority; these lists
 * only populate the select options. A current value outside the list is
 * prepended so existing directives round-trip unchanged.
 */
const SCALE_ROOTS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SCALE_MODES = [
  'major', 'minor', 'dorian', 'phrygian', 'lydian', 'mixolydian', 'locrian',
  'pentatonic_major', 'pentatonic_minor', 'blues', 'chromatic',
];

function withCurrent(list: string[], current: string | undefined): string[] {
  return current && !list.includes(current) ? [current, ...list] : list;
}

function DesktopSongPage({ songRef, onApplySource, onEditSequence, onEditPattern, onNavigateToSection, onEditTempo }: DesktopSongPageProps): React.JSX.Element {
  const [source, setSource] = useState('');
  const [chip, setChip] = useState('gameboy');
  const [model, setModel] = useState<SongPageModel>(EMPTY_MODEL);
  const [ast, setAst] = useState<AST | null>(null);
  const [selectedSection, setSelectedSection] = useState<string | null>(null);
  /** Spec 139: live playback indicators pushed by the workspace. */
  const [playback, setPlaybackState] = useState<SongPagePlayback | null>(null);
  const playbackRef = useRef<SongPagePlayback | null>(null);
  /** Spec 139 T030b + FixBrief review fix (PR 337): the playback
   *  occurrence (section name + form entry index) when the user last
   *  clicked a section manually — follow is overridden until playback
   *  crosses into a different occurrence (the next boundary). Tracking the
   *  occurrence, not just the section name, lets follow resume at
   *  repeated-section boundaries (form `verse, verse, chorus`: the second
   *  verse is a new occurrence even though its name is unchanged). */
  const followOverrideRef = useRef<{ sectionName: string; formEntryIndex: number | null } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const sourceRef = useRef(source);
  sourceRef.current = source;
  const modelRef = useRef(model);
  modelRef.current = model;
  const localDrag = useRef<LocalDrag | null>(null);
  const [formMenu, setFormMenu] = useState<{ index: number; name: string; x: number; y: number } | null>(null);
  const [formDropAt, setFormDropAt] = useState<number | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [sectionMenu, setSectionMenu] = useState<{ name: string; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const renamingRef = useRef<string | null>(null);
  renamingRef.current = renaming;
  /** UX review: manual override to reveal the Form row when it would otherwise collapse. */
  const [showForm, setShowForm] = useState(false);
  /** Spec 140: Metadata/Settings detail panels expanded (default collapsed, FR-006). */
  const [overviewExpanded, setOverviewExpanded] = useState<boolean>(() => {
    try {
      return localStorage.getItem(OVERVIEW_EXPANDED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  /** Spec 124: in-place metadata edit form state. */
  const [metadataEditing, setMetadataEditing] = useState(false);
  const [metaDraft, setMetaDraft] = useState({ name: '', artist: '', description: '', tags: '' });
  const editMetadataBtnRef = useRef<HTMLButtonElement>(null);
  /** Spec 132: in-place song settings edit form state. */
  const [settingsEditing, setSettingsEditing] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState({
    stepsPerBar: '4',
    // '' = no scale chosen yet (the root select's "not set" placeholder);
    // picking a root is what declares a scale — no separate checkbox.
    scaleRoot: '',
    scaleMode: 'major',
    scaleEnforcement: 'warn',
    region: 'ntsc',
  });
  const editSettingsBtnRef = useRef<HTMLButtonElement>(null);

  const update = useCallback((nextSource: string, nextAst: unknown) => {
    if (!nextSource.trim()) {
      setSource(nextSource);
      setChip('gameboy');
      setModel(EMPTY_MODEL);
      setAst(null);
      setSelectedSection(null);
      return;
    }
    const parsed = parseQuiet(nextSource);
    if (!parsed && Object.keys(modelRef.current.sections).length > 0) {
      return;
    }
    const next = readSongPageModel(nextSource, parsed ?? nextAst);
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

  const setPlayback = useCallback((state: SongPagePlayback | null) => {
    playbackRef.current = state;
    // Stop (null) ends follow; the selection stays where it is.
    if (state === null) followOverrideRef.current = null;
    setPlaybackState(state);
  }, []);

  /** Spec 139 T030b: a manual section click overrides follow playback until
   *  the next section boundary (the playing occurrence at click time is the
   *  reference the override clears against). */
  const selectSection = useCallback((name: string) => {
    const state = playbackRef.current;
    followOverrideRef.current = state?.sectionName
      ? { sectionName: state.sectionName, formEntryIndex: state.formEntryIndex }
      : null;
    setSelectedSection(name);
  }, []);

  useImperativeHandle(songRef, () => ({ update, setPlayback, dispose: () => undefined }), [update, setPlayback]);

  const sections = model.sections;
  // Spec 139 T030b: follow playback — the displayed section tracks the
  // playing section. A manual click overrides until playback crosses into a
  // different occurrence (section name + form entry index); stop (null)
  // ends follow and keeps the selection; paused keeps state (the workspace
  // simply stops pushing new positions).
  useEffect(() => {
    const name = playback?.sectionName;
    if (!name) return;
    const override = followOverrideRef.current;
    if (override != null) {
      const sameOccurrence =
        name === override.sectionName &&
        (playback?.formEntryIndex ?? null) === override.formEntryIndex;
      if (sameOccurrence) return;
      followOverrideRef.current = null;
    }
    if (sections[name]) setSelectedSection(name);
  }, [playback, sections]);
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

  // T017 (FR-008, decision 8): the Form row is redundant when it lists every
  // section exactly once, in declaration order — identical to the Sections row.
  const declarationOrder = Object.keys(sections);
  const formIsRedundant = formName !== null &&
    formSections.length === declarationOrder.length &&
    formSections.every((name, i) => name === declarationOrder[i]);

  const commit = (next: string) => {
    if (onApplySource(next, sourceRef.current) === false) {
      setNotice('The text changed; parse and try again.');
      return;
    }
    setSource(next);
    setModel(readSongPageModel(next, null));
    setAst(parseQuiet(next));
    setNotice(null);
  };

  const withAst = () => {
    const ast = parseQuiet(sourceRef.current);
    // Spec 135: a parse failure is surfaced by the shared workspace banner
    // (which also states that edits are paused), not by a page notice.
    return ast;
  };

  const focusClip = (selector: string) => {
    const focus = () => { rootRef.current?.querySelector<HTMLElement>(selector)?.focus(); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(focus);
    else focus();
  };

  /**
   * Restore focus to a button after its edit form closes. Deferred to the
   * next frame because the button only exists once the form has unmounted —
   * but skipped when focus has already moved to a real element in the
   * meantime (the user clicked or tabbed elsewhere), so the restore never
   * steals focus.
   */
  const focusSoon = (ref: React.RefObject<HTMLButtonElement | null>) => {
    const restore = () => {
      const active = document.activeElement;
      if (active && active !== document.body) return;
      ref.current?.focus();
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(restore);
    else restore();
  };

  const createFirstSection = () => {
    const ast = parseQuiet(sourceRef.current);
    if (!ast) {
      // Spec 135: the shared workspace banner covers the parse failure.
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

  /**
   * Instrument dropdown change (spec 133 decision 14): assign or change the
   * instrument on a channel. Writes `channel N => inst X` via the app-core
   * write-back — the one approved write path on the Song page.
   */
  const assignInstrument = (channelId: number, instrumentName: string) => {
    const ast = withAst();
    if (!ast) return;
    const res = assignInstrumentToChannel(sourceRef.current, ast, channelId, instrumentName);
    if (!res.ok) {
      setNotice(res.reason ?? 'Could not assign the instrument.');
      return;
    }
    commit(res.nextSource);
  };

  // ── Metadata editing (spec 124) ──

  const openMetadataEdit = () => {
    const md = ast?.metadata;
    setMetaDraft({
      name: md?.name ?? '',
      artist: md?.artist ?? '',
      description: md?.description ?? '',
      tags: (md?.tags ?? []).join(', '),
    });
    setMetadataEditing(true);
  };

  const cancelMetadataEdit = () => {
    setMetadataEditing(false);
    setMetaDraft({ name: '', artist: '', description: '', tags: '' });
    // Return focus to the Edit button.
    focusSoon(editMetadataBtnRef);
  };

  const saveMetadataEdit = () => {
    const md = ast?.metadata;
    const current = {
      name: md?.name ?? '',
      artist: md?.artist ?? '',
      description: md?.description ?? '',
      tags: (md?.tags ?? []).join(', '),
    };
    const fields: SongMetaKey[] = ['name', 'artist', 'description', 'tags'];
    const draft = { ...metaDraft };
    let next = sourceRef.current;
    let anyApplied = false;

    // FR-006/SC-002: each changed field is one onApplySource call = one undo step.
    // On failure, keep the form open and retain the draft so the user can retry.
    for (const key of fields) {
      const draftVal = draft[key].trim();
      const curVal = current[key].trim();
      if (draftVal === curVal) continue;
      const res = upsertSongMeta(next, key, draftVal);
      if (!res.ok) {
        setNotice(res.reason ?? `Could not save ${key}.`);
        return;
      }
      if (res.nextSource !== next) {
        const prev = next;
        next = res.nextSource;
        if (onApplySource(next, prev) === false) {
          setNotice('The text changed; parse and try again.');
          return;
        }
        anyApplied = true;
      }
    }

    // All writes succeeded — close the form and clear the draft.
    setMetadataEditing(false);
    setMetaDraft({ name: '', artist: '', description: '', tags: '' });

    if (anyApplied) {
      setSource(next);
      setModel(readSongPageModel(next, null));
      setAst(parseQuiet(next));
      setNotice(null);
    }
    // Return focus to the Edit button.
    focusSoon(editMetadataBtnRef);
  };

  // ── Settings editing (spec 132) ──

  const openSettingsEdit = () => {
    const scale = ast?.scale;
    setSettingsDraft({
      stepsPerBar: String(ast?.stepsPerBar ?? ast?.time ?? 4),
      scaleRoot: scale?.root ?? '',
      scaleMode: scale?.mode ?? 'major',
      scaleEnforcement: scale?.enforcement ?? 'warn',
      region: (ast?.chipRegion ?? 'ntsc').toLowerCase(),
    });
    setSettingsEditing(true);
  };

  const cancelSettingsEdit = () => {
    setSettingsEditing(false);
    setSettingsDraft({ stepsPerBar: '4', scaleRoot: '', scaleMode: 'major', scaleEnforcement: 'warn', region: 'ntsc' });
    focusSoon(editSettingsBtnRef);
  };

  const saveSettingsEdit = () => {
    const current = ast;
    let next = sourceRef.current;
    let changed = false;

    const draftSteps = Number(settingsDraft.stepsPerBar);
    if (!Number.isInteger(draftSteps) || draftSteps < 1) {
      setNotice('Steps per bar must be a positive integer.');
      return;
    }
    const currentSteps = current?.stepsPerBar ?? current?.time ?? 4;
    if (draftSteps !== currentSteps) {
      const res = setStepsPerBarDirective(next, draftSteps);
      if (!res.ok) {
        setNotice(res.reason ?? 'Could not save steps per bar.');
        return;
      }
      if (res.nextSource !== next) { next = res.nextSource; changed = true; }
    }

    const scale = current?.scale;
    if (scale) {
      const enforcement = settingsDraft.scaleEnforcement as ScaleEnforcementValue;
      if (settingsDraft.scaleRoot !== scale.root
        || settingsDraft.scaleMode !== scale.mode
        || enforcement !== scale.enforcement) {
        const res = setScaleDirective(next, {
          root: settingsDraft.scaleRoot,
          mode: settingsDraft.scaleMode,
          enforcement,
        });
        if (!res.ok) {
          setNotice(res.reason ?? 'Could not save the scale.');
          return;
        }
        if (res.nextSource !== next) { next = res.nextSource; changed = true; }
      }
    } else if (settingsDraft.scaleRoot !== '') {
      // No scale directive yet — picking a root in the select is itself the
      // change, so the draft values are written even when they equal defaults.
      const res = setScaleDirective(next, {
        root: settingsDraft.scaleRoot,
        mode: settingsDraft.scaleMode,
        enforcement: settingsDraft.scaleEnforcement as ScaleEnforcementValue,
      });
      if (!res.ok) {
        setNotice(res.reason ?? 'Could not save the scale.');
        return;
      }
      if (res.nextSource !== next) { next = res.nextSource; changed = true; }
    }

    const chipLower = ((current?.chip ?? chip) ?? '').toLowerCase();
    const regionEditable = chipLower === 'nes' || chipLower === 'sms';
    if (regionEditable) {
      const currentRegion = (current?.chipRegion ?? 'ntsc').toLowerCase();
      if (settingsDraft.region !== currentRegion) {
        const res = setChipRegionDirective(next, settingsDraft.region as ChipRegionValue);
        if (!res.ok) {
          setNotice(res.reason ?? 'Could not save the region.');
          return;
        }
        if (res.nextSource !== next) { next = res.nextSource; changed = true; }
      }
    }

    if (changed) {
      // FR-009: the whole save applies as one undoable edit; on failure the
      // form stays open with the draft so the user can retry.
      if (onApplySource(next, sourceRef.current) === false) {
        setNotice('The text changed; parse and try again.');
        return;
      }
      setSource(next);
      setModel(readSongPageModel(next, null));
      setAst(parseQuiet(next));
    }
    setSettingsEditing(false);
    setNotice(null);
    focusSoon(editSettingsBtnRef);
  };

  // Close any open menu on outside click.
  useEffect(() => {
    if (!formMenu && !sectionMenu) return;
    const onDown = (event: MouseEvent) => {
      if (!(event.target as Element | null)?.closest?.('.bb-pgrid__context-menu')) {
        setFormMenu(null);
        setSectionMenu(null);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [formMenu, sectionMenu]);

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

  const onSectionKeyDown = (index: number) => (event: React.KeyboardEvent<HTMLButtonElement>) => {
    const name = sectionNames[index];
    if (!name) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      const delta = event.key === 'ArrowLeft' ? -1 : 1;
      const next = (index + delta + sectionNames.length) % sectionNames.length;
      const nextName = sectionNames[next];
      if (!nextName) return;
      setSelectedSection(nextName);
      focusClip(`[data-section-name="${nextName}"]`);
      return;
    }
    if (event.key === 'F2') {
      event.preventDefault();
      setRenaming(name);
      setRenameValue(name);
      return;
    }
    if (event.key === 'Delete') {
      event.preventDefault();
      deleteSectionByName(name);
      return;
    }
    if ((event.key === 'F10' && event.shiftKey) || event.key === 'ContextMenu') {
      event.preventDefault();
      const rect = event.currentTarget.getBoundingClientRect();
      setSectionMenu({ name, x: rect.left, y: rect.bottom });
    }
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

  /**
   * Spec 140 FR-002/FR-008: toggle the Metadata/Settings detail panels.
   * Collapsing while an edit form is open discards the draft (equivalent to
   * Cancel); the cancel handlers' focus restore is a no-op on the now-hidden
   * Edit buttons, so focus stays on the chevron.
   */
  const toggleOverview = () => {
    const next = !overviewExpanded;
    if (!next) {
      if (metadataEditing) cancelMetadataEdit();
      if (settingsEditing) cancelSettingsEdit();
    }
    setOverviewExpanded(next);
    try {
      localStorage.setItem(OVERVIEW_EXPANDED_KEY, next ? 'true' : 'false');
    } catch {
      // localStorage unavailable — the toggle still works for this session.
    }
  };

  /** Spec 140 FR-001: summary bar fields. Missing values are omitted (tempo)
   *  rather than shown as "not set"; an undeclared scale shows "none" with
   *  the same styling as the other values (maintainer UX review — matches
   *  the "— none —" vocabulary of the instrument dropdowns on this page). */
  const summaryName = metaName || 'Untitled';
  const summaryFields: { key: string; label: string | null; value: string; title?: string }[] = [
    { key: 'name', label: null, value: summaryName, title: summaryName },
    ...(settingBpm != null ? [{ key: 'tempo', label: 'Tempo', value: `${settingBpm} BPM` }] : []),
    { key: 'chip', label: 'Chip', value: settingChip },
    settingScale
      ? { key: 'scale', label: 'Scale', value: `${settingScale.root} ${settingScale.mode}` }
      : { key: 'scale', label: 'Scale', value: 'none' },
  ];

  /** Spec 140: compact summary bar + collapsible overview detail. The panels
   *  stay mounted and toggle via the --collapsed class (display: none) so the
   *  124/132 edit forms and their tests are unaffected (SC-003). */
  const overviewPanels = (
    <>
      <div className="bb-song-page__summary-bar">
        {summaryFields.map((field, index) => (
          <Fragment key={field.key}>
            {index > 0 ? <span className="bb-song-page__summary-sep" aria-hidden="true">·</span> : null}
            <span
              className={`bb-song-page__summary-item${field.key === 'name' ? ' bb-song-page__summary-name' : ''}`}
              title={field.title}
            >
              {field.label ? <b>{field.label}</b> : null}
              {field.value}
            </span>
          </Fragment>
        ))}
        <button
          type="button"
          className="bb-song-page__summary-chevron"
          aria-expanded={overviewExpanded}
          aria-controls="bb-song-page-overview"
          aria-label={overviewExpanded ? 'Collapse metadata and settings' : 'Expand metadata and settings'}
          title={overviewExpanded ? 'Collapse metadata and settings' : 'Expand metadata and settings'}
          onClick={toggleOverview}
        >
          <Icon name="chevron-down" className="bb-song-page__summary-chevron-svg" />
        </button>
      </div>
      <div
        id="bb-song-page-overview"
        className={`bb-song-page__overview${overviewExpanded ? '' : ' bb-song-page__overview--collapsed'}`}
      >
      <section className="bb-song-page__metadata-panel" aria-label="Metadata">
        <div className="bb-song-page__panel-heading">
          <div className="bb-song-page__label">Metadata</div>
          {!metadataEditing ? (
            <button
              type="button"
              ref={editMetadataBtnRef}
              className="bb-song-page__panel-edit-btn"
              onClick={openMetadataEdit}
              aria-label="Edit metadata"
            >
              Edit
            </button>
          ) : null}
        </div>
        {metadataEditing ? (
          <div className="bb-song-page__metadata-form" role="form" aria-label="Edit metadata">
            <label className="bb-song-page__edit-cell bb-song-page__edit-cell--grow">
              <span className="bb-song-page__form-label">Name</span>
              <input
                type="text"
                className="bb-song-page__form-input"
                data-metadata-field="name"
                value={metaDraft.name}
                onChange={(e) => setMetaDraft((d) => ({ ...d, name: e.target.value }))}
                autoFocus
              />
            </label>
            <label className="bb-song-page__edit-cell bb-song-page__edit-cell--grow">
              <span className="bb-song-page__form-label">Artist</span>
              <input
                type="text"
                className="bb-song-page__form-input"
                data-metadata-field="artist"
                value={metaDraft.artist}
                onChange={(e) => setMetaDraft((d) => ({ ...d, artist: e.target.value }))}
              />
            </label>
            <label className="bb-song-page__edit-cell bb-song-page__edit-cell--grow">
              <span className="bb-song-page__form-label">
                Tags <InfoIcon text="Comma-separated; saved as one quoted tag list." />
              </span>
              <input
                type="text"
                className="bb-song-page__form-input"
                data-metadata-field="tags"
                value={metaDraft.tags}
                onChange={(e) => setMetaDraft((d) => ({ ...d, tags: e.target.value }))}
              />
            </label>
            <label className="bb-song-page__edit-cell bb-song-page__edit-cell--full">
              <span className="bb-song-page__form-label">Description</span>
              <textarea
                className="bb-song-page__form-textarea"
                data-metadata-field="description"
                value={metaDraft.description}
                onChange={(e) => setMetaDraft((d) => ({ ...d, description: e.target.value }))}
                rows={4}
              />
            </label>
            <div className="bb-song-page__form-actions">
              <button
                type="button"
                className="bb-song-page__form-btn bb-song-page__form-btn--primary"
                onClick={saveMetadataEdit}
              >
                Save changes
              </button>
              <button
                type="button"
                className="bb-song-page__form-btn"
                onClick={cancelMetadataEdit}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="bb-song-page__metadata-fields">
            <span><b>Name</b> <span data-metadata-value="name">{metaName || <em className="bb-song-page__not-set">not set</em>}</span></span>
            <span><b>Artist</b> <span data-metadata-value="artist">{metaArtist || <em className="bb-song-page__not-set">not set</em>}</span></span>
            <span><b>Tags</b> <span data-metadata-value="tags">{metaTags || <em className="bb-song-page__not-set">not set</em>}</span></span>
            <span className="bb-song-page__metadata-description">
              <b>Description</b>
              <span data-metadata-value="description">{metaDescription || <em className="bb-song-page__not-set">not set</em>}</span>
            </span>
          </div>
        )}
      </section>
      <section className="bb-song-page__settings-panel" aria-label="Settings">
        <div className="bb-song-page__panel-heading">
          <div className="bb-song-page__label" id="bb-song-settings-title">Settings</div>
          {!settingsEditing ? (
            <button
              type="button"
              ref={editSettingsBtnRef}
              className="bb-song-page__panel-edit-btn"
              onClick={openSettingsEdit}
              aria-label="Edit settings"
            >
              Edit
            </button>
          ) : null}
        </div>
        {settingsEditing ? (
          <div className="bb-song-page__settings-form" role="form" aria-label="Edit settings">
            <div className="bb-song-page__edit-cell">
              <span className="bb-song-page__form-label">
                Tempo <InfoIcon text="Tempo is edited from the transport bar's BPM control — the single tempo editor." />
              </span>
              <div className="bb-song-page__edit-cell-row">
                <span data-setting-field="tempo">{settingBpm != null ? `${settingBpm} BPM` : 'not set'}</span>
                <button
                  type="button"
                  className="bb-song-page__form-btn"
                  data-setting-action="edit-tempo"
                  onClick={() => onEditTempo?.()}
                >
                  Edit tempo…
                </button>
              </div>
            </div>
            <label className="bb-song-page__edit-cell">
              <span className="bb-song-page__form-label">
                Steps per bar <InfoIcon text="Bar grouping and numbering only — does not change note duration." />
              </span>
              <input
                type="number"
                min={1}
                step={1}
                className="bb-song-page__form-input bb-song-page__settings-number"
                data-setting-field="stepsPerBar"
                value={settingsDraft.stepsPerBar}
                onChange={(e) => setSettingsDraft((d) => ({ ...d, stepsPerBar: e.target.value }))}
              />
            </label>
            <div className="bb-song-page__edit-cell">
              <span className="bb-song-page__form-label">
                Scale <InfoIcon text="Song scale for parser diagnostics (warn / error / off). Channel locks are unchanged." />
              </span>
              <div className="bb-song-page__edit-cell-row">
                <select
                  className="bb-song-page__form-input"
                  data-setting-field="scaleRoot"
                  aria-label="Scale root"
                  value={settingsDraft.scaleRoot}
                  onChange={(e) => setSettingsDraft((d) => ({ ...d, scaleRoot: e.target.value }))}
                >
                  {settingScale == null ? <option value="">not set</option> : null}
                  {withCurrent(SCALE_ROOTS, settingsDraft.scaleRoot || undefined).map((root) => (
                    <option key={root} value={root}>{root}</option>
                  ))}
                </select>
                {settingScale != null || settingsDraft.scaleRoot !== '' ? (
                  <>
                    <select
                      className="bb-song-page__form-input"
                      data-setting-field="scaleMode"
                      aria-label="Scale mode"
                      value={settingsDraft.scaleMode}
                      onChange={(e) => setSettingsDraft((d) => ({ ...d, scaleMode: e.target.value }))}
                    >
                      {withCurrent(SCALE_MODES, settingsDraft.scaleMode).map((mode) => (
                        <option key={mode} value={mode}>{mode}</option>
                      ))}
                    </select>
                    <select
                      className="bb-song-page__form-input"
                      data-setting-field="scaleEnforcement"
                      aria-label="Scale enforcement"
                      value={settingsDraft.scaleEnforcement}
                      onChange={(e) => setSettingsDraft((d) => ({ ...d, scaleEnforcement: e.target.value }))}
                    >
                      <option value="warn">warn</option>
                      <option value="error">error</option>
                      <option value="off">off</option>
                    </select>
                  </>
                ) : null}
              </div>
            </div>
            <div className="bb-song-page__edit-cell">
              <span className="bb-song-page__form-label">
                Chip <InfoIcon text="Chip identity is read-only here — changing it may invalidate instruments and channel assignments." />
              </span>
              <span data-setting-field="chip">{settingChip}</span>
            </div>
            {showRegion ? (
              <label className="bb-song-page__edit-cell">
                <span className="bb-song-page__form-label">Region</span>
                <select
                  className="bb-song-page__form-input"
                  data-setting-field="region"
                  value={settingsDraft.region}
                  onChange={(e) => setSettingsDraft((d) => ({ ...d, region: e.target.value }))}
                >
                  <option value="ntsc">NTSC</option>
                  <option value="pal">PAL</option>
                </select>
              </label>
            ) : null}
            <div className="bb-song-page__form-actions">
              <button
                type="button"
                className="bb-song-page__form-btn bb-song-page__form-btn--primary"
                onClick={saveSettingsEdit}
              >
                Save settings
              </button>
              <button
                type="button"
                className="bb-song-page__form-btn"
                onClick={cancelSettingsEdit}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="bb-song-page__settings-summary">
            {settingBpm != null ? <span><b>Tempo</b> {settingBpm} BPM</span> : null}
            <span><b>Steps per bar</b> <span data-setting-value="steps">{settingStepsPerBar ?? 4}</span></span>
            {settingScale ? (
              <span><b>Scale</b> <span data-setting-value="scale">{settingScale.root} {settingScale.mode} ({settingScale.enforcement})</span></span>
            ) : (
              <span><b>Scale</b> <span data-setting-value="scale"><em className="bb-song-page__not-set">not set</em></span></span>
            )}
            <span><b>Chip</b> {settingChip}</span>
            {showRegion && settingRegion ? (
              <span><b>Region</b> <span data-setting-value="region">{settingRegion.toUpperCase()}</span></span>
            ) : null}
          </div>
        )}
      </section>
      </div>
    </>
  );

  /** Spec 139 amendment: whole-song per-channel chip timelines — every
   *  section's role items concatenated in playback (form) order, so each
   *  channel row reads as a timeline of the whole arrangement. */
  const channelRows = useMemo(() => {
    const metas = getAllChannelMeta(chip);
    const lists = buildSongChannelChips(model, metas.map((_, index) => index + 1));
    return metas.map((hw, index) => ({
      hw,
      channelId: index + 1,
      chips: lists[index]?.chips ?? [],
    }));
  }, [model, chip]);

  if (sectionNames.length === 0) {
    return (
      <div className="bb-song-page" ref={rootRef}>
        {overviewPanels}
        <div className="bb-song-page__empty">
          <div className="bb-song-page__label">Classic song without sections</div>
          <div className="bb-song-page__empty-notice" role="note">
            <span className="bb-song-page__empty-icon" aria-hidden="true"><Icon name="information-circle" /></span>
            <span>This song arranges patterns per channel and has no sections yet. Sections group what every channel plays into named parts such as Verse and Chorus. Nothing is converted automatically.</span>
            <button type="button" className="bb-song-page__empty-action" onClick={createFirstSection}>Create first section</button>
          </div>
          {notice ? <p className="bb-song-page__notice">{notice}</p> : null}
        </div>
      </div>
    );
  }

  return (
    <div className="bb-song-page" ref={rootRef}>
      {overviewPanels}
      <div className="bb-song-page__block">
        <div className="bb-song-page__label">Sections <InfoIcon text="The parts of this song. Double-click to open one in the Sequence page." /></div>
        <div className="bb-song-page__sections" role="tablist" aria-label="Sections">
          {sectionNames.map((name, index) => {
            if (renaming === name) {
              return (
                <input
                  key={name}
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
              );
            }
            const times = repeats.get(name) ?? 0;
            return (
              <button
                key={name}
                type="button"
                role="tab"
                aria-selected={selectedSection === name}
                tabIndex={selectedSection === name ? 0 : -1}
                data-section-name={name}
                className={`bb-song-page__section${selectedSection === name ? ' bb-song-page__section--active' : ''}${playback?.sectionName === name ? ' bb-song-page__section--playing' : ''}`}
                onClick={() => selectSection(name)}
                onDoubleClick={() => onNavigateToSection?.(name)}
                onKeyDown={onSectionKeyDown(index)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setSectionMenu({ name, x: event.clientX, y: event.clientY });
                }}
              >
                {times > 1 ? <span className="bb-song-page__section-repeat-tag">×{times}</span> : null}
                {name}
              </button>
            );
          })}
          {formName ? (
            <button type="button" className="bb-song-page__section bb-song-page__section--add" onClick={addSection} title="Copy the selected section and place that copy next in the form">
              + New section
            </button>
          ) : null}
          {formName && formIsRedundant ? (
            <button
              type="button"
              className="bb-song-page__section bb-song-page__section--toggle-form"
              onClick={() => setShowForm((v) => !v)}
              title={showForm ? 'Hide the form row' : 'Show the form row to add repeated sections'}
              aria-expanded={showForm}
            >
              {showForm ? '− Hide form' : '+ Show form'}
            </button>
          ) : null}
        </div>
      </div>
      {formName && (!formIsRedundant || showForm) ? (
        <div className="bb-song-page__block">
          <div className="bb-song-page__label">Form <InfoIcon text="The order the parts play. The same part can appear more than once. Drag to reorder · right-click to duplicate or remove · double-click to open in the Sequence page." /></div>
          <div className="bb-song-page__form-row">
            <span className="bb-song-page__form-name">{formName}</span>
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
                    className={`bb-song-page__form-clip${name === selectedSection ? ' is-current' : ''}${playback?.formEntryIndex === index ? ' bb-song-page__form-clip--playing' : ''}`}
                    data-form-index={index}
                    draggable
                    title={`${name}. Drag to reorder. Right-click to duplicate or remove. Double-click to open in the Sequence page.`}
                    onClick={() => { if (sections[name]) selectSection(name); }}
                    onDoubleClick={() => onNavigateToSection?.(name)}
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
        </div>
      ) : null}
      <div className="bb-song-page__block">
          <div className="bb-song-page__label">
            Channels
            <InfoIcon text="Every hardware channel for this chip, with the patterns it plays across the whole song in playback order. Select an instrument to bind or change it. During playback the sounding pattern occurrence and instrument are highlighted." />
          </div>
          <div className="bb-song-page__channel-list">
            {channelRows.map(({ hw, channelId, chips }) => {
              const color = getChannelColor(chip, channelId);
              const instrument = model.channelInstruments[channelId];
              const unbound = chips.length === 0 && !instrument;
              // Role tag only when the channel plays one consistent role across the song.
              const roleNames = new Set(chips.map((chipItem) => chipItem.roleName));
              const roleTag = roleNames.size === 1 ? [...roleNames][0] : null;
              const playingIndex = playback?.channelPatternIndex?.[channelId];
              const playingName = playback?.channelPatterns?.[channelId];
              const playingInst = playback?.channelInstruments?.[channelId];

              return (
                <div
                  key={channelId}
                  className={`bb-song-page__channel-row${unbound ? ' bb-song-page__channel-row--unbound' : ''}`}
                  data-channel-id={channelId}
                  style={{ ['--bb-channel' as string]: color }}
                >
                  <span className="bb-song-page__channel-chip">{channelId}</span>
                  <div className="bb-song-page__channel-hw">
                    <b>{hw.label}</b>
                    {hw.description ? <small>{hw.description}</small> : null}
                  </div>
                  <div className="bb-song-page__channel-default-inst">
                    <span className="bb-song-page__channel-field-label">Default Instrument</span>
                    <select
                      className="bb-song-page__instrument-select"
                      aria-label={`Default instrument for ${hw.label}`}
                      value={instrument ?? ''}
                      onChange={(event) => assignInstrument(channelId, event.target.value)}
                    >
                      <option value="">— none —</option>
                      {model.instrumentNames.map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="bb-song-page__channel-plays">
                    {roleTag ? <span className="bb-song-page__channel-role-tag">{roleTag}</span> : null}
                    {playingInst ? (
                      <span
                        className="bb-song-page__channel-playing-inst"
                        title={`Instrument sounding now on ${hw.label}`}
                      >
                        {playingInst}
                      </span>
                    ) : null}
                    {chips.length > 0 ? (
                      <div className="bb-song-page__channel-pattern-chips">
                        {chips.map((chipItem, chipIndex) => {
                          // Spec 139 amendment: highlight the sounding
                          // occurrence only — a pattern used multiple times
                          // has one chip per occurrence; the name guard
                          // keeps the highlight honest if the playback
                          // projection and the page model ever diverge.
                          const playing =
                            !unbound && playingIndex === chipIndex && playingName === chipItem.name;
                          return (
                            <button
                              key={`${chipItem.sectionName}:${chipIndex}`}
                              type="button"
                              className={`bb-song-page__pattern-chip${playing ? ' bb-song-page__pattern-chip--playing' : ''}`}
                              data-chip-section={chipItem.sectionName}
                              title={`${chipItem.sectionName} · ${chipItem.kind === 'seq' ? `Open sequence ${chipItem.name}` : `Edit pattern ${chipItem.name}`}`}
                              onClick={() => {
                                if (chipItem.kind === 'seq') {
                                  onEditSequence?.({
                                    section: chipItem.sectionName,
                                    role: chipItem.roleName,
                                    sequence: chipItem.name,
                                  });
                                } else {
                                  onEditPattern?.(chipItem.name);
                                }
                              }}
                            >
                              {chipItem.name}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <small>Not bound in this song</small>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      {notice ? <p className="bb-song-page__notice">{notice}</p> : null}
      {formMenu ? (
        <div className="bb-pgrid__context-menu" style={{ left: formMenu.x, top: formMenu.y }} role="menu">
          <button type="button" role="menuitem" className="bb-pgrid__context-menu-item" onClick={() => { onFormMenu(formMenu.index, 'dup'); setFormMenu(null); }}>
            Duplicate
            <span className="bb-pgrid__context-menu-shortcut">Ctrl+D</span>
          </button>
          <button type="button" role="menuitem" className="bb-pgrid__context-menu-item bb-pgrid__context-menu-item--danger" onClick={() => { onFormMenu(formMenu.index, 'del'); setFormMenu(null); }}>
            Remove
            <span className="bb-pgrid__context-menu-shortcut">Del</span>
          </button>
        </div>
      ) : null}
      {sectionMenu ? (
        <div className="bb-pgrid__context-menu" style={{ left: sectionMenu.x, top: sectionMenu.y }} role="menu">
          <button
            type="button"
            role="menuitem"
            className="bb-pgrid__context-menu-item"
            onClick={() => {
              setRenaming(sectionMenu.name);
              setRenameValue(sectionMenu.name);
              setSectionMenu(null);
            }}
          >
            Rename…
            <span className="bb-pgrid__context-menu-shortcut">F2</span>
          </button>
          <button
            type="button"
            role="menuitem"
            className="bb-pgrid__context-menu-item bb-pgrid__context-menu-item--danger"
            title="Delete the section definition and every form reference (refused when it is a form's last section)"
            onClick={() => { deleteSectionByName(sectionMenu.name); setSectionMenu(null); }}
          >
            Delete
            <span className="bb-pgrid__context-menu-shortcut">Del</span>
          </button>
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
    onEditPattern?: (patternName: string) => void;
    onNavigateToSection?: (sectionName: string) => void;
    onEditTempo?: () => void;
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
        onEditPattern={options.onEditPattern}
        onNavigateToSection={options.onNavigateToSection}
        onEditTempo={options.onEditTempo}
      />,
    );
  });
  return {
    update: (source, ast) => handleRef.current?.update(source, ast),
    setPlayback: (state) => handleRef.current?.setPlayback(state),
    dispose: () => unmountReactRoot(container, root),
  };
}
