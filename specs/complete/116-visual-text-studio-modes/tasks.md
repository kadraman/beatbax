# Tasks: Visual and Code studio modes

**Input**: [spec.md](spec.md), [plan.md](plan.md)

**Format**: `- [ ] Tnnn [P?] [USn?] Description` with **exact repo paths**.

## Phase 0: Foundation (blocks stories)

- [x] T001 [P] Add `StorageKey.EDITING_MODE` in `packages/app-core/src/utils/local-storage.ts` and `settingEditingMode` + `SECTION_KEYS.general` entry in `packages/app-core/src/stores/settings.store.ts`
- [x] T002 [P] Add `view.setEditingModeVisual` / `view.setEditingModeCode` to `packages/app-core/src/shortcuts/types.ts` and `packages/app-core/src/shortcuts/catalog.ts`
- [x] T003 [P] Extend `MenuAction` in `apps/desktop/src/shared/electron-api.ts` and checkable actions in `apps/desktop/src/shared/native-menu-checks.ts`
- [x] T004 [P] Add `setAllChannels(on: boolean)` to `DesktopTrackerPanelHandle` in `apps/desktop/src/renderer/src/components/panels/DesktopTrackerPanel.tsx` (React + outer handle queue)

**Checkpoint**: setting, shortcuts, menu action types, and tracker API ready.

## Phase 1: User Story 1 — Switch modes (P1)

- [x] T010 [US1] Implement `applyEditingMode` in `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`
- [x] T011 [US1] Wire `dispatchMenuAction`, native menu checks, and startup apply from `settingEditingMode` in `apps/desktop/src/renderer/src/lib/desktop-workspace.ts`
- [x] T012 [P] [US1] Add View menu items in `apps/desktop/src/main/menu.ts` and `apps/desktop/src/renderer/src/components/shell/menu-bar.ts`
- [x] T013 [P] [US1] Add Visual | Code control in `apps/desktop/src/renderer/src/components/workspace/DesktopToolbar.tsx`
- [x] T014 [P] [US1] Add `.bb-mode-visual` layout rules in `apps/desktop/src/renderer/src/styles.css`
- [x] T015 [US1] Register shortcut handlers in `apps/desktop/src/renderer/src/lib/register-shortcuts.ts`

## Phase 1b: Visual default, Code rename, availability (US1, US3)

- [x] T030 [US1] Rename Text → Code (`'visual' | 'code'`, legacy `text` → `code`) across app-core, menus, toolbar, shortcuts, event bus
- [x] T031 [US1] Default to Visual in `packages/app-core/src/utils/editing-mode.ts`; Desktop stores `PATTERN_GRID` as enabled at startup in `desktop-workspace.ts` (superseded by T045, which covers both retired flags)
- [x] T032 [US1] Hide Pattern Grid / Tracker in Code; disable their View / Panels toggles in Code (`menu-bar.ts`, `panels-menu.ts`, native checks)
- [x] T033 [US1] Hide Wrap / Fold in Visual in `DesktopToolbar.tsx`
- [x] T034 [US1] Settings → General → Workspace → Editing mode in `apps/desktop/src/renderer/src/components/settings/general.tsx`; remove "Show pattern grid" and the Features "Pattern grid" entry (`features.tsx`)
- [x] T035 [US3] Cross-mode switches: CodeLens Edit (selects the pattern's first grid block) and Grid/Tracker toggles → Visual; "Go to code", Find, Replace, Command Palette → Code

## Phase 1c: Code-only panels, Fullscreen Visualizer, per-mode mixer (US1, US4)

- [x] T040 [US1] Hide editor, Problems/Output and right dock in Visual via CSS (`styles.css`, class hooks in `components/shell/layout.ts`); remove right-pane collapse/restore from `applyEditingMode`
- [x] T041 [US1] `isCodeOnlyPanel` / `isVisualOnlyPanel` in `packages/app-core/src/utils/editing-mode.ts`; switch to Code from `panel:toggled`, `panelMenuBridge.toggle`, Help / Output / Problems shortcuts, and in-window menu Find / Replace / Command Palette / AI (`desktop-menu-bar.ts`, `register-shortcuts.ts`)
- [x] T042 [US4] Visualizer handle `togglePerformanceOrFullscreen` / `exitPerformanceMode` / `onPerformanceModeChange`; lift into `#bb-viz-overlay-host` while active (`DesktopSongVisualizer.tsx`, `desktop-workspace.ts`)
- [x] T047 [US1] Move the Visual | Code switch to the centre of the title bar (`#bb-title-bar-center`, portal from the toolbar); add `view.toggleEditingMode` (F4)
- [x] T048 Toolbar fits narrow windows: `data-density` `full` → `compact` (icons only, export names kept) → `tight` (Export ▾ menu), chosen by measured overflow
- [x] T043 [US4] `view.toggleFullscreenVisualizer` (F11) in the shortcut catalog; toolbar button `#tb-fullscreen-viz`; View menu items (`main/menu.ts`, `menu-bar.ts`); window fullscreen → Shift+F11 off macOS
- [x] T044 [US1] Per-mode channel mixer visibility (`StorageKey.PANEL_VIS_CHANNEL_MIXER_VISUAL` / `_CODE`)
- [x] T045 [US4] Retire the Desktop Song Visualizer flag (Settings → Features entry removed; Desktop stores Pattern Grid + Song Visualizer flags on at startup; app-core defaults unchanged for web-lite)
- [x] T046 e2e: Code-only panels hidden in Visual and Shift+F1 switches to Code; Fullscreen Visualizer from both modes with Esc; per-mode mixer (`apps/desktop/tests/e2e/editing-mode.spec.ts`)

## Phase 2: User Story 2 — Preserve undo and playback (P1)

- [x] T020 [US2] Ensure Visual edits still go through existing Monaco undo writeback (no new editor instance); call `editor.layout()` on return to Code
- [x] T021 [US2] Unit coverage: `packages/app-core/tests/editing-mode.test.ts`, `packages/app-core/tests/pattern-grid-panel.test.ts`, `apps/desktop/tests/desktop-tracker-panel.test.ts`
- [x] T022 [US2] Playwright `apps/desktop/tests/e2e/editing-mode.spec.ts` (Visual default, Code hides Visual-only panels, undo continuity, Settings switch); `launch-desktop.ts` `editingMode` option

## Polish

- [x] T900 Help (`HelpPanel.tsx`) and docs (`docs/features/visual-text-studio-modes.md`, `docs/features/tracker-pattern-editor.md`, `apps/desktop/README.md`)
- [x] T901 Comment on https://github.com/kadraman/beatbax/issues/287 with spec path; replace `needs-spec` with `spec`
- [x] T902 When shipped: move folder to `specs/complete/116-visual-text-studio-modes/` and update `specs/STATUS.md`
