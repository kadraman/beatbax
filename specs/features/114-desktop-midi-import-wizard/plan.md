# Implementation Plan: Desktop MIDI import wizard

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-04 | **Branch**: current Desktop MIDI work branch

## Summary

Rework `MidiImportDialog` into a four-step wizard (File & chip → Song shape → Timing → Confirm) with arrangement cards and quieter source badges. Keep `resolveMidiDialogFields` / `buildMidiConvertArgs` precedence; change only presentation. Confirm import is a plain button so Next→primary swaps cannot submit early.

## Technical context

- **Packages / surfaces**: `apps/desktop` (renderer dialog + CSS + Help + e2e)
- **Language**: TypeScript (strict), React
- **Testing**: Desktop Jest / Playwright e2e `midi-import.spec.ts`
- **Client profile**: desktop-full
- **Performance / constraints**: N/A (modal UI)

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior
- [x] AST / ISM / scheduler / expansion impact identified (or N/A)
- [x] Plugins remain isolated; core does not gain plugin dependencies
- [x] Determinism and compatibility preserved (or migration documented)
- [x] Tests planned for new behavior

## Project structure

- `apps/desktop/src/renderer/src/components/shell/MidiImportDialog.tsx` — stepped UI
- `apps/desktop/src/renderer/src/styles.css` — `.bb-midi-import*` step indicator, cards, badges
- `apps/desktop/src/renderer/src/components/panels/HelpPanel.tsx` — wizard wording
- `apps/desktop/tests/e2e/midi-import.spec.ts` — step navigation
- `packages/app-core/src/import/midi-import-options.ts` — unchanged precedence (optional helper to map source → badge label)

## Implementation

### Desktop / web UI changes

1. Step state `1 | 2 | 3`; footer Cancel / Back / Next|Import.
2. Step 1: config banner, chip, Tracks details.
3. Step 2: arrangement radio-cards; section bars; title.
4. Step 3: quantize, grid, fail-on-errors, annotate; summary; submit.
5. Source badge: omit `default`; map `user` → “you changed this”, `config` → “from config”, `remembered` → “last used”.

### Documentation updates

- HelpPanel Import MIDI blurb; optional one-line note in `docs/features/midi-importer.md` Desktop section.

## Testing strategy

### Integration tests

- Adapt Playwright e2e: select chip → Next → arrangement → Next → Import; config badges; Clear.

### Manual / QA

- Companion config file; Beginner Mode warning visible on card.
