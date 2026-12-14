/**
 * Layout manager with resizable split panes
 * Manages editor + output panel split layout
 * Pure vanilla JS implementation (no React required)
 */

import { eventBus } from '@beatbax/app-core/utils/event-bus';
import { createLogger } from '@beatbax/engine/util/logger';

const log = createLogger('ui:layout');

export interface LayoutConfig {
  /** Container element */
  container: HTMLElement;
  /** Initial size of editor pane (percentage or pixels) */
  editorSize?: number;
  /** Initial size of output pane (percentage or pixels) */
  outputSize?: number;
  /** Minimum size of panes */
  minSize?: number;
  /** Persist sizes to localStorage */
  persist?: boolean;
  /** LocalStorage key for persisting */
  storageKey?: string;
}

export interface LayoutManager {
  /** The container element */
  container: HTMLElement;
  /** Get editor pane element */
  getEditorPane: () => HTMLElement;
  /** Get output pane element */
  getOutputPane: () => HTMLElement;
  /** Reset to default layout */
  reset: () => void;
  /** Dispose the layout manager */
  dispose: () => void;
  /** Save current sizes to localStorage */
  saveSizes: () => void;
  /** Load sizes from localStorage */
  loadSizes: () => void;
}

export interface ThreePaneLayoutManager extends LayoutManager {
  /** Get the right panel element (for channel controls) */
  getRightPane: () => HTMLElement;
  /** Get the left content area element (contains editor + output vertically) */
  getLeftContentArea: () => HTMLElement;
  /** Get the splitter between editor and output (vertical/row resize) */
  getVerticalSplitter: () => HTMLElement;
  /** Get the splitter between left area and right panel (horizontal/col resize) */
  getHorizontalSplitter: () => HTMLElement;
  /**
   * Show or hide the right pane + its splitter, expanding the left area to fill
   * the full width when hidden, or restoring layout sizes when shown.
   */
  setRightPaneVisible: (visible: boolean) => void;
  /** Get the thin expand strip shown when the right pane is collapsed. */
  getRightPaneExpandStrip: () => HTMLElement;
  /** Get the thin expand strip shown when the output pane is collapsed. */
  getOutputPaneExpandStrip: () => HTMLElement;
  /** Whether the output (bottom) pane is currently visible. */
  isOutputPaneVisible: () => boolean;
  /** Whether the right pane is currently visible. */
  isRightPaneVisible: () => boolean;
  /**
   * Show or hide the output pane + its splitter, expanding the editor to fill
   * the full height when hidden, or restoring layout sizes when shown.
   */
  setOutputPaneVisible: (visible: boolean) => void;
}

const DEFAULT_STORAGE_KEY = 'beatbax-layout-sizes';

/**
 * Feature 122 (P2, T022): splitter accessibility — role="separator",
 * aria-orientation, focusable, arrow-key resize (Shift = larger step).
 * `onArrow` receives a signed percentage-point delta.
 */
function attachSplitterA11y(
  el: HTMLElement,
  orientation: 'vertical' | 'horizontal',
  label: string,
  onArrow: (deltaPercent: number) => void,
  getValue: () => number,
): () => void {
  el.setAttribute('role', 'separator');
  // `orientation` is the resize axis (Left/Right = horizontal); aria-orientation
  // describes the separator itself, which is perpendicular to that axis.
  el.setAttribute('aria-orientation', orientation === 'horizontal' ? 'vertical' : 'horizontal');
  el.setAttribute('aria-label', label);
  // Focusable separators must expose a value (ARIA required attributes). The
  // value is always derived from the actual pane ratio via getValue() — never
  // accumulated locally — so restored layouts, drags, and constrained resizes
  // all report correctly. Returns an update() for the shared resize paths.
  el.setAttribute('aria-valuemin', '0');
  el.setAttribute('aria-valuemax', '100');
  const update = (): void => {
    el.setAttribute('aria-valuenow', String(Math.round(getValue() * 10) / 10));
  };
  update();
  el.tabIndex = 0;
  el.addEventListener('keydown', (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    let delta = 0;
    if (orientation === 'horizontal') {
      if (e.key === 'ArrowLeft') delta = -step;
      else if (e.key === 'ArrowRight') delta = step;
    } else {
      if (e.key === 'ArrowUp') delta = -step;
      else if (e.key === 'ArrowDown') delta = step;
    }
    if (delta !== 0) {
      e.preventDefault();
      onArrow(delta);
      update();
    }
  });
  return update;
}


/**
 * Create a layout manager with resizable split panes
 * Vanilla JS implementation with draggable splitter
 */
export function createLayout(config: LayoutConfig): LayoutManager {
  const {
    container,
    editorSize = 70, // 70% for editor by default
    outputSize: _outputSize = 30, // 30% for output by default
    minSize = 100,
    persist = true,
    storageKey = DEFAULT_STORAGE_KEY,
  } = config;

  // Load saved sizes if persistence is enabled
  let currentEditorSize = editorSize;

  if (persist) {
    try {
      const savedSizes = localStorage.getItem(storageKey);
      if (savedSizes) {
        const sizes = JSON.parse(savedSizes);
        if (sizes.editor !== undefined) currentEditorSize = sizes.editor;
      }
    } catch (e) {
      log.warn('Failed to load layout sizes from localStorage:', e);
    }
  }

  // Create split container
  const splitContainer = document.createElement('div');
  splitContainer.style.display = 'flex';
  splitContainer.style.width = '100%';
  splitContainer.style.height = '100%';
  splitContainer.style.overflow = 'hidden';

  // Create editor pane
  const editorPane = document.createElement('div');
  editorPane.id = 'editor-pane';
  editorPane.style.width = `${currentEditorSize}%`;
  editorPane.style.height = '100%';
  editorPane.style.overflow = 'hidden';
  editorPane.style.position = 'relative';

  // Create splitter
  const splitter = document.createElement('div');
  splitter.style.width = '4px';
  splitter.style.height = '100%';
  splitter.style.backgroundColor = 'var(--bb-color-splitter)';
  splitter.style.cursor = 'col-resize';
  splitter.style.flexShrink = '0';
  splitter.style.transition = 'background-color var(--bb-duration-normal, 200ms)';

  splitter.addEventListener('mouseenter', () => {
    splitter.style.backgroundColor = 'var(--bb-color-focus-ring)';
  });

  splitter.addEventListener('mouseleave', () => {
    splitter.style.backgroundColor = 'var(--bb-color-splitter)';
  });

  // Keyboard resize (T022): arrows move the editor/output split by percent.
  const updateSplitterValue = attachSplitterA11y(splitter, 'horizontal', 'Resize editor and output panes', (delta) => {
    const containerRect = splitContainer.getBoundingClientRect();
    const containerWidth = containerRect.width || 1;
    const next = Math.min(100 - (minSize / containerWidth) * 100, Math.max((minSize / containerWidth) * 100, currentEditorSize + delta));
    currentEditorSize = next;
    editorPane.style.width = `${next}%`;
    window.dispatchEvent(new Event('resize'));
    saveSizes();
  }, () => currentEditorSize);

  // Create output pane
  const outputPane = document.createElement('div');
  outputPane.id = 'output-pane';
  outputPane.style.flex = '1';
  outputPane.style.height = '100%';
  outputPane.style.overflow = 'auto';
  outputPane.style.backgroundColor = 'var(--bb-color-surface-panel)';
  outputPane.style.color = 'var(--bb-color-text-primary)';
  outputPane.style.padding = '10px';
  outputPane.style.fontFamily = 'monospace';
  outputPane.style.fontSize = '12px';

  // Assemble layout
  splitContainer.appendChild(editorPane);
  splitContainer.appendChild(splitter);
  splitContainer.appendChild(outputPane);
  container.appendChild(splitContainer);

  // Dragging logic
  let isDragging = false;

  splitter.addEventListener('mousedown', (e) => {
    isDragging = true;
    e.preventDefault();
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  });

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging) return;

    const containerRect = splitContainer.getBoundingClientRect();
    const newEditorWidth = e.clientX - containerRect.left;
    const containerWidth = containerRect.width;

    // Enforce minimum sizes
    if (newEditorWidth < minSize || containerWidth - newEditorWidth < minSize) {
      return;
    }

    const newEditorPercent = (newEditorWidth / containerWidth) * 100;
    currentEditorSize = newEditorPercent;
    editorPane.style.width = `${newEditorPercent}%`;
    updateSplitterValue();

    // Trigger resize events for editor
    window.dispatchEvent(new Event('resize'));
  };

  const handleMouseUp = () => {
    if (isDragging) {
      isDragging = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      saveSizes();
    }
  };

  document.addEventListener('mousemove', handleMouseMove);
  document.addEventListener('mouseup', handleMouseUp);

  // Save function
  function saveSizes() {
    if (!persist) return;

    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          editor: currentEditorSize,
          output: 100 - currentEditorSize,
        })
      );
      eventBus.emit('layout:changed', { layout: 'editor-output' });
    } catch (e) {
      log.warn('Failed to save layout sizes to localStorage:', e);
    }
  }

  // Load function
  function loadSizes() {
    if (!persist) return;

    try {
      const savedSizes = localStorage.getItem(storageKey);
      if (savedSizes) {
        const sizes = JSON.parse(savedSizes);
        if (sizes.editor !== undefined) {
          currentEditorSize = sizes.editor;
          editorPane.style.width = `${currentEditorSize}%`;
          updateSplitterValue();
        }
      }
    } catch (e) {
      log.warn('Failed to load layout sizes from localStorage:', e);
    }
  }

  // Reset function
  function reset() {
    currentEditorSize = editorSize;
    editorPane.style.width = `${editorSize}%`;
    updateSplitterValue();
    if (persist) {
      try {
        localStorage.removeItem(storageKey);
      } catch (e) {
        log.warn('Failed to remove layout sizes from localStorage:', e);
      }
    }
    eventBus.emit('layout:changed', { layout: 'reset' });
  }

  return {
    container: splitContainer,
    getEditorPane: () => editorPane,
    getOutputPane: () => outputPane,
    reset,
    dispose: () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      container.removeChild(splitContainer);
    },
    saveSizes,
    loadSizes,
  };
}

/**
 * Create output panel content structure
 */
export function createOutputPanelContent(container: HTMLElement): {
  errorsPanel: HTMLElement;
  warningsPanel: HTMLElement;
  clearErrors: () => void;
  clearWarnings: () => void;
  showError: (message: string, loc?: any) => void;
  showWarning: (component: string, message: string, loc?: any) => void;
} {
  // Create sections
  const errorsPanel = document.createElement('div');
  errorsPanel.id = 'errors-panel';
  errorsPanel.style.marginBottom = '16px';
  errorsPanel.style.display = 'none';

  const errorsTitle = document.createElement('div');
  errorsTitle.textContent = '❌ Errors';
  errorsTitle.style.fontWeight = 'bold';
  errorsTitle.style.color = 'var(--bb-color-status-danger)';
  errorsTitle.style.marginBottom = '8px';
  errorsPanel.appendChild(errorsTitle);

  const errorsList = document.createElement('div');
  errorsList.id = 'errors-list';
  errorsList.style.paddingLeft = '16px';
  errorsPanel.appendChild(errorsList);

  const clearErrorsBtn = document.createElement('button');
  clearErrorsBtn.textContent = 'Clear Errors';
  clearErrorsBtn.style.marginTop = '8px';
  errorsPanel.appendChild(clearErrorsBtn);

  const warningsPanel = document.createElement('div');
  warningsPanel.id = 'warnings-panel';
  warningsPanel.style.marginBottom = '16px';
  warningsPanel.style.display = 'none';

  const warningsTitle = document.createElement('div');
  warningsTitle.textContent = '⚠️ Warnings';
  warningsTitle.style.fontWeight = 'bold';
  warningsTitle.style.color = 'var(--bb-color-status-warning)';
  warningsTitle.style.marginBottom = '8px';
  warningsPanel.appendChild(warningsTitle);

  const warningsList = document.createElement('div');
  warningsList.id = 'warnings-list';
  warningsList.style.paddingLeft = '16px';
  warningsPanel.appendChild(warningsList);

  const clearWarningsBtn = document.createElement('button');
  clearWarningsBtn.textContent = 'Clear Warnings';
  clearWarningsBtn.style.marginTop = '8px';
  warningsPanel.appendChild(clearWarningsBtn);

  // Add to container
  container.appendChild(errorsPanel);
  container.appendChild(warningsPanel);

  // Functions
  function clearErrors() {
    errorsPanel.style.display = 'none';
    errorsList.innerHTML = '';
  }

  function clearWarnings() {
    warningsPanel.style.display = 'none';
    warningsList.innerHTML = '';
  }

  function showError(message: string, loc?: any) {
    errorsPanel.style.display = 'block';
    const div = document.createElement('div');
    div.style.marginBottom = '4px';

    let locStr = '';
    if (loc && loc.start) {
      const line = loc.start.line;
      const col = loc.start.column || 0;
      locStr = ` (line ${line}, col ${col})`;
    }

    div.textContent = `${message}${locStr}`;
    errorsList.appendChild(div);
  }

  function showWarning(component: string, message: string, loc?: any) {
    warningsPanel.style.display = 'block';
    const div = document.createElement('div');
    div.style.marginBottom = '4px';

    let locStr = '';
    if (loc && loc.start) {
      const line = loc.start.line;
      const col = loc.start.column || 0;
      locStr = ` (line ${line}, col ${col})`;
    }

    div.textContent = `[${component}] ${message}${locStr}`;
    warningsList.appendChild(div);
  }

  // Event handlers
  clearErrorsBtn.addEventListener('click', clearErrors);
  clearWarningsBtn.addEventListener('click', clearWarnings);

  // Subscribe to EventBus
  eventBus.on('validation:errors', ({ errors }) => {
    clearErrors();
    errors.forEach((err) => showError(err.message, err.loc));
  });

  eventBus.on('validation:warnings', ({ warnings }) => {
    clearWarnings();
    for (const w of warnings) {
      if (w.level === 'info') continue;
      showWarning(w.component, w.message, w.loc);
    }
  });

  return {
    errorsPanel,
    warningsPanel,
    clearErrors,
    clearWarnings,
    showError,
    showWarning,
  };
}

/**
 * Create a three-pane layout with resizable splits:
 * - Left content area (vertical split): Editor (top) + Output (bottom)
 * - Right panel: Channel controls
 * - Horizontal splitter between left and right
 */
export function createThreePaneLayout(config: LayoutConfig): ThreePaneLayoutManager {
  const {
    container,
    minSize = 100,
    persist = true,
    storageKey = 'beatbax-layout-3pane',
  } = config;

  // Default sizes
  let leftAreaWidth = 75; // 75% for left area (editor + output)
  let editorHeight = 70;  // 70% for editor within left area

  // Load saved sizes if persistence is enabled
  if (persist) {
    try {
      const savedSizes = localStorage.getItem(storageKey);
      if (savedSizes) {
        const sizes = JSON.parse(savedSizes);
        if (sizes.leftArea !== undefined) leftAreaWidth = sizes.leftArea;
        if (sizes.editor !== undefined) {
          editorHeight = Math.min(80, Math.max(35, sizes.editor));
        }
      }
    } catch (e) {
      log.warn('Failed to load 3-pane layout sizes:', e);
    }
  }

  // Create main horizontal container — flex:1 so it fills remaining space when
  // the layout host is a column flex container (transport bar, pattern grid, etc.).
  const mainContainer = document.createElement('div');
  mainContainer.id = 'bb-three-pane-host';
  mainContainer.style.display = 'flex';
  mainContainer.style.flex = '1 1 0';
  mainContainer.style.minHeight = '0';
  mainContainer.style.width = '100%';
  mainContainer.style.overflow = 'hidden';

  // ========== LEFT CONTENT AREA (will contain editor + output vertically) ==========
  const leftContentArea = document.createElement('div');
  leftContentArea.className = 'bb-left-content';
  leftContentArea.style.width = `${leftAreaWidth}%`;
  leftContentArea.style.height = '100%';
  leftContentArea.style.display = 'flex';
  leftContentArea.style.flexDirection = 'column';
  leftContentArea.style.overflow = 'hidden';

  // Inner wrapper that takes flex:1 inside leftContentArea so that any extra
  // children appended to leftContentArea (e.g. the inline mixer host) reserve
  // their own space without compressing the editor or output pane.
  const topWrapper = document.createElement('div');
  topWrapper.className = 'bb-left-top';
  topWrapper.style.flex = '1';
  topWrapper.style.display = 'flex';
  topWrapper.style.flexDirection = 'column';
  topWrapper.style.overflow = 'hidden';
  topWrapper.style.minHeight = '0';

  // Editor pane (top of left area)
  const editorPane = document.createElement('div');
  editorPane.id = 'editor-pane';
  editorPane.style.height = `${editorHeight}%`;
  editorPane.style.width = '100%';
  editorPane.style.overflow = 'hidden';
  editorPane.style.position = 'relative';

  // Vertical splitter (between editor and output)
  const verticalSplitter = document.createElement('div');
  verticalSplitter.className = 'bb-splitter';
  verticalSplitter.style.height = '4px';
  verticalSplitter.style.width = '100%';
  verticalSplitter.style.cursor = 'row-resize';
  verticalSplitter.style.flexShrink = '0';
  verticalSplitter.style.transition = 'background-color var(--bb-duration-normal, 200ms)';

  verticalSplitter.addEventListener('mouseenter', () => {
    verticalSplitter.style.backgroundColor = 'var(--bb-color-focus-ring)';
  });

  const updateVerticalSplitterValue = attachSplitterA11y(verticalSplitter, 'vertical', 'Resize editor and output panes', (delta) => {
    const containerRect = topWrapper.getBoundingClientRect();
    const containerHeight = containerRect.height || 1;
    const next = Math.min(100 - (minSize / containerHeight) * 100, Math.max((minSize / containerHeight) * 100, editorHeight + delta));
    editorHeight = next;
    editorPane.style.height = `${next}%`;
    window.dispatchEvent(new Event('resize'));
    saveSizes();
  }, () => editorHeight);

  verticalSplitter.addEventListener('mouseleave', () => {
    verticalSplitter.style.removeProperty('background-color');
  });

  // Output pane (bottom of left area)
  const outputPane = document.createElement('div');
  outputPane.id = 'output-pane';
  outputPane.style.flex = '1';
  outputPane.style.width = '100%';
  outputPane.style.overflow = 'auto';
  outputPane.style.padding = '10px';
  outputPane.style.fontFamily = 'monospace';
  outputPane.style.fontSize = '12px';

  // Assemble left content area: topWrapper holds editor+splitter+output;
  // leftContentArea holds topWrapper plus any externally appended children
  // (e.g. the inline mixer host) which get their natural flex-shrink:0 space.
  topWrapper.appendChild(editorPane);
  topWrapper.appendChild(verticalSplitter);
  topWrapper.appendChild(outputPane);
  leftContentArea.appendChild(topWrapper);

  // Thin strip shown when the output pane is collapsed (mirrors right-pane expand strip).
  const outputPaneExpandStrip = document.createElement('div');
  outputPaneExpandStrip.className = 'bb-bottom-expand-strip';
  outputPaneExpandStrip.style.display = 'none';
  outputPaneExpandStrip.title = 'Expand bottom panel';
  outputPaneExpandStrip.setAttribute('aria-label', 'Expand bottom panel');
  const outputExpandStripBtn = document.createElement('button');
  outputExpandStripBtn.className = 'bb-bottom-expand-strip__btn';
  outputExpandStripBtn.title = 'Expand bottom panel';
  outputExpandStripBtn.setAttribute('aria-label', 'Expand bottom panel');
  outputPaneExpandStrip.appendChild(outputExpandStripBtn);
  leftContentArea.appendChild(outputPaneExpandStrip);

  let outputPaneVisible = true;
  let rightPaneVisible = true;

  // ========== HORIZONTAL SPLITTER (between left and right) ==========
  const horizontalSplitter = document.createElement('div');
  horizontalSplitter.className = 'bb-splitter';
  horizontalSplitter.style.width = '4px';
  horizontalSplitter.style.height = '100%';
  horizontalSplitter.style.cursor = 'col-resize';
  horizontalSplitter.style.flexShrink = '0';
  horizontalSplitter.style.transition = 'background-color var(--bb-duration-normal, 200ms)';

  horizontalSplitter.addEventListener('mouseenter', () => {
    horizontalSplitter.style.backgroundColor = 'var(--bb-color-focus-ring)';
  });

  const updateHorizontalSplitterValue = attachSplitterA11y(horizontalSplitter, 'horizontal', 'Resize left and right panes', (delta) => {
    const containerRect = mainContainer.getBoundingClientRect();
    const containerWidth = containerRect.width || 1;
    const next = Math.min(100 - (minSize / containerWidth) * 100, Math.max((minSize / containerWidth) * 100, leftAreaWidth + delta));
    leftAreaWidth = next;
    leftContentArea.style.width = `${next}%`;
    window.dispatchEvent(new Event('resize'));
    saveSizes();
  }, () => leftAreaWidth);

  horizontalSplitter.addEventListener('mouseleave', () => {
    horizontalSplitter.style.removeProperty('background-color');
  });

  // ========== RIGHT PANEL (channel controls) ==========
  const rightPane = document.createElement('div');
  rightPane.id = 'right-pane';
  rightPane.style.flex = '1';
  rightPane.style.height = '100%';
  rightPane.style.overflow = 'hidden';
  rightPane.style.padding = '0';
  rightPane.style.display = 'flex';
  rightPane.style.flexDirection = 'column';

  // Thin strip shown when the right pane is collapsed, so the user can expand it again.
  const rightPaneExpandStrip = document.createElement('div');
  rightPaneExpandStrip.className = 'bb-right-expand-strip';
  rightPaneExpandStrip.style.display = 'none';

  // Assemble main layout
  mainContainer.appendChild(leftContentArea);
  mainContainer.appendChild(horizontalSplitter);
  mainContainer.appendChild(rightPane);
  mainContainer.appendChild(rightPaneExpandStrip);
  container.appendChild(mainContainer);

  // ========== VERTICAL DRAGGING LOGIC (editor/output split) ==========
  let isVerticalDragging = false;

  verticalSplitter.addEventListener('mousedown', (e) => {
    isVerticalDragging = true;
    e.preventDefault();
    document.body.style.cursor = 'row-resize';
    document.body.style.userSelect = 'none';
  });

  const handleVerticalMouseMove = (e: MouseEvent) => {
    if (!isVerticalDragging) return;

    const containerRect = topWrapper.getBoundingClientRect();
    const newEditorHeight = e.clientY - containerRect.top;
    const containerHeight = containerRect.height;

    // Enforce minimum sizes
    if (newEditorHeight < minSize || containerHeight - newEditorHeight < minSize) {
      return;
    }

    const newEditorPercent = (newEditorHeight / containerHeight) * 100;
    editorHeight = newEditorPercent;
    editorPane.style.height = `${newEditorPercent}%`;
    updateVerticalSplitterValue();

    // Trigger resize events for editor
    window.dispatchEvent(new Event('resize'));
  };

  const handleVerticalMouseUp = () => {
    if (isVerticalDragging) {
      isVerticalDragging = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      saveSizes();
    }
  };

  // ========== HORIZONTAL DRAGGING LOGIC (left/right split) ==========
  let isHorizontalDragging = false;

  horizontalSplitter.addEventListener('mousedown', (e) => {
    isHorizontalDragging = true;
    e.preventDefault();
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  });

  const handleHorizontalMouseMove = (e: MouseEvent) => {
    if (!isHorizontalDragging) return;

    const containerRect = mainContainer.getBoundingClientRect();
    const newLeftWidth = e.clientX - containerRect.left;
    const containerWidth = containerRect.width;

    // Enforce minimum sizes
    if (newLeftWidth < minSize || containerWidth - newLeftWidth < minSize) {
      return;
    }

    const newLeftPercent = (newLeftWidth / containerWidth) * 100;
    leftAreaWidth = newLeftPercent;
    leftContentArea.style.width = `${newLeftPercent}%`;
    updateHorizontalSplitterValue();

    // Trigger resize events for editor
    window.dispatchEvent(new Event('resize'));
  };

  const handleHorizontalMouseUp = () => {
    if (isHorizontalDragging) {
      isHorizontalDragging = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      saveSizes();
    }
  };

  // Register mouse event handlers
  document.addEventListener('mousemove', handleVerticalMouseMove);
  document.addEventListener('mousemove', handleHorizontalMouseMove);
  document.addEventListener('mouseup', handleVerticalMouseUp);
  document.addEventListener('mouseup', handleHorizontalMouseUp);

  // Save function
  function saveSizes() {
    if (!persist) return;

    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          leftArea: leftAreaWidth,
          editor: editorHeight,
        })
      );
      eventBus.emit('layout:changed', { layout: '3-pane' });
    } catch (e) {
      log.warn('Failed to save 3-pane layout sizes:', e);
    }
  }

  // Load function
  function loadSizes() {
    if (!persist) return;

    try {
      const savedSizes = localStorage.getItem(storageKey);
      if (savedSizes) {
        const sizes = JSON.parse(savedSizes);
        if (sizes.leftArea !== undefined) {
          leftAreaWidth = sizes.leftArea;
          leftContentArea.style.width = `${leftAreaWidth}%`;
          updateHorizontalSplitterValue();
        }
        if (sizes.editor !== undefined) {
          editorHeight = Math.min(80, Math.max(35, sizes.editor));
          editorPane.style.height = `${editorHeight}%`;
          updateVerticalSplitterValue();
        }
      }
    } catch (e) {
      log.warn('Failed to load 3-pane layout sizes:', e);
    }
  }

  // Reset function
  function reset() {
    leftAreaWidth = 75;
    editorHeight = 70;
    leftContentArea.style.width = `${leftAreaWidth}%`;
    editorPane.style.height = `${editorHeight}%`;
    updateHorizontalSplitterValue();
    updateVerticalSplitterValue();
    if (persist) {
      try {
        localStorage.removeItem(storageKey);
      } catch (e) {
        log.warn('Failed to remove 3-pane layout sizes:', e);
      }
    }
    eventBus.emit('layout:changed', { layout: '3-pane-reset' });
  }

  return {
    container: mainContainer,
    getEditorPane: () => editorPane,
    getOutputPane: () => outputPane,
    getLeftContentArea: () => leftContentArea,
    getRightPane: () => rightPane,
    getVerticalSplitter: () => verticalSplitter,
    getHorizontalSplitter: () => horizontalSplitter,
    setRightPaneVisible(visible: boolean): void {
      rightPaneVisible = visible;
      rightPane.style.display = visible ? 'flex' : 'none';
      horizontalSplitter.style.display = visible ? '' : 'none';
      rightPaneExpandStrip.style.display = visible ? 'none' : 'flex';
      leftContentArea.style.width = visible ? `${leftAreaWidth}%` : '100%';
      updateHorizontalSplitterValue();
      window.dispatchEvent(new Event('resize'));
    },
    getRightPaneExpandStrip: () => rightPaneExpandStrip,
    getOutputPaneExpandStrip: () => outputPaneExpandStrip,
    isOutputPaneVisible: () => outputPaneVisible,
    isRightPaneVisible: () => rightPaneVisible,
    setOutputPaneVisible(visible: boolean): void {
      outputPaneVisible = visible;
      // Use 'flex' (not '') to restore — outputPane is repurposed as a flex
      // column tab container by main.ts, so '' would revert to block and
      // collapse the flex-based tab content areas to zero height.
      outputPane.style.display = visible ? 'flex' : 'none';
      verticalSplitter.style.display = visible ? '' : 'none';
      outputPaneExpandStrip.style.display = visible ? 'none' : 'flex';
      editorPane.style.height = visible ? `${editorHeight}%` : '100%';
      updateVerticalSplitterValue();
      window.dispatchEvent(new Event('resize'));
    },
    reset,
    dispose: () => {
      document.removeEventListener('mousemove', handleVerticalMouseMove);
      document.removeEventListener('mousemove', handleHorizontalMouseMove);
      document.removeEventListener('mouseup', handleVerticalMouseUp);
      document.removeEventListener('mouseup', handleHorizontalMouseUp);
      container.removeChild(mainContainer);
    },
    saveSizes,
    loadSizes,
  };
}
