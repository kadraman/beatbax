import { renderToStaticMarkup } from 'react-dom/server';
import { getClientProfile } from '@beatbax/app-core/client-profile';
import { attachTransportBarFit } from '@beatbax/app-core/playback/transport-bar-fit';
import { detectShortcutPlatform, formatCommandShortcut } from '@beatbax/app-core/shortcuts';
import { Button, Icon } from '../../design-system';

const playShortcut = formatCommandShortcut(
  'transport.play',
  getClientProfile(),
  detectShortcutPlatform(),
);
const stopShortcut = formatCommandShortcut(
  'transport.stop',
  getClientProfile(),
  detectShortcutPlatform(),
);
const applyShortcut = formatCommandShortcut(
  'transport.apply',
  getClientProfile(),
  detectShortcutPlatform(),
);

export interface DesktopVolumeKnobHandle {
  el: HTMLElement;
  onChange: (handler: (value: number) => void) => void;
  setValue: (value: number) => void;
  redraw: () => void;
}

export interface DesktopTransportBarHandle {
  el: HTMLElement;
  /** Single state-reflecting Play/Pause toggle in the strip. */
  playButton: HTMLButtonElement;
  /** Detached proxy so programmatic pause (menu) still works; not in the strip. */
  pauseButton: HTMLButtonElement;
  stopButton: HTMLButtonElement;
  applyButton: HTMLButtonElement;
  liveButton: HTMLButtonElement;
  rewindButton: HTMLButtonElement;
  loopButton: HTMLButtonElement;
  bpmButton: HTMLButtonElement;
  /** Record (MIDI step entry) — in the strip, enabled only in Code mode (FR-009). */
  recordButton: HTMLButtonElement;
  /** Visual mode disables Record (step entry is Monaco-bound); Code mode enables it. */
  setRecordModeEnabled: (enabled: boolean) => void;
  recordModeEnabled: () => boolean;
  /** Inert stub until Master Output lands on the Mix page (spec 130). */
  volKnob: DesktopVolumeKnobHandle;
  dispose: () => void;
  show: () => void;
  hide: () => void;
  toggle: () => void;
  isVisible: () => boolean;
  setBpm: (bpm: number) => void;
  setBarBeat: (bar: number, beat: number) => void;
  setLoopActive: (active: boolean) => void;
  resetPosition: () => void;
  setVol: (pct: number) => void;
  /** Opens the tempo editor popover (programmatic entry point for spec 132). */
  openTempoEditor: () => void;
}

/**
 * Cut-down transport strip (spec 125, mockup 13 / component-guidelines §1.16).
 * Persistent: Play/Pause, Stop, Loop (aria-pressed), BPM button (opens the
 * tempo editor), chip label, Live (aria-pressed). Wide-only: Rewind, Apply,
 * and the bar:beat position readout — hidden first by data-fit-level
 * compaction (levels 0–3, see styles.css).
 */
function DesktopTransportBar(): React.JSX.Element {
  return (
    <div className="bb-transport" id="bb-transport-bar">
      <div className="bb-transport__main">
        <Button aria-label="Rewind to start" className="bb-transport__btn transport-rewind" data-button="rewind" title="Rewind to start" type="button" size="sm"><Icon name="chevron-double-left" className="w-4 h-4" /></Button>
        <Button aria-label="Play" className="bb-transport__btn transport-play" data-button="play" data-transport-state="stopped" title={`Play current song (${playShortcut})`} type="button" size="sm"><Icon name="play" className="w-4 h-4" /><Icon name="pause" className="w-4 h-4" /></Button>
        <Button aria-label="Arm MIDI step entry" className="bb-transport__btn transport-record bb-record-btn" data-button="record" disabled title="MIDI step entry (Code mode only)" type="button" size="sm">●</Button>
        <Button aria-label={`Stop playback (${stopShortcut})`} className="bb-transport__btn transport-stop" data-button="stop" title={`Stop playback (${stopShortcut})`} type="button" size="sm"><Icon name="stop" className="w-4 h-4" /></Button>
        <Button aria-label={`Apply & re-play (${applyShortcut})`} className="bb-transport__btn transport-apply" data-button="apply" title={`Apply & re-play (${applyShortcut})`} type="button" size="sm"><Icon name="arrow-uturn-left" className="w-4 h-4" /> Apply</Button>
        <Button aria-label="Toggle loop playback" aria-pressed="false" className="bb-transport__btn transport-loop bb-loop-btn" data-button="loop" title="Toggle loop playback" type="button" size="sm"><Icon name="arrow-path" className="w-4 h-4" /></Button>
        <span className="transport-position" aria-label="Position, bar 1 beat 1">001:1</span>
        <Button aria-label="Tempo: 120 BPM. Open tempo editor" className="bb-transport__btn transport-bpm" data-button="bpm" title="Open tempo editor" type="button" size="sm">120 BPM</Button>
        <Button aria-label="Toggle live-play mode" aria-pressed="false" className="bb-transport__btn transport-live bb-live-btn" data-button="live" title="Toggle live-play mode" type="button" size="sm"><Icon name="bolt" className="w-4 h-4" /><span className="transport-live-label">Live off</span></Button>
      </div>
    </div>
  );
}

function required<T extends HTMLElement>(host: HTMLElement, selector: string): T {
  const el = host.querySelector<T>(selector);
  if (!el) throw new Error(`Desktop transport bar element missing: ${selector}`);
  return el;
}

export function createDesktopTransportBar(container: HTMLElement): DesktopTransportBarHandle {
  const host = document.createElement('div');
  container.insertBefore(host, container.firstChild ?? null);

  host.innerHTML = renderToStaticMarkup(<DesktopTransportBar />);

  const el = required<HTMLElement>(host, '#bb-transport-bar');
  const playButton = required<HTMLButtonElement>(host, '[data-button="play"]');
  const positionEl = required<HTMLElement>(host, '.transport-position');
  const bpmButton = required<HTMLButtonElement>(host, '[data-button="bpm"]');
  const loopButton = required<HTMLButtonElement>(host, '[data-button="loop"]');
  const liveButton = required<HTMLButtonElement>(host, '[data-button="live"]');

  // Detached pause proxy: the strip shows one merged Play/Pause toggle, but
  // the handle keeps a pauseButton so programmatic pause (native menu
  // "playback:pause") still reaches TransportControls.handlePause.
  const pauseButton = document.createElement('button');
  pauseButton.type = 'button';
  pauseButton.dataset.button = 'pause';

  // Inert volume stub until Master Output moves to the Mix page (spec 130).
  const volKnobEl = document.createElement('div');
  const volKnob: DesktopVolumeKnobHandle = {
    el: volKnobEl,
    onChange: () => {},
    setValue: () => {},
    redraw: () => {},
  };

  const setBpm = (bpm: number) => {
    const value = Math.max(1, Math.round(bpm));
    bpmButton.textContent = `${value} BPM`;
    bpmButton.setAttribute('aria-label', `Tempo: ${value} BPM. Open tempo editor`);
  };

  const setBarBeat = (bar: number, beat: number) => {
    positionEl.textContent = `${String(bar).padStart(3, '0')}:${beat}`;
    positionEl.setAttribute('aria-label', `Position, bar ${bar} beat ${beat}`);
  };

  const recordButton = required<HTMLButtonElement>(host, '[data-button="record"]');
  let recordModeEnabled = false;

  const detachFit = attachTransportBarFit(el, { maxLevel: 3 });

  return {
    el,
    playButton,
    pauseButton,
    stopButton: required<HTMLButtonElement>(host, '[data-button="stop"]'),
    applyButton: required<HTMLButtonElement>(host, '[data-button="apply"]'),
    liveButton,
    rewindButton: required<HTMLButtonElement>(host, '[data-button="rewind"]'),
    loopButton,
    bpmButton,
    recordButton,
    setRecordModeEnabled: (enabled) => {
      recordModeEnabled = enabled;
      // full-ide-setup tracks MIDI/playback blocking in data-midi-blocked
      recordButton.disabled = !enabled || recordButton.dataset.midiBlocked === '1';
    },
    recordModeEnabled: () => recordModeEnabled,
    volKnob,
    dispose: () => {
      detachFit();
      host.remove();
    },
    show: () => { el.style.display = ''; },
    hide: () => { el.style.display = 'none'; },
    toggle: () => { el.style.display = el.style.display === 'none' ? '' : 'none'; },
    isVisible: () => el.style.display !== 'none',
    setBpm,
    setBarBeat,
    setLoopActive: (active) => {
      loopButton.setAttribute('aria-pressed', String(active));
    },
    resetPosition: () => setBarBeat(1, 1),
    setVol: () => { /* inert until spec 130 */ },
    openTempoEditor: () => { bpmButton.click(); },
  };
}
