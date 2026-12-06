# Implementation Plan: Visual and Code studio modes

**Spec**: [spec.md](spec.md) | **Date**: 2026-12-06 | **Branch**: `feat/116-visual-text-studio-modes`

## Summary

Add a persisted `visual` | `code` editing mode on Desktop, defaulting to `visual`. Apply it by showing and hiding existing workspace hosts inside `createDesktopWorkspace`; Monaco is never disposed. Visual mode is a single composition column (transport, Pattern Grid, Tracker in All Channels when available, channel mixer). CSS hides the editor, Problems/Output and the right dock without changing their state; opening any of them switches to Code. Code mode shows the full IDE layout and always hides Pattern Grid and Tracker. The Song Visualizer's performance mode is exposed as Fullscreen Visualizer (F11, toolbar, View menu) in both modes by lifting it into a top-level overlay. Channel mixer visibility is remembered per mode. Desktop stores the Pattern Grid and Song Visualizer flags as enabled at startup (app-core defaults unchanged, so web-lite is unaffected).

## Technical context

- **Packages / surfaces**: `packages/app-core` (setting, shortcuts, feature flag default), `apps/desktop` (workspace, menus, toolbar, settings, styles, tests)
- **Language**: TypeScript (strict), ESM
- **Testing**: Jest unit tests; Playwright e2e for mode round-trip and Settings
- **Client profile**: `desktop-full` only; web-lite unchanged (`patternGridBehindFlag: false`)
- **Performance / constraints**: CSS/display toggles only; Monaco stays mounted

## Constitution Check

GATE: must pass before implementation. Re-check after design changes.

- [x] No invented syntax or undocumented language behavior — layout-only; `.bax` writeback unchanged
- [x] AST / ISM / scheduler / expansion impact identified (or N/A) — N/A
- [x] Plugins remain isolated; core does not gain plugin dependencies — N/A
- [x] Determinism and compatibility preserved (or migration documented) — see Migration below
- [x] Tests planned for new behavior — normalize/default, tracker `setAllChannels`, pattern-grid default, e2e mode round-trip and Settings

**Exceptions**: none

## Project structure

### `packages/app-core`

- `src/utils/editing-mode.ts` — `EditingMode`, `EDITING_MODE_DEFAULT = 'visual'`, `normalizeEditingMode` (legacy `text` → `code`)
- `src/utils/local-storage.ts` — `StorageKey.EDITING_MODE`
- `src/stores/settings.store.ts` — `settingEditingMode`
- `src/utils/editing-mode.ts` — also `isCodeOnlyPanel` / `isVisualOnlyPanel`
- `src/shortcuts/catalog.ts` — `view.toggleFullscreenVisualizer` (F11)
- `src/shortcuts/types.ts` + `catalog.ts` — `view.setEditingModeVisual` / `view.setEditingModeCode`

### `apps/desktop`

- `src/shared/electron-api.ts`, `src/shared/native-menu-checks.ts` — `view:editing-mode-visual` | `view:editing-mode-code`
- `src/main/menu.ts`, `src/renderer/src/components/shell/menu-bar.ts` — View menu items; Pattern Grid / Tracker items disabled in Code
- `src/renderer/src/components/shell/panels-menu.ts` — Panels menu disables Grid / Tracker in Code
- `src/renderer/src/lib/desktop-workspace.ts` — `applyEditingMode`, cross-mode switches, `settingEditingMode` listener, legacy flag cleanup, `__beatbax_setEditingMode` test hook
- `src/renderer/src/components/workspace/DesktopToolbar.tsx` — Visual | Code control; Wrap/Fold hidden in Visual
- `src/renderer/src/components/settings/general.tsx` — Workspace → Editing mode radio; "Show pattern grid" removed
- `src/renderer/src/components/settings/features.tsx` — Experimental "Pattern grid" entry removed
- `src/renderer/src/styles.css` — `.bb-mode-visual` host sizing
- `src/renderer/src/components/panels/HelpPanel.tsx`, `docs/features/visual-text-studio-modes.md` — user docs

## Implementation

1. Persist mode via `settingEditingMode` (default `'visual'`).
2. `applyEditingMode(mode)` on `layoutHost`:
   - **Visual**: add class `bb-mode-visual`; hide `#editor-pane` and its splitter without removing the node; show Pattern Grid per its stored preference, show the Tracker, call `setAllChannels(true)`; collapse the right pane (remembering its prior state).
   - **Code**: remove `bb-mode-visual`; hide Pattern Grid and Tracker (Pattern Grid preference untouched); restore the right pane; `editor.layout()` and focus Monaco.
3. Cross-mode switches: CodeLens Edit (`pattern-tracker:open`), Grid/Tracker toggles in Code → Visual; grid "Go to code" (`onJumpToLine`), Find, Replace, Command Palette in Visual → Code.
4. Settings → General writes `settingEditingMode`; the workspace subscribes and applies immediately.
5. If the Pattern Grid capability is unavailable, fall back to Code with status "Visual Mode needs Pattern Grid".

## Testing strategy

### Unit tests

- `normalizeEditingMode` default and legacy mapping (`packages/app-core/tests/editing-mode.test.ts`)
- Pattern Grid allowed by default on Desktop (`packages/app-core/tests/pattern-grid-panel.test.ts`)
- Tracker handle `setAllChannels` (`apps/desktop/tests/desktop-tracker-panel.test.ts`)

### Integration / e2e

- `apps/desktop/tests/e2e/editing-mode.spec.ts`: fresh launch is Visual; tracker edit; Code hides Grid/Tracker and shows Wrap; undo; Settings → Editing mode switches and persists
- `launch-desktop.ts` switches to Code by default for suites that drive Monaco (`editingMode: 'visual' | 'code' | 'default'` option)

### Manual / QA

- Instrument Editor modal from both modes
- Open Copilot / Help / Visualizer from Visual Mode, then return to Code

## Migration and compatibility

- Absent `ui.editingMode` → `visual` (new default). Stored `text` (pre-rename builds) → `code`.
- Desktop stores `feature.patternGrid` and `feature.songVisualizer` as `true` on startup (overriding any opt-out).
- Mixer: the legacy `panel.channel-mixer` key keeps the active mode's value; the other mode's value lives in `panel.channel-mixer.visual` / `.code`.
- Window fullscreen accelerator moves from F11 to Shift+F11 on Windows / Linux.
- Existing Pattern Grid / Tracker panel keys continue to govern visibility within Visual Mode.
- `.bax` files are unaffected.
