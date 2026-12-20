import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import { createPortal, flushSync } from 'react-dom';
import type { Root } from 'react-dom/client';
import type { EventBus } from '@beatbax/app-core/utils/event-bus';
import type { ExportFormat } from '@beatbax/app-core/export/export-manager';
import { getCurrentCapabilities, getClientProfile } from '@beatbax/app-core/client-profile';
import {
  detectShortcutPlatform,
  formatCommandShortcut,
  type ShortcutCommandId,
} from '@beatbax/app-core/shortcuts';
import { storage, StorageKey } from '@beatbax/app-core/utils/local-storage';
import { isInstrumentEditorAllowed } from '@beatbax/app-core/utils/instrument-editor-panel';
import { exporterRegistry } from '@beatbax/app-core/plugins/browser-exporter-registry';
import type { EditingMode } from '@beatbax/app-core/utils/editing-mode';
import { settingEditingMode } from '@beatbax/app-core/stores/settings.store';
import { Button, Icon, MenuItem, MenuRoot, type ButtonProps } from '../../design-system';
import { mountReactRoot, unmountReactRoot } from '../../utils/react-root';

const toolbarShortcut = (id: ShortcutCommandId) =>
  formatCommandShortcut(id, getClientProfile(), detectShortcutPlatform());

export type DesktopToolbarStyle = 'icons+labels' | 'icons';

export interface DesktopToolbarHandle {
  show: () => void;
  hide: () => void;
  toggle: () => void;
  isVisible: () => boolean;
  dispose: () => void;
  setChip: (chip: string) => void;
  setExportEnabled: (enabled: boolean) => void;
  setThemeIcon: (theme: 'dark' | 'light') => void;
  setStyle: (style: DesktopToolbarStyle) => void;
  setWrapActive: (wrap: boolean) => void;
  setFoldCommentsActive: (folded: boolean) => void;
  setEditingMode: (mode: EditingMode) => void;
  setFullscreenVisualizerActive: (active: boolean) => void;
  setStatus: (message: string, type?: 'info' | 'success' | 'error' | '') => void;
  setUndoEnabled: (enabled: boolean) => void;
  setRedoEnabled: (enabled: boolean) => void;
}

export interface DesktopToolbarOptions {
  eventBus: EventBus;
  initialVisible?: boolean;
  onBeforeOpenFile?: () => void;
  onLoad: (filename: string, content: string) => void;
  onOpen?: () => void | Promise<void>;
  onExport: (format: ExportFormat) => void;
  onVerify?: () => void;
  onNew?: () => void;
  onSave?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onToggleTheme?: () => void;
  onOpenSettings?: () => void;
  onToggleWrap?: (enabled: boolean) => void;
  onToggleFoldComments?: () => void;
  onSetEditingMode?: (mode: EditingMode) => void;
  onToggleFullscreenVisualizer?: () => void;
}

interface DesktopToolbarProps extends DesktopToolbarOptions {
  toolbarRef: Ref<DesktopToolbarHandle>;
}

const EXPORTER_DEFAULT_LABELS: Record<string, string> = {
  json: 'JSON',
  midi: 'MIDI',
  wav: 'WAV',
  uge: 'UGE',
  vgm: 'VGM',
};

const EXPORTER_DEFAULT_ICONS: Record<string, string> = {
  json: 'document',
  midi: 'musical-note',
  wav: 'speaker-wave',
  uge: 'cpu-chip',
  vgm: 'cpu-chip',
  arkos: 'document-text',
};

const ICON_CLASS = 'w-4 h-4 inline-block align-text-bottom';

const TOOLBAR_DENSITIES = ['full', 'compact', 'tight', 'minimal'] as const;

function ToolbarIcon({ name }: { name: string }): React.JSX.Element {
  return <Icon name={name} className={ICON_CLASS} />;
}

/** Toolbar buttons are the design-system Button preset to ghost/sm; legacy
 * bb-toolbar__* layout classes still apply on top during the strangler. */
function ToolbarButton(props: ButtonProps): React.JSX.Element {
  return <Button variant="ghost" size="sm" {...props} />;
}

function resolveUiChipId(chip: string): string {
  return chip.trim().toLowerCase() || 'gameboy';
}

function DesktopToolbar({
  eventBus,
  initialVisible = true,
  onBeforeOpenFile,
  onExport,
  onLoad,
  onOpen,
  onNew,
  onRedo,
  onSave,
  onToggleFoldComments,
  onToggleTheme,
  onOpenSettings,
  onToggleWrap,
  onUndo,
  onVerify,
  onSetEditingMode,
  onToggleFullscreenVisualizer,
  toolbarRef,
}: DesktopToolbarProps): React.JSX.Element {
  const [visible, setVisible] = useState(initialVisible);
  const [activeChip, setActiveChip] = useState('gameboy');
  const [exportEnabled, setExportEnabled] = useState(true);
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [toolbarStyle, setToolbarStyle] = useState<DesktopToolbarStyle>(() =>
    storage.get(StorageKey.TOOLBAR_STYLE, 'icons+labels') as DesktopToolbarStyle,
  );
  const [wrapActive, setWrapActive] = useState(false);
  const [foldActive, setFoldActive] = useState(false);
  const [editingMode, setEditingModeState] = useState<EditingMode>(() => settingEditingMode.get());
  const [fullscreenVizActive, setFullscreenVizActive] = useState(false);
  const [undoEnabled, setUndoEnabled] = useState(false);
  const [redoEnabled, setRedoEnabled] = useState(false);
  const [status, setStatusState] = useState<{ message: string; type: 'info' | 'success' | 'error' | '' }>({
    message: '',
    type: '',
  });
  const [instrumentEditorOn, setInstrumentEditorOn] = useState(
    () => isInstrumentEditorAllowed(getCurrentCapabilities()),
  );
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const rootRef = useRef<HTMLDivElement>(null);
  const [modeHost] = useState(() => document.getElementById('bb-app-bar-mode') ?? document.getElementById('bb-title-bar-center'));

  // Narrow windows: drop labels, then fold Export into a menu, only as far as needed to fit.
  const fitToWidth = useCallback(() => {
    const el = rootRef.current;
    if (!el || el.clientWidth === 0) return;
    for (const density of TOOLBAR_DENSITIES) {
      el.dataset.density = density;
      if (el.scrollWidth <= el.clientWidth + 1) return;
    }
  }, []);

  useLayoutEffect(() => {
    fitToWidth();
  });

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => fitToWidth());
    observer.observe(el);
    return () => observer.disconnect();
  }, [fitToWidth]);

  const exporters = useMemo(() => exporterRegistry.all().slice().sort((a, b) => {
    const aUniversal = a.supportedChips.includes('*');
    const bUniversal = b.supportedChips.includes('*');
    if (aUniversal !== bUniversal) return aUniversal ? -1 : 1;
    return a.id.localeCompare(b.id);
  }), []);

  const setStatus = useCallback((message: string, type: 'info' | 'success' | 'error' | '' = '') => {
    setStatusState({ message, type });
    if (type === 'success' || type === 'info') {
      window.setTimeout(() => {
        setStatusState((current) => current.message === message ? { message: '', type: '' } : current);
      }, 3000);
    }
  }, []);

  useImperativeHandle(toolbarRef, () => ({
    show: () => setVisible(true),
    hide: () => setVisible(false),
    toggle: () => setVisible((value) => !value),
    isVisible: () => visibleRef.current,
    dispose: () => undefined,
    setChip: (chip) => setActiveChip(resolveUiChipId(chip)),
    setExportEnabled,
    setThemeIcon: setTheme,
    setStyle: setToolbarStyle,
    setWrapActive,
    setFoldCommentsActive: setFoldActive,
    setEditingMode: setEditingModeState,
    setFullscreenVisualizerActive: setFullscreenVizActive,
    setStatus,
    setUndoEnabled,
    setRedoEnabled,
  }), [setStatus]);

  useEffect(() => {
    const cleanups = [
      eventBus.on('export:started', ({ format }) => setStatus(`Exporting ${format?.toUpperCase() ?? ''}...`, 'info')),
      eventBus.on('export:success', ({ filename, format }) => setStatus(`Exported ${filename ?? format}`, 'success')),
      eventBus.on('export:cancelled', ({ format }) => setStatus(`${format?.toUpperCase() ?? 'Export'} export cancelled`, 'info')),
      eventBus.on('export:error', ({ error }) => setStatus(`Export failed: ${error?.message ?? 'Unknown error'}`, 'error')),
    ];
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [eventBus, setStatus]);

  useEffect(() => {
    return eventBus.on('feature-flag:changed', () => {
      setInstrumentEditorOn(isInstrumentEditorAllowed(getCurrentCapabilities()));
    });
  }, [eventBus]);

  const caps = getCurrentCapabilities();
  const codeEditorHidden = Boolean(caps.patternGrid) && editingMode === 'visual';
  const openFile = () => {
    onBeforeOpenFile?.();
    if (onOpen) {
      void onOpen();
      return;
    }
    onLoad('untitled.bax', '');
  };

  const verify = () => {
    setStatus('Verifying...', 'info');
    onVerify?.();
  };

  const visibleExporters = exporters.filter((plugin) => {
    const supported = plugin.supportedChips.map((chip) => resolveUiChipId(chip));
    return supported.includes('*') || supported.includes(activeChip);
  });

  const modeSwitch = caps.patternGrid ? (
          <div className="bb-toolbar__mode" role="group" aria-label="Editing mode">
            <ToolbarButton
              aria-pressed={editingMode === 'visual'}
              className={`bb-toolbar__btn bb-toolbar__btn--icon bb-toolbar__mode-btn${editingMode === 'visual' ? ' bb-toolbar__btn--active' : ''}`}
              id="tb-mode-visual"
              onClick={() => onSetEditingMode?.('visual')}
              title={`Visual mode (${toolbarShortcut('view.setEditingModeVisual')}; toggle ${toolbarShortcut('view.toggleEditingMode')})`}
              type="button"
            >
              <ToolbarIcon name="squares-2x2" />
              <span className="bb-toolbar__btn-label">Visual</span>
            </ToolbarButton>
            <ToolbarButton
              aria-pressed={editingMode === 'code'}
              className={`bb-toolbar__btn bb-toolbar__btn--icon bb-toolbar__mode-btn${editingMode === 'code' ? ' bb-toolbar__btn--active' : ''}`}
              id="tb-mode-code"
              onClick={() => onSetEditingMode?.('code')}
              title={`Code mode (${toolbarShortcut('view.setEditingModeCode')}; toggle ${toolbarShortcut('view.toggleEditingMode')})`}
              type="button"
            >
              <ToolbarIcon name="code-bracket" />
              <span className="bb-toolbar__btn-label">Code</span>
            </ToolbarButton>
          </div>
  ) : null;

  return (
    <div className="bb-toolbar" data-style={toolbarStyle} ref={rootRef} style={{ display: visible ? undefined : 'none' }}>
      {modeSwitch ? (modeHost ? createPortal(modeSwitch, modeHost) : (
        <>
          <div className="bb-toolbar__group bb-toolbar__group--mode">{modeSwitch}</div>
          <div className="bb-toolbar__separator" aria-hidden="true" />
        </>
      )) : null}
      <div className="bb-toolbar__group bb-toolbar__group--file">
        <ToolbarButton className="bb-toolbar__btn bb-toolbar__btn--icon bb-toolbar__item--pri-new" id="tb-new" onClick={onNew} title={`New song (${toolbarShortcut('file.new')})`} type="button">
          <ToolbarIcon name="document-plus" />
          <span className="bb-toolbar__btn-label">New</span>
        </ToolbarButton>
        <ToolbarButton className="bb-toolbar__btn bb-toolbar__btn--icon bb-toolbar__item--pri-save" id="tb-save" onClick={onSave} title={`Save .bax file (${toolbarShortcut('file.save')})`} type="button">
          <ToolbarIcon name="document-check" />
          <span className="bb-toolbar__btn-label">Save</span>
        </ToolbarButton>
        <ToolbarButton className="bb-toolbar__btn bb-toolbar__btn--icon bb-toolbar__item--pri-open" id="tb-open" onClick={openFile} title={`Open .bax file (${toolbarShortcut('file.open')})`} type="button">
          <ToolbarIcon name="folder-open" />
          <span className="bb-toolbar__btn-label">Open</span>
        </ToolbarButton>
      </div>

      <div className="bb-toolbar__separator bb-toolbar__sep--edit" aria-hidden="true" />

      <div className="bb-toolbar__group bb-toolbar__group--edit">
        <ToolbarButton className="bb-toolbar__btn bb-toolbar__btn--icon" id="tb-undo" onClick={onUndo} disabled={!undoEnabled} title={undoEnabled ? `Undo (${toolbarShortcut('edit.undo')})` : 'Nothing to undo'} type="button">
          <ToolbarIcon name="arrow-uturn-left" />
          <span className="bb-toolbar__btn-label">Undo</span>
        </ToolbarButton>
        <ToolbarButton className="bb-toolbar__btn bb-toolbar__btn--icon" id="tb-redo" onClick={onRedo} disabled={!redoEnabled} title={redoEnabled ? `Redo (${toolbarShortcut('edit.redo')})` : 'Nothing to redo'} type="button">
          <ToolbarIcon name="arrow-uturn-right" />
          <span className="bb-toolbar__btn-label">Redo</span>
        </ToolbarButton>
        <ToolbarButton
          className={`bb-toolbar__btn bb-toolbar__btn--icon${wrapActive ? ' bb-toolbar__btn--active' : ''}`}
          hidden={codeEditorHidden}
          id="tb-wrap"
          onClick={() => {
            const next = !wrapActive;
            setWrapActive(next);
            onToggleWrap?.(next);
          }}
          title="Toggle word wrap"
          type="button"
        >
          <ToolbarIcon name="arrow-path" />
          <span className="bb-toolbar__btn-label">Wrap</span>
        </ToolbarButton>
        <ToolbarButton
          className={`bb-toolbar__btn bb-toolbar__btn--icon${foldActive ? ' bb-toolbar__btn--active' : ''}`}
          hidden={codeEditorHidden}
          id="tb-fold-comments"
          onClick={onToggleFoldComments}
          title={foldActive ? 'Unfold All Comments' : 'Fold All Comments'}
          type="button"
        >
          <ToolbarIcon name={foldActive ? 'chevron-up' : 'chevron-down'} />
          <span className="bb-toolbar__btn-label">Fold</span>
        </ToolbarButton>
      </div>

      {caps.export ? (
        <>
          <div className="bb-toolbar__separator bb-toolbar__sep--export" aria-hidden="true" />
          <div className="bb-toolbar__group bb-toolbar__group--export" id="tb-export-group">
            <span className="bb-toolbar__label bb-toolbar__item--pri-export-label bb-toolbar__btn-label">Export:</span>
            {exporters.map((plugin) => {
              const supported = plugin.supportedChips.map((chip) => resolveUiChipId(chip));
              const universal = supported.includes('*');
              const shown = universal || supported.includes(activeChip);
              const label = plugin.uiContributions?.toolbarLabel ?? EXPORTER_DEFAULT_LABELS[plugin.id] ?? plugin.id.toUpperCase();
              const iconName = plugin.uiContributions?.toolbarIcon ?? EXPORTER_DEFAULT_ICONS[plugin.id] ?? 'document-arrow-down';
              const originalTitle = `Export as ${plugin.label} (.${plugin.extension.replace(/^\./, '')})`;
              return (
                <ToolbarButton
                  className="bb-toolbar__btn bb-toolbar__btn--export"
                  data-format={plugin.id}
                  data-supported-chips={universal ? undefined : supported.join(',')}
                  disabled={!exportEnabled}
                  hidden={!shown}
                  key={plugin.id}
                  onClick={() => onExport(plugin.id as ExportFormat)}
                  title={exportEnabled ? originalTitle : `${originalTitle} (parse first)`}
                  type="button"
                >
                  <ToolbarIcon name={iconName} />
                  <span className="bb-toolbar__btn-label">{label}</span>
                </ToolbarButton>
              );
            })}
          </div>
          <div className="bb-toolbar__group bb-toolbar__export-menu">
            <MenuRoot
              label="Export"
              popupClassName="bb-toolbar__export-popover"
              triggerClassName="bb-toolbar__btn bb-toolbar__btn--icon"
              triggerProps={{
                disabled: !exportEnabled || visibleExporters.length === 0,
                id: 'tb-export-menu',
                title: exportEnabled ? 'Export' : 'Export (parse first)',
              }}
              trigger={(
                <>
                  <ToolbarIcon name="document-arrow-down" />
                  <span className="bb-toolbar__btn-label">Export</span>
                  <ToolbarIcon name="chevron-down" />
                </>
              )}
              items={visibleExporters.map((plugin) => (
                <MenuItem
                  className="bb-toolbar__export-item"
                  data-format={plugin.id}
                  key={plugin.id}
                  onClick={() => onExport(plugin.id as ExportFormat)}
                >
                  <ToolbarIcon name={plugin.uiContributions?.toolbarIcon ?? EXPORTER_DEFAULT_ICONS[plugin.id] ?? 'document-arrow-down'} />
                  <span>{plugin.label} (.{plugin.extension.replace(/^\./, '')})</span>
                </MenuItem>
              ))}
            />
          </div>
        </>
      ) : null}

      <div className="bb-toolbar__separator bb-toolbar__sep--verify" aria-hidden="true" />
      <div className="bb-toolbar__group bb-toolbar__group--verify">
        <ToolbarButton className="bb-toolbar__btn" id="tb-verify" onClick={verify} title="Validate the current song (Alt+V)" type="button">
          <ToolbarIcon name="check-circle" />
          <span className="bb-toolbar__btn-label">Verify</span>
        </ToolbarButton>
        {instrumentEditorOn ? (
          <ToolbarButton
            aria-label={`Instrument Editor (${toolbarShortcut('view.toggleInstrumentEditor')})`}
            className="bb-toolbar__btn"
            id="tb-inst-edit"
            onClick={() => {
              eventBus.emit('instrument-editor:open', {});
            }}
            title={`Instrument Editor (${toolbarShortcut('view.toggleInstrumentEditor')})`}
            type="button"
          >
            <ToolbarIcon name="queue-list" />
            <span className="bb-toolbar__btn-label">Instruments</span>
          </ToolbarButton>
        ) : null}
      </div>

      <div className="bb-toolbar__status" id="tb-status" aria-live="polite" data-type={status.type}>
        {status.message}
      </div>

      <div className="bb-toolbar__group bb-toolbar__group--view bb-toolbar__group--right">
        {caps.patternGrid ? (
          <ToolbarButton
            className="bb-toolbar__btn bb-toolbar__btn--icon"
            hidden={editingMode !== 'visual'}
            id="tb-banks"
            onClick={() => eventBus.emit('visual-bank-toggle', undefined)}
            title={`Banks (${toolbarShortcut('view.toggleBankDrawer')})`}
            type="button"
          >
            <ToolbarIcon name="bars-3" />
            <span className="bb-toolbar__btn-label">Banks</span>
          </ToolbarButton>
        ) : null}
        {caps.songVisualizer ? (
          <ToolbarButton
            aria-pressed={fullscreenVizActive}
            className={`bb-toolbar__btn bb-toolbar__btn--icon${fullscreenVizActive ? ' bb-toolbar__btn--active' : ''}`}
            id="tb-fullscreen-viz"
            onClick={() => onToggleFullscreenVisualizer?.()}
            title={`Fullscreen Visualizer (${toolbarShortcut('view.toggleFullscreenVisualizer')})`}
            type="button"
          >
            <ToolbarIcon name="arrows-pointing-out" />
            <span className="bb-toolbar__btn-label">Visualizer</span>
          </ToolbarButton>
        ) : null}
        <ToolbarButton className="bb-toolbar__btn bb-toolbar__btn--icon" id="tb-theme" onClick={onToggleTheme} title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} type="button">
          <ToolbarIcon name={theme === 'dark' ? 'sun' : 'moon'} />
          <span className="bb-toolbar__btn-label">{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </ToolbarButton>
        {caps.settingsPanel ? (
          <ToolbarButton
            aria-label={`Settings (${toolbarShortcut('tools.openSettings')})`}
            className="bb-toolbar__btn bb-toolbar__btn--icon"
            id="tb-settings"
            onClick={() => onOpenSettings?.()}
            title={`Settings (${toolbarShortcut('tools.openSettings')})`}
            type="button"
          >
            <ToolbarIcon name="cog-6-tooth" />
            <span className="bb-toolbar__btn-label">Settings</span>
          </ToolbarButton>
        ) : null}
      </div>
    </div>
  );
}

export function createDesktopToolbar(container: HTMLElement, options: DesktopToolbarOptions): DesktopToolbarHandle {
  const handleRef = { current: null as DesktopToolbarHandle | null };
  let root: Root | null = mountReactRoot(container);
  let visible = options.initialVisible ?? true;

  const setHostCollapsed = (nextVisible: boolean): void => {
    visible = nextVisible;
    container.classList.toggle('bb-toolbar-host--hidden', !nextVisible);
  };

  setHostCollapsed(visible);

  flushSync(() => {
    root?.render(
      <DesktopToolbar
        {...options}
        initialVisible={visible}
        toolbarRef={(handle) => {
          handleRef.current = handle;
        }}
      />,
    );
  });

  const call = (fn: (handle: DesktopToolbarHandle) => void) => {
    if (handleRef.current) fn(handleRef.current);
  };

  return {
    show: () => {
      setHostCollapsed(true);
      call((handle) => handle.show());
    },
    hide: () => {
      call((handle) => handle.hide());
      setHostCollapsed(false);
    },
    toggle: () => {
      if (visible) {
        call((handle) => handle.hide());
        setHostCollapsed(false);
      } else {
        setHostCollapsed(true);
        call((handle) => handle.show());
      }
    },
    isVisible: () => visible,
    dispose: () => {
      handleRef.current?.dispose();
      unmountReactRoot(container, root);
      root = null;
    },
    setChip: (chip) => call((handle) => handle.setChip(chip)),
    setExportEnabled: (enabled) => call((handle) => handle.setExportEnabled(enabled)),
    setThemeIcon: (theme) => call((handle) => handle.setThemeIcon(theme)),
    setStyle: (style) => call((handle) => handle.setStyle(style)),
    setWrapActive: (wrap) => call((handle) => handle.setWrapActive(wrap)),
    setFoldCommentsActive: (folded) => call((handle) => handle.setFoldCommentsActive(folded)),
    setEditingMode: (mode) => call((handle) => handle.setEditingMode(mode)),
    setFullscreenVisualizerActive: (active) => call((handle) => handle.setFullscreenVisualizerActive(active)),
    setStatus: (message, type) => call((handle) => handle.setStatus(message, type)),
    setUndoEnabled: (enabled) => call((handle) => handle.setUndoEnabled(enabled)),
    setRedoEnabled: (enabled) => call((handle) => handle.setRedoEnabled(enabled)),
  };
}
