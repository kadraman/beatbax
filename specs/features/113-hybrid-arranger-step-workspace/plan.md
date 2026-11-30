# Implementation Plan: Hybrid song arranger and multi-channel step workspace

**Spec**: [spec.md](spec.md) | **Date**: 2026-11-29 | **Branch**: `feat/113-hybrid-arranger-step-workspace`

## Summary

Build on Spec 105’s writeback and Pattern Grid ↔ Tracker tether to deliver a unified horizontal song arranger + multi-channel step workspace. Add pure source-rewrite helpers in `packages/app-core` for slot-level pattern assembly (`clonePatternSlot`, `swapSequenceItem`, `insertSequenceItem`) and `section`/`form` arrangement (`moveFormSection`, `duplicateFormSection`, `deleteFormSection`, `cloneSectionInForm`), plus a pure multi-channel slice projector (`projectSliceStepMatrix`) that maps an arrangement window `[startStep, endStep)` onto aligned per-channel step rows with primary/ghost/read-only cell provenance. Host the Pattern Bank, block Swap/Clone/Insert menus, `form` grips, and `1 Lane` / `All Channels` tracker mode in `apps/desktop`.

## Technical context

- **Packages / surfaces**: `packages/app-core`, `apps/desktop`, `docs/`
- **Language**: TypeScript, ESM
- **Testing**: Jest (`npm test`) for pure `app-core` writeback/projection and Desktop React panel tests; Playwright e2e for end-to-end Desktop round-trip
- **Client profile**: `desktop-full` for UI; pure model/writeback in `packages/app-core`
- **Performance / constraints**: Minimal span edits via `applyUndoableReplace` + immediate `parseNow`; one Monaco undo step per user action

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — all rewrites emit existing `pat`, `seq`, `channel`, `section`, and `form` syntax (`specs/global/language.md`, `008`)
- [x] AST / ISM / scheduler / expansion impact identified (or N/A) — N/A; zero changes to parser grammar, AST node shapes, `expandComposition`, ISM, or audio scheduler
- [x] Plugins remain isolated; core does not gain plugin dependencies — channel rows derive from resolved song channels and UI channel metadata tokens without chip-specific coupling
- [x] Determinism and compatibility preserved (or migration documented) — viewing never mutates source; compact `seq` / `section` rewrites reuse 105’s explicit flatten confirmation; `:rev` / `:rot` slice rows are read-only so step indices are never mis-mapped
- [x] Tests planned for new behavior — unit coverage in `packages/app-core/tests/` for every writeback and slice-projection edge case before Desktop UI wiring

**Exceptions**: none

## Project structure

### `packages/app-core` (platform-agnostic model & writeback)

- `packages/app-core/src/editor/sequence-editor-writeback.ts` — add `swapSequenceItem`, `insertSequenceItem`, and `clonePatternSlot` (composing `suggestPatternName` + `pat` copy + single-slot swap)
- `packages/app-core/src/editor/section-form-writeback.ts` (new) — `inspectFormTarget`, `moveFormSection`, `duplicateFormSection`, `deleteFormSection`, `cloneSectionInForm`, and `section` role-line item `move` / `swap` / `insert` / `delete` / `clone` (sharing Beginner `use` → block conversion with `tracker-new-pattern.ts`)
- `packages/app-core/src/editor/slice-step-matrix.ts` (new) — `projectSliceStepMatrix(source, song, ast, window)`: maps `[startStep, endStep)` across channels into aligned step cells with `{ patName, localStep, passIndex, isGhostRepeat, transforms, readOnlyReason }`
- `packages/app-core/tests/section-form-writeback.test.ts`, `packages/app-core/tests/slice-step-matrix.test.ts` (new), plus additions to `sequence-editor-writeback.test.ts`

### `apps/desktop` (Desktop UI)

- `apps/desktop/src/renderer/src/components/panels/DesktopPatternGrid.tsx` — collapsible **Pattern Bank** strip (with `Unused` filter/badge + click/insert), selected-block **Swap ▾** / **Clone Unique** / **+ Insert** controls, and `Form` section header arrangement controls
- `apps/desktop/src/renderer/src/components/panels/DesktopTrackerPanel.tsx` — header **Clone Unique** shortcut when `usageCount > 1`, **`1 Lane` / `All Channels`** toggle, stacked multi-channel step matrix with channel mute/solo dots, ghost-cell action popover, and row-click pattern switching
- `apps/desktop/src/renderer/src/lib/desktop-workspace.ts` — pass resolved `song` alongside `ast` into tracker slice projection and wire Pattern Bank / Clone Unique selection handoff

## Implementation

### AST changes

None.

### Parser / grammar changes

None. `section` and `form` spans already exist on `ast.sections` and `ast.forms` (`spec 008`).

### CLI changes

N/A.

### Desktop / web UI changes

Desktop (`apps/desktop`) only. No changes to `apps/web-ui`.

### Export changes

N/A.

### Documentation updates

- Update `docs/features/tracker-pattern-editor.md` (or split out `docs/features/song-arranger-workspace.md` and cross-link) covering Clone Unique, Swap/Insert, Pattern Bank, `section`/`form` arrangement, and All-Channels slice editing.

## Testing strategy

### Unit tests

- `clonePatternSlot` on classic `seq`, `channel`, and `section` role lines (preserving `:oct(-1)`, handling compact `pat*4` with flatten flag, single combined source edit)
- `swapSequenceItem` and `insertSequenceItem` across `seq`, `channel`, and `section` (including Beginner `use` → block rewrite)
- `form` section `move`, `duplicate`, `delete` (refusing last section), and `cloneSectionInForm` preserving `,` vs `>` separators and comments
- `projectSliceStepMatrix` alignment across 4–5 channels: exact 16-step match, 4-step pattern repeated ×4 (`isGhostRepeat` on passes 1–3), `:oct(-1)` transform badge, `:rev`/`:rot` read-only protection, and mismatched channel tail markers
- Desktop component tests for Pattern Bank, Clone Unique handoff, and All-Channels row switching

### Integration tests

- Playwright e2e in `apps/desktop/tests/e2e/`: clone a repeated block, edit it in All-Channels view, verify `.bax` buffer and single-step Monaco Undo

### Manual / QA

- Verify ruler seek/loop (`014`) and zoom (`100`) remain unaffected with Pattern Bank open
- Verify **Hear on click** and **Slice** playback playhead tracking across stacked rows in All-Channels mode

## Migration and compatibility

100% backward-compatible with all existing `.bax` files. Viewing a song in Pattern Bank or All-Channels slice mode never rewrites source text.

## Open implementation questions

- **Ghost-cell click behavior**: Default to a compact inline popover offering **Edit primary step (updates all repeats)** vs **Clone Unique for this slot**, avoiding both accidental song-wide edits and unrequested sequence expansion.
