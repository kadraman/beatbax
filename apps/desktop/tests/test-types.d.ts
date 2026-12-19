/// <reference path="../src/renderer/src/env.d.ts" />
// Pull the Window augmentation (window.electronAPI) into every ts-jest
// program that includes this file, so diagnostics never depend on which test
// file happened to reference env.d.ts first (stale-cache TS2339).

declare module '@beatbax/engine/util/logger' {
  export function createLogger(_name: string): {
    debug: (...args: unknown[]) => void;
    warn: (...args: unknown[]) => void;
    error: (...args: unknown[]) => void;
  };
}
