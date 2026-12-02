/**
 * Free pattern-name allocation for New Pattern and Clone Unique.
 */

import { seqTokenBase } from './preview-channel-resolve.js';

export function identifierStem(raw: string): string | null {
  const cleaned = raw.trim().replace(/[^A-Za-z0-9_-]/g, '').replace(/^[^A-Za-z_]+/, '');
  if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(cleaned)) return null;
  return cleaned;
}

/** Stem used before `_pat`: `lead_pat`, `lead2_pat`, `lead_alt_pat`, or `phrase_a`. */
export function patternNameStem(name: string): string | null {
  const base = seqTokenBase(name);
  if (!base) return null;
  if (base.endsWith('_pat')) {
    const stem = base.slice(0, -4).replace(/_alt$/i, '').replace(/\d+$/, '').replace(/_+$/, '');
    return identifierStem(stem);
  }
  const stem = base.replace(/_alt$/i, '').replace(/_[a-z]$/i, '').replace(/\d+$/, '').replace(/_+$/, '');
  return identifierStem(stem);
}

/** First free `stem_pat`, then `stem2_pat`, `stem3_pat`, … */
export function suggestPatternName(stem: string, existing: Iterable<string>): string {
  const taken = new Set(existing);
  const base = `${stem}_pat`;
  if (!taken.has(base)) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${stem}${n}_pat`;
    if (!taken.has(candidate)) return candidate;
  }
  // Keep searching past the compact numeric forms; never return a taken name.
  for (let n = taken.size; ; n++) {
    const candidate = `${stem}_${n}_pat`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Suggest a free clone name for an existing pattern (`melody_pat` → `melody2_pat`). */
export function suggestClonePatternName(fromName: string, existing: Iterable<string>): string {
  const stem = patternNameStem(fromName) ?? identifierStem(fromName) ?? 'pat';
  return suggestPatternName(stem, existing);
}
