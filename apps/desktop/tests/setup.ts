import { MessageChannel } from 'node:worker_threads';
import { TextDecoder, TextEncoder } from 'node:util';

/**
 * Jest setup (jsdom): stubs for APIs jsdom does not implement.
 * - canvas getContext: silences "Not implemented" noise from components that
 *   render preview canvases (e.g. DesktopInstrumentEditor).
 * - ResizeObserver / matchMedia: required by Base UI primitives (feature 122).
 */
if (typeof HTMLCanvasElement !== 'undefined') {
  HTMLCanvasElement.prototype.getContext = function getContext(): null {
    return null;
  } as typeof HTMLCanvasElement.prototype.getContext;
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  (globalThis as Record<string, unknown>).ResizeObserver = ResizeObserverStub;
}

if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

// react-dom/server (browser build) needs MessageChannel + TextEncoder, which jsdom lacks.
if (typeof globalThis.MessageChannel === 'undefined') {
  (globalThis as Record<string, unknown>).MessageChannel = MessageChannel;
}
if (typeof globalThis.TextEncoder === 'undefined') {
  (globalThis as Record<string, unknown>).TextEncoder = TextEncoder;
  (globalThis as Record<string, unknown>).TextDecoder = TextDecoder;
}
