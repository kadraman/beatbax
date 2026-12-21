/**
 * Desktop-full IDE wiring: debug overlay, transport extras, and MIDI step entry.
 */

import { shouldArmTransportLive, applyUndoableReplace, type BeatBaxEditor } from '@beatbax/app-core/editor';
import { triggerEffectPreview, triggerInstNotePreview, triggerStepEntryAudition, stopInstPreview } from '@beatbax/app-core/editor/codelens-preview';
import type { TransportControls } from '@beatbax/app-core/playback/transport-controls';
import type { PlaybackManager } from '@beatbax/app-core/playback/playback-manager';
import type { ClientCapabilities } from '@beatbax/app-core/client-profile';
import {
  settingDebugOverlay,
  settingDebugOverlayFontSize,
  settingDebugOverlayOpacity,
  settingDebugOverlayPosition,
  settingMidiInputDevice,
  settingMidiInputEnabled,
} from '@beatbax/app-core/stores/settings.store';
import { playbackLoopEnabled } from '@beatbax/app-core/stores/playback-range.store';
import type { EventBus } from '@beatbax/app-core/utils/event-bus';
import { storage, StorageKey } from '@beatbax/app-core/utils/local-storage';
import { MidiStepEntryController } from './midi-step-entry-controller';
import { DebugOverlay } from '../components/shell/debug-overlay';
import { openTempoEditorPopover } from '../features/transport/TempoEditorPopover';
import { midiStepEntryArmed } from '@beatbax/app-core/stores/playback.store';

export interface OutputPanelLogHandle {
  addMessage: (message: {
    type: 'error' | 'warning' | 'info' | 'success';
    message: string;
    source?: string;
    timestamp: Date;
  }) => void;
}

export interface FullIdeTransportHandle {
  liveButton: HTMLButtonElement;
  rewindButton: HTMLButtonElement;
  loopButton: HTMLButtonElement;
  recordButton: HTMLButtonElement;
  recordModeEnabled: () => boolean;
  bpmButton: HTMLButtonElement;
  volKnob: {
    onChange: (handler: (value: number) => void) => void;
  };
  setLoopActive: (active: boolean) => void;
  setVol: (pct: number) => void;
  setBpm: (bpm: number) => void;
  openTempoEditor: () => void;
}

function opLog(panel: OutputPanelLogHandle, message: string, source = 'app'): void {
  panel.addMessage({ type: 'info', message, source, timestamp: new Date() });
}

function opWarn(panel: OutputPanelLogHandle, message: string, source = 'app'): void {
  panel.addMessage({ type: 'warning', message, source, timestamp: new Date() });
}

export interface TransportDisplayState {
  currentBpm: number;
  currentSig: number;
}

export interface FullIdeSetupOptions {
  playbackManager: PlaybackManager;
  eventBus: EventBus;
  transportBar: FullIdeTransportHandle;
  transportControls: TransportControls;
  outputPanel: OutputPanelLogHandle;
  getEditor: () => BeatBaxEditor | null;
  getSource: () => string;
  runParse: (content: string) => void;
  capabilities: ClientCapabilities;
  transportDisplay: TransportDisplayState;
  /** When section focus is active, play the focused slice instead of the full song. */
  tryPlayFocused?: () => boolean;
  /**
   * When the Instrument Editor tab is active, MIDI idle notes preview this `inst`.
   * Percussion oneshot types return `mode: 'hit'` / `sustain: false` (same as Trigger).
   */
  getInstrumentMidiAudition?: () => {
    name: string;
    note: string;
    options: { sustain?: boolean; mode?: 'note' | 'hit'; instPatch?: Record<string, unknown> };
  } | null;
}

export interface FullIdeSetupHandle {
  dispose: () => void;
}

export function setupFullIdeFeatures(options: FullIdeSetupOptions): FullIdeSetupHandle {
  const {
    playbackManager,
    eventBus,
    transportBar,
    transportControls,
    outputPanel,
    getEditor,
    getSource,
    runParse,
    capabilities,
    transportDisplay,
    tryPlayFocused,
    getInstrumentMidiAudition,
  } = options;

  const cleanups: Array<() => void> = [];
  const win = window as unknown as Record<string, unknown>;

  // ─── Debug overlay ──────────────────────────────────────────────────────────
  const debugOverlay = new DebugOverlay(
    playbackManager,
    settingDebugOverlayPosition.get(),
    settingDebugOverlayOpacity.get(),
    settingDebugOverlayFontSize.get(),
  );
  debugOverlay.toggle(settingDebugOverlay.get());
  cleanups.push(
    settingDebugOverlay.subscribe((enabled) => debugOverlay.toggle(enabled)),
    settingDebugOverlayPosition.subscribe((pos) => debugOverlay.setPosition(pos)),
    settingDebugOverlayOpacity.subscribe((pct) => debugOverlay.setOpacity(pct)),
    settingDebugOverlayFontSize.subscribe((px) => debugOverlay.setFontSize(px)),
  );

  // ─── Transport extras state ─────────────────────────────────────────────────
  let currentBpm = 120;
  let masterVolPct = storage.getJSON<number>(StorageKey.MASTER_VOLUME, 100) ?? 100;
  let loopMode = storage.getJSON<boolean>(StorageKey.PLAYBACK_LOOP, false) ?? false;
  let loopUserOverride = false;
  let liveMode = storage.getJSON<boolean>(StorageKey.FEATURE_HOT_RELOAD, false) ?? false;
  let hasParseErrors = false;
  let suppressLoadedEditorChangeContent: string | null = null;

  transportDisplay.currentBpm = currentBpm;
  transportDisplay.currentSig = 4;

  function syncTransportDisplay(): void {
    transportDisplay.currentBpm = currentBpm;
  }

  function setErrorState(hasErrors: boolean): void {
    hasParseErrors = hasErrors;
    transportControls.setHasErrors(hasErrors);
    transportBar.liveButton.disabled = hasErrors;
    if (hasErrors && liveMode) {
      liveMode = false;
      transportBar.liveButton.classList.remove('bb-live-btn--active');
      transportBar.liveButton.setAttribute('aria-pressed', 'false');
      transportBar.liveButton.querySelector('.transport-live-label')!.textContent = 'Live off';
      transportBar.liveButton.title = 'Toggle live-play mode';
      clearTimeout(win.__bb_liveTimer as ReturnType<typeof setTimeout> | undefined);
    }
  }

  function applyLiveMode(enabled: boolean): void {
    liveMode = enabled;
    storage.setJSON(StorageKey.FEATURE_HOT_RELOAD, liveMode);
    transportBar.liveButton.classList.toggle('bb-live-btn--active', liveMode);
    transportBar.liveButton.setAttribute('aria-pressed', String(liveMode));
    transportBar.liveButton.querySelector('.transport-live-label')!.textContent = liveMode ? 'Live on' : 'Live off';
    transportBar.liveButton.title = liveMode ? 'Live play ON — click to disable' : 'Toggle live-play mode';
    if (!liveMode) clearTimeout(win.__bb_liveTimer as ReturnType<typeof setTimeout> | undefined);
  }

  function applyLoopMode(enabled: boolean): void {
    loopMode = enabled;
    transportBar.loopButton.classList.toggle('bb-loop-btn--active', loopMode);
    transportBar.loopButton.title = loopMode ? 'Loop ON — click to disable' : 'Toggle loop playback';
    transportBar.setLoopActive(loopMode);
    playbackManager.setLoop(loopMode);
    playbackLoopEnabled.set(loopMode);
  }

  function applyMasterVolume(
    pct: number,
    source: 'transport' | 'mixer' | 'settings' = 'transport',
    emit = true,
  ): void {
    masterVolPct = Math.max(0, Math.min(100, Math.round(pct)));
    transportBar.setVol(masterVolPct);
    playbackManager.setMasterVolume(masterVolPct / 100);
    if (emit) eventBus.emit('master-volume:changed', { volumePct: masterVolPct, source });
  }

  win.__beatbax_setLiveMode = (enabled: boolean) => {
    if (hasParseErrors && enabled) return;
    applyLiveMode(enabled);
    opLog(outputPanel, enabled ? '⚡ Live play enabled (settings)' : '⚡ Live play disabled (settings)');
  };

  win.__beatbax_setLoop = (enabled: boolean) => {
    loopUserOverride = true;
    applyLoopMode(enabled);
    opLog(outputPanel, enabled ? '⟳ Loop enabled (settings)' : '⟳ Loop disabled (settings)');
  };

  transportBar.liveButton.addEventListener('click', () => {
    if (hasParseErrors) return;
    applyLiveMode(!liveMode);
    opLog(outputPanel, liveMode ? '⚡ Live play enabled' : '⚡ Live play disabled');
  });

  transportBar.rewindButton.addEventListener('click', () => {
    const wasPlaying = playbackManager.isPlaying();
    playbackManager.stop();
    if (wasPlaying) {
      setTimeout(() => {
        if (tryPlayFocused?.()) return;
        void playbackManager.play(getSource());
      }, 80);
    }
  });

  transportBar.loopButton.addEventListener('click', () => {
    loopUserOverride = true;
    applyLoopMode(!loopMode);
    opLog(outputPanel, loopMode ? '⟳ Loop enabled' : '⟳ Loop disabled');
  });

  // Pattern Grid turns Loop on when a new loop range is dragged.
  cleanups.push(playbackLoopEnabled.listen((enabled) => {
    if (enabled === loopMode) return;
    loopUserOverride = true;
    applyLoopMode(enabled);
    opLog(outputPanel, enabled ? '⟳ Loop enabled (loop range)' : '⟳ Loop disabled');
  }));

  applyLoopMode(loopMode);
  if (liveMode) applyLiveMode(true);

  transportBar.setVol(masterVolPct);
  playbackManager.setMasterVolume(masterVolPct / 100);
  transportBar.volKnob.onChange((v) => {
    applyMasterVolume(v, 'transport');
  });
  cleanups.push(eventBus.on('master-volume:changed', ({ volumePct, source }) => {
    if (source === 'transport') return;
    applyMasterVolume(volumePct, source ?? 'settings', false);
  }));

  // ─── Tempo editor (spec 125): the strip's BPM button opens the popover; commit
  // writes the `bpm` directive in one undoable edit via the shared edit path.
  let closeTempoEditor: (() => void) | null = null;
  transportBar.bpmButton.addEventListener('click', () => {
    // Toggle: a popover that self-closed (Escape/Save/outside) is detached from
    // the body, so a body query is the reliable "currently open" signal.
    if (document.querySelector('body > .bb-tempo-popover')) {
      closeTempoEditor?.();
      closeTempoEditor = null;
      return;
    }
    closeTempoEditor = openTempoEditorPopover({
      anchor: transportBar.bpmButton,
      currentBpm,
      getSource,
      onCommit: (nextSource) => {
        const monacoEditor = getEditor()?.editor;
        if (!monacoEditor) return;
        applyUndoableReplace(monacoEditor, 'transport-tempo', nextSource);
      },
    });
  });
  cleanups.push(() => {
    closeTempoEditor?.();
    closeTempoEditor = null;
  });

  // ─── Parse / song-load sync ─────────────────────────────────────────────────
  cleanups.push(
    eventBus.on('parse:error', () => setErrorState(true)),
    eventBus.on('validation:errors', ({ errors }) => setErrorState(errors.length > 0)),
    eventBus.on('parse:success', ({ ast, sourceBpm: evtSourceBpm, ephemeral }) => {
      try {
        if (ephemeral) return;
        const bpm = Number(evtSourceBpm ?? (ast as { bpm?: number })?.bpm ?? 120);
        currentBpm = bpm;
        syncTransportDisplay();
        transportBar.setBpm(bpm);

        let sig = Number((ast as { stepsPerBar?: number; time?: number })?.stepsPerBar
          ?? (ast as { time?: number })?.time ?? 0);
        if (!sig) {
          const m = getSource().match(/^\s*(?:stepsPerBar|time)\s+(\d+)/m);
          sig = m ? Number(m[1]) : 4;
        }
        transportDisplay.currentSig = sig;

        if (!loopUserOverride) {
          const songHasRepeat = (ast as { play?: { repeat?: boolean } })?.play?.repeat === true;
          const loopDefault = storage.getJSON<boolean>(StorageKey.PLAYBACK_LOOP, false) ?? false;
          const desired = songHasRepeat || loopDefault;
          if (desired !== loopMode) applyLoopMode(desired);
        }
      } catch { /* ignore */ }
    }),
    eventBus.on('song:loaded', ({ content }) => {
      loopUserOverride = false;
      suppressLoadedEditorChangeContent = content ?? null;
    }),
    eventBus.on('editor:changed', ({ content, origin }) => {
      if (suppressLoadedEditorChangeContent !== null) {
        if (content === suppressLoadedEditorChangeContent) {
          suppressLoadedEditorChangeContent = null;
          return;
        }
        suppressLoadedEditorChangeContent = null;
      }

      clearTimeout(win.__bb_parseTimer as ReturnType<typeof setTimeout> | undefined);
      win.__bb_parseTimer = setTimeout(() => runParse(getSource()), 600);

      // Instrument Editor writes still parse. They must not arm Live, and they
      // must not cancel a timer a Monaco edit already armed (#258).
      if (!shouldArmTransportLive({ liveMode, hasParseErrors, origin })) return;
      clearTimeout(win.__bb_liveTimer as ReturnType<typeof setTimeout> | undefined);
      win.__bb_liveTimer = setTimeout(() => {
        if (tryPlayFocused?.()) return;
        void playbackManager.play(getSource());
      }, 800);
    }),
  );

  // ─── MIDI step entry ────────────────────────────────────────────────────────
  let midiController: MidiStepEntryController | null = null;

  if (!capabilities.midiStepEntry) {
    transportBar.recordButton.style.display = 'none';
  } else {
    midiController = new MidiStepEntryController({
      getEditor: () => getEditor()?.editor ?? null,
      onAuditionNote: (noteName) => {
        const audition = getInstrumentMidiAudition?.();
        if (audition) {
          const isHit = audition.options.mode === 'hit';
          triggerInstNotePreview(
            audition.name,
            isHit ? audition.note : noteName,
            isHit ? audition.options : { sustain: true, ...audition.options },
          );
          eventBus.emit('instrument-editor:audition', {
            note: isHit ? audition.note : noteName,
          });
          return;
        }
        const monacoEditor = getEditor()?.editor;
        const model = monacoEditor?.getModel();
        const pos = monacoEditor?.getPosition();
        if (!model || !pos) return;
        triggerStepEntryAudition(model.getLineContent(pos.lineNumber), noteName);
      },
      onAuditionNoteStop: () => {
        const audition = getInstrumentMidiAudition?.();
        if (!audition) return;
        // Percussion oneshot (noise / DMC / uge_note): play to end — do not stop on note-off.
        if (audition.options.mode === 'hit' && audition.options.sustain === false) {
          eventBus.emit('instrument-editor:audition', { note: null });
          return;
        }
        stopInstPreview();
        eventBus.emit('instrument-editor:audition', { note: null });
      },
      onPreviewEffect: (effectName) => {
        triggerEffectPreview(effectName);
      },
      onWarning: (message) => {
        opWarn(outputPanel, message, 'midi');
      },
      onArmedChanged: (armed) => {
        midiStepEntryArmed.set(armed);
        transportBar.recordButton.classList.toggle('bb-record-btn--active', armed);
        transportBar.recordButton.title = armed
          ? 'MIDI Step Entry ON — click to stop'
          : 'Arm MIDI Step Entry (requires MIDI input enabled in Settings)';
      },
    });

    function updateRecordButtonEnabled(): void {
      const midiOn = settingMidiInputEnabled.get();
      const midiDeviceSelected = !!settingMidiInputDevice.get();
      const playing = playbackManager.isPlaying();
      const blocked = !midiOn || !midiDeviceSelected || playing;
      transportBar.recordButton.dataset.midiBlocked = blocked ? '1' : '0';
      // FR-009: additionally gated to Code mode by the workspace mode switch
      transportBar.recordButton.disabled = blocked || !transportBar.recordModeEnabled();
    }

    updateRecordButtonEnabled();
    transportBar.recordButton.title = 'Arm MIDI Step Entry (requires MIDI input enabled in Settings)';
    transportBar.recordButton.addEventListener('click', () => {
      void midiController?.toggleStepEntry();
    });

    cleanups.push(
      eventBus.on('playback:started', updateRecordButtonEnabled),
      eventBus.on('playback:stopped', updateRecordButtonEnabled),
      eventBus.on('playback:paused', updateRecordButtonEnabled),
      eventBus.on('playback:resumed', updateRecordButtonEnabled),
      settingMidiInputEnabled.subscribe(updateRecordButtonEnabled),
      settingMidiInputDevice.subscribe(updateRecordButtonEnabled),
      eventBus.on('parse:success', ({ ast, resolvedAst, ephemeral }) => {
        if (ephemeral) return;
        if (resolvedAst !== undefined) return;
        midiController?.setParsedAst(ast);
      }),
      eventBus.on('parse:error', () => {
        midiController?.setParsedAst(null);
      }),
    );

    void midiController.requestMidiAccess();
    win.__beatbax_midiStepEntry = midiController;
  }

  return {
    dispose: () => {
      midiController?.dispose();
      debugOverlay.destroy();
      delete win.__beatbax_setLiveMode;
      delete win.__beatbax_setLoop;
      delete win.__beatbax_midiStepEntry;
      for (const unsub of cleanups) unsub();
    },
  };
}
