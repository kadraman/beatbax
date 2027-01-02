# Shared UI mockups (Desktop)

Static HTML/CSS mockups for the Desktop app, referenced across features (117
SC-005, 118, 120, 121). `index.html` lists them.

## These are generated artifacts — do not hand-edit the outputs

Implemented by feature 122 (`specs/complete/122-desktop-ux-design-system/`,
FR-015). Layout:

```
specs/global/mockups/
├── src/                        # SOURCES — edit these
│   ├── pages/                  # one page definition per mockup (01-sequence-page.mjs …)
│   ├── helpers.js              # browser-side BB helpers (today's vocab.js)
│   ├── template.mjs            # shared HTML shell + vocab.css assembly
│   ├── mockup-theme.css        # adapter source: maps mockup vars to semantic --bb-*
│   │                           # tokens; channel colours injected from
│   │                           # @beatbax/ui-tokens/channel-meta.ts at generation time
│   └── vocab-layout.css        # mockup-local layout rules (appended to vocab.css)
├── generate.mjs                # regenerates NN-*.html + index.html + vocab.css + vocab.js
├── capture.mjs                 # regenerates declared widths and examples via Playwright,
│                               # both data-theme="dark" and "light"
├── check.mjs                   # regenerates to a temp dir and byte-diffs — fails on drift
├── 01-sequence-page.html …     # GENERATED
├── vocab.css / vocab.js        # GENERATED
├── index.html                  # GENERATED
└── png/                        # GENERATED captures
```

Commands (from the repo root):

- `npm run mockups:generate` — regenerate HTML/CSS/JS
- `npm run mockups:capture` — recapture PNGs (needs Playwright chromium)
- `npm run mockups:check` — drift guard, wired into root `npm test`

Rules:

- **Single colour source.** Mockup channel colours MUST come from
  `@beatbax/ui-tokens/channel-meta.ts` (injected into `vocab.css` at generation
  time) and all palette colours from `packages/ui-tokens/src/tokens.css`
  (inlined into `vocab.css` so the output is self-contained and `check.mjs`
  fails on token drift too). Mockup-only layout variables (`--cell`, gaps)
  stay mockup-local in `src/vocab-layout.css`. This fixed the drift where
  `vocab.css` carried its own channel palette (`#ff5e62…`) instead of the
  canonical `#569cd6…` (D13).
- **Deterministic output**: stable ordering, no timestamps/random ids;
  `check.mjs` must be byte-identical across runs and machines (constitution VI).
  Gallery page URLs and shared asset URLs carry content revisions so a newer
  mockup does not reuse older cached HTML, CSS or controls.
- **Regenerate in the same PR** as any change to `packages/ui-tokens` or
  `specs/global/ux/` that affects visuals; `npm run mockups:check` fails on
  drift, so generated files can never silently rot.
- **PNG captures**: 1024×700, 1280×900, and 1920×1080 (per page `widths`),
  both themes. Optional `variants` declare example URLs and capture widths.
  Files are named `NN-slug-<width>[-<example>][-light].png`.
- **View locally**: open any `NN-*.html` via `file://` (or serve the repo root,
  e.g. `python -m http.server` from the repo root) and open `index.html`.
  Append `?theme=light` for light mode. Resize the browser for the responsive
  Instrument, Mix, and parameter-bar pages; use `?w=1024` for Sequence's
  compact example. The redesigned pages offer keyboard-operable example
  controls without reading or writing songs, playing audio, or exporting files.

Current mockups:

- `01-sequence-page` — Sequence page (1024/1280/1920 px); Pattern-only drawer (rows carry a single usage slot — amber "Unused" when zero — and a count tag on the bank title, spec 128 round 3, 2027-01-01), channel pattern lanes, step editor, and Song → section → role sequence context
- `02-song-page` — Song page (simplified per issue #304 amendment: overview + navigation, no bank drawer, no item-level editing); display-state metadata, compact Song Settings summary below metadata (display only — edit lands in 132), section/form overview with read-only channel cards (single-sequence cards with Edit sequence navigation; legacy channels as read-only item lists), section ×N corner tags, form drag insertion marker, conditional Sections/Form collapse, and a separate classic-song empty state. Examples: `?collapsed=1` (form hidden when identical to sections), `?legacy=1` (read-only legacy channel cards)
- `03-step-editor-scopes` — step editor: Alone / Together, pages of 16
- `04-context-menu-drag` — context menu, bank drag, refused drop, keyboard path
- `05-silence` — silence styling on grid, banks, step editor
- `06-knob-bar` — contextual Desktop parameter bar: named controls for the selection, with sliders, exact values, number inputs, and selectors
- `07-code-editor-copilot` — Code mode: editor, Copilot dock (right pane), Problems/Output (bottom pane)
- `08-settings` — Settings window (nav + token-driven form controls; 1024/1280/1920 captures)
- `09-import-wizard` — Import MIDI wizard, step 2 Song shape (five-step header, config banner, arrangement radio cards, section bars/title; 1024/1280/1920 captures)
- `10-new-song-wizard` — New Song wizard (chip carousel + metadata form + starter-kit toggles; 1024/1280/1920 captures)
- `11-instrument-page` — Visual Instrument page as shipped (spec 128, amended 2027-01-01): section-tab nav (Properties / Hardware / Waveform / Macros / Subpattern, one visible panel), Properties identity group (Name read-only — rename via the Banks drawer — plus Type select), mockup-06 parameter vocabulary (label above control, enum selects, slider + exact value for ranges spanning ≥ 15), wave editing via painting + presets + hex field (no per-sample number grid), software macro step previews, native Game Boy subpattern editing, docked audition piano or Trigger, draft/apply footer, and an NES DMC example. Instrument selection lives in the Banks drawer; the nav-rail example links are mockup scaffolding. Examples: `?instrument=bass&panel=waveform`, `?instrument=lead&panel=hardware`, `?instrument=drums&panel=subpattern`, `?instrument=snare`
- `12-mixer-page` — Visual Mix: saved Song Volume separate from live Master Output, chip-dependent vertical channel faders, shared Mute/Solo, collapsible oscilloscopes, and WAV mixdown options
- `13-transport-strip` — reconciled wide/compact transport: persistent playback controls at 1024 px, with Rewind, Apply, and position yielding space as needed
- `14-visualizer-fullscreen` — fullscreen waveform visualizer opened from the Visualizer button in the app bar; per-channel traces in channel colours, playhead, Esc/close exit (1024/1280/1920 captures)
- `15-visual-overlays` — Visual-mode panel routing: Help and Copilot as modal dialog overlays over the workspace (Code-mode docks are mockup 07; `?overlay=copilot` example)
- `16-titlebar-menubar` — shell chrome above the app bar: 32 px title bar (drag region, window controls) hosting the in-app menu bar; base capture has the View menu open, `?menu=file|edit|help` examples
- `17-pattern-page` — standalone Pattern page (spec 120): bank drawer as pattern picker + full-height step editor + knob bar, pattern identity (name · steps · Used ×N) and "Opened from Sequence" return breadcrumb; no lanes/grid. Examples: `?scope=together` (multi-channel rows), `?pat=bass_a` (32 steps wrap in pages of 16), `?w=1024&drawer=closed` (overlay drawer)
- `18-toolbar-row` — Desktop toolbar row (`features/toolbar/DesktopToolbar.tsx`): file group (New/Save/Open), edit group (Undo/Redo plus code-only Wrap/Fold), chip-filtered Export group, Verify/Instruments, aria-live status area, and the right-aligned view group (Banks in Visual mode, Visualizer, Theme, Settings). Density cascade mirrors `TOOLBAR_DENSITIES` on `data-density`: full → compact (labels drop) → tight (Export folds into a menu). Examples: `?undo=empty` (Undo/Redo disabled, spec 136), `?view=visual` (Banks instead of Wrap/Fold), `?w=1024&export=open` (tight density with the Export menu open), `?status=exported` (status message)
- PNG captures in `png/` (both themes)

FM-1 (hardware device) screen layout is specified in the FM-1 repository, not
here — do not add device-screen mockups to this directory. When a new Desktop
feature produces mockups, add a page source under `src/pages/`, regenerate
(`npm run mockups:generate && npm run mockups:capture`), and link the mockup
from the feature's `spec.md` / `research.md`.
