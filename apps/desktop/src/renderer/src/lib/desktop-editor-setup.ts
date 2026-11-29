import type { AppContext, ParsePipelineHooks } from '@beatbax/app-core';
import type { BeatBaxEditor } from '@beatbax/app-core/editor';
import { setupBeatDecorations } from '@beatbax/app-core/editor/beat-decorations';
import { setupCodeLensPreview } from '@beatbax/app-core/editor/codelens-preview';
import { setupCommandPalette } from '@beatbax/app-core/editor/command-palette';
import type { ExportFormat } from '@beatbax/app-core/export/export-manager';
import {
  createDiagnosticsManager,
  setupDiagnosticsIntegration,
  warningsToDiagnostics,
  type Diagnostic,
} from '@beatbax/app-core/editor/diagnostics';
import { setupGlyphMargin } from '@beatbax/app-core/editor/glyph-margin';
import { resolveScaleContext } from '@beatbax/app-core/editor/scale-context';
import { toggleChannelMuted, toggleChannelSoloed } from '@beatbax/app-core/stores/channel.store';
import { settingCodeLens } from '@beatbax/app-core/stores/settings.store';
import { storage, StorageKey } from '@beatbax/app-core/utils/local-storage';
import { FeatureFlag, isFeatureEnabled } from '@beatbax/app-core/utils/feature-flags';
import type { EventBus } from '@beatbax/app-core/utils/event-bus';
import type { StatusBar } from '../components/shell/status-bar';
import type { BottomTabsController } from '../components/shell/tabs';
import {
  applyStoredEditorView,
  applyStoredWordWrap,
  bindEditorFontSizePreference,
  bindEditorMouseWheelZoom,
  scheduleCommentsFoldPreference,
  syncEditorViewPrefsToToolbar,
} from './editor-view-prefs';
import type { DesktopOutputPanelHandle } from '../components/panels/OutputPanels';
import type { DesktopToolbarHandle } from '../components/workspace/DesktopToolbar';

export interface DesktopEditorSetupOptions {
  editor: BeatBaxEditor;
  appContext: AppContext;
  parseHooks: ParsePipelineHooks;
  bottomTabs: BottomTabsController;
  outputPanel: DesktopOutputPanelHandle;
  statusBar: StatusBar | null;
  getSource: () => string;
  runParse: (content: string) => void;
  handleExport: (format: ExportFormat) => Promise<void>;
  /** Optional clipboard export data provider for the command palette. */
  handleExportData?: (format: ExportFormat) => Promise<string | null>;
  onAstParsed: (ast: unknown) => void;
  toolbar?: DesktopToolbarHandle | null;
  /** Latest resolved song + AST for arrangement-slice command. */
  getSongContext?: () => { song: unknown; ast?: unknown } | null;
  /** Enter Pattern Grid section focus from editor command palette. */
  onSectionFocusEnter?: (payload: {
    channelId: number;
    startStep: number;
    endStep: number;
    seqName: string | null;
    patName: string;
    play?: boolean;
    loop?: boolean;
  }) => void;
  /** True when Pattern Grid feature is on and the panel is currently visible. */
  isPatternGridOn?: () => boolean;
}

export interface DesktopEditorSetupHandle {
  getLastDiagnostics: () => Diagnostic[];
  dispose: () => void;
}

export function setupDesktopEditor(options: DesktopEditorSetupOptions): DesktopEditorSetupHandle {
  const {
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
    onAstParsed,
    toolbar,
    getSongContext,
    onSectionFocusEnter,
    isPatternGridOn,
  } = options;
  const { eventBus, capabilities, playbackManager } = appContext;
  const monacoEditor = editor.editor;
  const cleanups: Array<() => void> = [];
  let lastParsedAst: unknown = null;
  let lastDiagnostics: Diagnostic[] = [];
  let codeLensDispose: (() => void) | null = null;
  let glyphMarginDispose: (() => void) | null = null;

  (window as unknown as Record<string, unknown>).__beatbax_editor = editor;

  monacoEditor.updateOptions({ foldingStrategy: 'auto' });

  applyStoredEditorView(monacoEditor);
  applyStoredWordWrap(monacoEditor);
  syncEditorViewPrefsToToolbar(toolbar ?? null);
  scheduleCommentsFoldPreference(monacoEditor, toolbar ?? null);
  cleanups.push(bindEditorFontSizePreference(monacoEditor));
  cleanups.push(bindEditorMouseWheelZoom(monacoEditor));

  const diagnosticsManager = createDiagnosticsManager(monacoEditor);
  cleanups.push(setupDiagnosticsIntegration(diagnosticsManager));

  parseHooks.onSetValidation = (errors, warnings) => {
    const allDiags = [
      ...errors.map((e) => ({ ...e, level: 'error' as const })),
      ...warnings.map((w) => ({
        ...w,
        level: (w.level === 'info' ? 'info' : 'warning') as 'info' | 'warning',
      })),
    ];
    if (allDiags.length > 0) {
      diagnosticsManager.setDiagnostics(warningsToDiagnostics(allDiags));
    } else {
      diagnosticsManager.clear();
    }
  };

  if (capabilities.advancedEditor) {
    codeLensDispose = setupCodeLensPreview(monacoEditor, eventBus, getSource, {
      canEditPattern: () => Boolean(capabilities.patternGrid) && isFeatureEnabled(FeatureFlag.PATTERN_GRID),
    });
    monacoEditor.updateOptions({ codeLens: settingCodeLens.get() });
    glyphMarginDispose = setupGlyphMargin(monacoEditor, eventBus);
  } else {
    monacoEditor.updateOptions({ codeLens: false });
  }

  const storedBeatDecorations = storage.get(StorageKey.BEAT_DECORATIONS, 'true') !== 'false';
  let beatDecorationsCleanup: (() => void) | null = null;
  if (storedBeatDecorations) {
    beatDecorationsCleanup = setupBeatDecorations(monacoEditor, eventBus);
  }
  (window as unknown as Record<string, unknown>).__beatbax_toggleBeatDecorations = (enabled: boolean) => {
    if (enabled && !beatDecorationsCleanup) {
      beatDecorationsCleanup = setupBeatDecorations(monacoEditor, eventBus);
    } else if (!enabled && beatDecorationsCleanup) {
      beatDecorationsCleanup();
      beatDecorationsCleanup = null;
    }
  };

  function refreshScaleContextStrip(): void {
    const model = monacoEditor.getModel();
    if (!model || !statusBar) {
      statusBar?.setScaleContext(null);
      return;
    }
    const pos = monacoEditor.getPosition();
    if (!pos) {
      statusBar.setScaleContext(null);
      return;
    }
    const lineText = model.getLineContent(pos.lineNumber);
    statusBar.setScaleContext(resolveScaleContext(lastParsedAst, lineText, pos.column));
  }

  cleanups.push(
    monacoEditor.onDidChangeCursorPosition((e) => {
      statusBar?.setCursorPosition(e.position.lineNumber, e.position.column);
      refreshScaleContextStrip();
    }).dispose,
    eventBus.on('navigate:to', ({ line, column }) => {
      monacoEditor.setPosition({ lineNumber: line, column });
      monacoEditor.revealLineInCenter(line);
      monacoEditor.focus();
    }),
    eventBus.on('parse:success', ({ ast, ephemeral }: { ast?: unknown; ephemeral?: boolean }) => {
      if (ephemeral) return;
      lastParsedAst = ast ?? null;
      onAstParsed(lastParsedAst);
      refreshScaleContextStrip();
    }),
    eventBus.on('validation:errors', ({ errors }) => {
      lastDiagnostics = [
        ...lastDiagnostics.filter((d) => d.severity !== 'error'),
        ...errors.map((e: { message: string; loc?: { start?: { line?: number; column?: number } } }) => ({
          message: e.message,
          severity: 'error' as const,
          startLine: e.loc?.start?.line ?? 1,
          startColumn: e.loc?.start?.column ?? 1,
        })),
      ];
    }),
    eventBus.on('validation:warnings', ({ warnings }) => {
      lastDiagnostics = [
        ...lastDiagnostics.filter((d) => d.severity !== 'warning' && d.severity !== 'info'),
        ...warnings.map((w: { message: string; loc?: { start?: { line?: number; column?: number } }; level?: string }) => ({
          message: w.message,
          severity: (w.level === 'info' ? 'info' : 'warning') as 'info' | 'warning',
          startLine: w.loc?.start?.line ?? 1,
          startColumn: w.loc?.start?.column ?? 1,
        })),
      ];
    }),
    eventBus.on('preview:error', ({ message }: { message: string }) => {
      outputPanel.addMessage({
        type: 'info',
        message: `Preview failed: ${message}`,
        source: 'preview',
        timestamp: new Date(),
      });
      bottomTabs.show('output');
    }),
  );

  if (capabilities.advancedEditor) {
    const paletteDisposable = setupCommandPalette({
      editor: monacoEditor,
      getSource,
      onExport: (format) => { void handleExport(format as ExportFormat); },
      onExportData: handleExportData
        ? (format) => handleExportData(format as ExportFormat)
        : undefined,
      onVerify: () => runParse(getSource()),
      onToggleMute: (channelId) => toggleChannelMuted(channelId),
      onToggleSolo: (channelId) => toggleChannelSoloed(channelId),
      onStopPreview: () => monacoEditor.trigger('', 'beatbax.stopPreview', null),
      onPlayRaw: (src, chunkInfo) => {
        if (chunkInfo && Object.keys(chunkInfo).length > 0) {
          eventBus.emit('preview:chunkInfo', { chunkInfo });
        }
        bottomTabs.show('output');
        void playbackManager.play(src, { ephemeral: true });
      },
      getSongContext,
      onSectionFocusEnter,
      getFeatureContext: () => ({
        patternGrid: Boolean(isPatternGridOn?.()
          ?? (Boolean(capabilities.patternGrid) && isFeatureEnabled(FeatureFlag.PATTERN_GRID))),
        copilot: Boolean(capabilities.copilot) && isFeatureEnabled(FeatureFlag.AI_ASSISTANT),
        midi: Boolean((window as any).__beatbax_midiStepEntry),
      }),
      onOutputMessage: (message) => {
        outputPanel.addMessage({
          type: message.type,
          message: message.message,
          source: message.source ?? 'command',
          timestamp: new Date(),
        });
        if (message.focus) bottomTabs.show('output');
      },
      ...(capabilities.copilot ? {
        onAddSelectionToCopilot: (payload) => {
          eventBus.emit('copilot:add-selection', payload);
        },
      } : {}),
    });
    cleanups.push(() => paletteDisposable.dispose());
  }

  return {
    getLastDiagnostics: () => lastDiagnostics,
    dispose: () => {
      codeLensDispose?.();
      glyphMarginDispose?.();
      if (beatDecorationsCleanup) beatDecorationsCleanup();
      for (const unsub of cleanups) unsub();
    },
  };
}
