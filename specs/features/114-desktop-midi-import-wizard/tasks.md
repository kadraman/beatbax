# Tasks: Desktop MIDI import wizard

**Input**: [spec.md](spec.md), [plan.md](plan.md)

## Phase 0: Foundation

- [x] T001 Author `specs/features/114-desktop-midi-import-wizard/{spec,plan,tasks}.md` and index in `specs/STATUS.md`

**Checkpoint**: feature folder reviewable.

## Phase 1: Wizard UI (US1, US2)

- [x] T010 [US1] [US2] Rewrite `apps/desktop/src/renderer/src/components/shell/MidiImportDialog.tsx` as three steps with arrangement cards and quiet source badges
- [x] T011 [P] [US1] Update `apps/desktop/src/renderer/src/styles.css` `.bb-midi-import*` for steps, cards, banner, badges

**Checkpoint**: wizard opens and converts locally.

## Phase 2: Docs and e2e

- [x] T020 [US1] Update HelpPanel MIDI blurb in `apps/desktop/src/renderer/src/components/panels/HelpPanel.tsx`
- [x] T021 [US1] [US2] Adapt `apps/desktop/tests/e2e/midi-import.spec.ts` for Next/Back and badges

## Polish

- [x] T900 Note Desktop wizard steps in `docs/features/midi-importer.md` if the Desktop paragraph exists
- [x] T902 UX polish: Import → MIDI (no ellipsis); Required badge; drop user badge; section-bars select; copy rewrite; five-step Results after Confirm
- [ ] T901 When shipped: move folder to `specs/complete/114-desktop-midi-import-wizard/` and update `specs/STATUS.md`
