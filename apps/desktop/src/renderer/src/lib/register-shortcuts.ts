import type { EventBus } from '@beatbax/app-core/utils/event-bus';
import type { BeatBaxEditor } from '@beatbax/app-core/editor';
import { isFeatureEnabled, FeatureFlag } from '@beatbax/app-core/utils/feature-flags';
import { storage, StorageKey } from '@beatbax/app-core/utils/local-storage';
import { registerCatalogShortcuts, type ShortcutHandlers } from '@beatbax/app-core/shortcuts';
import type { EditingMode } from '@beatbax/app-core/utils/editing-mode';
import type { VisualPage } from '@beatbax/app-core/utils/visual-page';
import type { BottomTabsController, RightTabsController } from '../components/shell/tabs';
import type { ShortcutsModalController } from '../components/shell/modals';
import type { ThemeManager } from './theme-manager';
import { KeyboardShortcuts } from '../utils/keyboard-shortcuts';
import type { DesktopCopilotHandle } from './desktop-copilot';
import type { DesktopSettingsModalHandle } from '../components/panels/DesktopSettingsModal';
import type { DesktopChannelMixerHandle } from '../components/panels/DesktopChannelMixer';
import type { DesktopToolbarHandle } from '../components/workspace/DesktopToolbar';
import type { DesktopTransportBarHandle } from '../components/workspace/DesktopTransportBar';
import type { SectionFocusController } from './section-focus-controller';
import { createPatternGridShortcutHandlers } from './pattern-grid-shortcuts';

export type { ShortcutHandlers as DesktopShortcutHandlers };

export interface RegisterDesktopShortcutsOptions {
  ks: KeyboardShortcuts;
  eventBus: EventBus;
  getEditor: () => BeatBaxEditor | null;
  transportBar: DesktopTransportBarHandle;
  toolbar: DesktopToolbarHandle;
  bottomTabs: BottomTabsController;
  rightTabs: RightTabsController;
  settingsModal: DesktopSettingsModalHandle;
  shortcutsModal: ShortcutsModalController;
  onVerify: () => void;
  onNew: () => void;
  onOpen: () => void | Promise<void>;
  onSave: (saveAs?: boolean) => void | Promise<void>;
  themeManager: ThemeManager;
  channelMixer: DesktopChannelMixerHandle | null;
  copilot: DesktopCopilotHandle | null;
  getSectionFocusController?: () => SectionFocusController | null;
  isInstrumentEditorOpen?: () => boolean;
  isPatternTrackerOpen?: () => boolean;
  onSetEditingMode?: (mode: EditingMode) => void;
  getEditingMode?: () => EditingMode;
  /** Visual Mode pages (spec 117). Ignored in Code Mode. */
  onSetVisualPage?: (page: VisualPage) => void;
  /** Switch to Code before a Code-only action (spec 116). */
  ensureCodeMode?: () => void;
  onToggleFullscreenVisualizer?: () => void;
  onStatus?: (message: string) => void;
}

/**
 * Desktop-global shortcuts. Unlike the browser client, standard file shortcuts
 * (Ctrl+N/O/S) are available here. Editor-focused keys are registered in
 * setupDesktopMonacoShortcuts() and skipped by the global handler while Monaco has focus.
 */
export function registerDesktopShortcuts(opts: RegisterDesktopShortcutsOptions): void {
  const {
    ks, eventBus, getEditor, transportBar, toolbar, bottomTabs, rightTabs,
    settingsModal, shortcutsModal,
    onVerify, onNew, onOpen, onSave, themeManager, channelMixer,
    getSectionFocusController, onStatus, onSetEditingMode, getEditingMode, onSetVisualPage, ensureCodeMode, onToggleFullscreenVisualizer,
  } = opts;

  const monacoInst = () => getEditor()?.editor;

  const handlers: ShortcutHandlers = {
    'transport.play': () => transportBar.playButton.click(),
    'transport.stop': () => transportBar.stopButton.click(),
    'transport.apply': () => transportBar.applyButton.click(),

    'file.new': () => onNew(),
    'file.open': () => { void onOpen(); },
    'file.save': () => { void onSave(false); },
    'file.saveAs': () => { void onSave(true); },

    'edit.undo': () => monacoInst()?.trigger('menu', 'undo', null),
    'edit.redo': () => monacoInst()?.trigger('menu', 'redo', null),

    'view.toggleTheme': () => themeManager.toggle(),
    'view.showOutput': () => { ensureCodeMode?.(); bottomTabs.show('output'); },
    'view.showProblems': () => { ensureCodeMode?.(); bottomTabs.show('problems'); },
    'view.showSongVisualizer': () => {
      eventBus.emit('panel:toggled', { panel: 'song-visualizer', visible: true });
    },
    'view.toggleChannelMixer': () => {
      if (!isFeatureEnabled(FeatureFlag.CHANNEL_MIXER)) return;
      const vis = channelMixer?.isVisible?.() ?? false;
      eventBus.emit('panel:toggled', { panel: 'channel-mixer', visible: !vis });
    },
    'view.toggleToolbar': () => {
      const vis = toolbar.isVisible?.() ?? false;
      eventBus.emit('panel:toggled', { panel: 'toolbar', visible: !vis });
    },
    'view.toggleTransportBar': () => {
      const vis = transportBar.isVisible?.() ?? false;
      eventBus.emit('panel:toggled', { panel: 'transport-bar', visible: !vis });
    },
    'view.togglePatternGrid': () => {
      if (!isFeatureEnabled(FeatureFlag.PATTERN_GRID)) return;
      const raw = storage.get(StorageKey.PANEL_VIS_PATTERN_GRID);
      const vis = raw === 'true';
      eventBus.emit('panel:toggled', { panel: 'pattern-grid', visible: !vis });
    },
    'view.togglePatternTracker': () => {
      if (!isFeatureEnabled(FeatureFlag.PATTERN_GRID)) return;
      const vis = opts.isPatternTrackerOpen?.() ?? false;
      eventBus.emit('panel:toggled', { panel: 'pattern-tracker', visible: !vis });
    },
    'view.toggleBankDrawer': () => {
      eventBus.emit('visual-bank-toggle', undefined);
    },
    'view.visualPageSong': () => { if (getEditingMode?.() === 'visual') onSetVisualPage?.('song'); },
    'view.visualPageSequence': () => { if (getEditingMode?.() === 'visual') onSetVisualPage?.('sequence'); },
    'view.visualPagePattern': () => { if (getEditingMode?.() === 'visual') onSetVisualPage?.('pattern'); },
    'view.visualPageInstrument': () => { if (getEditingMode?.() === 'visual') onSetVisualPage?.('instrument'); },
    'view.visualPageMix': () => { if (getEditingMode?.() === 'visual') onSetVisualPage?.('mix'); },
    'view.setEditingModeVisual': () => onSetEditingMode?.('visual'),
    'view.setEditingModeCode': () => onSetEditingMode?.('code'),
    'view.toggleEditingMode': () => onSetEditingMode?.(getEditingMode?.() === 'code' ? 'visual' : 'code'),
    'view.toggleFullscreenVisualizer': () => onToggleFullscreenVisualizer?.(),
    'view.toggleInstrumentEditor': () => {
      if (!isFeatureEnabled(FeatureFlag.INSTRUMENT_EDITOR)) return;
      const vis = opts.isInstrumentEditorOpen?.() ?? false;
      eventBus.emit('panel:toggled', { panel: 'instrument-editor', visible: !vis });
    },

    // T045: emit the toggle so Visual mode opens Help as an overlay; the
    // panel:toggled handler switches to Code only when not in Visual.
    'help.showHelp': () => { eventBus.emit('panel:toggled', { panel: 'help', visible: true }); },
    'help.showHelpAlt': () => { eventBus.emit('panel:toggled', { panel: 'help', visible: true }); },
    'help.showShortcuts': () => shortcutsModal.open(),

    'tools.openSettings': () => settingsModal.open(),
    'tools.verifySyntax': () => onVerify(),
    'tools.openCommandPalette': () => {
      const ed = monacoInst();
      if (!ed) return;
      ed.focus();
      window.setTimeout(() => ed.trigger('', 'editor.action.quickCommand', null), 50);
    },
    'tools.toggleCopilot': () => {
      const aiActive = rightTabs.tabOpen.ai && rightTabs.activeTab === 'ai';
      eventBus.emit('panel:toggled', { panel: 'ai-assistant', visible: !aiActive });
    },

    ...(getSectionFocusController
      ? createPatternGridShortcutHandlers({
          getSectionFocusController,
          getEditor,
          onStatus,
        })
      : {}),
  };

  registerCatalogShortcuts({
    shortcuts: ks,
    profile: 'desktop-full',
    capabilities: {
      export: true,
      copilot: true,
      channelMixer: true,
      songVisualizer: true,
      patternGrid: true,
      patternGridBehindFlag: true,
      advancedEditor: true,
      midiStepEntry: true,
      helpPanel: true,
      problemsPanel: true,
      outputPanel: true,
      settingsPanel: true,
      nativeMenu: true,
      exampleMenu: false,
    },
    handlers,
  });
}
