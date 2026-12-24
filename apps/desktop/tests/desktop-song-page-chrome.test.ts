import { act } from 'react';
import { parse } from '@beatbax/engine/parser';
import {
  createDesktopSongPage,
  type DesktopSongPageHandle,
  type EditSequenceInfo,
} from '../src/renderer/src/features/song-page/DesktopSongPage';
import {
  setArrangeDrag,
  endArrangeDrag,
  ARRANGE_DRAG_MIME,
  type ArrangeDragPayload,
} from '../src/renderer/src/lib/arrangement-drag';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('DesktopSongPage chrome (spec 133)', () => {
  let container: HTMLDivElement;
  let songPage: DesktopSongPageHandle;
  let applySource: jest.Mock;
  let editSequence: jest.Mock<void, [EditSequenceInfo]>;

  const META_SONG = [
    'chip gameboy',
    'bpm 140',
    'stepsPerBar 16',
    'scale C major warn',
    'song name "Crypt of Fallen Kings"',
    'song artist "BeatBax Team"',
    'song tags "demo, upbeat"',
    'song description "A fast-paced chiptune soundtrack."',
    'inst lead type=pulse1',
    'pat a = C4 D4',
    'pat b = E4 F4',
    'seq hook = a b',
    'section verse {',
    '  mel = hook',
    '  bass = a b',
    '}',
    'form main = verse',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  const NES_SONG = [
    'chip nes ntsc',
    'bpm 120',
    'inst lead type=pulse1',
    'pat a = C4',
    'seq hook = a',
    'section verse {',
    '  mel = hook',
    '}',
    'form main = verse',
    'channel 1 => inst lead role mel form main',
    '',
  ].join('\n');

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    applySource = jest.fn();
    editSequence = jest.fn();
    await act(async () => {
      songPage = createDesktopSongPage(container, {
        onApplySource: applySource,
        onEditSequence: editSequence,
      });
    });
  });

  afterEach(async () => {
    await act(async () => songPage.dispose());
    container.remove();
  });

  async function open(source: string): Promise<void> {
    await act(async () => {
      songPage.update(source, parse(source));
    });
  }

  async function dropOnCard(role: string, payload: ArrangeDragPayload): Promise<void> {
    const dataTransfer = {
      setData: () => {},
      getData: () => '',
      types: [ARRANGE_DRAG_MIME],
      effectAllowed: '',
      dropEffect: '',
    } as unknown as DataTransfer;
    setArrangeDrag({ dataTransfer, altKey: false, ctrlKey: false, metaKey: false }, payload);
    const card = container.querySelector<HTMLElement>(`.bb-song-page__role-card[data-role="${role}"]`);
    expect(card).not.toBeNull();
    await act(async () => {
      const event = new MouseEvent('drop', { bubbles: true, cancelable: true, clientX: 0, clientY: 0 });
      Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
      card!.dispatchEvent(event);
    });
    endArrangeDrag();
  }

  // ── T012: metadata + settings display panels ───────────────────────────

  it('renders the metadata panel with name/artist/tags/description from ast.metadata', async () => {
    await open(META_SONG);
    const panel = container.querySelector('.bb-song-page__metadata-panel');
    expect(panel).not.toBeNull();
    expect(panel!.querySelector('[data-metadata-value="name"]')?.textContent).toBe('Crypt of Fallen Kings');
    expect(panel!.querySelector('[data-metadata-value="artist"]')?.textContent).toBe('BeatBax Team');
    expect(panel!.querySelector('[data-metadata-value="tags"]')?.textContent).toBe('demo, upbeat');
    expect(panel!.querySelector('[data-metadata-value="description"]')?.textContent).toBe('A fast-paced chiptune soundtrack.');
  });

  it('renders the settings summary with tempo/steps/scale/chip', async () => {
    await open(META_SONG);
    const panel = container.querySelector('.bb-song-page__settings-panel');
    expect(panel).not.toBeNull();
    const text = panel!.textContent ?? '';
    expect(text).toContain('Tempo');
    expect(text).toContain('140');
    expect(text).toContain('Steps per bar');
    expect(text).toContain('Scale');
    expect(text).toContain('Chip');
    expect(text).toContain('gameboy');
  });

  it('shows Region only for NES/SMS chips, not Game Boy', async () => {
    await open(META_SONG);
    const gbPanel = container.querySelector('.bb-song-page__settings-panel');
    expect(gbPanel!.textContent).not.toContain('Region');

    await open(NES_SONG);
    const nesPanel = container.querySelector('.bb-song-page__settings-panel');
    expect(nesPanel!.textContent).toContain('Region');
    expect(nesPanel!.textContent).toContain('NTSC');
  });

  // ── T010: role cards ───────────────────────────────────────────────────

  it('renders a mockup-02 card for single-sequence roles with chip, ref counts, instrument, Edit sequence', async () => {
    await open(META_SONG);
    const card = container.querySelector<HTMLElement>('.bb-song-page__role-card[data-role="mel"]');
    expect(card).not.toBeNull();
    // Channel chip
    expect(card!.querySelector('.bb-song-page__channel-chip')?.textContent).toBe('1');
    // Sequence ref with pattern/step counts
    const ref = card!.querySelector('.bb-song-page__sequence-ref');
    expect(ref!.textContent).toContain('hook');
    expect(ref!.textContent).toContain('patterns');
    expect(ref!.textContent).toContain('steps');
    // Instrument label (read-only)
    expect(card!.querySelector('.bb-song-page__instrument-label')?.textContent).toBe('lead');
    // Edit sequence button
    expect(card!.querySelector('.bb-song-page__edit-sequence')).not.toBeNull();
    // Channel colour via --bb-channel
    expect(card!.style.getPropertyValue('--bb-channel')).toBeTruthy();
  });

  it('renders a needs-conversion card for legacy roles with item chips (no visible tag)', async () => {
    await open(META_SONG);
    const card = container.querySelector<HTMLElement>('.bb-song-page__role-card--needs-conversion[data-role="bass"]');
    expect(card).not.toBeNull();
    // The "needs conversion" tag was removed per UX feedback (issue #304) —
    // the card layout stays but no editorializing label is shown.
    expect(card!.querySelector('.bb-song-page__needs-conversion-tag')).toBeNull();
    // Item chips keep data-song-clip-* selectors
    const chips = card!.querySelectorAll('[data-song-clip-role="bass"]');
    expect(chips.length).toBe(2);
  });

  it('Edit sequence button calls onEditSequence with section/role/sequence', async () => {
    await open(META_SONG);
    const btn = container.querySelector<HTMLButtonElement>('.bb-song-page__role-card[data-role="mel"] .bb-song-page__edit-sequence');
    expect(btn).not.toBeNull();
    await act(async () => {
      btn!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(editSequence).toHaveBeenCalledTimes(1);
    expect(editSequence).toHaveBeenCalledWith({
      section: 'verse',
      role: 'mel',
      sequence: 'hook',
    });
  });

  // ── T011: classic empty state ──────────────────────────────────────────

  it('renders the classic empty state with Create first section for section-less songs', async () => {
    const classic = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4',
      'seq main = a',
      'channel 1 => inst lead seq main',
      '',
    ].join('\n');
    await open(classic);
    expect(container.querySelector('.bb-song-page__empty')).not.toBeNull();
    expect(container.querySelector('.bb-song-page__empty-notice')).not.toBeNull();
    const btn = Array.from(container.querySelectorAll('button')).find((el) => el.textContent === 'Create first section');
    expect(btn).toBeDefined();
    // Metadata/settings panels still render above the empty state
    expect(container.querySelector('.bb-song-page__overview')).not.toBeNull();
  });

  // ── T014: assign-on-drop ───────────────────────────────────────────────

  it('pattern drop on a role card creates <pat>_seq wrapper and assigns it in one edit', async () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'pat b = E4 F4',
      'section verse {',
      '  mel = a b',
      '}',
      'form main = verse',
      'channel 1 => inst lead role mel form main',
      '',
    ].join('\n');
    await open(src);

    await dropOnCard('mel', { kind: 'bank', item: 'pat', name: 'a' });

    expect(applySource).toHaveBeenCalledTimes(1);
    const nextSource = applySource.mock.calls[0]![0] as string;
    // Wrapper seq created
    expect(nextSource).toContain('seq a_seq = a');
    // Role now references exactly the wrapper
    expect(nextSource).toContain('mel = a_seq');
    // Original patterns untouched
    expect(nextSource).toContain('pat a = C4 D4');
    expect(nextSource).toContain('pat b = E4 F4');
  });

  it('sequence drop on a role card assigns the sequence directly', async () => {
    const src = [
      'chip gameboy',
      'inst lead type=pulse1',
      'pat a = C4 D4',
      'seq hook = a a',
      'section verse {',
      '  mel = a',
      '}',
      'form main = verse',
      'channel 1 => inst lead role mel form main',
      '',
    ].join('\n');
    await open(src);

    await dropOnCard('mel', { kind: 'bank', item: 'seq', name: 'hook' });

    expect(applySource).toHaveBeenCalledTimes(1);
    const nextSource = applySource.mock.calls[0]![0] as string;
    expect(nextSource).toContain('mel = hook');
    expect(nextSource).not.toContain('hook_seq');
  });
});
