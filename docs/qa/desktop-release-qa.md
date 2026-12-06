# BeatBax Desktop — Release QA Checklist

Reusable checklist for every `desktop-v*` GitHub Release. Keep this file blank in git; fill results locally or paste a completed copy into the release PR / issue when signing off.

**Result values:** `Pass` | `Fail` | `Skip` | `_` (not run)

## How to use

1. Fill **Release under test**.
2. Run **Automated validation** on the primary platform and confirm CI green on `main`.
3. Complete **Manual validation** and **Installer / integrity** spot-checks.
4. Note any deferred macOS/Linux interactive checks.
5. Complete **Sign-off** before tagging (or immediately after a successful package dry-run).

Canonical release steps: [docs/releasing.md](../releasing.md).

## Release under test

| Field | Value |
|-------|-------|
| Version | 0.4.0 |
| Tag | desktop-v0.4.0 |
| Date | 2026-11-01 |
| Tester | agent (automated + prep) |
| Primary platform | Windows 10/11 |

## Automated validation

| Check | Platform | Result | Notes |
|-------|----------|--------|-------|
| `npm run desktop:test` | Primary | Pass | 439 unit tests green (`@beatbax/desktop@0.4.0`) |
| `npm run desktop:build` | Primary | Pass | electron-vite renderer/main build |
| Playwright e2e (`npm run desktop:test` / CI e2e) | Primary | _ | Defer to CI on `desktop-v0.4.0` tag |
| `npm run desktop:dist` (optional local package) | Primary | _ | Defer to release CI |
| Desktop CI validate job | Linux (ubuntu-latest) | _ | Via `desktop-build.yaml` on tag |
| Desktop CI package matrix | ubuntu / windows / macos | _ | After `desktop-v*` tag |
| app-core pattern-grid / zoom tests | Primary | Pass | pattern-grid-zoom + timeline + panel |
| desktop typecheck | Primary | Pass | node + web tsconfigs |

### E2E coverage reference (Playwright)

Confirm these remain covered (or note gaps):

- Editor shell renders (smoke)
- `.bax` file passed on startup loads into Monaco
- JSON export completes without console errors
- Play/stop on starter song without console errors
- Loop and live transport controls wired
- Save (e.g. Ctrl/Cmd+S) writes edits back to the opened file
- Open `.bax` reloads in the editor when another process writes the file (clean buffer)
- Developer tools are off by default (packaged policy), can be enabled from Settings → Advanced, and `--devtools` allows them for the session only
- Diagnostics log records the startup line, Output warnings, and renderer errors with stacks, without song text; Open Logs Folder opens the logs folder
- Remote instrument imports resolve through main-process IPC (no CSP violation); non-allowlisted hosts show the allowlist message
- User chip plugins (spec 111): unit coverage for validators / manifest / archive install in `@beatbax/desktop` (`user-chip-plugin-*.test.ts`)

## Manual validation (primary platform)

| Area | Result | Notes |
|------|--------|-------|
| App launches from `npm run desktop:dev` | | |
| Installed / packaged app launches | | NSIS, portable, `.dmg`, AppImage, or `.deb` as applicable |
| Native Open / Save / Save As | | |
| Session restore (`LAST_DOCUMENT_PATH`) | | |
| File → Open Recent | | |
| File → Import → MIDI (specs 096 / 114) | | Import an example from `songs/midi` with its `.import.json`; step through the wizard (Import → Results → Done); repeat with Clear and Browse. Check Tracks, Arrangement (end-of-file section/channel block + `arrangement=` header), Output warnings, and that Save As suggests the MIDI folder without writing during import. |
| MIDI import error recovery | | Select an invalid JSON config and verify Import stays disabled until it is cleared or replaced. Try an invalid MIDI and verify the current editor is unchanged. |
| IDE panels: Settings, Copilot, Help, Output/Problems | | Native React desktop shell |
| Settings → Editor → View (spec 108) | | Font family, tab size, minimap, line numbers, whitespace, indent guides, cursor, fold comments, font size 8–32. Change one, reload, then Reset section. View → Zoom In/Out/Reset stays on that size. Mouse-wheel zoom is off unless enabled; then Ctrl/Cmd + wheel changes it and plain scroll does not |
| IDE panels: channel mixer, song visualizer, pattern grid | | |
| Autosave toggle / debounce and save-state feedback | | |
| External `.bax` reload (edit in another editor, BeatBax picks it up) | | Settings → Editor: When the open file changes on disk |
| Toolbar / transport click and hover reliability | | Unmute, clear solo, performance mode, visualizer |
| Shared keyboard shortcuts (menus, toolbar, Help, editor) | | Include macOS label check when on macOS |
| Visual / Code editing modes (spec 116) | | Switch centred in the title bar (window still drags beside it); at 1024 px wide the toolbar drops labels / folds Export into a menu and Settings stays visible; F4 toggles from both modes (including with the code editor focused); Ctrl/Cmd+Alt+1 / 2; F11 Fullscreen Visualizer, Esc exits; shortcut listed in Help → Keyboard Shortcuts |
| Pattern Grid section focus shortcuts | | F6 focus; Esc exit; Alt+←/→ prev/next section; F5/F8 scoped playback |
| Pattern Grid seek and loop (spec 014) | Pass | Manual QA 2026-10-17 (phases 1–4). Pos ruler: click sets a green start flag, Play starts there, Stop returns to the beginning; clicking while playing jumps playback to the clicked block (ahead or behind), clicking while paused stops at the click; drag sets a blue loop range across all rows and turns transport Loop on (jumping into it if already playing), Play loops it, handles adjust it, ✕ clears it; transport Loop off dims the range and Play ignores it, turning Loop back on while playing jumps into the range; clicking the ruler while looping turns Loop off and sets the start flag; pause/resume inside the loop does not drift; Alt+click/drag snaps to steps; mid-hold seek retriggers remaining sustain |
| Pattern Grid zoom / scroll (spec 100) | Pass (unit) | app-core Auto/Fit/clamp/anchor/autoscroll helpers covered; desktop UI shipped. Spot-check long song + seek/loop overlays after installers build |
| Copilot smoke (panel, Settings AI, Ask prompt) | | See [copilot-test-scenarios.md](../copilot-test-scenarios.md). Include Discard remaining after a partial Keep (#218): editor matches baseline + kept defs only |
| Copilot Discard remaining (issue #218) | Pass (unit) | `discardRemainingCopilotEditChanges` rebuilds from baseline + kept defs; CRLF residue cases in `copilot-edit-changes.test.ts` |
| User chip plugins (spec 111) | | Settings → Plugins → User plugins: Install (`.tgz` from `npm pack` / release zip), enable/disable/remove + reload; `chip <name>` plays; web-lite unchanged |
| New Song Wizard (chip cards, metadata, audible preview) | | |
| Export smoke: JSON and WAV | | |
| Export smoke: UGE and/or Arkos (`.aks`/`.aki`) when relevant | | Skip if out of scope for this cut |
| Remote imports: open `songs/features/remote_import_example.bax`, Play and export (e.g. UGE) with no CSP violation (SC-001) | | Needs network; default allowlist covers `raw.githubusercontent.com` |
| Remote imports: non-allowlisted host fails with allowlist message; adding the host in Settings → Advanced succeeds without restart (SC-002) | | |
| Example songs path | | macOS: `~/Documents/BeatBax/Examples`; Win/Linux: File → Examples / `resources/songs` |
| `.bax` startup from argv / file association | | |
| Theme sync / Settings toolbar shortcut | | |
| Packaged: developer tools off by default | | Fresh profile: no View → Toggle Developer Tools; Ctrl+Shift+I / Alt+Cmd+I do nothing |
| Packaged: enable and disable developer tools without restarting | | Settings → Advanced → Enable developer tools (accept the warning); disabling closes them |
| Packaged: `--devtools` launch flag | | Developer tools allowed for the session; Settings shows the launch-flag note; saved setting unchanged |
| Help → Open Logs Folder | | Opens the folder containing `beatbax.log` (see [desktop-troubleshooting.md](../ui/desktop-troubleshooting.md)) |
| Startup error screen buttons | | Force a renderer startup error: Open logs folder works; Open developer tools only when allowed, otherwise the `--devtools` hint |

## Installer / integrity spot-checks

Artifact names use `BeatBax-<version>-…` from `@beatbax/desktop` `package.json`.

| Check | Result | Notes |
|-------|--------|-------|
| Windows: `BeatBax-<ver>-setup.exe` (NSIS) | | SmartScreen warning expected if unsigned |
| Windows: `BeatBax-<ver>-win-x64.exe` (portable) | | |
| macOS: `BeatBax-<ver>.dmg` and `BeatBax-<ver>-mac-arm64.zip` | | Expect Developer ID + notarized on GitHub Release CI when secrets present |
| Linux: `BeatBax-<ver>.AppImage` and `BeatBax-<ver>-linux-amd64.deb` | | |
| `SHA256SUMS` present on GitHub Release | | Always expected from current CI |
| Optional GPG: `SHA256SUMS.asc`, `beatbax-release.asc` | | When GPG secrets configured |
| Bundled `README.txt` / `RELEASE-NOTES.txt` look correct for this version | | Generated at package time |

Verify downloads: [desktop-release-checksums.md](../desktop-release-checksums.md). Windows SmartScreen: [desktop-windows-signing-setup.md](../desktop-windows-signing-setup.md).

## Cross-platform notes (reference)

macOS and Linux installers come from the `desktop-build.yaml` package matrix on release tags. Interactive QA on non-primary platforms may be deferred to post-release spot checks; automated e2e runs on Linux in CI.

| Area | macOS | Linux |
|------|-------|-------|
| Installer artifact | `.dmg` + `.zip` via CI | `.AppImage` + `.deb` via CI |
| System menu | Native menu via `menu.ts` (no in-window duplicate) | Custom title-bar menu |
| Dock name/icon in dev | `app.setName('BeatBax')` + `dock.setIcon` | N/A |
| Code signing / notarization | Release CI with secrets: Developer ID + notarized. Local without secrets: unsigned | No OS Gatekeeper. `SHA256SUMS` always; with GPG: signed `.deb`, `SHA256SUMS.asc`, `beatbax-release.asc` |
| Example songs (File → Open) | Packaged apps copy to `~/Documents/BeatBax/Examples` on first launch | `resources/songs` next to the app |
| `.bax` file association icon | `file-bax.icns` via electron-builder | Configured |

## Standing known limitations

Update only when product policy changes:

- **Windows** installers are intentionally unsigned. SmartScreen may warn — **More info → Run anyway**. Prefer [itch.io](https://kadraman.itch.io/beatbax) or [GitHub Releases](https://github.com/kadraman/beatbax/releases). See [desktop-windows-signing-setup.md](../desktop-windows-signing-setup.md).
- **macOS** GitHub Release `.dmg`/`.zip` are Developer ID signed and notarized when CI secrets are present.
- **Linux** has no OS-level installer gate; verify with `SHA256SUMS` (and GPG when published).
- **Auto-update** (`electron-updater`) is not integrated — users re-download for each release.
- Release packaging and tagging: [docs/releasing.md](../releasing.md).

## Sign-off

| Field           | Value                               |
| --------------- | ----------------------------------- |
| Cleared for tag | `desktop-v0.4.0                     |
| Signed off by   | kadraman                            |
| Date            | 4-11-2026                           |
| Deferred checks | _(e.g. macOS/Linux interactive QA)_ |
| Blockers        | _(none / list)_                     |

Desktop `v0.4.0` is cleared for GitHub Release when automated suites pass, packaging succeeds for required platforms, and primary-platform manual checks above are Pass or explicitly Skip with rationale.
