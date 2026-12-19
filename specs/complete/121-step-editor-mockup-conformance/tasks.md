# Tasks: Step editor mockup conformance (Desktop)

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

## Phase 0: Cell vocabulary (blocks both stories)

- [x] T001 Cell CSS classes in `apps/desktop/src/renderer/src/styles.css` (`bb-stepcell` states, beat emphasis, `--bb-channel` fill, tie bar, rest glyph, selection/playhead/silence, FX chip), dark + light, values taken from `specs/global/mockups/vocab.css`
- [x] T002 Set `--bb-channel` per step row from `getChannelColor` (`apps/desktop/src/renderer/src/components/panels/DesktopTrackerPanel.tsx`; same source as the grid — no new palette) and extend `apps/desktop/tests/channel-color-conformance.test.ts` to the step cells

**Checkpoint**: classes exist and carry the FR-014 colour; no behaviour change yet.

## Phase 1: User Story 1 — cells read like the mockups (P1)

- [x] T010 [US1] Render Alone steps with the class vocabulary instead of inline styles; token-only cell content (`DesktopTrackerPanel.tsx`)
- [x] T011 [US1] Step-number ruler above the first row, aligned with the cell columns; remove the in-cell numbers; keep cell zoom (`SM/MD/LG`) and the wrap/scroll setting (118 T072) aligned (`DesktopTrackerPanel.tsx`, `styles.css`)
- [x] T012 [US1] FX chip on the cell (accent, title = full body, click opens the Effects dialog) replacing the corner `FX` button look; keep the INS chip (`DesktopTrackerPanel.tsx`)
- [x] T013 [US1] jsdom tests in `apps/desktop/tests/desktop-tracker-panel.test.ts`: classes per kind (note/sustain/rest/silence), beat emphasis, ruler numbers, selection/playhead, silence hatch

**Checkpoint**: side-by-side with mockup 03's *Alone* panel passes.

## Phase 2: User Story 2 — editor chrome (P1)

- [x] T020 [US2] Header title line: channel chip + pattern name + muted summary (`N steps · placement · linked ×N`), existing controls restyled into it; segmented `Alone | Together` scope control (ghosts stay removed, 120 D1) (`DesktopTrackerPanel.tsx`, `styles.css`)
- [x] T021 [US2] Row label column: channel chip only (pattern name + `editable` state in the header title line and the label tooltip) (`DesktopTrackerPanel.tsx`, `styles.css`)
- [x] T022 [US2] FX lane under the editable row: read-only full bodies per step (one chip per effect), aligned with the cells, click opens the Effects dialog; plus an INST lane showing the covering instrument per step with temp-inst `name×N` on the head (`DesktopTrackerPanel.tsx`, `styles.css`)
- [x] T023 [US2] Resize handle as the mockup's centred pill on the top border; FR-010 rules and keyboard resize unchanged (`DesktopTrackerPanel.tsx`, `styles.css`)
- [x] T024 [US2] jsdom tests: header summary, segmented scope, row label, FX lane bodies and alignment hooks
- [x] T025 [US2] Two-row header: `__row--title` (channel chip, pattern picker, muted summary, scope segment, context/status chips, Cell size zoom right-aligned via `__spacer` — the mockup grid-tools `Zoom` position) and `__row--actions` (+ New, audition segs, Hear on click, left-clustered so very wide windows never strand them at the far right), with controls raised to the mockup scale and unified to one 24px outer height across buttons/select/chips/segmented frames (radius 4px, segs tinted `surface-2` like the chips, hairline divider under the title row, action row indented 26px so `+` sits under the pattern select) so the two rows align visually (`DesktopTrackerPanel.tsx`, `styles.css`)
- [x] T026 [US2] Audition controls as two labelled segmented groups — `This pattern [▶|↻]` and `All channels [▶|↻]` (`__seg` + `__seg-label`, icon-only buttons) — instead of four flat look-alike buttons; all aria-labels and 118 T034 play/loop behaviour unchanged (`DesktopTrackerPanel.tsx`, `styles.css`)
- [x] T027 [US2] One splitter height for both edit scopes: unified `beatbax.tracker.height` storage key (legacy `.alone`/`.together` keys seed it), scope flips no longer resize the panel; with no pinned height yet, the first scope flip pins the current natural height so the flip itself never resizes; amends 117 FR-010 (`DesktopTrackerPanel.tsx`, `apps/desktop/tests/desktop-tracker-height.test.ts`)
- [x] T028 [US2] Step-editor prompts/messages as modal dialogs on the shared `TrackerDialogFrame` portal (backdrop + focus trap + Escape, mockup 15 convention): make-unique vs edit-all (`role="alertdialog"`, `tracker-make-unique-dialog`), expand-repeated, repeat-pass options, status/error notices — replacing the inline bars and their hardcoded colours (`DesktopTrackerPanel.tsx`, `DesktopTrackerDialogs.tsx`, `styles.css`, `apps/desktop/tests/desktop-tracker-panel.test.ts`; e2e dialog-button selectors moved from panel scope to `page` scope in `tests/e2e/tracker-all-channels.spec.ts` / `tracker-edit-refresh.spec.ts`, matching the existing portal convention)

**Checkpoint**: side-by-side with mockup 03's header and mockup 01's step editor passes.

## Phase 3: User Story 3 — Together vocabulary (P2)

- [x] T030 [US3] Render `DesktopSliceMatrix.tsx` cells with the same class vocabulary; `--readonly` desaturation for other channels; keep every existing `aria-label`/`data-*` hook
- [x] T031 [US3] `↻` restart markers where a repeat pass starts; hatch repeat passes (`DesktopSliceMatrix.tsx`, `styles.css`). QA 2026-12-16: the `continues N more` cut marker was dropped (low value); slice cells now fill their zoom grid track via `--bb-cell-w/--bb-cell-h` on the matrix root
- [x] T032 [US3] Tests in `apps/desktop/tests/desktop-tracker-scope.test.ts`: repeat hatch + restart marker positions, no-continues-marker + zoom sizing vars, read-only class

**Checkpoint**: side-by-side with mockup 03's *Together* panel passes; `desktop-tracker-scope` suite green.

## Polish

- [x] T900 Update `docs/features/visual-composition-workspace.md` (step editor section describes the mockup presentation) and `docs/qa/visual-composition-workspace.md` (side-by-side review rows per SC-001)
- [x] T901 Record any vocabulary wording change in `specs/global/ui-vocabulary.md` (step cell, markers) and cross-link 121 from 117 SC-005
- [x] T904 Drive-by fix (PR #309 review): ephemeral range previews with transport loop on and no `passSourceProvider` now repeat the preview window instead of clearing the range and continuing whole-song (`packages/app-core/src/playback/playback-manager.ts`; regression test in `packages/app-core/tests/playback-pass-reresolve.test.ts`)
- [x] T905 Drive-by fix (PR #309 review): first scope flip pins the pre-switch panel height (last rendered height kept in a ref), so a taller Together matrix no longer enlarges and persists the panel on the first Alone→Together switch (`DesktopTrackerPanel.tsx`; regression test in `apps/desktop/tests/desktop-tracker-height.test.ts`)
- [x] T902 Run `apps/desktop` e2e (`npm run test:e2e`) before merge; confirm `editing-mode.spec.ts` selectors still resolve — desktop build passes; Playwright Electron launch is blocked in the agent sandbox (`electron.exe: bad option`), so e2e must be re-run in CI/dev machine
- [x] T903 Move this folder to `specs/complete/121-step-editor-mockup-conformance/` and update `specs/STATUS.md` when shipped
