---
title: "Classic song one-click convert to sections/form (Desktop)"
id: 137
slug: "classic-song-convert"
status: draft
authors:
  - "kadraman"
created: "2026-12-24"
updated: "2026-12-30"
issue: "https://github.com/kadraman/beatbax/issues/335"
area: desktop
related:
  - "specs/complete/133-song-page-mockup-conformance/spec.md"
  - "specs/complete/117-visual-composition-workspace/spec.md"
  - "specs/complete/008-song-composition-abstractions/spec.md"
---

# Feature Specification: Classic song one-click convert to sections/form (Desktop)

> **Status: draft — semantics proposed, not yet reviewed.** Opened 2026-12-24
> from spec 133's Resolved decision 1: the Song-page classic empty state
> should offer a one-click "convert to sections/form" action. No spec
> anywhere defines this conversion today (117 lists "a one-step conversion of
> classic `seq` songs to `section`/`form`" as a non-goal; 008's Future
> Enhancements list only the different Beginner-sugar→advanced rewrite). The
> semantics below are a PROPOSAL to review before this spec leaves draft.

## Summary

Give the Desktop Song page's classic-song empty state a **Convert to
sections/form** action next to the existing **Create first section**
scaffold (117 US2.7, shipped in 133's restyle). One click rewrites a classic
song — channels bound to `seq`/pattern lists — into the structured
`section`/`form`/`channel role` model in **one undoable edit**, preserving
every channel's sounding content and instrument bindings. Nothing is
converted silently: the action is explicit, and opening the Song page never
rewrites existing songs (117 US2.4).

## Problem

- Classic songs (no `section`/`form`) show the Song-page empty state with
  only the manual rest-backed scaffold; there is no path that preserves the
  song's existing arrangement while adopting the structured model.
- The structured model is BeatBax's taught model (Beginner Mode, New Song
  wizard); classic songs cannot reach it without hand-editing in Code mode.

## User scenarios

### User Story 1 — Convert a classic song in one click (Priority: P1)

**Independent test**: open a classic 4-channel Game Boy song (channels bound
to `seq` lists, one with an `inst` binding), choose **Convert to
sections/form** on the Song page empty state, and the source gains one
section, one form, and role-bound channel lines; playback is unchanged; one
undo restores the original text byte-for-byte.

**Acceptance scenarios** (PROPOSED semantics — review before implementation):

1. **Given** a classic song with no sections, **When** the user chooses
   **Convert to sections/form**, **Then** one undoable edit adds a section
   named `main` (smallest collision-free suffix), a `form main = main` line,
   and one role per bound channel named `ch1`, `ch2`, … in channel order.
2. **Given** a channel bound to a `seq`, **When** converted, **Then** its
   role references that sequence unchanged (one sequence reference per role,
   the 133 card model).
3. **Given** a channel bound to bare patterns (`channel 1 => pat a b` style
   lists), **When** converted, **Then** the pattern list is wrapped into a
   new sequence named `<firstpattern>_seq` (smallest collision-free suffix,
   also avoiding generated `<section>_<role>` names — the 117 US2.3 wrapper
   rules as implemented by 133) and the role references that wrapper.
4. **Given** a channel with an `inst` binding, **When** converted, **Then**
   the rewritten channel line preserves it:
   `channel N => inst <name> role chN form main`.
5. **Given** a channel binding that cannot be expressed as a role reference
   (`cat(...)`, `alias`, nested modifiers), **When** converted, **Then** the
   conversion is refused with a reason naming the channel, and the source is
   left untouched (no partial conversion).
6. **Given** a song that already has sections, **When** the Song page
   renders, **Then** the convert action is not offered.

## Requirements

### Functional requirements (PROPOSED)

- **FR-001**: The conversion MUST apply as one undoable `.bax` edit through
  the existing source write-back path (`onApplySource`), followed by the
  normal parse; one undo restores the original text.
- **FR-002**: The conversion MUST NOT change sounding content: every
  channel's expanded note stream before and after must be identical
  (verified by test against the resolver/expander).
- **FR-003**: The conversion MUST preserve `inst` bindings and channel
  order/numbering; channel numbers are one-based everywhere (ui-vocabulary).
- **FR-004**: Name collisions MUST use the smallest available numeric suffix,
  checking authored patterns, authored sequences, and generated
  `<section>_<role>` names.
- **FR-005**: The conversion MUST be refused (source untouched, reason
  shown) when any channel binding cannot be expressed as a role reference.
- **FR-006**: This feature MUST NOT add `.bax` syntax or change AST, ISM,
  scheduler, expansion, or export semantics; it emits only existing
  canonical `section`/`form`/`channel role` syntax (008).
- **FR-007**: The existing **Create first section** scaffold (117 US2.7)
  MUST remain available unchanged; convert is an additional explicit action,
  never an automatic one.

### Non-goals

- Converting Beginner-mode sugar to advanced syntax (008 Future
  Enhancements; separate action).
- Inferring musically meaningful section structure (verse/chorus detection)
  — v1 produces one `main` section only.
- Silently converting on page open (117 US2.4 stands).
- Web-lite (deferred with 123).

## Open questions

1. Role naming: `ch1…chN` (proposed, deterministic) vs chip profile role
   names (`mel`/`harm`/`bass`/`perc`, 008 Beginner profiles) when the
   channel count matches a profile?
2. Should channels that share one sequence keep sharing it after conversion
   (two roles referencing the same `seq`), or get per-channel copies?
3. Interaction with 133's gap-noted follow-ups: should this spec also own
   the **Wrap in sequence** action (117 US2.4) and the Sequence-page
   assign-on-drop coordination (127 FR-005 still inserts at gap), which
   are the same family of classic/legacy-role write paths?

## References

- Spec 133 (Song page mockup conformance) — Resolved decision 1
- Spec 117 US2.7 / decision 14 (classic scaffold), non-goals (one-step conversion)
- Spec 008 (section/form/channel-role canonical model, Beginner Mode)
- `packages/app-core/src/editor/section-form-writeback.ts` (role/form write paths)
- `packages/app-core/src/editor/arrangement-transaction.ts` (`suggestFreeSeqName`, `insertSeqDefinition`)
