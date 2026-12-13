# Shared UI mockups (Desktop)

Static HTML/CSS mockups for the Desktop app, referenced across features (117
SC-005, 118, 120, 121). `index.html` lists them.

## These are generated artifacts — do not hand-edit the outputs

Implemented by feature 122 (`specs/features/122-desktop-ux-design-system/`).
Target layout:

```
specs/global/mockups/
├── src/                        # SOURCES — edit these
│   ├── pages/                  # one page definition per mockup (01-sequence-page.mjs …)
│   ├── template.mjs            # shared HTML shell + helpers (today's vocab.js)
│   └── mockup-theme.css        # adapter: imports @beatbax/ui-tokens tokens.css,
│                               # maps semantic --bb-* roles to mockup layout vars,
│                               # channel colours from @beatbax/ui-tokens/channel-meta
├── generate.mjs                # regenerates NN-*.html + index.html + vocab.css from src/
├── capture.mjs                 # regenerates png/ via Playwright at 1024 and 1920 px,
│                               # both data-theme="dark" and data-theme="light"
├── check.mjs                   # regenerates to a temp dir and diffs — fails on drift
├── 01-sequence-page.html …     # GENERATED
├── vocab.css                   # GENERATED
├── index.html                  # GENERATED
└── png/                        # GENERATED captures
```

Rules:

- **Single colour source.** Mockup channel colours MUST come from
  `@beatbax/ui-tokens/channel-meta.ts` and all other colours from
  `packages/ui-tokens/src/tokens.css` via the `src/mockup-theme.css` adapter
  (semantic `--bb-*` tokens per `specs/global/ux/design-system.md`). Mockup-only
  layout variables (`--cell`, gaps) stay mockup-local. This fixes the current
  drift where `vocab.css` carried its own channel palette
  (`#ff5e62…`) instead of the canonical `#569cd6…`.
- **Regenerate in the same PR** as any change to `packages/ui-tokens` or
  `specs/global/ux/` that affects visuals; `node check.mjs` (wired into the
  test/CI path as `mockups:check`) fails on drift, so generated files can
  never silently rot (constitution VI: determinism).
- **Deterministic output**: stable ordering, no timestamps/random ids; `check.mjs`
  must be byte-identical across runs and machines.
- PNG captures: 1024 and 1920 px widths, both themes, named
  `NN-slug-<width>[-light].png`.
- View locally: `python -m http.server --directory specs/global/mockups` and
  open `index.html`.

Current mockups (pre-122, hand-maintained):

- `01-sequence-page.html` / `02-song-page.html` — Visual Mode pages (1920/1024 px)
- `03-step-editor-scopes.html` — step editor: Alone / Together, pages of 16
- `04-context-menu-drag.html` — context menu, bank drag, refused drop, keyboard path
- `05-silence.html` — silence styling on grid, banks, step editor
- `06-knob-bar.html` — contextual four-knob bar
- PNG captures in `png/`

FM-1 (hardware device) screen layout is specified in the FM-1 repository, not
here — do not add device-screen mockups to this directory. When a new Desktop
feature produces mockups, add a page source under `src/pages/`, regenerate, and
link the mockup from the feature's `spec.md` / `research.md`.
