/**
 * instrument-session.store — the ONE shared instrument editing session
 * (spec 118 T043a). The Visual Instrument page, the Code modal and the
 * step-editor knob bar all read this state; the single DesktopInstrumentEditor
 * instance syncs into it, so every surface sees the same selection, draft,
 * baseline and Live flag. Writes from other surfaces go through the
 * `instrument-editor:patch` event, which the editor applies with its normal
 * draft → (Live ? commit : hold) → Apply flow (spec 099).
 */

import { atom } from 'nanostores';
import type { InstrumentNode, ValidationError } from '@beatbax/engine';
import { storage, StorageKey } from '../utils/local-storage.js';

/** Live edit flag, persisted like the other editor preferences (spec 099). */
function persistedBool(key: string, defaultVal: boolean) {
  const stored = storage.get(key);
  const initial = stored !== undefined ? stored === 'true' : defaultVal;
  const a = atom<boolean>(initial);
  let first = true;
  a.subscribe((v) => { if (first) { first = false; return; } storage.set(key, v ? 'true' : 'false'); });
  return a;
}

export const instrumentSessionAst = atom<unknown>(null);
export const instrumentSessionSelected = atom<string | null>(null);
export const instrumentSessionDraft = atom<InstrumentNode | null>(null);
export const instrumentSessionBaseline = atom<InstrumentNode | null>(null);
export const instrumentSessionErrors = atom<ValidationError[]>([]);
export const instrumentSessionLive = persistedBool(StorageKey.INSTRUMENT_EDITOR_LIVE_EDIT, true);
