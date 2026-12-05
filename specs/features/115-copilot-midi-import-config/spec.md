---
title: "Copilot MIDI import config"
id: 115
slug: "copilot-midi-import-config"
status: "draft"
authors:
  - "kadraman"
created: "2026-12-04"
updated: "2026-12-04"
issue: "https://github.com/kadraman/beatbax/issues/288"
area: "desktop"
related:
  - "specs/features/114-desktop-midi-import-wizard/spec.md"
  - "specs/complete/096-desktop-midi-import/spec.md"
  - "specs/complete/017-copilot-local-ollama/spec.md"
  - "specs/complete/089-midi-import-arrangement/spec.md"
---

# Feature Specification: Copilot MIDI import config (deferred)

## Summary

**Deferred.** When Import MIDI has no companion `.import.json` (or the user wants a better mapping), BeatBax Copilot drafts a valid import config from MIDI inspect data for review and optional save beside the MIDI file.

This folder is a **stub** until feature **114** ships the stepped wizard. Do not implement until 114 is complete and this spec is expanded to `specified` / `planned` with plan.md and tasks.md.

## Problem

- Real covers often need a hand-written `.import.json` (trackMappings, bar windows, packing). Authors without CLI experience stall on automatic mapping quality.
- Copilot today can Ask/Edit the open `.bax` document but cannot author sibling JSON or apply Edit fences as import configs.

## Intended direction (not binding until specified)

1. Wizard step 1: **Ask Copilot for a mapping…** (gated by Copilot capability / AI feature flag).
2. Run `inspectMidiBytes` → open Copilot Ask with inspect JSON + schema excerpt.
3. Parse fenced JSON → `parseImportConfig` → load into the wizard’s selected config (in-memory).
4. Optional: **Save as `<basename>.import.json`** via main-process write next to the MIDI.

## Non-goals (v1 sketch)

- Auto-import without user review.
- Using Edit mode’s full-song `.bax` apply path for configs.
- Inventing silent chip lanes for Beginner Mode eligibility.

## Status

`draft` — placeholder for STATUS / roadmap. Expand before implementation.
