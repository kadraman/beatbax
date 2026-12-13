# Shared UI mockups (Desktop)

Static HTML/CSS mockups for the Desktop app, referenced across features. Files
live directly in this directory; `index.html` lists them.

- `01-sequence-page.html` / `02-song-page.html` — Visual Mode pages (1920/1024 px)
- `03-step-editor-scopes.html` — step editor: Alone / Together, pages of 16
- `04-context-menu-drag.html` — context menu, bank drag, refused drop, keyboard path
- `05-silence.html` — silence styling on grid, banks, step editor
- `06-knob-bar.html` — contextual four-knob bar
- PNG captures in `png/`

To view, serve the folder, e.g.
`python -m http.server --directory specs/global/mockups` and open `index.html`.

FM-1 (hardware device) screen layout is specified in the FM-1 repository, not
here — do not add device-screen mockups to this directory. When a new Desktop
feature produces mockups, add them here and link from the feature's `spec.md` /
`research.md`.
