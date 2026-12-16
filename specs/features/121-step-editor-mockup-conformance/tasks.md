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

**Checkpoint**: side-by-side with mockup 03's header and mockup 01's step editor passes.

## Phase 3: User Story 3 — Together vocabulary (P2)

- [x] T030 [US3] Render `DesktopSliceMatrix.tsx` cells with the same class vocabulary; `--readonly` desaturation for other channels; keep every existing `aria-label`/`data-*` hook
- [x] T031 [US3] `↻` restart markers where a repeat pass starts; hatch repeat passes (`DesktopSliceMatrix.tsx`, `styles.css`). QA 2026-12-16: the `continues N more` cut marker was dropped (low value); slice cells now fill their zoom grid track via `--bb-cell-w/--bb-cell-h` on the matrix root
- [x] T032 [US3] Tests in `apps/desktop/tests/desktop-tracker-scope.test.ts`: repeat hatch + restart marker positions, no-continues-marker + zoom sizing vars, read-only class

**Checkpoint**: side-by-side with mockup 03's *Together* panel passes; `desktop-tracker-scope` suite green.

## Polish

- [x] T900 Update `docs/features/visual-composition-workspace.md` (step editor section describes the mockup presentation) and `docs/qa/visual-composition-workspace.md` (side-by-side review rows per SC-001)
- [x] T901 Record any vocabulary wording change in `specs/global/ui-vocabulary.md` (step cell, markers) and cross-link 121 from 117 SC-005
- [ ] T902 Run `apps/desktop` e2e (`npm run test:e2e`) before merge; confirm `editing-mode.spec.ts` selectors still resolve
- [ ] T903 Move this folder to `specs/complete/121-step-editor-mockup-conformance/` and update `specs/STATUS.md` when shipped
