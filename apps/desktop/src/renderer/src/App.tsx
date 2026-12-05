import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createAppContext, type ParsePipelineHooks, isParseSuccessValid } from '@beatbax/app-core';
import type { BeatBaxEditor } from '@beatbax/app-core/editor';
import { editorContent, editorDirty, documentSaveState } from '@beatbax/app-core/stores/editor.store';
import { getEffectiveAutoSaveDelay, settingAutoSave, settingDefaultBpm, settingFileReload } from '@beatbax/app-core/stores/settings.store';
import { midiImportBasename, nextRememberedValues, type MidiDialogEdits, type RememberedMidiValues } from '@beatbax/app-core/import/midi-import-options';
import type { MidiConvertResult } from '@beatbax/engine/import';
import type { DesktopDocumentChangedPayload, DesktopFilePayload, DesktopMidiImportPayload, MenuAction } from '../../shared/electron-api';
import { decideFileReload, editorTextEqualsDisk } from '../../shared/file-reload-policy';
import { filePathsMatch } from '../../shared/file-watcher-logic';
import { stripIpcErrorPrefix } from '../../shared/ipc-error';
import { DesktopWorkspaceShell, mapMenuActionToExport } from './components/DesktopWorkspaceShell';
import { DesktopTitleBar } from './components/DesktopTitleBar';
import { MidiImportDialog } from './components/shell/MidiImportDialog';
import { useStoreValue } from './hooks/useStoreValue';
import { getInitialContent, getStarterSong } from './lib/bootstrap';
import { autoSaveDocumentToDisk, isAbsoluteFilePath, saveDocumentToDisk } from './lib/desktop-document-save';
import { canAutoSaveToDisk } from './lib/auto-save-policy';
import { clearPersistedDocumentSession, persistDocumentSession, readPersistedDocument } from './lib/desktop-session';
import { readStartupMenuAction, shouldRestorePersistedSession } from './lib/desktop-startup';
import { dismissFileReloadBanner, showFileReloadBanner } from './lib/file-reload-banner';
import type { DesktopWorkspaceHandle } from './lib/desktop-workspace';

interface OpenDocument {
  path: string | null;
  name: string;
  suggestedSavePath?: string;
}

function midiDirectory(midi: DesktopFilePayload): string {
  return midi.path.slice(0, -midi.name.length);
}

interface PendingAutoPlay {
  content: string;
}

function hasPlayAuto(ast: unknown): boolean {
  return (ast as { play?: { auto?: boolean } } | null)?.play?.auto === true;
}

function useAppContext(parseHooks: ParsePipelineHooks) {
  const appContextRef = useRef<ReturnType<typeof createAppContext> | null>(null);
  if (!appContextRef.current) {
    appContextRef.current = createAppContext({ parseHooks });
    appContextRef.current.initializePlugins();
  }
  return appContextRef.current;
}

export default function App(): React.JSX.Element {
  const parseHooksRef = useRef<ParsePipelineHooks>({});
  const appContext = useAppContext(parseHooksRef.current);
  const editorRef = useRef<BeatBaxEditor | null>(null);
  const workspaceRef = useRef<DesktopWorkspaceHandle | null>(null);
  const menuBarHostRef = useRef<HTMLDivElement | null>(null);
  const toolbarHostRef = useRef<HTMLDivElement | null>(null);
  const workspaceHostRef = useRef<HTMLDivElement | null>(null);
  const statusBarHostRef = useRef<HTMLDivElement | null>(null);
  const startupMenuActionRef = useRef(readStartupMenuAction());
  const restorePersistedSession = shouldRestorePersistedSession(startupMenuActionRef.current);
  const [documentState, setDocumentState] = useState<OpenDocument>(() => (
    restorePersistedSession
      ? readPersistedDocument()
      : { path: null, name: 'untitled.bax' }
  ));
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);
  const [midiImport, setMidiImport] = useState<DesktopMidiImportPayload | null>(null);
  const [rememberedMidi, setRememberedMidi] = useState<RememberedMidiValues>({});
  const midiImportActive = useRef(false);

  const defaultBpm = useStoreValue(settingDefaultBpm);
  const initialContent = useMemo(() => (
    restorePersistedSession ? getInitialContent(defaultBpm) : getStarterSong(defaultBpm)
  ), [defaultBpm, restorePersistedSession]);

  const getEditor = useCallback(() => editorRef.current, []);
  const pendingEditorContentRef = useRef<string | null>(null);
  const pendingAutoPlayRef = useRef<PendingAutoPlay | null>(null);
  const lastParsedAstRef = useRef<unknown>(null);
  const handleMenuActionRef = useRef<(action: MenuAction) => void>(() => {});
  const dismissedDiskContentRef = useRef<string | null>(null);
  const dismissedUnlinkRef = useRef(false);

  const syncDocumentStatus = useCallback((doc: OpenDocument) => {
    workspaceRef.current?.statusBar?.setDocumentInfo({
      name: doc.name,
      path: doc.path,
    });
  }, []);

  const documentStateRef = useRef(documentState);
  documentStateRef.current = documentState;
  const syncDocumentStatusRef = useRef(syncDocumentStatus);
  syncDocumentStatusRef.current = syncDocumentStatus;

  const runParse = useCallback((content: string, showOutputOnSuccess = false) => {
    workspaceRef.current?.runParse(content, { showOutputOnSuccess });
  }, []);

  const applyDiskContent = useCallback((content: string) => {
    dismissedDiskContentRef.current = null;
    dismissedUnlinkRef.current = false;
    dismissFileReloadBanner();

    const editor = editorRef.current;
    if (!editor) {
      pendingEditorContentRef.current = content;
      editorContent.set(content);
      editorDirty.set(false);
      return;
    }

    const monacoEditor = editor.editor;
    const position = monacoEditor.getPosition();
    const scrollTop = monacoEditor.getScrollTop();
    editor.setAutoSaveDelay(Math.max(getEffectiveAutoSaveDelay(), 1));
    editor.setValue(content);
    editor.cancelPendingChangeNotification();
    editor.setAutoSaveDelay(getEffectiveAutoSaveDelay());
    editorContent.set(content);
    editorDirty.set(false);

    const model = monacoEditor.getModel();
    if (position && model) {
      const line = Math.min(position.lineNumber, model.getLineCount());
      const column = Math.min(position.column, model.getLineMaxColumn(line));
      monacoEditor.setPosition({ lineNumber: line, column });
      monacoEditor.setScrollTop(scrollTop);
    }

    runParse(content);
    window.setTimeout(() => {
      workspaceRef.current?.statusBar?.setStatus('Reloaded from disk');
    }, 300);
  }, [runParse]);

  const requestAutoPlayAfterParse = useCallback((content: string) => {
    pendingAutoPlayRef.current = { content };
  }, []);

  const tryPendingAutoPlay = useCallback((ast?: unknown) => {
    const pending = pendingAutoPlayRef.current;
    if (!pending) return;

    const currentContent = editorRef.current?.getValue() ?? editorContent.get();
    if (currentContent !== pending.content) return;

    const parsedAst = ast ?? lastParsedAstRef.current;
    if (!parsedAst || !hasPlayAuto(parsedAst)) {
      if (ast !== undefined) pendingAutoPlayRef.current = null;
      return;
    }

    pendingAutoPlayRef.current = null;
    window.setTimeout(() => {
      const workspace = workspaceRef.current;
      if (!workspace) return;
      if ((editorRef.current?.getValue() ?? editorContent.get()) !== pending.content) return;
      if (!workspace.transportBar.playButton.disabled) {
        workspace.transportBar.playButton.click();
      }
    }, 0);
  }, []);

  const scheduleInitialParse = useCallback(() => {
    if (pendingEditorContentRef.current) return;
    const workspace = workspaceRef.current;
    if (!workspace) return;

    const content = editorRef.current?.getValue() ?? (editorContent.get() || initialContent);
    if (!content.trim()) return;

    editorContent.set(content);
    requestAutoPlayAfterParse(content);
    workspace.runParse(content);
    syncDocumentStatusRef.current(documentStateRef.current);
  }, [initialContent, requestAutoPlayAfterParse]);

  const stopPlayback = useCallback(() => {
    appContext.playbackManager.stop();
  }, [appContext.playbackManager]);

  const handleEditorReady = useCallback((editor: BeatBaxEditor) => {
    editorRef.current = editor;
    if (pendingEditorContentRef.current !== null) {
      const content = pendingEditorContentRef.current;
      pendingEditorContentRef.current = null;
      editor.setAutoSaveDelay(Math.max(getEffectiveAutoSaveDelay(), 1));
      editor.setValue(content);
      editor.cancelPendingChangeNotification();
      editor.setAutoSaveDelay(getEffectiveAutoSaveDelay());
      editorContent.set(content);
      editorDirty.set(false);
      runParse(content, !!documentStateRef.current.suggestedSavePath);
    } else {
      editor.cancelPendingChangeNotification();
      editorDirty.set(false);
    }
    tryPendingAutoPlay();
  }, [runParse, tryPendingAutoPlay]);

  const loadDocument = useCallback((name: string, content: string, filePath: string | null, suggestedSavePath?: string) => {
    stopPlayback();
    requestAutoPlayAfterParse(content);
    dismissedDiskContentRef.current = null;
    dismissedUnlinkRef.current = false;
    dismissFileReloadBanner();
    const nextDoc = { path: filePath, name, suggestedSavePath };
    setDocumentState(nextDoc);
    persistDocumentSession(filePath, name);
    syncDocumentStatus(nextDoc);
    documentSaveState.set('idle');
    appContext.eventBus.emit('song:loaded', { filename: name, content });

    if (editorRef.current) {
      editorRef.current.setAutoSaveDelay(Math.max(getEffectiveAutoSaveDelay(), 1));
      editorRef.current.setValue(content);
      editorRef.current.cancelPendingChangeNotification();
      editorRef.current.setAutoSaveDelay(getEffectiveAutoSaveDelay());
      editorContent.set(content);
      editorDirty.set(false);
      runParse(content, !!suggestedSavePath);
      workspaceRef.current?.refreshEditorViewPrefs();
    } else {
      pendingEditorContentRef.current = content;
      editorContent.set(content);
      editorDirty.set(false);
    }
    void workspaceRef.current?.refreshRecentFiles();
  }, [appContext.eventBus, requestAutoPlayAfterParse, runParse, stopPlayback, syncDocumentStatus]);

  const decodePayload = useCallback((payload: { path: string; name: string; data: Uint8Array }) => {
    const content = new TextDecoder().decode(payload.data);
    loadDocument(payload.name, content, payload.path);
  }, [loadDocument]);

  const handleOpen = useCallback(async () => {
    stopPlayback();
    const payload = await window.electronAPI.openFile();
    if (payload) decodePayload(payload);
  }, [decodePayload, stopPlayback]);

  const handleOpenMidi = useCallback(async () => {
    if (midiImportActive.current) return;
    midiImportActive.current = true;
    stopPlayback();
    try {
      const payload = await window.electronAPI.openMidiFile();
      if (payload) setMidiImport(payload);
      else midiImportActive.current = false;
    } catch (error) {
      midiImportActive.current = false;
      const message = stripIpcErrorPrefix(error instanceof Error ? error.message : String(error));
      const workspace = workspaceRef.current;
      workspace?.outputPanel.addMessage({
        type: 'error', source: 'midi-import', timestamp: new Date(), message: `Could not open MIDI file: ${message}`,
      });
      workspace?.showOutput();
    }
  }, [stopPlayback]);

  const closeMidiImport = useCallback(() => {
    setMidiImport(null);
    midiImportActive.current = false;
  }, []);

  const handleMidiImported = useCallback((result: MidiConvertResult, userSet: MidiDialogEdits) => {
    if (!midiImport) return;
    const { midi } = midiImport;
    const filename = `${midiImportBasename(midi.name)}.bax`;
    loadDocument(filename, result.source, null, `${midiDirectory(midi)}${filename}`);
    setRememberedMidi((previous) => nextRememberedValues(previous, userSet));
    // Keep the wizard open for the Results step; Done / Cancel / Close dismisses it.

    const workspace = workspaceRef.current;
    if (!workspace) return;
    const timestamp = new Date();
    const s = result.summary;
    workspace.outputPanel.addMessage({
      type: 'info', source: 'midi-import', timestamp,
      message: `${midi.name}: MIDI import: ${s.notesImported} notes, ${s.patternsEmitted} pats, `
        + `${s.channelsPacked} channels, dropped ${s.notesDropped}, bpm ${s.bpm}, chip ${s.chip}`,
    });
    for (const diagnostic of result.diagnostics) {
      const type = diagnostic.level === 'warn' ? 'warning' : diagnostic.level;
      const severity = type === 'warning' ? 'Warning' : type === 'error' ? 'Error' : 'Info';
      workspace.outputPanel.addMessage({
        type, source: 'midi-import', timestamp,
        message: `${midi.name}: ${severity}: [${diagnostic.code}] ${diagnostic.message}`,
      });
    }
    workspace.showOutput();
  }, [loadDocument, midiImport]);

  const handleSave = useCallback(async (saveAs = false) => {
    const api = window.electronAPI;
    if (!api) return;
    const content = editorRef.current?.getValue() ?? editorContent.get();
    documentSaveState.set('saving');
    try {
      const savedPath = await saveDocumentToDisk(api, content, documentStateRef.current, saveAs);
      if (savedPath) {
        const name = savedPath.split(/[/\\]/).pop() ?? 'untitled.bax';
        const nextDoc = { path: savedPath, name };
        setDocumentState(nextDoc);
        persistDocumentSession(savedPath, name);
        editorDirty.set(false);
        syncDocumentStatus(nextDoc);
        documentSaveState.set('saved');
        window.setTimeout(() => {
          if (documentSaveState.get() === 'saved') documentSaveState.set('idle');
        }, 2000);
        appContext.eventBus.emit('editor:saved', { filename: name });
        void workspaceRef.current?.refreshRecentFiles();
      } else {
        documentSaveState.set('idle');
      }
    } catch (error) {
      console.error('Save failed', error);
      documentSaveState.set('error');
    }
  }, [appContext.eventBus, syncDocumentStatus]);

  const handleCreateFromWizard = useCallback((source: string, songName: string) => {
    const name = songName.trim() ? `${songName.trim()}.bax` : 'untitled.bax';
    loadDocument(name, source, null);
  }, [loadDocument]);

  const handleLoadDocument = useCallback((name: string, content: string) => {
    loadDocument(name, content, null);
  }, [loadDocument]);

  const handleOpenRecent = useCallback((filePath: string) => {
    stopPlayback();
    window.electronAPI.openRecentFile(filePath);
  }, [stopPlayback]);

  const handleWorkspaceReady = useCallback((handle: DesktopWorkspaceHandle) => {
    workspaceRef.current = handle;
    syncDocumentStatusRef.current(documentStateRef.current);
    void handle.refreshRecentFiles();

    const startupMenuAction = startupMenuActionRef.current;
    if (startupMenuAction) {
      if (startupMenuAction === 'file:new') {
        clearPersistedDocumentSession();
      }
      handleMenuActionRef.current(startupMenuAction);
      startupMenuActionRef.current = null;
      return;
    }

    scheduleInitialParse();
  }, [scheduleInitialParse]);

  const handleNew = useCallback(() => {
    stopPlayback();
    workspaceRef.current?.openNewSongWizard();
  }, [stopPlayback]);

  const handleMenuAction = useCallback((action: MenuAction) => {
    switch (action) {
      case 'file:new': handleNew(); break;
      case 'file:open': void handleOpen(); break;
      case 'file:import-midi': void handleOpenMidi(); break;
      case 'file:save': void handleSave(false); break;
      case 'file:save-as': void handleSave(true); break;
      case 'file:toggle-auto-save':
        workspaceRef.current?.dispatchMenuAction(action);
        break;
      case 'playback:play':
        workspaceRef.current?.transportBar.playButton.click();
        break;
      case 'playback:pause':
        workspaceRef.current?.transportBar.pauseButton.click();
        break;
      case 'playback:stop':
        workspaceRef.current?.transportBar.stopButton.click();
        break;
      case 'view:toggle-devtools':
        window.electronAPI.toggleDevTools();
        break;
      default: {
        if (action.startsWith('file:load-example:')
          || action.startsWith('edit:')
          || action.startsWith('view:')
          || action.startsWith('help:')) {
          workspaceRef.current?.dispatchMenuAction(action);
          break;
        }
        const exportFormat = mapMenuActionToExport(action);
        if (exportFormat) void workspaceRef.current?.handleExport(exportFormat);
        break;
      }
    }
  }, [handleNew, handleOpen, handleOpenMidi, handleSave]);

  handleMenuActionRef.current = handleMenuAction;
  const decodePayloadRef = useRef(decodePayload);
  decodePayloadRef.current = decodePayload;

  useEffect(() => {
    if (!window.electronAPI) {
      setBootstrapError('Electron preload failed to load. Restart the app or check the terminal for preload errors.');
      return;
    }
    const cleanupMenu = window.electronAPI.onMenuAction((action) => handleMenuActionRef.current(action));
    const cleanupFileOpen = window.electronAPI.onFileOpened((payload) => decodePayloadRef.current(payload));
    return () => {
      cleanupMenu();
      cleanupFileOpen();
    };
  }, []);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.watchDocument) return;
    const filePath = documentState.path;
    if (!filePath || !isAbsoluteFilePath(filePath)) {
      void api.unwatchDocument();
      dismissFileReloadBanner();
      return;
    }
    void api.watchDocument(filePath);
  }, [documentState.path]);

  useEffect(() => {
    return () => {
      void window.electronAPI?.unwatchDocument?.();
    };
  }, []);

  const handleDiskEvent = useCallback((payload: DesktopDocumentChangedPayload) => {
    const api = window.electronAPI;
    const currentPath = documentStateRef.current.path;
    if (!currentPath || !filePathsMatch(currentPath, payload.path)) return;

    let eventType = payload.type;
    let diskContent = payload.content;
    if (eventType !== 'unlink' && diskContent === undefined) {
      try {
        diskContent = api?.readFileSync(payload.path, 'utf-8');
      } catch {
        eventType = 'unlink';
      }
    }

    if (eventType === 'unlink') {
      if (decideFileReload(settingFileReload.get(), editorDirty.get()) === 'ignore') return;
      if (dismissedUnlinkRef.current) return;
      const host = workspaceRef.current?.editorPane;
      if (!host) return;
      showFileReloadBanner({
        host,
        mode: 'deleted',
        onKeep: () => {
          dismissedUnlinkRef.current = true;
        },
      });
      return;
    }

    if (diskContent === undefined) return;

    const editorText = editorRef.current?.getValue() ?? editorContent.get();
    if (editorTextEqualsDisk(editorText, diskContent)) return;
    if (dismissedDiskContentRef.current && editorTextEqualsDisk(dismissedDiskContentRef.current, diskContent)) return;

    const decision = decideFileReload(settingFileReload.get(), editorDirty.get());
    if (decision === 'ignore') return;
    if (decision === 'apply') {
      applyDiskContent(diskContent);
      return;
    }

    const host = workspaceRef.current?.editorPane;
    if (!host) return;
    showFileReloadBanner({
      host,
      mode: 'conflict',
      onReload: () => applyDiskContent(diskContent),
      onKeep: () => {
        dismissedDiskContentRef.current = diskContent;
      },
    });
  }, [applyDiskContent]);

  const handleDiskEventRef = useRef(handleDiskEvent);
  handleDiskEventRef.current = handleDiskEvent;

  useEffect(() => {
    const win = window as unknown as {
      __beatbax_setFileReload?: (policy: string) => void;
      __beatbax_setAutoSave?: (enabled: boolean) => void;
    };
    win.__beatbax_setFileReload = (policy) => {
      settingFileReload.set(policy as 'reloadIfUnmodified' | 'alwaysAsk' | 'alwaysReload' | 'off');
    };
    win.__beatbax_setAutoSave = (enabled) => {
      settingAutoSave.set(enabled);
    };
    return () => {
      delete win.__beatbax_setFileReload;
      delete win.__beatbax_setAutoSave;
    };
  }, []);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api?.onDocumentChanged) return;
    return api.onDocumentChanged((payload) => {
      try {
        handleDiskEventRef.current(payload);
      } catch (error) {
        console.error('desktop disk event failed', error);
      }
    });
  }, []);

  useEffect(() => {
    if (startupMenuActionRef.current) return;
    scheduleInitialParse();
  }, [scheduleInitialParse]);

  useEffect(() => {
    const unsubParseSuccess = appContext.eventBus.on('parse:success', ({ ast, valid, ephemeral }) => {
      if (ephemeral) return;
      lastParsedAstRef.current = ast;
      if (!isParseSuccessValid({ valid })) return;
      tryPendingAutoPlay(ast);
    });

    const clearPendingAutoPlay = () => {
      pendingAutoPlayRef.current = null;
    };
    const unsubParseError = appContext.eventBus.on('parse:error', clearPendingAutoPlay);

    return () => {
      unsubParseSuccess();
      unsubParseError();
    };
  }, [appContext.eventBus, tryPendingAutoPlay]);

  useEffect(() => {
    syncDocumentStatus(documentState);
  }, [documentState, syncDocumentStatus]);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;

    let queuedSave: Promise<void> = Promise.resolve();
    let savedResetTimer: number | null = null;

    const clearSavedResetTimer = () => {
      if (savedResetTimer !== null) {
        window.clearTimeout(savedResetTimer);
        savedResetTimer = null;
      }
    };

    const scheduleSavedReset = () => {
      clearSavedResetTimer();
      savedResetTimer = window.setTimeout(() => {
        savedResetTimer = null;
        if (documentSaveState.get() === 'saved') documentSaveState.set('idle');
      }, 2000);
    };

    const unsub = appContext.eventBus.on('parse:success', (payload) => {
      if (!settingAutoSave.get()) return;
      if (!editorDirty.get()) return;
      if (!canAutoSaveToDisk(payload)) return;
      const filePath = documentStateRef.current.path;
      if (!filePath) return;

      const content = editorRef.current?.getValue() ?? editorContent.get();

      queuedSave = queuedSave
        .then(async () => {
          documentSaveState.set('saving');
          try {
            const saved = await autoSaveDocumentToDisk(api, content, filePath);
            if (saved) {
              editorDirty.set(false);
              editorRef.current?.cancelPendingChangeNotification?.();
              documentSaveState.set('saved');
              scheduleSavedReset();
              const name = filePath.split(/[/\\]/).pop() ?? 'untitled.bax';
              appContext.eventBus.emit('editor:saved', { filename: name, auto: true });
            } else {
              documentSaveState.set('idle');
            }
          } catch (error) {
            console.error('Auto-save failed', error);
            documentSaveState.set('error');
          }
        })
        .catch((error) => {
          console.error('Auto-save failed', error);
          documentSaveState.set('error');
        });
    });

    return () => {
      unsub();
      clearSavedResetTimer();
    };
  }, [appContext.eventBus]);

  if (bootstrapError) {
    return (
      <div className="desktop-fatal">
        <h1>BeatBax Desktop</h1>
        <p>{bootstrapError}</p>
      </div>
    );
  }

  return (
    <div className="desktop-shell">
      <DesktopTitleBar menuHostRef={menuBarHostRef} />
      <div ref={toolbarHostRef} id="bb-toolbar-host" />
      <div ref={workspaceHostRef} className="desktop-workspace-host" />
      <div ref={statusBarHostRef} id="bb-status-bar-host" className="desktop-status-bar-host" />
      <DesktopWorkspaceShell
        appContext={appContext}
        parseHooks={parseHooksRef.current}
        menuBarHostRef={menuBarHostRef}
        toolbarHostRef={toolbarHostRef}
        workspaceHostRef={workspaceHostRef}
        statusBarHostRef={statusBarHostRef}
        initialContent={initialContent}
        getEditor={getEditor}
        onEditorReady={handleEditorReady}
        onOpen={handleOpen}
        onImportMidi={handleOpenMidi}
        onOpenRecent={handleOpenRecent}
        onSave={handleSave}
        onLoadDocument={handleLoadDocument}
        onCreateFromWizard={handleCreateFromWizard}
        onWorkspaceReady={handleWorkspaceReady}
      />
      {midiImport && (
        <MidiImportDialog
          payload={midiImport}
          remembered={rememberedMidi}
          chooseConfig={() => window.electronAPI.openImportConfig(midiDirectory(midiImport.midi))}
          onCancel={closeMidiImport}
          onImport={handleMidiImported}
        />
      )}
    </div>
  );
}
