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

// react-dom/server (browser build) and the react-dom/client scheduler expect
// MessageChannel + TextEncoder, which jsdom lacks. The MessageChannel stub is
// pure JS on purpose: node:worker_threads ports keep the event loop alive, so
// jest would finish its tests but never exit (CI hang). Both consumers only
// use port1.onmessage + port2.postMessage, delivered here on a microtask.
class MessagePortStub {
  onmessage: ((event: { data: unknown }) => void) | null = null;
  remote: MessagePortStub | null = null;
  postMessage(data: unknown): void {
    const remote = this.remote;
    if (remote) queueMicrotask(() => { if (remote.onmessage) remote.onmessage({ data }); });
  }
  start(): void {}
  close(): void {
    this.remote = null;
    this.onmessage = null;
  }
}
class MessageChannelStub {
  port1: MessagePortStub;
  port2: MessagePortStub;
  constructor() {
    const port1 = new MessagePortStub();
    const port2 = new MessagePortStub();
    port1.remote = port2;
    port2.remote = port1;
    this.port1 = port1;
    this.port2 = port2;
  }
}
if (typeof globalThis.MessageChannel === 'undefined') {
  (globalThis as Record<string, unknown>).MessageChannel = MessageChannelStub;
}

// react-dom/server (browser build) needs TextEncoder, which jsdom lacks.
if (typeof globalThis.TextEncoder === 'undefined') {
  (globalThis as Record<string, unknown>).TextEncoder = TextEncoder;
  (globalThis as Record<string, unknown>).TextDecoder = TextDecoder;
}
