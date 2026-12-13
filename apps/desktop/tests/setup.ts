/**
 * Jest setup (jsdom): stub canvas 2D context. jsdom does not implement
 * HTMLCanvasElement.getContext and logs "Not implemented" console.error noise
 * when components (e.g. DesktopInstrumentEditor waveform previews) render a
 * canvas in tests. Returning null is what the components already handle.
 */
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = function getContext(): null {
    return null;
  } as typeof HTMLCanvasElement.prototype.getContext;
}
