import { countValidationWarningBadge } from '@beatbax/app-core/types/validation';
import type { ValidationIssue } from '@beatbax/app-core/types/validation';
import type { AppContext, ParsePipelineHooks } from '@beatbax/app-core';
import { isParseSuccessValid } from '@beatbax/app-core/parse/parse-validity';
import { insertHelpSnippetBlock, applyUndoableReplace, type BeatBaxEditor } from '@beatbax/app-core/editor';
import { triggerInstNotePreview, stopInstPreview, previewNamedPattern, stopNamedPatternPreview, getActivePatternPreview, subscribePreviewState } from '@beatbax/app-core/editor/codelens-preview';
import { buildChannelTimelines, trackerStepAtSongStep } from '@beatbax/app-core/editor/arrangement-slice';
import { createSongPagePlaybackDeriver, type SongPagePlaybackDeriver } from '@beatbax/app-core/editor/song-page-playback';
import type { ExportFormat } from '@beatbax/app-core/export/export-manager';
import { loadExampleSong } from './load-example-song';
import { sanitizeFilename } from '@beatbax/app-core/export/download-helper';
import { TransportControls } from '@beatbax/app-core/playback/transport-controls';
import { playNewSongWizardPreview } from '@beatbax/app-core/playback/new-song-wizard-preview';
import { ensureChannels } from '@beatbax/app-core/stores/channel.store';
import { parseStatus, undoAvailability, type UndoAvailability } from '@beatbax/app-core/stores/editor.store';
import { songStepCount } from '@beatbax/app-core/playback/playback-range';
import {
  clampPlaybackRangeToSong,
  clearPlaybackRange,
  getActivePlaybackLoopRange,
  playbackLoopEnabled,
  playbackLoopRange,
  setPlaybackStartStep,
} from '@beatbax/app-core/stores/playback-range.store';
import { settingDefaultBpm, settingSongArtist, settingShowSongVisualizer, settingShowChannelMixer, settingShowPatternGrid, settingShowPatternTracker, settingEditingMode, settingFeaturePatternGrid, settingFeatureSongVisualizer } from '@beatbax/app-core/stores/settings.store';
import { isCodeOnlyPanel, isVisualOverlayPanel, normalizeEditingMode, type EditingMode } from '@beatbax/app-core/utils/editing-mode';
import { storage, StorageKey } from '@beatbax/app-core/utils/local-storage';
import { isFeatureEnabled, FeatureFlag } from '@beatbax/app-core/utils/feature-flags';
import { shouldShowLegacySongVisualizerTab } from '@beatbax/app-core/utils/song-visualizer-panel';
import { shouldShowChannelMixer } from '@beatbax/app-core/utils/channel-mixer-panel';
import { shouldShowPatternGrid, shouldShowPatternTracker } from '@beatbax/app-core/utils/pattern-grid-panel';
import { isInstrumentEditorAllowed } from '@beatbax/app-core/utils/instrument-editor-panel';
import { chipRegistry } from '@beatbax/engine/chips';
import { buildBottomTabs, buildRightTabs } from '../components/shell/tabs';
import {
  buildShortcutsModal,
  buildAboutModal,
  type AboutModalController,
  type ShortcutsModalController,
} from '../components/shell/modals';
import {
  buildNewSongWizard,
  claimNewSongWizardOnboarding,
  type NewSongWizardController,
} from '../components/shell/new-song-wizard';
import { createThreePaneLayout } from '../components/shell/layout';
import type { PanelMenuId, PanelMenuState } from '../components/shell/panels-menu';
import { StatusBar } from '../components/shell/status-bar';
import { activeTheme, toggleTheme } from '@beatbax/app-core/stores/theme.store';
import { exportFormat, exportStatus } from '@beatbax/app-core/stores/ui.store';
import { toast } from '../design-system/components/Toast';
import { installGlobalErrorHandlers } from '../utils/error-boundary';
import { installDiagnosticsForwarder, logDiagnostics } from './diagnostics-log';
import { KeyboardShortcuts } from '../utils/keyboard-shortcuts';
import { setupDesktopCopilot, type DesktopCopilotHandle } from './desktop-copilot';
import { setupDesktopEditor, type DesktopEditorSetupHandle } from './desktop-editor-setup';
import { handleDesktopExport, handleDesktopExportData } from './export-handler';
import { setupDesktopMenuBar } from './desktop-menu-bar';
import type { MenuAction } from '../../../shared/electron-api';
import type { NativeMenuCheckState } from '../../../shared/native-menu-checks';
import type { MenuBar } from '../components/shell/menu-bar';
import { registerDesktopShortcuts } from './register-shortcuts';
import { setupDesktopMonacoShortcuts } from './setup-desktop-monaco-shortcuts';
import { setupFullIdeFeatures, type TransportDisplayState } from './full-ide-setup';
import { createEditorViewPrefsHandlers, syncEditorViewPrefsToToolbar, scheduleCommentsFoldPreference, zoomEditorFont } from './editor-view-prefs';
import { settingAutoSave, settingFoldComments, settingShowToolbar, settingShowTransportBar, settingWordWrap } from '@beatbax/app-core/stores/settings.store';
import { blurChromeFocus, focusWorkspaceEditor, suppressChromeTabFocus } from './desktop-focus';
import { createDesktopOutputPanel, type DesktopOutputPanelHandle } from '../features/output/OutputPanels';
import { createDesktopHelpPanel, type DesktopHelpPanelHandle } from '../features/help/HelpPanel';
import { createDesktopInstrumentEditor, type DesktopInstrumentEditorHandle } from '../features/instrument-editor/DesktopInstrumentEditor';
import { createDesktopSettingsModal, noopDesktopSettingsModal, type DesktopSettingsModalHandle } from '../features/settings/DesktopSettingsModal';
import { createDesktopPatternGrid, type DesktopPatternGridHandle, type ArrangementSlicePlayRequest, type SequenceContextInfo } from '../features/pattern-grid/DesktopPatternGrid';
import { pickTrackerParseAst } from './tracker-parse-ast';
import { findPatNameAtPosition } from './tracker-caret';
import { createDesktopTrackerPanel, type DesktopTrackerPanelHandle } from '../features/tracker/DesktopTrackerPanel';
import { createSectionFocusController, type SectionFocusController } from './section-focus-controller';
import {
  followActiveLoop,
  pickTimelineLoop,
  pickTimelineStart,
  tryPlayRequestedRange,
  type TimelinePickDeps,
} from '@beatbax/app-core/playback/pattern-grid-timeline';
import { setupSectionFocusEditor } from './section-focus-editor';
import { setupSectionFocusOverlay } from './section-focus-overlay';
import { setupPatternNavFlash } from './pattern-nav-flash';
import { setupInstrumentEditorNav } from './instrument-editor-nav';
import { createDesktopSongVisualizer, type DesktopSongVisualizerHandle } from '../features/visualizer/DesktopSongVisualizer';
import { createDesktopChannelMixer, type DesktopChannelMixerHandle } from '../features/mixer/DesktopChannelMixer';
import { mountAppBarChrome } from '../features/app-bar/AppBar';
import { mountParseErrorChip } from '../features/app-bar/parse-error-chip';
import { attachParseErrorBanner } from './parse-error-banner';
import { createDesktopToolbar, type DesktopToolbarHandle } from '../features/toolbar/DesktopToolbar';
import { createDesktopTransportBar, type DesktopTransportBarHandle } from '../features/transport/DesktopTransportBar';
import { createDesktopPageSwitcher, type DesktopPageSwitcherHandle } from '../features/page-switcher/DesktopPageSwitcher';
import { createDesktopSongPage, type DesktopSongPageHandle } from '../features/song-page/DesktopSongPage';
import { createDesktopBankDrawer, type DesktopBankDrawerHandle } from '../features/bank-drawer/DesktopBankDrawer';
import {
  readVisualPage,
  visualInstrumentPresentation,
  visualPageDocumentKey,
  writeVisualPage,
  type VisualPage,
} from '@beatbax/app-core/utils/visual-page';

function readPanelVis(key: string, defaultVal = true): boolean {
  const raw = storage.get(key);
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return defaultVal;
}

export interface DesktopWorkspaceOptions {
  container: HTMLElement;
  toolbarHost: HTMLElement;
  statusBarHost: HTMLElement;
  menuBarHost?: HTMLElement;
  appContext: AppContext;
  parseHooks: ParsePipelineHooks;
  getEditor: () => BeatBaxEditor | null;
  onOpen: () => void | Promise<void>;
  onOpenRecent?: (filePath: string) => void;
  onImportMidi?: () => void | Promise<void>;
  onSave: (saveAs?: boolean) => void | Promise<void>;
  onLoadDocument: (name: string, content: string) => void;
  onCreateFromWizard: (source: string, songName: string) => void;
}

export interface DesktopWorkspaceHandle {
  editorPane: HTMLElement;
  toolbar: DesktopToolbarHandle;
  transportBar: DesktopTransportBarHandle;
  problemsPanel: DesktopOutputPanelHandle;
  outputPanel: DesktopOutputPanelHandle;
  showOutput: () => void;
  helpPanel: DesktopHelpPanelHandle | null;
  settingsModal: DesktopSettingsModalHandle;
  shortcutsModal: ShortcutsModalController;
  aboutModal: AboutModalController;
  keyboardShortcuts: KeyboardShortcuts;
  onToggleTheme: () => void;
  statusBar: StatusBar | null;
  newSongWizard: NewSongWizardController | null;
  copilot: DesktopCopilotHandle | null;
  runParse: (content: string, options?: { showOutputOnSuccess?: boolean }) => void;
  handleExport: (format: ExportFormat) => Promise<void>;
  setupEditor: (editor: BeatBaxEditor) => void;
  openNewSongWizard: () => void;
  menuBar: MenuBar | null;
  focusEditor: () => void;
  refreshEditorViewPrefs: () => void;
  refreshRecentFiles: () => Promise<void>;
  dispatchMenuAction: (action: MenuAction) => void;
  /** Spec 126 decision 9: open the Sequence page with the "Opened from Song" context bar set. */
  openSequenceWithContext: (info: SequenceContextInfo) => void;
  dispose: () => void;
}

export function createDesktopWorkspace(options: DesktopWorkspaceOptions): DesktopWorkspaceHandle {
  const {
    container,
    toolbarHost,
    statusBarHost,
    menuBarHost,
    appContext,
    parseHooks,
    getEditor,
  } = options;
  const { eventBus, playbackManager, exportManager, capabilities } = appContext;
  const cleanups: Array<() => void> = [];
  let editorSetup: DesktopEditorSetupHandle | null = null;

  container.style.cssText = 'flex:1 1 0;min-height:0;display:flex;flex-direction:column;overflow:hidden;';

  const workspaceRow = document.createElement('div');
  workspaceRow.id = 'bb-workspace-row';
  workspaceRow.style.cssText = 'flex:1 1 auto;min-height:0;min-width:0;display:flex;';
  container.appendChild(workspaceRow);

  const bankDrawerHost = document.createElement('div');
  bankDrawerHost.id = 'bb-bank-drawer-host';
  // Banks is Visual-only: the whole drawer host (rail tab included) is hidden in Code mode.
  bankDrawerHost.style.display = settingEditingMode.get() === 'visual' ? '' : 'none';
  workspaceRow.appendChild(bankDrawerHost);

  const layoutHost = document.createElement('div');
  layoutHost.style.cssText =
    'flex:1 1 0;min-width:0;overflow:hidden;display:flex;flex-direction:column;';
  workspaceRow.appendChild(layoutHost);

  const patternGridContainer = document.createElement('div');
  patternGridContainer.id = 'bb-pattern-grid-host';
  if (capabilities.patternGrid) {
    layoutHost.appendChild(patternGridContainer);
  } else {
    patternGridContainer.style.display = 'none';
  }

  const trackerPanelContainer = document.createElement('div');
  trackerPanelContainer.id = 'bb-tracker-panel-host';
  trackerPanelContainer.style.display = 'none';
  // Sit under the Pattern Grid. The drawer is a bounded flex box: the grid keeps
  // its tracks, and the step editor scrolls inside its own canvas so the header
  // and knob bar stay put.
  trackerPanelContainer.style.flex = '0 1 auto';
  trackerPanelContainer.style.minHeight = '0';
  trackerPanelContainer.style.maxHeight = '40vh';
  trackerPanelContainer.style.overflowY = 'hidden';
  layoutHost.appendChild(trackerPanelContainer);

  // The page switcher is not a workspace row: it mounts into the app bar's
  // transport row (appBar.pageSlot, ux-standard.md §3.1 row 3 / mockup 01).

  const songPageHost = document.createElement('div');
  songPageHost.id = 'bb-song-page-host';
  songPageHost.style.cssText = 'flex:1 1 auto;min-height:0;display:none;overflow:auto;';
  layoutHost.appendChild(songPageHost);

  const instrumentPageHost = document.createElement('div');
  instrumentPageHost.id = 'bb-instrument-page-host';
  instrumentPageHost.style.cssText = 'flex:1 1 auto;min-height:0;display:none;overflow:hidden;flex-direction:column;';
  layoutHost.appendChild(instrumentPageHost);


  const layout = createThreePaneLayout({ container: layoutHost, persist: true });
  const editorPane = layout.getEditorPane();
  const outputPane = layout.getOutputPane();
  const rightPane = layout.getRightPane();
  outputPane.style.padding = '0';
  outputPane.style.overflow = 'hidden';
  outputPane.style.display = 'flex';
  outputPane.style.flexDirection = 'column';
  outputPane.style.fontFamily = '';
  outputPane.style.fontSize = '';
  rightPane.style.padding = '0';
  rightPane.style.overflow = 'hidden';
  rightPane.style.display = 'flex';
  rightPane.style.flexDirection = 'column';

  const inlineMixerContainer = document.createElement('div');
  inlineMixerContainer.id = 'bb-inline-mixer-host';
  inlineMixerContainer.style.flexShrink = '0';
  if (capabilities.channelMixer) {
    layout.getLeftContentArea().appendChild(inlineMixerContainer);
  } else {
    inlineMixerContainer.style.display = 'none';
  }

  // Full-window docked host (below the three-pane row). Opt-in via the mixer
  // toolbar; default is inline so the right pane stays full height.
  const mixerHostContainer = document.createElement('div');
  mixerHostContainer.id = 'bb-mixer-host';
  mixerHostContainer.style.flexShrink = '0';
  mixerHostContainer.style.width = '100%';
  if (capabilities.channelMixer) {
    layoutHost.appendChild(mixerHostContainer);
  } else {
    mixerHostContainer.style.display = 'none';
  }

  // FR-016: two chrome rows — toolbar on row 1; Visual|Code switch + the
  // transport strip on row 2 — in both Visual and Code mode. The strip is
  // the same component in both modes (spec 125, mockup 13).
  const appBar = mountAppBarChrome(toolbarHost);
  const transportBar = createDesktopTransportBar(appBar.transportSlot);
  if (!settingShowTransportBar.get()) transportBar.hide();
  suppressChromeTabFocus(transportBar.el);

  let patternGrid: DesktopPatternGridHandle | null = null;
  let pageSwitcher: DesktopPageSwitcherHandle | null = null;
  let songPage: DesktopSongPageHandle | null = null;
  let bankDrawer: DesktopBankDrawerHandle | null = null;
  let trackerPanel: DesktopTrackerPanelHandle | null = null;
  /** Synchronous mirror of tracker visibility (the React handle updates after commit). */
  let trackerVisible = false;
  let applyingVisualEdit = false;
  let lastSongContext: { song: unknown; ast?: unknown } | null = null;
  // Spec 116 retired the Pattern Grid and Song Visualizer opt-ins on Desktop (Visual mode and
  // Fullscreen Visualizer depend on them). Stored here, not as app-core defaults, so web-lite is unchanged.
  for (const [flag, atom] of [
    [FeatureFlag.PATTERN_GRID, settingFeaturePatternGrid],
    [FeatureFlag.SONG_VISUALIZER, settingFeatureSongVisualizer],
  ] as const) {
    if (storage.get(flag) !== 'true') storage.set(flag, 'true');
    if (!atom.get()) atom.set(true);
  }
  let currentEditingMode: EditingMode = settingEditingMode.get();
  let currentVisualPage: VisualPage = readVisualPage(
    visualPageDocumentKey(storage.get(StorageKey.LAST_DOCUMENT_PATH)),
  );
  const sectionFocusEditor = setupSectionFocusEditor(getEditor);
  const sectionFocusOverlay = setupSectionFocusOverlay(editorPane, {
    onExit: () => sectionFocusController?.exit(),
  });
  cleanups.push(() => sectionFocusOverlay.dispose());
  const patternNavFlash = setupPatternNavFlash(getEditor, () => getEditor()?.getValue() ?? '');
  const instrumentEditorNav = setupInstrumentEditorNav(getEditor);
  let sectionFocusController: SectionFocusController | null = null;

  const enterSectionSlice = (request: ArrangementSlicePlayRequest) => {
    if (!sectionFocusController) {
      statusBar?.setStatus('Parse the song first to focus a section');
      return;
    }
    bottomTabs.show('output');
    sectionFocusController.enter(request, {
      play: request.autoPlay === true,
      loop: request.loop,
    });
  };

  const timelinePickDeps: TimelinePickDeps = {
    playbackManager,
    getSource: () => getEditor()?.getValue() ?? '',
    exitSectionFocus: () => {
      if (sectionFocusController?.isActive()) sectionFocusController.exit();
    },
  };

  let lastTrackerActivePattern: string | null = null;
  const syncGridTrackerState = (): void => {
    patternGrid?.setTrackerState({
      open: trackerVisible,
      patName: trackerVisible ? lastTrackerActivePattern : null,
    });
  };
  const applyVisualEdit = (origin: 'sequence-editor' | 'pattern-editor', next: string, previous: string): boolean => {
    const monacoEditor = getEditor()?.editor;
    if (!monacoEditor || monacoEditor.getValue() !== previous) {
      // Panel snapshot lagged the buffer — kick a parse so Pattern Grid / Tracker can resync.
      if (monacoEditor) parseNow(monacoEditor.getValue());
      return false;
    }
    const scrollTop = monacoEditor.getScrollTop();
    const position = monacoEditor.getPosition();
    applyingVisualEdit = true;
    try {
      if (next === previous) return true;
      monacoEditor.pushUndoStop();
      if (!applyUndoableReplace(monacoEditor, origin, next)) return false;
      monacoEditor.pushUndoStop();
      monacoEditor.setScrollTop(scrollTop);
      if (position) {
        const model = monacoEditor.getModel();
        if (model) {
          const line = Math.min(position.lineNumber, model.getLineCount());
          const column = Math.min(position.column, model.getLineMaxColumn(line));
          monacoEditor.setPosition({ lineNumber: line, column });
        }
      }
    } finally {
      applyingVisualEdit = false;
    }
    // Both visual editors must reparse immediately so the next edit uses the new source.
    parseNow(monacoEditor.getValue());
    return true;
  };

  if (capabilities.patternGrid) {
    // The Pattern Grid and Pattern Tracker are no longer user-toggleable on
    // Desktop: always shown in Visual mode, so any stored "hidden" preference
    // is cleared at startup.
    const showGrid = shouldShowPatternGrid(capabilities);
    settingShowPatternGrid.set(true);
    settingShowPatternTracker.set(true);
    patternGridContainer.style.display = showGrid && currentEditingMode === 'visual' ? '' : 'none';
    patternGrid = createDesktopPatternGrid(patternGridContainer, {
      onNavigate: (patName: string | null) => {
        patternNavFlash.setPat(patName);
        trackerPanel?.selectPattern(patName);
      },
      onSelectBlock: (block) => {
        trackerPanel?.setBlockAnchor(block);
      },
      onOpenInTracker: (block) => {
        if (!isFeatureEnabled(FeatureFlag.PATTERN_GRID)) return;
        trackerPanel?.setSectionWindow(null);
        trackerPanel?.setBlockAnchor(block);
        trackerPanel?.selectPattern(block.patName);
        trackerPanel?.show();
      },
      onPlaySlice: enterSectionSlice,
      onPickStart: (startStep) => pickTimelineStart(startStep, timelinePickDeps),
      onPickLoop: (loop, enableLoop) => pickTimelineLoop(loop, { enableLoop }, timelinePickDeps),
      onExitSectionFocus: () => sectionFocusController?.exit(),
      onApplySource: (next, previous) => applyVisualEdit('sequence-editor', next, previous),
      onJumpToLine: (line) => jumpToLineColumn(line, 1),
      onArrangeDrop: () => bankDrawer?.closeOnDrop(),
      onToggleBankDrawer: () => {
        if (currentEditingMode !== 'visual') return;
        bankDrawer?.toggle();
      },
      onReturnToSong: () => {
        patternGrid?.setSequenceContext(null);
        requestVisualPage('song');
      },
    });
  }

  trackerPanel = createDesktopTrackerPanel(trackerPanelContainer, {
    applySource: (next, previous) => applyVisualEdit('pattern-editor', next, previous),
    eventBus,
    onVisibilityChange: (visible) => {
      trackerVisible = visible;
      const pageShowsTracker = currentEditingMode === 'visual'
        && (currentVisualPage === 'sequence' || currentVisualPage === 'pattern');
      trackerPanelContainer.style.display = visible && pageShowsTracker ? '' : 'none';
      settingShowPatternTracker.set(visible);
      syncGridTrackerState();
      // Keep View menu / status bar Panels checks in sync (handler below is idempotent).
      eventBus.emit('panel:toggled', { panel: 'pattern-tracker', visible });
    },
    onActivePatternChange: (patternName) => {
      lastTrackerActivePattern = patternName;
      syncGridTrackerState();
    },
    onPlayPattern: (patternName, mode) => {
      // Pattern audition runs on its own preview player; stop any slice/window
      // playback first so the two never sound at once (FR-012 pairing).
      if (sectionFocusController?.isSlicePlaybackActive()) sectionFocusController.exit();
      previewNamedPattern(patternName, mode);
    },
    onStopPattern: () => {
      stopNamedPatternPreview();
    },
    onPlaySlice: (patternName, anchor, mode) => {
      stopNamedPatternPreview();
      if (!sectionFocusController) {
        statusBar?.setStatus('Parse the song first to focus a section');
        return;
      }
      const loop = mode === 'loop';
      if (anchor && anchor.patName === patternName) {
        enterSectionSlice({
          channelId: anchor.channelId,
          startStep: anchor.startStep,
          endStep: anchor.endStep,
          seqName: anchor.seqName,
          patName: anchor.patName,
          channelItemIndex: anchor.channelItemIndex,
          repeatIndex: anchor.repeatIndex,
          autoPlay: true,
          loop,
        });
      } else {
        bottomTabs.show('output');
        sectionFocusController.focusAtName(patternName, { play: true, loop });
      }
    },
    onStopSlice: () => {
      playbackManager.stop();
    },
    onPatternCloned: ({ newPatternName, anchor }) => {
      patternGrid?.setSelectedBlock({
        channelId: anchor.channelId,
        patName: newPatternName,
        seqName: anchor.seqName,
        startStep: anchor.startStep,
        endStep: anchor.endStep,
        channelItemIndex: anchor.channelItemIndex ?? null,
        repeatIndex: anchor.repeatIndex ?? 0,
        itemIndexInSeq: anchor.itemIndexInSeq ?? 0,
      }, false);
      patternNavFlash.setPat(newPatternName);
    },
    onAuditionCell: (audition) => {
      triggerInstNotePreview(
        audition.instrument,
        audition.note,
        audition.mode === 'hit' ? { mode: 'hit' } : undefined,
      );
    },
  });
  trackerPanel.setPatternPreview(getActivePatternPreview());
  if (currentEditingMode === 'visual' && shouldShowPatternTracker(capabilities)) {
    trackerPanel.show();
  }
  let isolatedPatternPreview = false;
  songPage = createDesktopSongPage(songPageHost, {
    onApplySource: (next, previous) => applyVisualEdit('sequence-editor', next, previous),
    // Spec 132 FR-002: Song Settings routes tempo edits to the transport
    // strip's BPM popover (the single tempo editing path).
    onEditTempo: () => transportBar.openTempoEditor(),
    // Spec 133 T015: Edit sequence button → 126's shipped openSequenceWithContext.
    // Closure resolves the binding at call time (defined at :1219).
    onEditSequence: (info) => openSequenceWithContext(info),
    // Spec 133 UX review: pattern chip click → Pattern page with pattern selected.
    onEditPattern: (name) => {
      if (currentEditingMode !== 'visual') applyEditingMode('visual');
      applyVisualPage('pattern');
      trackerPanel?.setSectionWindow(null);
      if (!patternGrid?.selectFirstBlockOf(name)) trackerPanel?.setBlockAnchor(null);
      trackerPanel?.selectPattern(name);
      patternNavFlash.setPat(name);
      trackerPanel?.show();
    },
    // Spec 133 UX review: double-click section/form chip → Sequence page with
    // section focus (same highlight as clicking the form row in Sequence view).
    onNavigateToSection: (sectionName) => {
      if (currentEditingMode !== 'visual') applyEditingMode('visual');
      requestVisualPage('sequence');
      sectionFocusController?.focusAtName(sectionName, { play: false });
    },
  });
  bankDrawer = createDesktopBankDrawer(bankDrawerHost, {
    initialPage: currentVisualPage,
    getSource: () => getEditor()?.getValue() ?? '',
    getAst: () => lastSongContext?.ast ?? null,
    onApplySource: (next, previous) => applyVisualEdit('sequence-editor', next, previous),
    onOpenPattern: (name) => {
      applyVisualPage('pattern');
      trackerPanel?.setSectionWindow(null);
      // Tether to the pattern's first grid block so Ghosts/Together (which need
      // a window) are available immediately; clear only when it is unused.
      if (!patternGrid?.selectFirstBlockOf(name)) trackerPanel?.setBlockAnchor(null);
      trackerPanel?.selectPattern(name);
      patternNavFlash.setPat(name);
      trackerPanel?.show();
    },
    onPreviewPattern: (name) => previewNamedPattern(name, 'once'),
    // Spec 131 instrument bank: the existing open event routes to the Visual
    // Instrument page in Visual mode (modal in Code mode) and loads the
    // instrument through the editor's dirty guard.
    onOpenInstrument: (name) => {
      eventBus.emit('instrument-editor:open', { name });
    },
  });
  let lastSongPlayheadKey: string | null = null;
  let songTimelineSong: unknown = null;
  let songTimelines: ReturnType<typeof buildChannelTimelines> | null = null;
  // Spec 139: Song page playback indicators. The deriver is cached on song
  // identity (same pattern as the timeline cache above); per position tick
  // the derived state is pushed only when its serialized key changed
  // (FR-006 — indicators only change at section/pattern boundaries).
  let lastSongPagePlaybackKey: string | null = null;
  let songPagePlaybackSong: unknown = null;
  let songPagePlaybackDeriver: SongPagePlaybackDeriver | null = null;
  const clearSongPagePlayback = (): void => {
    lastSongPagePlaybackKey = null;
    songPage?.setPlayback(null);
  };
  const followSongPagePlayback = (localStep: number | null): void => {
    if (isolatedPatternPreview || currentVisualPage !== 'song' || !songPage) return;
    const ctx = lastSongContext;
    if (localStep == null || !ctx?.song) {
      if (lastSongPagePlaybackKey !== null) clearSongPagePlayback();
      return;
    }
    // Slice playback reports absolute song steps — no focus-window offset.
    if (songPagePlaybackSong !== ctx.song || !songPagePlaybackDeriver) {
      songPagePlaybackDeriver = createSongPagePlaybackDeriver(getEditor()?.getValue() ?? '', ctx.song, ctx.ast);
      songPagePlaybackSong = ctx.song;
    }
    const state = songPagePlaybackDeriver(localStep);
    const key = state ? JSON.stringify(state) : null;
    if (key === lastSongPagePlaybackKey) return;
    lastSongPagePlaybackKey = key;
    songPage.setPlayback(state);
  };
  const clearSongPlayhead = (): void => {
    lastSongPlayheadKey = null;
    trackerPanel?.setSongStep(null);
    if (!isolatedPatternPreview) trackerPanel?.setPlayhead(null);
  };
  const followSongPlayhead = (localStep: number | null): void => {
    if (isolatedPatternPreview || !trackerPanel?.isVisible()) return;
    const patternName = trackerPanel.getSelectedPattern();
    const ctx = lastSongContext;
    if (localStep == null || !ctx?.song) {
      clearSongPlayhead();
      return;
    }
    // Slice playback runs as a window range, so position steps are already
    // absolute song steps — no focus-window offset.
    const songStep = localStep;
    trackerPanel.setSongStep(songStep);
    if (!patternName) return;
    if (songTimelineSong !== ctx.song || !songTimelines) {
      songTimelines = buildChannelTimelines(getEditor()?.getValue() ?? '', ctx.song, ctx.ast);
      songTimelineSong = ctx.song;
    }
    const cell = trackerStepAtSongStep(patternName, songStep, songTimelines);
    const key = cell == null ? `${patternName}:-` : `${patternName}:${cell}`;
    if (key === lastSongPlayheadKey) return;
    lastSongPlayheadKey = key;
    trackerPanel.setPlayhead({
      patternName,
      stepIndex: cell,
      active: cell != null,
      mode: 'song',
    });
  };
  cleanups.push(eventBus.on('preview:pattern-step', (info) => {
    isolatedPatternPreview = info.active;
    if (info.active) lastSongPlayheadKey = null;
    trackerPanel?.setPlayhead(info);
  }));
  cleanups.push(eventBus.on('pattern-tracker:open', ({ name }) => {
    if (currentEditingMode === 'code') applyEditingMode('visual');
    // The tracker is only visible on the Sequence/Pattern pages; navigate there
    // first so opening a pattern from Song/Instrument/Mix actually shows it.
    if (currentEditingMode === 'visual'
      && currentVisualPage !== 'sequence'
      && currentVisualPage !== 'pattern') {
      requestVisualPage('pattern');
    }
    trackerPanel?.setSectionWindow(null);
    if (!patternGrid?.selectFirstBlockOf(name)) trackerPanel?.setBlockAnchor(null);
    trackerPanel?.selectPattern(name);
    patternNavFlash.setPat(name);
    trackerPanel?.show();
  }));
  cleanups.push(eventBus.on('visual-bank-toggle', () => {
    // Banks is Visual-only (FR-016 shell): the shortcut is a silent no-op in Code mode.
    if (currentEditingMode !== 'visual') return;
    bankDrawer?.toggle();
  }));

  const bottomTabs = buildBottomTabs(outputPane, layout, {
    onActiveTabChange: (tab) => {
      if (tab !== 'problems') problemsPanel?.dismissQuickFixMenu();
    },
  });

  const rightTabs = buildRightTabs(rightPane, layout);

  /** Modal open state. Not restored from `ui.activeRightTab` (spec 103). */
  const instrumentEditorOpen = { current: false };

  const syncInstrumentMidiAudition = (): void => {
    const midi = (window as any).__beatbax_midiStepEntry;
    midi?.setInstrumentAuditionOnly?.(
      instrumentEditorOpen.current && !midi.isArmed?.(),
    );
  };

  const problemsContainer = bottomTabs.tabContents.problems;
  const outputLogsContainer = bottomTabs.tabContents.output;
  const problemsPanel = createDesktopOutputPanel(problemsContainer, eventBus, {
    singleTab: 'problems',
    getTextModel: () => getEditor()?.editor.getModel() ?? null,
    copilotActions: capabilities.copilot,
  });
  const outputPanel = createDesktopOutputPanel(outputLogsContainer, eventBus, {
    singleTab: 'output',
    onOutputWarningsChange: (warnings) => bottomTabs.updateOutputBadge(warnings),
  });

  const panelMenuBridge = {
    getState(): PanelMenuState {
      return {
        outputOpen: bottomTabs.tabOpen.output ?? false,
        problemsOpen: bottomTabs.tabOpen.problems ?? true,
        outputPaneVisible: bottomTabs.isPaneVisible(),
        channelsOpen: rightTabs.tabOpen.channels ?? false,
        helpOpen: rightTabs.tabOpen.help ?? false,
        rightPaneVisible: layout.isRightPaneVisible(),
        toolbarVisible: toolbarRef.current?.isVisible?.() ?? true,
        transportVisible: transportBar?.isVisible?.() ?? true,
        channelMixerVisible: channelMixerRef.current?.isVisible?.() ?? false,
        patternGridVisible: patternGridContainer.style.display !== 'none',
        patternTrackerVisible: trackerVisible,
        instrumentEditorVisible: instrumentEditorOpen.current,
        aiOpen: rightTabs.tabOpen.ai ?? false,
        editingMode: currentEditingMode,
      };
    },
    toggle(_id: PanelMenuId): void { /* assigned after toolbar init */ },
    showProblems(): void {
      eventBus.emit('panel:toggled', { panel: 'problems', visible: true });
    },
  };

  let macMenuRefreshTimer: number | null = null;

  const requestMacMenuRefresh = (): void => {
    if (window.electronAPI?.getPlatform() !== 'darwin') return;
    if (macMenuRefreshTimer !== null) return;
    macMenuRefreshTimer = window.setTimeout(() => {
      macMenuRefreshTimer = null;
      window.electronAPI?.refreshNativeMenu();
    }, 0);
  };

  const getNativeMenuCheckState = (): NativeMenuCheckState => {
    const state = panelMenuBridge.getState();
    return {
      'file:toggle-auto-save': { checked: settingAutoSave.get() },
      'view:toggle-output': { checked: state.outputOpen && state.outputPaneVisible },
      'view:toggle-problems': { checked: state.problemsOpen && state.outputPaneVisible },
      'view:toggle-toolbar': { checked: state.toolbarVisible },
      'view:toggle-transport-bar': { checked: state.transportVisible },
      'view:toggle-channel-mixer': {
        checked: state.channelMixerVisible,
        enabled: isFeatureEnabled(FeatureFlag.CHANNEL_MIXER),
      },
      'view:toggle-song-visualizer': {
        checked: state.channelsOpen && state.rightPaneVisible,
        enabled: isFeatureEnabled(FeatureFlag.SONG_VISUALIZER),
      },
      'view:editing-mode-visual': {
        checked: currentEditingMode === 'visual',
        enabled: isFeatureEnabled(FeatureFlag.PATTERN_GRID),
      },
      'view:editing-mode-code': {
        checked: currentEditingMode === 'code',
      },
      'view:toggle-instrument-editor': {
        checked: state.instrumentEditorVisible,
        enabled: isFeatureEnabled(FeatureFlag.INSTRUMENT_EDITOR),
      },
      'view:toggle-ai-assistant': {
        checked: state.aiOpen && state.rightPaneVisible,
        enabled: isFeatureEnabled(FeatureFlag.AI_ASSISTANT),
      },
      'view:toggle-wrap-text': { checked: settingWordWrap.get() },
      'view:toggle-fold-all': { checked: settingFoldComments.get() },
    };
  };

  (window as unknown as Record<string, unknown>).__beatbax_getNativeMenuCheckState = getNativeMenuCheckState;

  const toolbarRef: { current: DesktopToolbarHandle | null } = { current: null };
  const channelMixerRef: { current: DesktopChannelMixerHandle | null } = { current: null };
  let statusBar: StatusBar | null = null;
  let menuBar: MenuBar | null = null;

  cleanups.push(installDiagnosticsForwarder(eventBus));
  cleanups.push(installGlobalErrorHandlers((message, error) => {
    logDiagnostics('error', 'renderer', message, error);
    problemsPanel.addMessage({
      type: 'error',
      message: `Uncaught error: ${message}`,
      source: 'runtime',
      timestamp: new Date(),
    });
    bottomTabs.show('problems');
  }));

  let badgeErrors = 0;
  let badgeWarnings = 0;
  cleanups.push(
    eventBus.on('parse:error', () => bottomTabs.show('problems')),
    eventBus.on('validation:errors', ({ errors }) => {
      if (errors.length > 0) bottomTabs.show('problems');
      badgeErrors = errors.length;
      bottomTabs.updateBadge(badgeErrors, badgeWarnings);
    }),
    eventBus.on('validation:warnings', ({ warnings }) => {
      if (warnings.length > 0) bottomTabs.show('problems');
      badgeWarnings = countValidationWarningBadge(warnings);
      bottomTabs.updateBadge(badgeErrors, badgeWarnings);
    }),
    eventBus.on('parse:error', () => {
      badgeErrors = 1;
      bottomTabs.updateBadge(badgeErrors, badgeWarnings);
    }),
    eventBus.on('playback:started', () => {
      if (capabilities.outputPanel) bottomTabs.show('output');
    }),
    eventBus.on('output:message', ({ focus }) => {
      if (focus && capabilities.outputPanel) bottomTabs.show('output');
    }),
  );

  const ccContainer = document.createElement('div');
  ccContainer.id = 'bb-channel-controls-host';
  ccContainer.className = 'bb-right-panel-scroll';
  rightTabs.tabContents.channels!.appendChild(ccContainer);
  // Performance mode is position:fixed, but a hidden right pane / tab would still hide it,
  // so lift the visualizer into a top-level host while it fills the window.
  const vizOverlayHost = document.createElement('div');
  vizOverlayHost.id = 'bb-viz-overlay-host';
  document.body.appendChild(vizOverlayHost);
  cleanups.push(() => vizOverlayHost.remove());

  // T045: generic Visual-mode overlay host. Code-pane panels (song visualizer,
  // help, copilot) rehost here while open in Visual mode, so they overlay the
  // Visual layout instead of forcing a switch to Code.
  const panelOverlayHost = document.createElement('div');
  panelOverlayHost.id = 'bb-panel-overlay-host';
  panelOverlayHost.hidden = true;
  const panelOverlayHeader = document.createElement('div');
  panelOverlayHeader.className = 'bb-panel-overlay__header';
  const panelOverlayTitle = document.createElement('span');
  panelOverlayTitle.className = 'bb-panel-overlay__title';
  const panelOverlayClose = document.createElement('button');
  panelOverlayClose.type = 'button';
  panelOverlayClose.className = 'bb-panel-overlay__close';
  panelOverlayClose.setAttribute('aria-label', 'Close overlay');
  panelOverlayClose.textContent = 'Close';
  panelOverlayHeader.append(panelOverlayTitle, panelOverlayClose);
  panelOverlayHost.appendChild(panelOverlayHeader);
  document.body.appendChild(panelOverlayHost);
  cleanups.push(() => panelOverlayHost.remove());

  const PANEL_OVERLAY_TITLES: Record<string, string> = {
    'channels': 'Song Visualizer',
    'song-visualizer': 'Song Visualizer',
    'help': 'Help',
    'ai-assistant': 'Copilot',
  };
  let panelOverlay: { panel: string; container: HTMLElement; home: HTMLElement } | null = null;
  const hidePanelOverlay = (): void => {
    if (!panelOverlay) return;
    const { container, home } = panelOverlay;
    panelOverlay = null;
    panelOverlayHost.hidden = true;
    if (container.parentElement === panelOverlayHost) home.appendChild(container);
  };
  const showPanelOverlay = (panel: string, container: HTMLElement, home: HTMLElement): void => {
    if (panelOverlay?.panel === panel && container.parentElement === panelOverlayHost) return;
    hidePanelOverlay();
    panelOverlay = { panel, container, home };
    panelOverlayTitle.textContent = PANEL_OVERLAY_TITLES[panel] ?? panel;
    panelOverlayHost.appendChild(container);
    panelOverlayHost.hidden = false;
  };
  panelOverlayClose.addEventListener('click', () => {
    if (panelOverlay) eventBus.emit('panel:toggled', { panel: panelOverlay.panel, visible: false });
  });

  const songVisualizer: DesktopSongVisualizerHandle = createDesktopSongVisualizer(ccContainer, {
    eventBus,
    playbackManager,
    onPlay: () => transportBar.playButton.click(),
    onStop: () => transportBar.stopButton.click(),
    onPerformanceModeChange: (active) => {
      const target = active
        ? vizOverlayHost
        : (panelOverlay?.panel === 'channels' ? panelOverlayHost : rightTabs.tabContents.channels!);
      if (ccContainer.parentElement !== target) target.appendChild(ccContainer);
      toolbarRef.current?.setFullscreenVisualizerActive?.(active);
    },
  });
  const toggleFullscreenVisualizer = (): void => songVisualizer.togglePerformanceOrFullscreen();

  let channelMixer: DesktopChannelMixerHandle | null = null;
  if (capabilities.channelMixer) {
    channelMixer = createDesktopChannelMixer({
      container: mixerHostContainer,
      inlineContainer: inlineMixerContainer,
      eventBus,
      playbackManager,
      // Spec 132 US3: the mixer's saved Song Volume writes the `volume`
      // directive through the shared undoable edit path (both modes);
      // Master Output stays source-independent.
      getSource: () => getEditor()?.getValue() ?? '',
      onApplySource: (next, previous) => {
        const monacoEditor = getEditor()?.editor;
        if (!monacoEditor || monacoEditor.getValue() !== previous) return false;
        const scrollTop = monacoEditor.getScrollTop();
        const position = monacoEditor.getPosition();
        const ok = applyUndoableReplace(monacoEditor, 'song-settings', next);
        monacoEditor.setScrollTop(scrollTop);
        if (position) monacoEditor.setPosition(position);
        return ok;
      },
    });
    channelMixerRef.current = channelMixer;
    settingShowChannelMixer.set(shouldShowChannelMixer(capabilities));
  }

  const helpContainer = document.createElement('div');
  helpContainer.style.cssText = 'flex:1 1 0;overflow:hidden;display:flex;flex-direction:column;';
  rightTabs.tabContents.help!.appendChild(helpContainer);

  let instrumentEditor: DesktopInstrumentEditorHandle | null = null;
  instrumentEditor = createDesktopInstrumentEditor({
    eventBus,
    getSource: () => getEditor()?.getValue() ?? '',
    applySource: (next) => {
      const monacoEditor = getEditor()?.editor;
      if (!monacoEditor) return;
      // Keep scroll/cursor across the edit. Writeback preserves line endings so
      // the change stays local; still restore view in case Monaco jumps.
      const scrollTop = monacoEditor.getScrollTop();
      const position = monacoEditor.getPosition();
      applyUndoableReplace(monacoEditor, 'instrument-editor', next);
      monacoEditor.setScrollTop(scrollTop);
      if (position) {
        const model = monacoEditor.getModel();
        if (model) {
          const line = Math.min(position.lineNumber, model.getLineCount());
          const column = Math.min(position.column, model.getLineMaxColumn(line));
          monacoEditor.setPosition({ lineNumber: line, column });
        }
      }
    },
    revealInst: (name, opts) => {
      // Show in editor focuses Monaco, which is the Code surface.
      if (opts?.focus === true && currentEditingMode === 'visual') {
        applyEditingMode('code');
      }
      // Writeback is undoable executeEdits — refresh the highlight after the model updates.
      queueMicrotask(() => {
        instrumentEditorNav.sync(name, {
          focus: opts?.focus === true,
          reveal: opts?.reveal !== false && name != null,
        });
      });
    },
    revealSubpat: (name) => {
      if (!name) return;
      queueMicrotask(() => {
        instrumentEditorNav.syncSubpat(name, { focus: true, reveal: true });
      });
    },
    previewNote: (instName, note, options) => triggerInstNotePreview(instName, note, {
      sustain: true,
      ...options,
    }),
    stopPreview: () => stopInstPreview(),
    isMidiRecordArmed: () => (window as any).__beatbax_midiStepEntry?.isArmed?.() ?? false,
    onLeavePage: () => requestVisualPage('sequence'),
    onOpenChange: (open) => {
      instrumentEditorOpen.current = open;
      menuBar?.seedPanelVisible({ 'instrument-editor': open });
      syncInstrumentMidiAudition();
      if (!open) {
        stopInstPreview();
        eventBus.emit('instrument-editor:audition', { note: null });
      }
    },
  });

  const ks = new KeyboardShortcuts();
  const settingsModal = capabilities.settingsPanel
    ? createDesktopSettingsModal({
        onClose: () => {
          getEditor()?.editor.focus();
          getEditor()?.editor.layout();
        },
      })
    : noopDesktopSettingsModal;
  const shortcutsModal = buildShortcutsModal();
  const aboutModal = buildAboutModal(
    {
      version: window.electronAPI?.getVersion?.() ?? '0.1.0',
      commitId: typeof __BEATBAX_GIT_COMMIT__ !== 'undefined' ? __BEATBAX_GIT_COMMIT__ : 'unknown',
      platform: window.electronAPI?.getPlatform?.(),
    },
    {
      onOpenLink: (url) => {
        if (window.electronAPI?.openExternal) void window.electronAPI.openExternal(url);
        else window.open(url, '_blank', 'noopener,noreferrer');
      },
    },
  );

  let helpPanel: DesktopHelpPanelHandle | null = null;
  if (capabilities.helpPanel) {
    helpPanel = createDesktopHelpPanel(helpContainer, {
      eventBus,
      embedded: true,
      defaultVisible: true,
      getShortcuts: () => ks.list(),
      onInsertSnippet: (snippet) => {
        const monacoEditor = getEditor()?.editor;
        if (!monacoEditor) return;
        insertHelpSnippetBlock(monacoEditor, snippet);
      },
      onReplaceEditor: (text) => {
        getEditor()?.setValue(text);
        getEditor()?.focus();
      },
    });
  }

  const getSource = () => getEditor()?.getValue() ?? '';

  let loadDocument = options.onLoadDocument;
  let createFromWizard = options.onCreateFromWizard;

  const clearSectionFocus = (): void => {
    sectionFocusController?.exit();
  };

  loadDocument = (name: string, content: string): void => {
    clearSectionFocus();
    options.onLoadDocument(name, content);
  };

  createFromWizard = (source: string, songName: string): void => {
    clearSectionFocus();
    options.onCreateFromWizard(source, songName);
  };

  let parseTimeout: number | null = null;
  let verifyPending = false;
  const runParse: DesktopWorkspaceHandle['runParse'] = (content, options) => {
    if (parseTimeout !== null) window.clearTimeout(parseTimeout);
    parseTimeout = window.setTimeout(() => {
      void appContext.emitParse(content).then(() => {
        // A validation warning normally selects Problems. After a successful
        // MIDI import, keep its summary visible without suppressing the warning.
        if (options?.showOutputOnSuccess && parseStatus.get() === 'success' && getSource() === content) {
          bottomTabs.show('output');
        }
      });
    }, 180);
  };
  const parseNow = (content: string) => {
    if (parseTimeout !== null) {
      window.clearTimeout(parseTimeout);
      parseTimeout = null;
    }
    void appContext.emitParse(content);
  };

  // Settings that affect import resolve (e.g. remote host allowlist) emit this.
  cleanups.push(eventBus.on('parse:request', () => {
    runParse(getSource());
  }));

  let copilot: DesktopCopilotHandle | null = null;
  if (capabilities.copilot) {
    copilot = setupDesktopCopilot({
      rightTabs,
      eventBus,
      getEditor,
      getDiagnostics: () => editorSetup?.getLastDiagnostics() ?? [],
      runParse,
      onSettingsRefresh: () => settingsModal.refresh(),
      onOpenSettings: () => settingsModal.open('ai'),
    });
  }

  // Theme is initialised once in main.tsx via initTheme() (feature 122).

  const runVerify = () => {
    const source = getSource();
    if (!source.trim()) {
      problemsPanel.addMessage({
        type: 'warning',
        message: 'Nothing to verify - the editor is empty. Use File > Open or type a song.',
        source: 'verify',
        timestamp: new Date(),
      });
      bottomTabs.show('problems');
      return;
    }
    verifyPending = true;
    runParse(source);
  };

  const getFilename = () => storage.get(StorageKey.LOADED_FILENAME, 'song') ?? 'song';

  const handleExport = async (format: ExportFormat) => {
    playbackManager.stop();
    await handleDesktopExport(format, {
      eventBus,
      exportManager,
      getSource,
      getFilename,
      problemsPanel,
      outputPanel,
      showProblems: () => bottomTabs.show('problems'),
      showOutput: () => bottomTabs.show('output'),
    });
  };

  const handleExportData = (format: ExportFormat) => handleDesktopExportData(format, getSource);

  let newSongWizard: NewSongWizardController | null = null;
  if (capabilities.export) {
    newSongWizard = buildNewSongWizard({
      getEnabledChips: () => chipRegistry.listCanonical().flatMap((id) => {
        const plugin = chipRegistry.get(id);
        return plugin ? [{ id, plugin }] : [];
      }),
      getDefaultBpm: () => settingDefaultBpm.get(),
      getDefaultArtist: () => settingSongArtist.get().trim(),
      onPreview: (source, { onEnded }) => {
        playNewSongWizardPreview(playbackManager, eventBus, source, onEnded);
      },
      onStopPreview: () => {
        playbackManager.stop();
      },
      onCreate: ({ source, songName }) => {
        playbackManager.stop();
        const stem = sanitizeFilename(songName.toLowerCase()) || 'song';
        storage.set(StorageKey.LOADED_FILENAME, `${stem}.bax`);
        outputPanel.addMessage({
          type: 'info',
          message: '📄 New song',
          source: 'app',
          timestamp: new Date(),
        });
        createFromWizard(source, songName);
      },
    });

    if (claimNewSongWizardOnboarding(
      (key) => storage.get(key),
      (key, value) => storage.set(key, value),
      StorageKey.NEW_SONG_WIZARD_ONBOARDED,
    )) {
      newSongWizard.open();
    }
  }

  const openNewSongWizard = () => {
    if (newSongWizard) newSongWizard.open();
    else createFromWizard('', 'untitled');
  };

  let viewPrefsHandlers: ReturnType<typeof createEditorViewPrefsHandlers> | null = null;

  const refreshEditorViewPrefs = () => {
    scheduleCommentsFoldPreference(getEditor()?.editor ?? null, toolbarRef.current);
    syncEditorViewPrefsToToolbar(toolbarRef.current);
  };

  const syncEditingModeChrome = (mode: EditingMode): void => {
    toolbarRef.current?.setEditingMode?.(mode);
    menuBar?.setEditingModeChecked(mode);
    statusBar?.refreshPanelsMenu();
    requestMacMenuRefresh();
  };

  // The mixer persists its own visibility under the legacy key, which therefore always
  // holds the active mode's value; the inactive mode's value is parked under its own key.
  const mixerModeKey = (mode: EditingMode): string => (mode === 'visual'
    ? StorageKey.PANEL_VIS_CHANNEL_MIXER_VISUAL
    : StorageKey.PANEL_VIS_CHANNEL_MIXER_CODE);
  const swapMixerVisibilityForMode = (from: EditingMode, to: EditingMode): void => {
    if (from === to || !channelMixer || !isFeatureEnabled(FeatureFlag.CHANNEL_MIXER)) return;
    storage.set(mixerModeKey(from), String(channelMixer.isVisible()));
    const raw = storage.get(mixerModeKey(to));
    const visible = raw === undefined ? true : raw === 'true';
    if (visible !== channelMixer.isVisible()) {
      eventBus.emit('panel:toggled', { panel: 'channel-mixer', visible });
    }
  };

  const clearVisualPageClasses = (): void => {
    layoutHost.classList.remove('bb-visual-page-song', 'bb-visual-page-instrument', 'bb-visual-page-mix');
  };
  /** Same editor instance: page on the Visual Instrument page, modal in Code. */
  const presentInstrument = (presentation: 'page' | 'modal'): void => {
    instrumentEditor?.setPresentation(presentation);
    instrumentEditor?.place(presentation === 'page' ? instrumentPageHost : document.body);
  };

  const applyEditingMode = (nextMode: EditingMode, options?: { persist?: boolean }): void => {
    const mode = normalizeEditingMode(nextMode);
    if (mode === 'visual') {
      if (!capabilities.patternGrid || !isFeatureEnabled(FeatureFlag.PATTERN_GRID)) {
        statusBar?.setStatus('Visual Mode needs Pattern Grid');
        if (currentEditingMode !== 'code') {
          applyEditingMode('code', options);
        }
        return;
      }
    }
    const previousMode = currentEditingMode;
    currentEditingMode = mode;
    // #bb-toolbar-host is not inside layoutHost, so the app bar root mirrors the
    // mode under its own class (bb-mode-visual must stay unique to layoutHost —
    // e2e counts it): the page switcher seg stays visible in the transport row
    // in both modes but is disabled/greyed in Code (ux-standard.md §3.1 row 3).
    appBar.root.classList.toggle('bb-app-bar--visual', mode === 'visual');
    // Spec 135 amendment: one error indicator per mode — in Visual mode the
    // app-bar chip + banner carry errors, so the status-bar error button
    // (which opens the Code-only Problems panel) hides; the warning button
    // stays (warnings have no Visual-mode surface).
    statusBarHost.classList.toggle('bb-status-bar--visual', mode === 'visual');
    pageSwitcher?.setEnabled(mode === 'visual');
    // FR-009: Record (MIDI step entry) is Code-mode only — disabled in Visual.
    transportBar.setRecordModeEnabled(mode === 'code');
    if (mode === 'visual') {
      // Editor, Problems/Output and the right dock are Code-only; CSS hides them without
      // touching their state so Code mode comes back exactly as it was left.
      layoutHost.classList.add('bb-mode-visual');
      bankDrawerHost.style.display = '';
      trackerPanelContainer.style.maxHeight = '';
      trackerPanel?.show();
      trackerPanel?.setAllChannels(true);
      // An editor left open in Code becomes the Instrument page, still the same draft.
      const page = instrumentEditor?.isOpen() ? 'instrument' : currentVisualPage;
      applyVisualPage(page);
    } else {
      layoutHost.classList.remove('bb-mode-visual');
      clearVisualPageClasses();
      // Any Visual-mode overlay moves its panel back into the right pane before it shows.
      hidePanelOverlay();
      // Banks is Visual-only: close the drawer and hide the whole host (rail
      // tab included) so no Banks UI remains in Code mode.
      bankDrawer?.close();
      bankDrawerHost.style.display = 'none';
      songPageHost.style.display = 'none';
      instrumentPageHost.style.display = 'none';
      // Pattern Grid / Tracker are Visual-only; keep the grid preference for the next Visual session.
      patternGridContainer.style.display = 'none';
      trackerPanel?.hide();
      trackerPanelContainer.style.display = 'none';
      // Code keeps the modal. Rehost an open page editor without dropping its draft.
      presentInstrument('modal');
      window.requestAnimationFrame(() => {
        getEditor()?.editor.layout();
        const editor = getEditor();
        if (editor) focusWorkspaceEditor(editor);
      });
    }
    if (options?.persist !== false) settingEditingMode.set(mode);
    swapMixerVisibilityForMode(previousMode, mode);
    // FR-016: the step editor (tracker) is tall in Visual mode — collapse the
    // bottom mix rail there; expand it again in Code mode.
    channelMixer?.setCollapsed(mode === 'visual');
    window.dispatchEvent(new Event('resize'));
    syncEditingModeChrome(mode);
  };
  /** Switch to Code before a Code-only action; returns true when the mode changed. */
  const ensureCodeMode = (): boolean => {
    if (currentEditingMode !== 'visual') return false;
    applyEditingMode('code');
    return true;
  };
  (window as unknown as Record<string, unknown>).__beatbax_setEditingMode = (mode: EditingMode) =>
    applyEditingMode(mode);
  cleanups.push(() => {
    delete (window as unknown as Record<string, unknown>).__beatbax_setEditingMode;
  });

  // Spec 135 FR-001/FR-002: consistent parse-error state in Visual mode —
  // the app-bar chip (click → Code at the first error) and the shared
  // banner (first child of layoutHost; its message link → Code at that
  // error). One error indicator per mode: CSS hides the chip in Code mode
  // (Monaco markers + Problems panel + status bar cover it) and hides the
  // status-bar error button in Visual mode.
  /**
   * Jump the editor cursor to line/column, switching from Visual to Code
   * mode first when needed. The editor pane is display:none in Visual
   * mode, so reveal/focus against its zero-size hidden layout scrolls to
   * the wrong place (typically the bottom of the file) — the cursor move
   * is deferred until after the mode switch's own rAF layout pass, and
   * clamped to the model so a stale loc never lands past the last line.
   * Shared by the parse-error chip/banner jump and the pattern grid's
   * onJumpToLine (spec 135 second review).
   */
  const jumpToLineColumn = (line: number, column: number): void => {
    const monacoEditor = getEditor()?.editor;
    if (!monacoEditor) return;
    const jump = (): void => {
      const model = monacoEditor.getModel();
      const targetLine = model ? Math.min(line, model.getLineCount()) : line;
      const targetColumn = model
        ? Math.min(column, model.getLineMaxColumn(targetLine))
        : column;
      monacoEditor.setPosition({ lineNumber: targetLine, column: targetColumn });
      monacoEditor.revealLineInCenter(targetLine);
      monacoEditor.focus();
    };
    if (currentEditingMode === 'visual') {
      applyEditingMode('code');
      window.requestAnimationFrame(() => window.requestAnimationFrame(jump));
    } else {
      jump();
    }
  };

  const jumpToIssue = (issue: ValidationIssue | null): void => {
    const start = issue?.loc?.start;
    jumpToLineColumn(
      typeof start?.line === 'number' ? start.line : 1,
      typeof start?.column === 'number' ? start.column : 1,
    );
  };
  const parseErrorChip = mountParseErrorChip(appBar.errorSlot, { onActivate: jumpToIssue });
  cleanups.push(() => parseErrorChip.dispose());
  cleanups.push(attachParseErrorBanner(layoutHost, { onNavigate: jumpToIssue }));

  const currentDocKey = (): string => visualPageDocumentKey(storage.get(StorageKey.LAST_DOCUMENT_PATH));
  let suppressInstrumentDismiss = false;
  const applyVisualPage = (page: VisualPage): void => {
    currentVisualPage = page;
    writeVisualPage(currentDocKey(), page);
    pageSwitcher?.setPage(page);
    bankDrawer?.setContext(page);
    // Spec 126 FR-007: the "Opened from Song" context bar only shows on the
    // Sequence page; clear it when navigating elsewhere.
    if (page !== 'sequence') patternGrid?.setSequenceContext(null);
    clearVisualPageClasses();
    if (currentEditingMode !== 'visual') {
      songPageHost.style.display = 'none';
      instrumentPageHost.style.display = 'none';
      presentInstrument('modal');
      return;
    }
    layoutHost.classList.toggle('bb-visual-page-song', page === 'song');
    layoutHost.classList.toggle('bb-visual-page-instrument', page === 'instrument');
    layoutHost.classList.toggle('bb-visual-page-mix', page === 'mix');
    const showGrid = page === 'sequence';
    const showTracker = page === 'sequence' || page === 'pattern';
    // Grid and tracker are always shown on their Visual pages (no stored
    // visibility preference gates them any more).
    const gridVisible = showGrid && shouldShowPatternGrid(capabilities);
    patternGridContainer.style.display = gridVisible ? '' : 'none';
    trackerPanelContainer.style.display = showTracker ? '' : 'none';
    // The resize divider only splits the step editor from the Pattern Grid
    // above it (Sequence page, mockup 01). On the Pattern page the editor is
    // the whole page (mockup 17): hide the divider and release any height pinned
    // on the Sequence page so the panel fills the page.
    trackerPanel?.setSplitterEnabled(gridVisible);
    songPageHost.style.display = page === 'song' ? '' : 'none';
    const presentation = visualInstrumentPresentation(currentEditingMode, page);
    instrumentPageHost.style.display = presentation === 'page' ? 'flex' : 'none';
    presentInstrument(presentation);
    if (presentation === 'page') instrumentEditor?.show();
    if (page === 'mix') channelMixer?.show?.();
  };
  /** Leave the Instrument page through the editor's dirty guard, then switch. */
  const requestVisualPage = (page: VisualPage): void => {
    const leavingInstrument = !suppressInstrumentDismiss
      && currentEditingMode === 'visual'
      && currentVisualPage === 'instrument'
      && page !== 'instrument'
      && instrumentEditor?.isOpen() === true
      && instrumentEditor.getPresentation() === 'page';
    if (leavingInstrument) {
      pageSwitcher?.setPage('instrument');
      instrumentEditor?.dismiss(() => {
        suppressInstrumentDismiss = true;
        try {
          applyVisualPage(page);
        } finally {
          suppressInstrumentDismiss = false;
        }
      });
      return;
    }
    applyVisualPage(page);
  };

  /**
   * Spec 126 decision 9 (API-first context trigger): open the Sequence page with
   * the "Opened from Song" context bar set. 133's Edit-sequence button becomes a
   * thin caller of this API. Sets the context, switches to the Sequence page.
   */
  const openSequenceWithContext = (info: SequenceContextInfo): void => {
    if (currentEditingMode !== 'visual') applyEditingMode('visual');
    patternGrid?.setSequenceContext(info);
    requestVisualPage('sequence');
  };

  const toolbar = createDesktopToolbar(appBar.mainSlot, {
    initialVisible: settingShowToolbar.get(),
    eventBus,
    onBeforeOpenFile: () => playbackManager.stop(),
    onLoad: (filename, content) => loadDocument(filename, content),
    onOpen: options.onOpen,
    onExport: (format: ExportFormat) => { void handleExport(format); },
    onVerify: runVerify,
    onNew: openNewSongWizard,
    onSave: () => { void options.onSave(false); },
    onUndo: () => getEditor()?.editor.trigger('toolbar', 'undo', null),
    onRedo: () => getEditor()?.editor.trigger('toolbar', 'redo', null),
    onToggleTheme: () => toggleTheme(),
    onOpenSettings: () => settingsModal.open(),
    onToggleWrap: (wrap) => viewPrefsHandlers?.onToggleWrap(wrap),
    onToggleFoldComments: () => viewPrefsHandlers?.onToggleFoldComments(),
    onSetEditingMode: (mode) => applyEditingMode(mode),
    onToggleFullscreenVisualizer: toggleFullscreenVisualizer,
  });

  viewPrefsHandlers = createEditorViewPrefsHandlers(
    () => getEditor()?.editor ?? null,
    toolbar,
  );
  (window as unknown as Record<string, unknown>).__beatbax_toolbar = toolbar;

  toolbarRef.current = toolbar;
  // Restore the collapsed toolbar row if the toolbar was hidden last session.
  document.documentElement.classList.toggle('bb-toolbar-hidden', !settingShowToolbar.get());
  pageSwitcher = createDesktopPageSwitcher(appBar.pageSlot, {
    initialPage: currentVisualPage,
    initialEnabled: currentEditingMode === 'visual',
    onPageChange: requestVisualPage,
  });
  applyVisualPage(currentVisualPage);
  syncEditorViewPrefsToToolbar(toolbar);
  if (settingFoldComments.get()) {
    scheduleCommentsFoldPreference(getEditor()?.editor ?? null, toolbar);
  }

  let disposeMenuBar: (() => void) | null = null;

  cleanups.push(
    settingWordWrap.subscribe((wrap) => {
      getEditor()?.editor.updateOptions({ wordWrap: wrap ? 'on' : 'off' });
      toolbar.setWrapActive(wrap);
      requestMacMenuRefresh();
    }),
    settingFoldComments.subscribe((folded) => {
      toolbar.setFoldCommentsActive(folded);
      requestMacMenuRefresh();
    }),
    settingAutoSave.subscribe(() => {
      menuBar?.setAutoSaveChecked(settingAutoSave.get());
      requestMacMenuRefresh();
    }),
  );
  suppressChromeTabFocus(toolbarHost);
  blurChromeFocus();

  const refreshRecentFiles = async (): Promise<void> => {
    if (!menuBar || !window.electronAPI) return;
    const paths = await window.electronAPI.getRecentFiles();
    menuBar.setRecentFiles(paths.map((filePath) => ({
      filename: filePath.split(/[/\\]/).pop() ?? filePath,
      path: filePath,
      opened: new Date().toISOString(),
    })));
  };

  const useInWindowMenuBar = window.electronAPI?.getPlatform() !== 'darwin';

  if (menuBarHost && useInWindowMenuBar) {
    const menuSetup = setupDesktopMenuBar({
      container: menuBarHost,
      appContext,
      getEditor,
      getSource,
      toolbar,
      transportBar,
      bottomTabs,
      rightTabs,
      settingsModal,
      shortcutsModal,
      aboutModal,
      onToggleTheme: toggleTheme,
      copilot,
      runParse,
      handleExport,
      openNewSongWizard,
      onOpen: options.onOpen,
      onOpenRecent: options.onOpenRecent,
      onImportMidi: options.onImportMidi,
      onClearRecent: () => {
        void window.electronAPI?.clearRecentFiles().then(refreshRecentFiles);
      },
      onSave: options.onSave,
      onLoadDocument: loadDocument,
      viewPrefsHandlers,
      onSetEditingMode: (mode) => applyEditingMode(mode),
      onToggleFullscreenVisualizer: toggleFullscreenVisualizer,
      ensureCodeMode,
    });
    if (menuSetup) {
      menuBar = menuSetup.menuBar;
      disposeMenuBar = menuSetup.dispose;
      menuBar.seedPanelVisible({
        toolbar: settingShowToolbar.get(),
        'transport-bar': settingShowTransportBar.get(),
      });
      menuBar.refreshPanelToggleChecks();
      menuBar.setEditingModeChecked(currentEditingMode);
      void refreshRecentFiles();
    }
  }

  // Undo/Redo availability mirrors the shared document undo stack (spec 136).
  const applyUndoAvailability = ({ canUndo, canRedo }: UndoAvailability): void => {
    toolbar.setUndoEnabled(canUndo);
    toolbar.setRedoEnabled(canRedo);
    menuBar?.setUndoRedoEnabled(canUndo, canRedo);
  };
  applyUndoAvailability(undoAvailability.get());
  cleanups.push(undoAvailability.subscribe(applyUndoAvailability));

  statusBarHost.innerHTML = '';
  statusBar = new StatusBar({
    container: statusBarHost,
    showDocumentInfo: true,
    getPanelMenuState: () => panelMenuBridge.getState(),
    onPanelMenuToggle: (id) => panelMenuBridge.toggle(id),
    onShowProblems: () => panelMenuBridge.showProblems(),
  });
  suppressChromeTabFocus(statusBarHost);

  if (capabilities.patternGrid && patternGrid) {
    sectionFocusController = createSectionFocusController({
      getSource,
      getSongContext: () => lastSongContext,
      getPatternGrid: () => patternGrid,
      sectionFocusEditor,
      playbackManager,
      eventBus,
      onStatus: (message) => statusBar?.setStatus(message),
      onFocusChange: (info) => {
        sectionFocusOverlay.setFocus(!!info);
        statusBar?.setSectionFocus(info);
        trackerPanel?.setSectionWindow(info?.window ?? null);
      },
    });
  }

  panelMenuBridge.toggle = (id: PanelMenuId): void => {
    const s = panelMenuBridge.getState();
    // Code-only panels are hidden in Visual: overlay panels toggle their Visual
    // overlay, the rest mean "show it in Code".
    if (currentEditingMode === 'visual' && isCodeOnlyPanel(id)) {
      if (isVisualOverlayPanel(id)) {
        const open = panelOverlay?.panel === id && !panelOverlayHost.hidden;
        eventBus.emit('panel:toggled', { panel: id, visible: !open });
      } else {
        eventBus.emit('panel:toggled', { panel: id, visible: true });
      }
      return;
    }
    switch (id) {
      case 'output':
        eventBus.emit('panel:toggled', { panel: 'output', visible: !(s.outputOpen && s.outputPaneVisible) });
        break;
      case 'problems':
        eventBus.emit('panel:toggled', { panel: 'problems', visible: !(s.problemsOpen && s.outputPaneVisible) });
        break;
      case 'song-visualizer':
        eventBus.emit('panel:toggled', { panel: 'song-visualizer', visible: !(s.channelsOpen && s.rightPaneVisible) });
        break;
      case 'help':
        eventBus.emit('panel:toggled', { panel: 'help', visible: !(s.helpOpen && s.rightPaneVisible) });
        break;
      case 'ai-assistant':
        eventBus.emit('panel:toggled', { panel: 'ai-assistant', visible: !(s.aiOpen && s.rightPaneVisible) });
        break;
      case 'toolbar':
        eventBus.emit('panel:toggled', { panel: 'toolbar', visible: !s.toolbarVisible });
        break;
      case 'transport-bar':
        eventBus.emit('panel:toggled', { panel: 'transport-bar', visible: !s.transportVisible });
        break;
      case 'channel-mixer':
        eventBus.emit('panel:toggled', { panel: 'channel-mixer', visible: !s.channelMixerVisible });
        break;
      case 'instrument-editor':
        eventBus.emit('panel:toggled', { panel: 'instrument-editor', visible: !s.instrumentEditorVisible });
        break;
    }
    statusBar?.refreshPanelsMenu();
  };

  // Section focus wins over Pattern Grid seek/loop; both bypass whole-song Play.
  const tryPlayOverride = (): boolean => {
    if (sectionFocusController?.isActive()) return sectionFocusController.playFocused();
    return tryPlayRequestedRange(playbackManager, getSource);
  };

  // Pattern audition runs on its own preview player: keep the tracker's
  // This-pattern buttons in sync with the real preview state, and stop the
  // preview when transport playback takes over so the two never overlap.
  cleanups.push(subscribePreviewState(() => {
    trackerPanel?.setPatternPreview(getActivePatternPreview());
  }));

  // Stop returns the pending start to the beginning unless a loop range is active.
  const onStopRangeReset = (): void => {
    if (!getActivePlaybackLoopRange()) setPlaybackStartStep(null);
  };
  transportBar.stopButton.addEventListener('click', onStopRangeReset);
  cleanups.push(() => transportBar.stopButton.removeEventListener('click', onStopRangeReset));

  const onActiveLoopChanged = (): void => {
    followActiveLoop({
      playbackManager,
      getSource,
      isSectionFocusActive: () => sectionFocusController?.isActive() ?? false,
    });
  };
  cleanups.push(playbackLoopRange.listen(onActiveLoopChanged));
  cleanups.push(playbackLoopEnabled.listen(onActiveLoopChanged));

  const transportControls = new TransportControls(
    {
      playButton: transportBar.playButton,
      pauseButton: transportBar.pauseButton,
      stopButton: transportBar.stopButton,
      applyButton: transportBar.applyButton,
      enableKeyboardShortcuts: false,
      // Spec 125: the strip renders a single state-reflecting Play/Pause button.
      mergedPlayPause: true,
      tryPlayOverride: () => tryPlayOverride(),
    },
    playbackManager,
    eventBus,
    getSource,
  );

  const transportDisplay: TransportDisplayState = { currentBpm: 120, currentSig: 4 };

  const fullIdeSetup = setupFullIdeFeatures({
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
    tryPlayFocused: () => tryPlayOverride(),
    getInstrumentMidiAudition: () => {
      if (!instrumentEditorOpen.current) return null;
      return instrumentEditor?.getMidiAudition?.() ?? null;
    },
  });
  syncInstrumentMidiAudition();

  cleanups.push(
    eventBus.on('instrument-editor:open', () => {
      if (!isInstrumentEditorAllowed(capabilities)) return;
      if (currentEditingMode === 'visual') {
        requestVisualPage('instrument');
        return;
      }
      presentInstrument('modal');
      // Panel also listens and loads/reveals the named instrument.
      eventBus.emit('panel:toggled', { panel: 'instrument-editor', visible: true });
    }),
    eventBus.on('song:loaded', ({ content }) => {
      clearSectionFocus();
      clearPlaybackRange();
      lastSongContext = null;
      patternGrid?.clearPatternSelection();
      trackerPanel?.setBlockAnchor(null);
      trackerPanel?.setSectionWindow(null);
      trackerPanel?.setSongStep(null);
      trackerPanel?.setSlicePlaying(false);
      patternNavFlash.setPat(null);
      if (typeof content === 'string') songPage?.update(content, null);
      requestVisualPage(readVisualPage(currentDocKey()));
    }),
    eventBus.on('parse:success', ({ ast, resolvedAst, song, valid, ephemeral }: { ast?: unknown; resolvedAst?: unknown; song?: unknown; valid?: boolean; ephemeral?: boolean }) => {
      try {
        // Ephemeral plays (arrangement slice, Play Selection) must not replace
        // the Pattern Grid / song context with the synthetic AST.
        if (ephemeral) return;

        // Playback emits SongModel as `ast` (channels carry `events`, no `sections`).
        // Keep a prior parse AST for Pattern Grid section navigation when that happens.
        type LayoutAst = { chip?: string; channels?: Array<{ id: number; events?: unknown }> };
        const incomingAst = (ast ?? resolvedAst) as LayoutAst | undefined;
        const looksLikeSongModel = !!incomingAst?.channels?.some((ch) => Array.isArray(ch?.events));
        const priorLayoutAst = lastSongContext?.ast as LayoutAst | undefined;
        const layoutAst: LayoutAst | undefined =
          (looksLikeSongModel && priorLayoutAst ? priorLayoutAst : undefined)
          ?? incomingAst
          ?? (resolvedAst as LayoutAst | undefined);
        const channels = layoutAst?.channels
          ?? (song as { channels?: Array<{ id: number }> } | undefined)?.channels;
        if (channels?.length) ensureChannels(channels.map((c) => c.id));
        const chipName = layoutAst?.chip
          || (song as { chip?: string } | undefined)?.chip
          || 'gameboy';
        toolbar.setChip(chipName);
        menuBar?.setChip(chipName);
        // Spec 124 FR-004: menu-bar title prefers `song name` over file basename.
        {
          type MetaAst = { metadata?: { name?: string } };
          const metaName = (layoutAst as MetaAst | undefined)?.metadata?.name
            ?? (resolvedAst as MetaAst | undefined)?.metadata?.name
            ?? (ast as MetaAst | undefined)?.metadata?.name;
          const fallbackName = storage.get(StorageKey.LOADED_FILENAME, 'untitled.bax') ?? 'untitled.bax';
          menuBar?.setSongName(metaName?.trim() ? metaName : fallbackName);
        }
        if (!isParseSuccessValid({ valid })) {
          patternGrid?.invalidateSource(getSource());
          trackerPanel?.setParseState(getSource(), null);
          toolbar.setExportEnabled(false);
          if (verifyPending) {
            verifyPending = false;
            problemsPanel.addMessage({
              type: 'error',
              message: 'Verification failed: song has validation errors',
              source: 'verify',
              timestamp: new Date(),
            });
            toolbar.setStatus('Verification failed', 'error');
            bottomTabs.show('problems');
          }
          return;
        }
        if (song) clampPlaybackRangeToSong(songStepCount(song));
        if (song && patternGrid) patternGrid.setSong(song, layoutAst, getSource());
        const trackerAst = pickTrackerParseAst({ ast, resolvedAst, layoutAst });
        if (trackerAst) trackerPanel?.setParseState(getSource(), trackerAst as any, song ?? lastSongContext?.song);
        songPage?.update(getSource(), trackerAst ?? layoutAst ?? null);
        bankDrawer?.update(getSource(), trackerAst ?? layoutAst ?? null);
        // Instrument editor needs merged imports (spec 021 read-only imported list).
        instrumentEditor?.setAst(resolvedAst ?? ast ?? layoutAst);
        if (song) lastSongContext = { song, ast: layoutAst };
        else lastSongContext = null;
        patternNavFlash.refresh();
        if (sectionFocusController?.isActive()) {
          sectionFocusController.refresh();
        }
        toolbar.setExportEnabled(true);
        if (verifyPending) {
          verifyPending = false;
          outputPanel.addMessage({
            type: 'success',
            message: 'Verification passed',
            source: 'verify',
            timestamp: new Date(),
          });
          toolbar.setStatus('Verification passed', 'success');
          bottomTabs.show('output');
        }
      } catch { /* ignore */ }
    }),
    eventBus.on('parse:error', ({ message }) => {
      toolbar.setExportEnabled(false);
      // Keep tracker source current but clear its AST so cell edits cannot
      // write back from the previous valid snapshot over the broken text.
      trackerPanel?.setParseState(getSource(), null);
      songPage?.update(getSource(), null);
      bankDrawer?.update(getSource(), null);
      patternGrid?.invalidateSource(getSource());
      if (verifyPending) {
        verifyPending = false;
        problemsPanel.addMessage({
          type: 'error',
          message: `Verification failed: ${message}`,
          source: 'verify',
          timestamp: new Date(),
        });
        toolbar.setStatus('Verification failed', 'error');
        bottomTabs.show('problems');
      }
    }),
    eventBus.on('editor:saved', ({ filename, auto }) => {
      if (!auto) {
        outputPanel.addMessage({
          type: 'success',
          message: `Saved ${filename}`,
          source: 'file',
          timestamp: new Date(),
        });
        bottomTabs.show('output');
      }
      toolbar.setStatus(auto ? 'Auto-saved' : `Saved ${filename}`, 'success');
    }),
    activeTheme.subscribe((theme) => {
      toolbar.setThemeIcon(theme);
      transportBar.volKnob.redraw();
    }),
    // Feature 122 (P2, T023): export outcomes surface as toasts (bottom-right).
    exportStatus.listen((status) => {
      if (status === 'success') {
        toast(`Exported ${exportFormat.get() ?? 'file'}`, 'success');
      } else if (status === 'error') {
        toast('Export failed — see Problems', 'danger', {
          label: 'Open',
          onAction: () => bottomTabs.show('problems'),
        });
      }
    }),
    eventBus.on('playback:position', ({ current, total, step }) => {
      // Playback time lives in the status bar (FR-008), not the transport.
      const { currentBpm, currentSig } = transportDisplay;
      if (currentBpm > 0 && currentSig > 0) {
        const secondsPerStep = 60 / currentBpm;
        const totalSteps = Math.floor(current / secondsPerStep);
        const bar = Math.floor(totalSteps / currentSig) + 1;
        const beat = (totalSteps % currentSig) + 1;
        transportBar.setBarBeat(bar, beat);
      }
      patternGrid?.setGlobalProgress(total > 0 ? current / total : 0);
      followSongPlayhead(step);
      followSongPagePlayback(step);
    }),
    eventBus.on('playback:position-changed', ({ channelId, position }) => {
      patternGrid?.setPosition(channelId, position.progress ?? 0);
    }),
    eventBus.on('playback:stopped', () => {
      transportBar.resetPosition();
      patternGrid?.clearPositions();
      trackerPanel?.setSlicePlaying(false);
      clearSongPlayhead();
      clearSongPagePlayback();
      if (!sectionFocusController?.isActive()) {
        patternGrid?.setSliceHighlight(null);
      }
    }),
    eventBus.on('section:focus-exit', () => {
      trackerPanel?.setSlicePlaying(false);
    }),
    eventBus.on('playback:paused', () => patternGrid?.pausePositions()),
    eventBus.on('playback:started', () => {
      patternGrid?.resumePositions();
      trackerPanel?.setSlicePlaying(
        Boolean(sectionFocusController?.isSlicePlaybackActive()),
        sectionFocusController?.getSlicePlaybackMode() ?? 'once',
      );
      // Transport/slice playback owns the audio now — end any pattern audition.
      if (!sectionFocusController?.isSlicePlaybackActive()) stopNamedPatternPreview();
    }),
    eventBus.on('playback:resumed', () => {
      patternGrid?.resumePositions();
      trackerPanel?.setSlicePlaying(
        Boolean(sectionFocusController?.isSlicePlaybackActive()),
        sectionFocusController?.getSlicePlaybackMode() ?? 'once',
      );
    }),
    eventBus.on('editing-mode:set', ({ mode }) => {
      applyEditingMode(normalizeEditingMode(mode));
    }),
    settingEditingMode.listen((mode) => {
      if (mode !== currentEditingMode) applyEditingMode(mode);
    }),
    eventBus.on('panel:toggled', ({ panel, visible }) => {
      // T045: in Visual mode the overlay panels open on top instead of switching to Code.
      const overlayInVisual = currentEditingMode === 'visual' && isVisualOverlayPanel(panel);
      if (visible && isCodeOnlyPanel(panel) && !overlayInVisual) ensureCodeMode();
      if (panel === 'output') visible ? bottomTabs.show('output') : bottomTabs.close('output');
      if (panel === 'problems') visible ? bottomTabs.show('problems') : bottomTabs.close('problems');
      if (panel === 'song-visualizer' || panel === 'channels') {
        if (visible && capabilities.export && !isFeatureEnabled(FeatureFlag.SONG_VISUALIZER)) return;
        visible ? rightTabs.show('channels') : rightTabs.close('channels');
        settingShowSongVisualizer.set(visible);
        if (overlayInVisual && !songVisualizer.isPerformanceMode()) {
          visible
            ? showPanelOverlay('channels', ccContainer, rightTabs.tabContents.channels!)
            : hidePanelOverlay();
        }
      }
      if (panel === 'help') {
        visible ? rightTabs.show('help') : rightTabs.close('help');
        if (overlayInVisual) {
          visible
            ? showPanelOverlay('help', helpContainer, rightTabs.tabContents.help!)
            : hidePanelOverlay();
        }
      }
      if (panel === 'ai-assistant' && overlayInVisual && copilot) {
        const aiHome = rightTabs.tabContents.ai!;
        const aiContainer = copilot.getContainer();
        if (aiContainer) {
          visible ? showPanelOverlay('ai-assistant', aiContainer, aiHome) : hidePanelOverlay();
        }
      }
      if (panel === 'channel-mixer') {
        if (!isFeatureEnabled(FeatureFlag.CHANNEL_MIXER)) return;
        channelMixer?.[visible ? 'show' : 'hide']?.();
        settingShowChannelMixer.set(visible);
      }
      if (panel === 'toolbar') {
        toolbar[visible ? 'show' : 'hide']?.();
        settingShowToolbar.set(visible);
        menuBar?.seedPanelVisible({ toolbar: visible });
        // The toolbar row is the toolbar's only content: collapse the whole row
        // when hidden instead of leaving a blank strip (app-bar.css).
        document.documentElement.classList.toggle('bb-toolbar-hidden', !visible);
      }
      if (panel === 'transport-bar') {
        transportBar[visible ? 'show' : 'hide']?.();
        settingShowTransportBar.set(visible);
        menuBar?.seedPanelVisible({ 'transport-bar': visible });
      }
      // Pattern Grid and Pattern Tracker are no longer user-toggleable on
      // Desktop (always shown in Visual mode); web-lite still emits these
      // events for its own profile, so the panel ids stay reserved.
      if (panel === 'instrument-editor') {
        if (visible && !isInstrumentEditorAllowed(capabilities)) return;
        if (currentEditingMode === 'visual') {
          requestVisualPage(visible ? 'instrument' : 'sequence');
          return;
        }
        presentInstrument('modal');
        if (visible) instrumentEditor?.show();
        else instrumentEditor?.hide();
      }
      statusBar?.refreshPanelsMenu();
      requestMacMenuRefresh();
    }),
    eventBus.on('feature-flag:changed', ({ flag, enabled }) => {
      if (flag === FeatureFlag.CHANNEL_MIXER) {
        settingShowChannelMixer.set(enabled);
        eventBus.emit('panel:toggled', { panel: 'channel-mixer', visible: enabled });
      }
      if (flag === FeatureFlag.PATTERN_GRID) {
        settingShowPatternGrid.set(enabled);
        eventBus.emit('panel:toggled', { panel: 'pattern-grid', visible: enabled });
      }
      if (flag === FeatureFlag.INSTRUMENT_EDITOR && !enabled) {
        instrumentEditor?.hide();
      }
      if (flag === FeatureFlag.SONG_VISUALIZER) {
        settingShowSongVisualizer.set(enabled);
        eventBus.emit('panel:toggled', { panel: 'song-visualizer', visible: enabled });
      }
      if (flag === FeatureFlag.AI_ASSISTANT && capabilities.settingsPanel) {
        settingsModal.refresh();
      }
    }),
  );

  registerDesktopShortcuts({
    ks,
    eventBus,
    getEditor,
    transportBar,
    toolbar,
    bottomTabs,
    rightTabs,
    settingsModal,
    shortcutsModal,
    onVerify: runVerify,
    onNew: openNewSongWizard,
    onOpen: options.onOpen,
    onSave: options.onSave,
    onToggleTheme: toggleTheme,
    channelMixer,
    copilot,
    getSectionFocusController: () => sectionFocusController,
    isInstrumentEditorOpen: () => instrumentEditorOpen.current,
    isPatternTrackerOpen: () => trackerVisible,
    onSetEditingMode: (mode) => applyEditingMode(mode),
    getEditingMode: () => currentEditingMode,
    onSetVisualPage: (page) => requestVisualPage(page),
    ensureCodeMode,
    onToggleFullscreenVisualizer: toggleFullscreenVisualizer,
    onStatus: (message) => statusBar?.setStatus(message),
  });
  ks.mount();

  const shortcutsPanel = createDesktopHelpPanel(shortcutsModal.container, {
    eventBus,
    embedded: true,
    singleSection: 'shortcuts',
    hideHeader: true,
    twoColumns: true,
    defaultVisible: true,
    getShortcuts: () => ks.list(),
  });

  helpPanel?.refresh();

  suppressChromeTabFocus(container);
  blurChromeFocus();

  rightTabs.restorePersistedTab();
  const restoredRightTab = rightTabs.activeTab;
  if (capabilities.songVisualizer) {
    const showLegacy = shouldShowLegacySongVisualizerTab(capabilities);
    // Ensure the Visualizer tab is available without stealing the restored active tab.
    if (showLegacy) rightTabs.ensureOpen('channels');
    else rightTabs.close('channels');
    settingShowSongVisualizer.set(showLegacy);
  }
  syncInstrumentMidiAudition();
  if (isFeatureEnabled(FeatureFlag.AI_ASSISTANT)) {
    window.setTimeout(() => {
      copilot?.show({ activate: restoredRightTab === 'ai' });
      menuBar?.seedPanelVisible({ 'ai-assistant': copilot?.isVisible() ?? false });
      statusBar?.refreshPanelsMenu();
    }, 0);
  }
  menuBar?.seedPanelVisible({
    help: rightTabs.tabOpen.help,
    'song-visualizer': rightTabs.tabOpen.channels && isFeatureEnabled(FeatureFlag.SONG_VISUALIZER),
    'instrument-editor': false,
    'ai-assistant': copilot?.isVisible() ?? false,
  });

  applyEditingMode(settingEditingMode.get(), { persist: false });
  toolbar.setEditingMode(currentEditingMode);

  let monacoShortcutsDispose: (() => void) | null = null;

  const setupEditor = (editor: BeatBaxEditor) => {
    editorSetup?.dispose();
    monacoShortcutsDispose?.();
    editorSetup = setupDesktopEditor({
      editor,
      appContext,
      parseHooks,
      bottomTabs,
      outputPanel,
      statusBar,
      getSource,
      runParse,
      handleExport,
      handleExportData,
      onAstParsed: () => { /* scale context refreshed inside setup */ },
      toolbar: toolbarRef.current,
      getSongContext: () => lastSongContext,
      onSectionFocusEnter: (payload) => {
        if (!sectionFocusController) return;
        bottomTabs.show('output');
        sectionFocusController.enter(
          {
            channelId: payload.channelId,
            startStep: payload.startStep,
            endStep: payload.endStep,
            seqName: payload.seqName,
            patName: payload.patName,
          },
          { play: payload.play === true, loop: !!payload.loop },
        );
      },
      isPatternGridOn: () => (
        Boolean(capabilities.patternGrid)
        && isFeatureEnabled(FeatureFlag.PATTERN_GRID)
        && patternGridContainer.style.display !== 'none'
      ),
    });
    monacoShortcutsDispose = setupDesktopMonacoShortcuts({
      editor: editor.editor,
      transportBar,
      toolbar: toolbarRef.current!,
      rightTabs,
      bottomTabs,
      shortcutsModal,
      settingsModal,
      onToggleTheme: toggleTheme,
      channelMixer,
      copilot,
      eventBus,
      onVerify: runVerify,
      getEditor,
      getSectionFocusController: () => sectionFocusController,
      isInstrumentEditorOpen: () => instrumentEditorOpen.current,
      isPatternTrackerOpen: () => trackerVisible,
      onStatus: (message) => statusBar?.setStatus(message),
    });
    editor.editor.onDidChangeCursorPosition(() => {
      syncInstrumentMidiAudition();
    });
    // Caret inside a `pat` statement selects that pattern in the tracker (spec 105 US4).
    let lastCaretPat: string | null = null;
    const syncTrackerFromCaret = (): void => {
      if (!trackerVisible || applyingVisualEdit) return;
      const pos = editor.editor.getPosition();
      if (!pos) return;
      const name = findPatNameAtPosition(getSource(), pos.lineNumber, pos.column);
      if (!name) {
        lastCaretPat = null;
        return;
      }
      // Re-sync when selection changed elsewhere (tracker/grid) even if the caret
      // returns to the same pattern name we last drove from this handler.
      if (name === lastCaretPat && trackerPanel?.getSelectedPattern() === name) return;
      lastCaretPat = name;
      trackerPanel?.selectPattern(name);
    };
    editor.editor.onDidChangeCursorPosition(syncTrackerFromCaret);
    refreshEditorViewPrefs();
    focusWorkspaceEditor(editor);
    bottomTabs.expandPane();
    window.dispatchEvent(new Event('resize'));
  };

  const dispose = () => {
    fullIdeSetup.dispose();
    editorSetup?.dispose();
    monacoShortcutsDispose?.();
    songVisualizer.dispose();
    channelMixer?.destroy();
    copilot?.dispose();
    settingsModal.dispose();
    patternGrid?.dispose();
    pageSwitcher?.dispose();
    songPage?.dispose();
    bankDrawer?.dispose();
    trackerPanel?.dispose();
    sectionFocusController?.dispose();
    patternNavFlash.dispose();
    instrumentEditorNav.dispose();
    disposeMenuBar?.();
    problemsPanel.dispose();
    outputPanel.dispose();
    shortcutsPanel.dispose();
    helpPanel?.dispose();
    instrumentEditor?.dispose();
    statusBar?.dispose();
    transportBar.dispose();
    ks.dispose();
    toolbar.dispose();
    transportControls.dispose();
    rightTabs.dispose();
    layout.dispose();
    layoutHost.remove();
    if (parseTimeout !== null) window.clearTimeout(parseTimeout);
    if (macMenuRefreshTimer !== null) window.clearTimeout(macMenuRefreshTimer);
    delete (window as unknown as Record<string, unknown>).__beatbax_getNativeMenuCheckState;
    for (const unsub of cleanups) unsub();
  };

  const exampleCache = new Map<string, string>();

  const dispatchMenuAction = (action: MenuAction): void => {
    const monacoInst = () => getEditor()?.editor ?? null;
    const panelActionMap: Record<string, PanelMenuId> = {
      'view:toggle-output': 'output',
      'view:toggle-problems': 'problems',
      'view:toggle-toolbar': 'toolbar',
      'view:toggle-transport-bar': 'transport-bar',
      'view:toggle-channel-mixer': 'channel-mixer',
      'view:toggle-song-visualizer': 'song-visualizer',
      'view:toggle-instrument-editor': 'instrument-editor',
      'view:toggle-ai-assistant': 'ai-assistant',
    };

    if (action in panelActionMap) {
      panelMenuBridge.toggle(panelActionMap[action]);
      requestMacMenuRefresh();
      return;
    }

    if (action.startsWith('file:load-example:')) {
      const path = action.slice('file:load-example:'.length);
      const label = path.split('/').pop() ?? 'example.bax';
      playbackManager.stop();
      const cached = exampleCache.get(path);
      if (cached !== undefined) {
        loadDocument(label, cached);
        runParse(cached);
        return;
      }
      void loadExampleSong(path, label).then((result) => {
        const filename = result.filename || label;
        exampleCache.set(path, result.content);
        loadDocument(filename, result.content);
        runParse(result.content);
      }).catch((error) => {
        console.error('Failed to load example song', error);
      });
      return;
    }

    switch (action) {
      case 'file:toggle-auto-save':
        settingAutoSave.set(!settingAutoSave.get());
        menuBar?.setAutoSaveChecked(settingAutoSave.get());
        requestMacMenuRefresh();
        break;
      case 'view:editing-mode-visual':
        applyEditingMode('visual');
        break;
      case 'view:fullscreen-visualizer':
        toggleFullscreenVisualizer();
        break;
      case 'view:editing-mode-code':
        applyEditingMode('code');
        break;
      case 'edit:find':
        if (currentEditingMode === 'visual') applyEditingMode('code');
        monacoInst()?.trigger('menu', 'actions.find', null);
        break;
      case 'edit:replace':
        if (currentEditingMode === 'visual') applyEditingMode('code');
        monacoInst()?.trigger('menu', 'editor.action.startFindReplaceAction', null);
        break;
      case 'edit:undo':
        monacoInst()?.trigger('menu', 'undo', null);
        break;
      case 'edit:redo':
        monacoInst()?.trigger('menu', 'redo', null);
        break;
      case 'view:command-palette':
        if (currentEditingMode === 'visual') applyEditingMode('code');
        monacoInst()?.focus();
        monacoInst()?.trigger('', 'editor.action.quickCommand', null);
        break;
      case 'view:toggle-wrap-text':
        viewPrefsHandlers?.onToggleWrapText();
        break;
      case 'view:toggle-fold-all':
        viewPrefsHandlers?.onToggleFoldAll();
        break;
      case 'view:zoom-in':
        zoomEditorFont('in', monacoInst());
        break;
      case 'view:zoom-out':
        zoomEditorFont('out', monacoInst());
        break;
      case 'view:zoom-reset':
        zoomEditorFont('reset', monacoInst());
        break;
      case 'view:toggle-theme':
        toggleTheme();
        break;
      case 'view:settings':
        settingsModal.open();
        break;
      case 'help:shortcuts':
        shortcutsModal.open();
        break;
      case 'help:about':
        aboutModal.open();
        break;
      default:
        break;
    }
    if (action.startsWith('view:')) {
      requestMacMenuRefresh();
    }
  };

  return {
    editorPane,
    toolbar,
    transportBar,
    problemsPanel,
    outputPanel,
    showOutput: () => bottomTabs.show('output'),
    helpPanel,
    settingsModal,
    shortcutsModal,
    aboutModal,
    keyboardShortcuts: ks,
    onToggleTheme: toggleTheme,
    statusBar,
    newSongWizard,
    copilot,
    runParse,
    handleExport,
    setupEditor,
    openNewSongWizard,
    menuBar,
    focusEditor: () => {
      const editor = getEditor();
      if (editor) focusWorkspaceEditor(editor);
    },
    refreshEditorViewPrefs,
    refreshRecentFiles,
    dispatchMenuAction,
    openSequenceWithContext,
    dispose,
  };
}
