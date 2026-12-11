# Shared UI mockups

Static HTML/CSS mockups referenced across features (not owned by a single
spec). Each subfolder is named `<spec-id>-<slug>` after the spec that produced it.

- `117-visual-composition-workspace/` — Visual composition workspace mockups:
  Sequence/Song pages, step-editor scopes (Alone / Ghosts / Together, pages of
  16), context menu and drag-and-drop, silence styling, knob bar, FM-1 screens.
  To view, serve the folder, e.g.
  `python -m http.server --directory specs/global/mockups/117-visual-composition-workspace`
  and open `index.html`. PNG captures are in `png/`.

When a new feature produces mockups, put them in their own subfolder here and
link them from the feature's `spec.md` / `research.md`, so later features
(including the FM-1 firmware repo, which links `specs/global/` rather than
copying) can reuse them.
