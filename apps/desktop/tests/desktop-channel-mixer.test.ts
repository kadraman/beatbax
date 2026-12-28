import { act } from 'react';
import { EventBus } from '@beatbax/app-core/utils/event-bus';
import {
  createDesktopChannelMixer,
  type DesktopChannelMixerHandle,
} from '../src/renderer/src/features/mixer/DesktopChannelMixer';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SONG_WITH_VOLUME = [
  'chip gameboy',
  'bpm 120',
  'volume 0.5',
  'inst lead type=pulse1',
  'pat a = C4',
  'seq main = a',
  'channel 1 => inst lead seq main',
  '',
].join('\n');

const SONG_NO_VOLUME = [
  'chip gameboy',
  'bpm 120',
  'inst lead type=pulse1',
  'pat a = C4',
  'seq main = a',
  'channel 1 => inst lead seq main',
  '',
].join('\n');

function astFor(volume?: number) {
  return {
    chip: 'gameboy',
    bpm: 120,
    volume,
    channels: [{ id: 1, inst: 'lead' }],
    insts: { lead: { type: 'pulse1' } },
  };
}

describe('DesktopChannelMixer — spec 132 Song Volume vs Master Output', () => {
  let container: HTMLDivElement;
  let bus: EventBus;
  let mixer: DesktopChannelMixerHandle;
  let getSource: jest.Mock;
  let onApplySource: jest.Mock;

  beforeEach(async () => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    bus = new EventBus();
    getSource = jest.fn(() => SONG_WITH_VOLUME);
    onApplySource = jest.fn(() => true);
    await act(async () => {
      mixer = createDesktopChannelMixer({
        container,
        eventBus: bus,
        getSource,
        onApplySource,
      });
    });
  });

  afterEach(async () => {
    await act(async () => mixer.destroy());
    container.remove();
  });

  async function loadSong(source: string, volume?: number): Promise<void> {
    getSource.mockReturnValue(source);
    await act(async () => {
      bus.emit('parse:success', { ast: astFor(volume), ephemeral: false });
    });
  }

  function songVolumeRange(): HTMLInputElement {
    const el = container.querySelector<HTMLInputElement>('[data-song-volume-range]');
    expect(el).not.toBeNull();
    return el!;
  }

  function readout(): string {
    return container.querySelector('[data-song-volume-readout]')?.textContent ?? '';
  }

  async function dragSongVolume(value: number): Promise<void> {
    const range = songVolumeRange();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      setter!.call(range, String(value));
      range.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // Commit on interaction end (keyup stands in for pointer release).
    await act(async () => {
      range.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'ArrowRight' }));
    });
  }

  it('shows the saved Song Volume from the volume directive, distinct from Master Output', async () => {
    await loadSong(SONG_WITH_VOLUME, 0.5);
    expect(readout()).toBe('0.50');
    expect((songVolumeRange() as HTMLInputElement).value).toBe('0.5');

    const songStrip = container.querySelector('#bb-channel-mixer-song-volume-strip');
    expect(songStrip).not.toBeNull();
    expect(songStrip!.textContent).toContain('SONG VOL');
    expect(songStrip!.textContent).toContain('SAVED');

    const masterStrip = container.querySelector('#bb-channel-mixer-master-strip');
    expect(masterStrip).not.toBeNull();
    expect(masterStrip!.textContent).toContain('MASTER OUT');
    expect(masterStrip!.textContent).toContain('LIVE');
  });

  it('defaults Song Volume to 1.00 when the song has no volume directive', async () => {
    await loadSong(SONG_NO_VOLUME, undefined);
    expect(readout()).toBe('1.00');
  });

  it('commits a changed Song Volume as one undoable source edit', async () => {
    await loadSong(SONG_WITH_VOLUME, 0.5);
    await dragSongVolume(0.75);

    expect(onApplySource).toHaveBeenCalledTimes(1);
    const [next, previous] = onApplySource.mock.calls[0] as [string, string];
    expect(previous).toBe(SONG_WITH_VOLUME);
    expect(next).toContain('volume 0.75');
    expect(next).toContain('bpm 120');
    // Draft stays visible until the reparse lands.
    expect(readout()).toBe('0.75');

    // The reparse retires the draft and shows the saved value.
    await act(async () => {
      bus.emit('parse:success', { ast: astFor(0.75), ephemeral: false });
    });
    expect(readout()).toBe('0.75');
  });

  it('inserts a volume directive when the song has none', async () => {
    await loadSong(SONG_NO_VOLUME, undefined);
    await dragSongVolume(0.25);

    expect(onApplySource).toHaveBeenCalledTimes(1);
    const next = onApplySource.mock.calls[0][0] as string;
    expect(next).toContain('volume 0.25');
    expect(next.indexOf('volume 0.25')).toBeLessThan(next.indexOf('inst lead'));
  });

  it('does not write when the value is unchanged', async () => {
    await loadSong(SONG_WITH_VOLUME, 0.5);
    await dragSongVolume(0.5);
    expect(onApplySource).toHaveBeenCalledTimes(0);
  });

  it('reverts the display when the source edit is rejected', async () => {
    await loadSong(SONG_WITH_VOLUME, 0.5);
    onApplySource.mockReturnValue(false);
    await dragSongVolume(0.9);

    expect(onApplySource).toHaveBeenCalledTimes(1);
    expect(readout()).toBe('0.50');
  });

  it('Master Output changes never write to the song source', async () => {
    await loadSong(SONG_WITH_VOLUME, 0.5);
    await act(async () => {
      bus.emit('master-volume:changed', { volumePct: 40, source: 'mixer' });
    });

    expect(onApplySource).toHaveBeenCalledTimes(0);
    // Master readout follows the live value; Song Volume is untouched.
    expect(container.querySelector('#bb-channel-mixer-master-volume-readout')?.textContent).toContain('40');
    expect(readout()).toBe('0.50');
  });

  it('disables the Song Volume control when no write path is provided', async () => {
    await act(async () => mixer.destroy());
    container.remove();
    container = document.createElement('div');
    document.body.appendChild(container);
    await act(async () => {
      mixer = createDesktopChannelMixer({ container, eventBus: bus });
    });
    await loadSong(SONG_WITH_VOLUME, 0.5);

    expect((songVolumeRange() as HTMLInputElement).disabled).toBe(true);
    await dragSongVolume(0.75);
    expect(onApplySource).toHaveBeenCalledTimes(0);
  });
});
