/**
 * Pattern grid panel visibility rules (feature flag + panel preference).
 */

import type { ClientCapabilities } from '../client-profile.js';
import { isFeatureEnabled, FeatureFlag } from './feature-flags.js';
import { storage, StorageKey } from './local-storage.js';

/** True when the Pattern Grid is allowed by the client profile (and feature flag when required). */
export function isPatternGridAllowed(capabilities: ClientCapabilities): boolean {
  if (!capabilities.patternGrid) return false;
  if (!capabilities.patternGridBehindFlag) return true;
  return isFeatureEnabled(FeatureFlag.PATTERN_GRID);
}

/**
 * Whether the pattern grid should be visible after startup.
 * Defaults to visible when the feature is on unless `panel.pattern-grid` is `false`.
 */
export function shouldShowPatternGrid(capabilities: ClientCapabilities): boolean {
  if (!isPatternGridAllowed(capabilities)) return false;
  const raw = storage.get(StorageKey.PANEL_VIS_PATTERN_GRID);
  if (raw === 'false') return false;
  return true;
}

/**
 * Whether the Pattern Tracker should be open after startup.
 * Closed until the author opens it; that choice is remembered.
 */
export function shouldShowPatternTracker(capabilities: ClientCapabilities): boolean {
  if (!isPatternGridAllowed(capabilities)) return false;
  return storage.get(StorageKey.PANEL_VIS_PATTERN_TRACKER) === 'true';
}
