---
title: "Song page playback visualisation (Desktop)"
id: 139
slug: "song-page-playback-visualisation"
status: complete
authors:
  - "kadraman"
created: "2026-12-26"
updated: "2026-12-31"
issue: "https://github.com/kadraman/beatbax/issues/321"
area: desktop
related:
  - "specs/complete/133-song-page-mockup-conformance/spec.md"
  - "specs/complete/126-sequence-page-mockup-conformance/spec.md"
  - "specs/features/138-song-page-multi-form/spec.md"
  - "specs/global/ux/ux-standard.md"
---

# Feature Specification: Song page playback visualisation (Desktop)

> **Status: draft — semantics proposed, not yet reviewed.** Opened 2026-12-26
> from issue #321 (follow-up filed from PR #322 / spec 133). Display-only: no
> `.bax` write path, no language change. Depends on 133's vertical channel
> list (shipped) and on existing playhead progress plumbing.

## Summary

When the song is playing, the Song page shows live position: the playing
section's button gets a visual indicator, the current chip in the form row is
highlighted as playback moves through the arrangement, and each vertical
channel row (133 decision 14) indicates the pattern actually sounding.
Display-only, driven by the existing playhead progress plumbing
(`patternGrid?.setGlobalProgress(...)`, `desktop-workspace.ts:1659`) and the
section-focus controller; respects auto-follow/focus settings and the 122
reduced-motion standard.

## Problem

- The Song page is static during playback: nothing shows which section, form
  position, or pattern is sounding, unlike the Pattern Grid playhead and the
  Sequence page follow behavior.
- 133 shipped the channel rows and section/form rows without any playback
  state binding.

## User scenarios

### User Story 1 — See the playing section and form position (Priority: P1)

**Independent test**: play a song with a repeated section; the section button
and the current form chip update as playback crosses section boundaries;
stopping clears the indicators.

**Acceptance scenarios**:

1. **Given** a playing song, **When** playback enters a section, **Then**
   that section's `secbtn` shows the playing indicator (proposed: accent
   outline/fill; exact style per mockup amendment + 122 tokens).
2. **Given** a form row, **When** playback moves to the next section in the
   form, **Then** the corresponding `.f` chip shows the current-position
   highlight.
3. **Given** a playing song, **When** the transport stops, **Then** all
   indicators clear.

### User Story 2 — See the playing pattern per channel row (Priority: P2)

**Independent test**: play a section whose role sequence contains two
patterns; the channel row indicates which pattern is sounding as the sequence
advances.

**Acceptance scenarios** (PROPOSED):

1. **Given** a channel row bound to a role whose sequence references multiple
   patterns, **When** playback advances from one pattern to the next,
   **Then** the row's pattern chips indicate the sounding one (proposed:
   highlight on the active chip; a per-row playhead is an alternative — open
   question).
2. **Given** an unbound (greyed-out) channel row, **When** playback runs,
   **Then** no indicator is shown on that row.
3. **Given** a pattern used multiple times in the song (master pattern with
   several child occurrences), **When** one occurrence sounds, **Then** only
   that occurrence's chip is highlighted — not every chip sharing the name
   (maintainer UX review 2026-12-31; derivation returns
   `channelPatternIndex`, the occurrence's index in the row's chip list).
4. **Given** a playing song, **When** a channel sounds, **Then** the row
   shows the instrument actually sounding (the item's `:inst(name)`
   override when present, else the channel's bound/default instrument) as a
   label by the pattern chips (maintainer UX review 2026-12-31;
   `channelInstruments`).
5. **Given** a structured song, **When** the Song page renders channel rows,
   **Then** each row shows the channel's patterns for the **whole song in
   playback (form) order** — every form entry's role items concatenated, so
   the row is a timeline of the whole arrangement (maintainer decision
   2026-12-31; supersedes 133's per-selected-section chip display for the
   Channels block — `buildSongChannelChips`).

### Edge cases

- What happens when the user manually focuses a different section while
  playing (follow vs focus precedence)?
- What happens when the playing section is not in the currently selected
  section view?
- What happens on parse error (135 banner state) during playback?

## Requirements

### Functional requirements (PROPOSED)

- **FR-001**: Indicators MUST be derived from existing playback
  progress/position data (the same plumbing that feeds `setGlobalProgress`
  and the section-focus controller); no new audio-engine APIs.
- **FR-002**: Display-only — MUST NOT write `.bax` source, change
  AST/ISM/scheduler, or alter transport behavior.
- **FR-003**: Indicators MUST respect existing auto-follow/focus settings
  (118 auto-follow; section-focus controller) — manual section focus
  precedence per the existing controller rules (confirm in plan).
- **FR-004**: Animation MUST respect the 122 reduced-motion standard (no
  pulsing under reduced motion; static accent instead).
- **FR-005**: Styling MUST use `@beatbax/ui-tokens` semantic tokens only
  (122: zero hardcoded colours), light + dark.
- **FR-006**: Update frequency MUST NOT re-render the page per audio callback;
  throttle to animation frames (plan to define).
- **FR-007** (amendment 2026-12-31): Channel rows MUST render the channel's
  pattern chips for the whole song in playback (form) order — every form
  entry's role items concatenated (repeated form entries contribute repeated
  chips); the row is a per-channel timeline of the whole arrangement, no
  longer scoped to the selected section.
- **FR-008** (amendment 2026-12-31): The sounding-pattern highlight MUST
  land on the exact sounding occurrence (derived `channelPatternIndex` into
  the row's whole-song chip list), never on every chip sharing the pattern
  name; a name guard keeps the highlight honest if the playback projection
  and the page model diverge.
- **FR-009** (amendment 2026-12-31): While playing, each sounding channel
  row MUST show the instrument actually sounding (item `:inst(name)`
  override, else the channel's bound/default instrument) as a label by the
  pattern chips; the label clears on stop.
- **FR-010** (amendment 2026-12-31): The sounding-chip highlight MUST be
  visually strong (solid channel-colour fill, dark on-colour text, 2px
  channel ring + soft glow) — the earlier 45% tint + 1px ring was rejected
  in maintainer UX review as too subtle.

### Non-goals

- Per-step playhead inside pattern chips (the Pattern page owns note-level
  position).
- Changing which form drives playback (spec 138 open question).
- Oscilloscopes/level meters on the Song page (Mix page spec 130 owns
  meters).
- Web-lite (deferred with 123).

## Success criteria

- **SC-001**: Playing a demo song shows section + form-chip + channel-pattern
  indicators updating at section/pattern boundaries, both themes.
- **SC-002**: Reduced-motion and manual-focus interactions verified per the
  122 WCAG 2.2 AA checklist.
- **SC-003**: Full `npm test` green incl. `mockups:check`; new desktop tests
  for indicator rendering; no coverage reduced.

## Assumptions

- The playhead position data exposed to the pattern grid is sufficient to
  derive section/form/pattern position on the Song page (confirm exact shape
  in plan; issue #321 notes `section-focus-controller.ts` already tracks the
  playing section window).
- 133's channel rows expose the role's pattern chips needed for the per-row
  indicator.

## Open questions

> **Plan proposals (2026-12-29) — maintainer decisions recorded** —
> [plan.md](plan.md) + [tasks.md](tasks.md) exist; the mockup 02 `playing`
> variant (`?playing=1`) shows the approved style. Decisions:
> (1) **Pulsing** accent outline on the playing section while playing
> (keyframe animation, disabled under reduced motion where the static
> accent remains — FR-004); form chip solid accent fill and sounding
> pattern chip intensified channel colour stay static;
> (2) per-channel indication via the active pattern chip highlight;
> (3) v1 renders the first form only (138 owns multi-form) — see the new
> example song below;
> (4) **follow playback**: the displayed section follows the playing
> section so Channels always shows the sounding section and all its
> pattern chips highlight; a manual click overrides until the next
> section boundary, then follow resumes; paused keeps indicators as-is.
> Example song: `songs/features/multi_form_demo.bax` (two forms over four
> sections; channels bound to `form main`; verified with `beatbax verify`
> + WAV export). Residual open item: consecutive-repeat form-entry mapping
> (plan.md open question 1, task T002).
>
> **Amendment (2026-12-31, maintainer UX review of the running app)** —
> tasks T042–T046 (done): (5) channel rows render the **whole song in
> playback order** (FR-007) — the Channels block is no longer scoped to the
> selected section, superseding 133's per-section chip display; (6) the
> sounding highlight lands on the **exact occurrence** via
> `channelPatternIndex` (FR-008) — a master pattern used multiple times no
> longer lights up all its child chips; (7) each sounding row shows the
> **current instrument** (`channelInstruments`, FR-009) as a label by the
> chips; (8) the sounding-chip style was strengthened to a solid
> channel-colour fill + 2px ring + glow (FR-010). Mockup 02 `?playing=1`
> was regenerated for the amended styles per the 122 FR-015 flow
> (T047, 2026-12-31).

1. Indicator style: accent outline/fill vs pulsing (reduced-motion
   constraints) — needs a mockup 02 amendment per the 122 FR-015
   regeneration flow. *(Resolved: section/form styles 2026-12-29;
   sounding-chip style amended 2026-12-31 (FR-010), mockup 02 regenerated
   per T047.)*
2. Per-channel pattern indication: highlight the active pattern chip vs a
   separate playhead element on the row? *(Resolved: active-chip highlight,
   occurrence-exact per the 2026-12-31 amendment, FR-008.)*
3. Interaction with 138: when multiple forms exist, which form row shows
   position (depends on 138's playback-form open question)?
4. Behavior when the user manually focuses a different section while playing
   (follow vs focus precedence) — confirm against section-focus-controller
   rules. *(Resolved: manual selection overrides follow until the next
   section boundary, then follow resumes; stop ends follow and keeps the
   selection, paused keeps state — maintainer decision per T030b, verified
   in unit + e2e and T060 manual QA 2026-12-31.)*

## References

- Issue #321 (parent #304); PR #322
- Spec 133 (vertical channel list, section/form rows) — `specs/complete/133-song-page-mockup-conformance/`
- Spec 126 (Sequence page follow/playhead vocabulary); spec 118 (auto-follow)
- Spec 122 / `specs/global/ux/` (tokens, reduced motion, WCAG 2.2 AA)
- `apps/desktop/src/renderer/src/lib/desktop-workspace.ts:1659` (`patternGrid?.setGlobalProgress(...)`)
- `apps/desktop/src/renderer/src/lib/section-focus-controller.ts`
