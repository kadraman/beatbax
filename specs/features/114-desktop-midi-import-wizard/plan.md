# Implementation Plan: Desktop MIDI import wizard

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-05 | **Branch**: current Desktop MIDI work branch

## Summary

Rework `MidiImportDialog` into a five-step wizard (File & chip → Song shape → Timing → Confirm → Results) with arrangement cards, quieter source badges (config / last used only), tracker-style Required on Chip, section-bars select, and a post-import Results step. Keep `resolveMidiDialogFields` / `buildMidiConvertArgs` precedence; change only presentation. Confirm import is a plain button so Next→primary swaps cannot submit early. App loads the document on Confirm but closes the dialog only on Done.

## Technical context

- **Packages / surfaces**: `apps/desktop` (renderer dialog + CSS + Help + e2e + menus)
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

- `apps/desktop/src/renderer/src/components/shell/MidiImportDialog.tsx` — stepped UI + Results
- `apps/desktop/src/renderer/src/App.tsx` — import loads document without closing; Done closes
- `apps/desktop/src/renderer/src/styles.css` — `.bb-midi-import*` step indicator, cards, badges, Results
- `apps/desktop/src/main/menu.ts` / `menu-bar.ts` — Import → MIDI (no ellipsis)
- `apps/desktop/src/renderer/src/components/panels/HelpPanel.tsx` — wizard wording
- `apps/desktop/tests/e2e/midi-import.spec.ts` — Confirm → Results → Done
- `packages/app-core/src/import/midi-import-options.ts` — unchanged precedence

## Implementation

### Desktop / web UI changes

1. Step state `1 | 2 | 3 | 4 | 5`; footer Cancel / Back / Next | Confirm Import | Done.
2. Step 1: config banner, chip + Required badge, Tracks details (lazy inspect).
3. Step 2: arrangement radio-cards; section bars select; title.
4. Step 3: quantize (human labels), grid, fail-on-errors, annotate.
5. Step 4: review; Confirm import runs convert.
6. Step 5: Results summary / diagnostics / recommendations; Done closes.
7. Source badge: omit `default` and `user`; map `config` → “from config”, `remembered` → “last used”.

### Documentation updates

- HelpPanel Import MIDI blurb; `docs/features/midi-importer.md` Desktop section; QA checklist; STATUS / ROADMAP.

## Testing strategy

- e2e: Confirm → Results → Done; convert failure stays on Confirm; menu label MIDI; badges omit “you changed this”.
