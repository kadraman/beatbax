---
title: "Visual Mode scale awareness (Desktop): pattern editor honors the declared scale"
id: 142
slug: "visual-mode-scale-awareness"
status: draft
authors:
  - "kadraman"
created: "2026-12-28"
updated: "2026-12-30"
issue: "https://github.com/kadraman/beatbax/issues/327"
area: desktop
related:
  - "specs/complete/007-scale-awareness/spec.md"
  - "specs/complete/132-song-level-directive-settings/spec.md"
  - "specs/complete/105-tracker-pattern-editor/spec.md"
  - "specs/complete/116-visual-text-studio-modes/spec.md"
---

# Feature Specification: Visual Mode scale awareness (Desktop)

> **Status: draft — semantics proposed, not yet reviewed.** Opened 2026-12-28
> from issue #327, follow-up to spec 132 (Song Settings shipped a visual `scale`
> editor whose directive Visual Mode currently ignores). Display-only plus
> optional input assist: no `.bax` syntax change, no AST/ISM/scheduler change,
> no write blocking. `.bax` remains the source of truth.
>
> **Renumbering note (2026-12-30)**: originally drafted as id 140 on branch
> `feat/140-visual-mode-scale-awareness` (commit e24ddbd3, never merged).
> Renumbered to **142** because 140 shipped on main as
> `140-song-page-compact-overview`. Content unchanged apart from this note
> and the corrected spec 132 related-path (132 has moved to `specs/complete/`).

## Summary

When the song declares `scale <root> <mode> [warn|error|off]` and a channel
opts in with `lock=…`, the Visual Mode pattern editors (Pattern Grid step cells
and the Tracker) MUST reflect that scale: show the allowed pitch classes for
the pattern being edited, flag out-of-scale steps, and optionally assist note
entry (snap/filter) mirroring the existing MIDI step-entry behavior. Songs
without a scale, or patterns not reachable from a locked channel, are
unchanged.

## Problem

- Spec 132 ships a Song Settings scale editor, but in Visual Mode the
  directive does nothing: the Pattern Grid/Tracker accept any note with no
  hint, flag, or snap.
- Scale feedback exists only in Code mode: parse-time diagnostics (Monaco
  markers), the status-bar allowed-notes hint, and MIDI step-entry
  snap/filter (Settings → Scale snap mode).
- A visual composer gets no feedback until they switch to Code mode — and
  only when the channel has `lock=` and enforcement is not `off`.

## User scenarios

### User Story 1 — See the scale while composing visually (Priority: P1)

**Why this priority**: the scale directive should pay off where the user
actually edits notes; without it the 132 scale editor writes a directive that
visually does nothing.

**Independent test**: open a song with `scale C major warn` and
`channel 1 => … lock=scale`, go to the Pattern page, edit a pattern reachable
from channel 1.

**Acceptance scenarios**:

1. **Given** a song with a declared scale and a locked channel reaching the
   edited pattern, **When** the Pattern page shows that pattern, **Then** the
   allowed pitch classes are displayed (same derivation as the Code-mode
   status bar, reusing app-core `editor/scale-context.ts`).
2. **Given** the same song, **When** a step contains a note outside the
   locked pitch classes, **Then** the step is visually flagged — `warn`
   subtle, `error` strong, `off` no flag. Flagging is display-only and never
   blocks write-back.
3. **Given** a song with no scale, or no locked channel reaching the pattern,
   **When** editing visually, **Then** nothing changes (no flags, no hints).

### User Story 2 — Optional note-entry assistance (Priority: P2)

**Why this priority**: prevention is nicer than after-the-fact flags, but it
changes input behavior and needs its own review.

**Independent test**: with input assistance enabled, enter an out-of-scale
note in the Tracker/Grid.

**Acceptance scenarios**:

1. **Given** scale snap mode `snap`, **When** entering an out-of-scale note
   visually, **Then** it is moved to the nearest allowed pitch class.
2. **Given** scale snap mode `filter`, **When** entering an out-of-scale note
   visually, **Then** the input is dropped.
3. **Given** scale snap mode `off` (default), **When** entering notes
   visually, **Then** behavior is exactly today's.

### Edge cases

- Multiple locked channels with different locks reach the same pattern —
  `scale-context.ts` currently derives from the primary (first) lock; confirm
  that is the desired visual behavior.
- Pattern reachable only through nested `seq` definitions — reuse the existing
  `sequenceItemsReferencePattern` reachability walk.
- Scale declared but enforcement `off` — hint may still show (metadata), but
  no flags (matches Code-mode semantics: `off` = metadata only).

## Requirements

### Functional requirements

- **FR-001**: The Pattern page MUST show the allowed pitch classes for the
  pattern being edited when a locked channel reaches it, reusing the app-core
  `scale-context.ts` derivation (song scale + channel lock bindings).
  Display-only.
- **FR-002**: The Pattern Grid and Tracker MUST visually flag steps whose
  notes fall outside the locked pitch classes, with severity mapped from the
  directive's enforcement (`warn` / `error` / `off`). Display-only; write-back
  is never blocked.
- **FR-003**: Visual note entry MAY offer snap/filter assistance mirroring
  `ScaleSnapMode` (`off` / `snap` / `filter`); the governing setting is an
  open question (reuse `settingMidiScaleSnapMode` vs a Visual-mode-specific
  setting). Default MUST be `off`.
- **FR-004**: When no scale is declared or no locked channel reaches the
  pattern, Visual Mode MUST behave exactly as today.
- **FR-005**: Code-mode behavior (parse diagnostics, status-bar hint, MIDI
  step-entry snap) MUST be unchanged.

### Non-goals

- No language, parser, AST, ISM, or scheduler changes; no new syntax.
- No write blocking: parse-time diagnostics remain the enforcement mechanism;
  visual flags are advisory.
- No scale declaration/removal UI (owned by spec 132); no auto-adding `lock=`
  to channels.
- Engine and export behavior unchanged.

## Success criteria

- **SC-001**: with `scale C major warn` and a locked channel reaching the
  edited pattern, Visual Mode shows the allowed notes and flags out-of-scale
  steps; `off` enforcement shows no flags.
- **SC-002**: songs without a scale or without locked channels are
  pixel-identical to today.
- **SC-003**: existing Code-mode scale behavior is unchanged; new app-core /
  desktop tests cover the derivation reuse and the enforcement→flag mapping.

## Assumptions

- Pattern→channel reachability and allowed-pitch-class derivation can reuse
  `packages/app-core/src/editor/scale-context.ts` as-is (it already serves the
  Code-mode status bar).
- `ast.scale` is normalized at parse (root/mode/enforcement), so the
  enforcement→flag mapping needs no new parsing.

## Open questions

- **Input-assist governing setting**: reuse the existing MIDI snap setting or
  add a Visual-mode-specific one? (FR-003 defaults to off either way.)
- **Flag visual style**: color / underline / badge — needs a mockup under
  `specs/global/mockups/` before implementation.
- **Multi-lock patterns**: primary-lock-only hint (current `scale-context`
  behavior) or per-lock indication?
- **Web-lite alignment**: does the web Pattern view get the same treatment
  (coordinate with spec 123)?
