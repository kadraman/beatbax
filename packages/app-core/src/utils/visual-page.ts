/**
 * Visual Mode pages (spec 117). Shared with FM-1 in this order.
 */

import { storage, StorageKey } from '../utils/local-storage.js';

export const VISUAL_PAGES = ['song', 'sequence', 'pattern', 'instrument', 'mix'] as const;

export type VisualPage = (typeof VISUAL_PAGES)[number];

export const VISUAL_PAGE_LABELS: Record<VisualPage, string> = {
  song: 'Song',
  sequence: 'Sequence',
  pattern: 'Pattern',
  instrument: 'Instrument',
  mix: 'Mix',
};

export const VISUAL_PAGE_DEFAULT: VisualPage = 'sequence';

export function normalizeVisualPage(value: unknown): VisualPage {
  return (VISUAL_PAGES as readonly string[]).includes(String(value)) ? value as VisualPage : VISUAL_PAGE_DEFAULT;
}

/** A stable, sanitised key for the current document (untitled falls back to 'untitled'). */
export function visualPageDocumentKey(path: string | null | undefined): string {
  const trimmed = (path ?? '').trim();
  if (!trimmed) return 'untitled';
  // Avoid raw path separators and characters that make the storage key fragile.
  return trimmed.replace(/[^A-Za-z0-9._-]+/g, '_');
}

function pageStorageKey(docKey: string): string {
  return `${StorageKey.VISUAL_PAGE}.${docKey}`;
}

export function readVisualPage(docKey: string): VisualPage {
  return normalizeVisualPage(storage.get(pageStorageKey(docKey)));
}

export function writeVisualPage(docKey: string, page: VisualPage): void {
  storage.set(pageStorageKey(docKey), normalizeVisualPage(page));
}
