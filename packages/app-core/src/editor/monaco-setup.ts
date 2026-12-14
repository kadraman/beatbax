/**
 * Monaco Editor setup and configuration
 * Provides factory functions for creating and configuring editor instances
 */

import * as monaco from 'monaco-editor';
import { eventBus } from '../utils/event-bus.js';
import { editorContent, editorDirty } from '../stores/editor.store.js';
import { activeTheme } from '../stores/theme.store.js';
import {
  consumeEditorChangeOrigin,
  isInstrumentEditorEditInProgress,
  noteEditorModelChange,
} from './editor-change-origin.js';
import { hideIrrelevantMonacoActions } from './hide-monaco-actions.js';

/** Monaco theme that matches the active BeatBax UI theme. */
export function currentBeatBaxEditorTheme(): 'beatbax-dark' | 'beatbax-light' {
  return activeTheme.get() === 'light' ? 'beatbax-light' : 'beatbax-dark';
}

// Keep the Monaco theme in sync with the resolved app theme (feature 122:
// single theme mechanism in theme.store.ts).
let monacoThemeSynced = false;
export function syncMonacoThemeWithAppTheme(): void {
  if (monacoThemeSynced) return;
  monacoThemeSynced = true;
  const apply = () => {
    try {
      monaco.editor.setTheme(currentBeatBaxEditorTheme());
    } catch {
      // editor not ready yet — the next activeTheme change re-applies
    }
  };
  apply();
  activeTheme.subscribe(apply);
}

export interface EditorOptions {
  /** Container element for the editor */
  container: HTMLElement;
  /** Initial content */
  value?: string;
  /** Theme (default: the active BeatBax theme, not a hardcoded dark theme) */
  theme?: 'vs-dark' | 'vs-light' | 'beatbax-dark' | 'beatbax-light';
  /** Language (default: 'beatbax') */
  language?: string;
  /** Read-only mode */
  readOnly?: boolean;
  /** Enable minimap */
  minimap?: boolean;
  /** Font size */
  fontSize?: number;
  /** Tab size */
  tabSize?: number;
  /** Auto-save delay in ms (0 to disable) */
  autoSaveDelay?: number;
  /**
   * When false, createEditor will NOT emit `editor:changed` events.
   * Set to false when EditorState (or another component) owns that emission
   * to prevent duplicate events on the same EventBus.
   * Defaults to true for backward compatibility.
   */
  emitChangedEvents?: boolean;
}

export interface BeatBaxEditor {
  /** Monaco editor instance */
  editor: monaco.editor.IStandaloneCodeEditor;
  /** Get current content */
  getValue: () => string;
  /** Set content */
  setValue: (value: string) => void;
  /** Get selection */
  getSelection: () => string | null;
  /** Insert text at cursor */
  insertText: (text: string) => void;
  /** Focus the editor */
  focus: () => void;
  /** Dispose the editor */
  dispose: () => void;
  /** Update theme */
  updateTheme: (theme: 'vs-dark' | 'vs-light' | 'beatbax-dark' | 'beatbax-light') => void;
  /** Get cursor position */
  getCursorPosition: () => { line: number; column: number };
  /** Set cursor position */
  setCursorPosition: (line: number, column: number) => void;
  /** Cancel a pending debounced editor:changed from executeEdits/setValue (tooling edits). */
  cancelPendingChangeNotification: () => void;
  /** Update debounce delay in ms (0 = emit changes immediately). */
  setAutoSaveDelay: (delayMs: number) => void;
}

/**
 * Create a Monaco editor instance configured for BeatBax
 */
export function createEditor(options: EditorOptions): BeatBaxEditor {
  const {
    container,
    value = '',
    theme = currentBeatBaxEditorTheme(),
    language = 'beatbax',
    readOnly = false,
    minimap = true,
    fontSize = 14,
    tabSize = 2,
    autoSaveDelay = 0,
    emitChangedEvents = true,
  } = options;

  // Create editor instance
  const editor = monaco.editor.create(container, {
    value,
    language,
    theme,
    readOnly,
    fontSize,
    tabSize,
    automaticLayout: true, // Auto-resize with container
    'semanticHighlighting.enabled': true,
    minimap: { enabled: minimap },
    scrollBeyondLastLine: false,
    renderWhitespace: 'selection',
    lineNumbers: 'on',
    glyphMargin: true,
    folding: true,
    bracketPairColorization: { enabled: true },
    suggest: {
      showKeywords: true,
      showSnippets: true,
    },
    quickSuggestions: {
      other: true,
      comments: false,
      strings: false,
    },
  });

  // create() writes the global Monaco theme. Re-apply the resolved theme so a
  // remount cannot leave the editor on the previous mode (issue #247).
  monaco.editor.setTheme(theme);

  // F1 lists getSupportedActions(); drop Monaco developer / IDE leftovers.
  hideIrrelevantMonacoActions(editor);

  // Debounced or immediate editor:changed emission (delay adjustable at runtime).
  let currentDelay = autoSaveDelay;
  let autoSaveTimeout: number | null = null;

  const emitChange = (): void => {
    const val = editor.getValue();
    const origin = consumeEditorChangeOrigin();
    editorContent.set(val);
    editorDirty.set(true);
    eventBus.emit('editor:changed', { content: val, origin });
  };

  const scheduleChangeEmit = (): void => {
    if (currentDelay > 0) {
      if (autoSaveTimeout !== null) {
        clearTimeout(autoSaveTimeout);
      }
      autoSaveTimeout = window.setTimeout(() => {
        autoSaveTimeout = null;
        emitChange();
      }, currentDelay);
    } else {
      emitChange();
    }
  };

  if (emitChangedEvents) {
    editor.onDidChangeModelContent(() => {
      noteEditorModelChange();
      // Instrument Editor writeback must parse right away. Debouncing it behind
      // the autosave delay lets cancelPendingChangeNotification drop the emit,
      // so CodeLens never get a parse:success refresh after Apply/Delete.
      if (isInstrumentEditorEditInProgress()) {
        if (autoSaveTimeout !== null) {
          clearTimeout(autoSaveTimeout);
          autoSaveTimeout = null;
        }
        emitChange();
        return;
      }
      scheduleChangeEmit();
    });
  }

  // Handle window resize
  const resizeObserver = new ResizeObserver(() => {
    editor.layout();
  });
  resizeObserver.observe(container);

  // Return wrapped editor API
  const beatbaxEditor: BeatBaxEditor = {
    editor,

    getValue: () => editor.getValue(),

    setValue: (newValue: string) => {
      editor.setValue(newValue);
    },

    getSelection: () => {
      const selection = editor.getSelection();
      if (!selection) return null;
      const model = editor.getModel();
      if (!model) return null;
      return model.getValueInRange(selection);
    },

    insertText: (text: string) => {
      const selection = editor.getSelection();
      if (!selection) return;
      editor.executeEdits('', [
        {
          range: selection,
          text,
        },
      ]);
      editor.focus();
    },

    focus: () => {
      editor.focus();
    },

    dispose: () => {
      resizeObserver.disconnect();
      editor.dispose();
    },

    updateTheme: (newTheme: 'vs-dark' | 'vs-light' | 'beatbax-dark' | 'beatbax-light') => {
      monaco.editor.setTheme(newTheme);
    },

    getCursorPosition: () => {
      const position = editor.getPosition();
      return position
        ? { line: position.lineNumber, column: position.column }
        : { line: 1, column: 1 };
    },

    setCursorPosition: (line: number, column: number) => {
      editor.setPosition({ lineNumber: line, column });
      editor.revealPositionInCenter({ lineNumber: line, column });
    },

    cancelPendingChangeNotification: () => {
      if (autoSaveTimeout !== null) {
        clearTimeout(autoSaveTimeout);
        autoSaveTimeout = null;
      }
    },

    setAutoSaveDelay: (delayMs: number) => {
      if (autoSaveTimeout !== null) {
        clearTimeout(autoSaveTimeout);
        autoSaveTimeout = null;
      }
      currentDelay = delayMs;
    },
  };

  return beatbaxEditor;
}

/**
 * Configure Monaco editor global settings
 */
export function configureMonaco(): void {
  // Configure Monaco web workers using blob URLs to avoid CORS issues
  (window as any).MonacoEnvironment = {
    getWorker: function (_workerId: string, label: string) {
      // Create workers using blob URLs from local Monaco installation
      const getWorkerModule = (moduleUrl: string, label: string) => {
        // Use window.location as fallback for test environments
        const baseUrl = typeof window !== 'undefined' && window.location
          ? window.location.origin + '/'
          : '/';
        return new Worker(
          URL.createObjectURL(
            new Blob(
              [
                `
                self.MonacoEnvironment = { baseUrl: '${baseUrl}' };
                importScripts('${moduleUrl}');
              `,
              ],
              { type: 'text/javascript' }
            )
          ),
          { name: label }
        );
      };

      // For now, use a simple approach: return a basic worker
      // Monaco will fall back to running in the main thread if workers fail
      return new Worker(
        URL.createObjectURL(
          new Blob(['self.onmessage = () => {};'], { type: 'text/javascript' })
        ),
        { name: label }
      );
    },
  };

  // Configure Monaco options globally if needed
  monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
    noSemanticValidation: true,
    noSyntaxValidation: true,
  });

  // Additional global configuration can go here
}
