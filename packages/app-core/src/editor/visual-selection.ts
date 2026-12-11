/**
 * Ordered, source-backed selection model for the 117 Visual workspace (T009).
 * Tracks an anchor for contiguous range selection and a set for toggled items,
 * plus keyboard focus movement. Items are identified by their index in the
 * ordered list the model is driven from.
 */

export class VisualSelection {
  private anchor: number | null = null;
  private selected = new Set<number>();

  /** Select a single index (clears any multi-selection). */
  select(index: number): void {
    this.anchor = index;
    this.selected = new Set([index]);
  }

  /** Shift+click: select the contiguous range from the anchor to `index`. */
  extend(index: number): void {
    if (this.anchor == null) {
      this.select(index);
      return;
    }
    const from = Math.min(this.anchor, index);
    const to = Math.max(this.anchor, index);
    const next = new Set<number>();
    for (let i = from; i <= to; i++) next.add(i);
    this.selected = next;
  }

  /** Ctrl/Cmd+click: toggle one index without disturbing the anchor. */
  toggle(index: number): void {
    this.anchor = index;
    if (this.selected.has(index)) this.selected.delete(index);
    else this.selected.add(index);
  }

  /**
   * Move a single-item selection by `delta` (arrow keys), clamped to `[min, max]`.
   * Returns the new index, or null when the selection is not a single item.
   */
  moveFocus(delta: number, min = 0, max = Number.POSITIVE_INFINITY): number | null {
    const indices = this.indices();
    if (indices.length !== 1) return null;
    const current = indices[0]!;
    const next = Math.min(max, Math.max(min, current + delta));
    this.select(next);
    return next;
  }

  clear(): void {
    this.anchor = null;
    this.selected.clear();
  }

  has(index: number): boolean {
    return this.selected.has(index);
  }

  /** Selected indices, ascending. */
  indices(): number[] {
    return [...this.selected].sort((a, b) => a - b);
  }

  get size(): number {
    return this.selected.size;
  }

  /** True when every gap between adjacent selected indices is exactly one. */
  get isContiguous(): boolean {
    const indices = this.indices();
    for (let i = 1; i < indices.length; i++) {
      if (indices[i] !== indices[i - 1]! + 1) return false;
    }
    return true;
  }
}
