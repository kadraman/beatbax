/**
 * Splitter ARIA value: aria-valuenow must be derived from the actual pane
 * ratio — after layout restoration from localStorage, constrained arrow-key
 * resizing, and pointer dragging — not from an accumulated local counter.
 */

import { createLayout, createThreePaneLayout } from '../src/renderer/src/components/shell/layout';

function rect(width: number, height: number): DOMRect {
  return {
    width, height, left: 0, top: 0, right: width, bottom: height, x: 0, y: 0,
    toJSON: () => ({}),
  } as DOMRect;
}

function makeContainer(): HTMLElement {
  const el = document.createElement('div');
  document.body.appendChild(el);
  return el;
}

describe('splitter aria-valuenow tracks the actual pane ratio', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('createLayout: restored size, constrained arrows, and drag all update aria-valuenow', () => {
    localStorage.setItem('test-layout', JSON.stringify({ editor: 30, output: 70 }));
    const layout = createLayout({
      container: makeContainer(),
      editorSize: 70,
      minSize: 100,
      persist: true,
      storageKey: 'test-layout',
    });
    // Splitter is the middle child of the split container.
    const splitter = layout.container.children[1] as HTMLElement;

    // Restored layout (30%), not the hard-coded initial 50.
    expect(splitter.getAttribute('aria-valuenow')).toBe('30');

    // jsdom has no layout: give the split container a 1000px width so the
    // minSize=100 constraint clamps at 10%..90%.
    layout.container.getBoundingClientRect = () => rect(1000, 500);

    // ArrowRight from 30 → 32.
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('32');

    // Constrained: set editor to 89, Shift+ArrowRight (+10) clamps to 90.
    localStorage.setItem('test-layout', JSON.stringify({ editor: 89, output: 11 }));
    layout.loadSizes();
    expect(splitter.getAttribute('aria-valuenow')).toBe('89');
    splitter.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', shiftKey: true, bubbles: true }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('90');
    expect(layout.getEditorPane().style.width).toBe('90%');

    // Pointer drag to 40%.
    splitter.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 400, clientY: 0 }));
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('40');
    expect(layout.getEditorPane().style.width).toBe('40%');

    // Drag below the 10% minimum is rejected; value stays at the last valid ratio.
    splitter.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    document.dispatchEvent(new MouseEvent('mousemove', { clientX: 50, clientY: 0 }));
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    expect(splitter.getAttribute('aria-valuenow')).toBe('40');

    layout.dispose();
  });

  it('createThreePaneLayout: both splitters report their restored ratios', () => {
    localStorage.setItem('beatbax-layout-3pane', JSON.stringify({ leftArea: 60, editor: 50 }));
    const layout = createThreePaneLayout({ container: makeContainer(), minSize: 100, persist: true });
    expect(layout.getHorizontalSplitter().getAttribute('aria-valuenow')).toBe('60');
    expect(layout.getVerticalSplitter().getAttribute('aria-valuenow')).toBe('50');
    layout.dispose();
  });
});
