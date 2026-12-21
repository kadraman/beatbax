/**
 * Progressively hide lower-priority transport controls until the main
 * cluster fits the available width. Volume stays pinned outside `.bb-transport__main`.
 *
 * Sets `data-fit-level` on the transport root (0–maxLevel). Matching CSS hides
 * priority-classed elements when the level is ≥ their priority.
 */
export interface TransportBarFitOptions {
  /** Highest fit level to raise. Default 5 (legacy rack); the desktop strip uses 3. */
  maxLevel?: number;
}

export function attachTransportBarFit(
  transportEl: HTMLElement,
  options: TransportBarFitOptions = {},
): () => void {
  const maxLevel = Math.max(0, Math.min(5, options.maxLevel ?? 5));
  const main = transportEl.querySelector<HTMLElement>('.bb-transport__main');
  if (!main) return () => {};

  // The transport may not shrink with its slot (flex-shrink: 0) — then it
  // overflows the PARENT, which clips it, while its own scrollWidth still
  // equals clientWidth. Observe the parent too and treat parent-level
  // clipping as overflow, or the fit level gets stuck at 0.
  const parent = transportEl.parentElement;

  let raf = 0;

  const overflows = (): boolean =>
    main.scrollWidth > main.clientWidth + 1
    || transportEl.scrollWidth > transportEl.clientWidth + 1
    || (parent != null && transportEl.getBoundingClientRect().width > parent.clientWidth + 1);

  const measure = (): void => {
    raf = 0;
    // Skip until laid out — a 0-width pass would collapse everything to level 5.
    if (main.clientWidth === 0 || transportEl.clientWidth === 0) return;

    let level = 0;
    transportEl.dataset.fitLevel = '0';
    // Force layout after clearing so scrollWidth reflects the full control set.
    void main.offsetWidth;
    while (level < maxLevel && overflows()) {
      level += 1;
      transportEl.dataset.fitLevel = String(level);
      void main.offsetWidth;
    }
  };

  const schedule = (): void => {
    if (raf) return;
    raf = requestAnimationFrame(measure);
  };

  const ro = new ResizeObserver(schedule);
  ro.observe(transportEl);
  ro.observe(main);
  if (parent) ro.observe(parent);

  const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
  void fonts?.ready?.then(schedule);
  schedule();

  return () => {
    ro.disconnect();
    if (raf) cancelAnimationFrame(raf);
    delete transportEl.dataset.fitLevel;
  };
}
