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
├── capture.mjs                 # regenerates png/ via Playwright at 1024 and 1920 px,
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
- **Regenerate in the same PR** as any change to `packages/ui-tokens` or
  `specs/global/ux/` that affects visuals; `npm run mockups:check` fails on
  drift, so generated files can never silently rot.
- **PNG captures**: 1024 and 1920 px widths (per page `widths`), both themes,
  named `NN-slug-<width>[-light].png` (dark has no suffix).
- **View locally**: open any `NN-*.html` via `file://` (or serve the repo root,
  e.g. `python -m http.server` from the repo root) and open `index.html`.
  Append `?theme=light` to a page URL for the light theme; `?w=1024` on pages
  that declare it switches the narrow layout.

Current mockups:

- `01-sequence-page` — Sequence page (1920/1024 px), the seamless-shell reference
- `02-song-page` — Song page
- `03-step-editor-scopes` — step editor: Alone / Together, pages of 16
- `04-context-menu-drag` — context menu, bank drag, refused drop, keyboard path
- `05-silence` — silence styling on grid, banks, step editor
- `06-knob-bar` — contextual four-knob bar
- `07-code-editor-copilot` — Code mode: editor, Copilot dock (right pane), Problems/Output (bottom pane)
- `08-settings` — Settings window (nav + token-driven form controls)
- `09-import-wizard` — Import MIDI wizard, track→channel arrangement step
- `10-new-song-wizard` — New Song wizard (chip picker + template)
- `11-instrument-page` — Visual Instrument page (list + waveform/envelope + knob bar)
- `12-mixer-page` — Visual Mix page (per-channel cards, fader/pan/M-S)
- PNG captures in `png/` (both themes)

FM-1 (hardware device) screen layout is specified in the FM-1 repository, not
here — do not add device-screen mockups to this directory. When a new Desktop
feature produces mockups, add a page source under `src/pages/`, regenerate
(`npm run mockups:generate && npm run mockups:capture`), and link the mockup
from the feature's `spec.md` / `research.md`.
