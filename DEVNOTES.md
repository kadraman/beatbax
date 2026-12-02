# BeatBax — maintainer notes

Living notebook for non-obvious wiring and pitfalls.  
**Start here as a contributor:** [CONTRIBUTING.md](CONTRIBUTING.md) · [specs/README.md](specs/README.md) · [beatbax.com/docs](https://beatbax.com/docs/intro)

Language, effects, and export *how-to* belong in `docs/` / the site — not here.

## Architecture (sketch)

```
.bax source → Peggy parser → AST (+ diagnostics)
           → resolve / expand → ISM (channel event streams)
           → Player / PCM renderer → WebAudio or WAV
```

| Package | Role |
| --- | --- |
| `apps/desktop` | Primary IDE (`desktop-full`) — Electron + React; native I/O, export, Copilot, mixer, Pattern Grid / Tracker |
| `apps/web-ui` | Browser try/edit/play (`web-lite`) at app.beatbax.com |
| `packages/app-core` | Shared stores, editor, playback, export helpers, `createAppContext()`, client-profile gating |
| `packages/engine` | Parser, resolver, Player, exporters/importers |
| `packages/cli` | Headless `play` / `verify` / `export` / `inspect` / `convert` |
| `packages/plugins` | Chip and exporter plugins |

Capability gating: `packages/app-core/src/client-profile.ts`.  
Desktop bridges some panel modules via `@web-ui` Vite aliases (`desktop-workspace.ts`).

Pipeline detail:

- `packages/engine/src/parser/` — Peggy grammar (default; legacy parser removed). Semantic issues land in `ast.diagnostics`.
- `packages/engine/src/audio/` — `Player`, scheduling, WebAudio helpers.
- `packages/engine/src/scheduler/` — `TickScheduler` (RAF or injected timers).
- `packages/engine/src/export/` / `import/` — JSON, MIDI, UGE, WAV, and UGE reader.
- Timing: one token ≈ one 16th at `tickSeconds = (60 / bpm) / 4`; channel `speed` multiplies master BPM when channel BPM is unset.

## Pitfalls (keep these)

### Plugin / package `version.ts`

Do **not** `import` version from `package.json` in ESM plugin/engine sources (Node 22+ needs import attributes TypeScript does not emit). Export a constant from `src/version.ts` and keep it synced:

```bash
npm run sync-versions   # also run by npm run version-packages
```

See [docs/contributing/creating-plugins.md](docs/contributing/creating-plugins.md).

### Engine rebuild for clients

| Client | After `packages/engine/src/` changes |
| --- | --- |
| Web-ui | `npm run engine:build`, then restart Vite (`r` in the dev terminal, or `npm run web-ui:dev` / clean cache) |
| Desktop | Rebuild as your desktop workspace expects (usually workspace link after `engine:build`) |
| CLI | Prefer `npm run cli:dev`, or `engine:build` + `node scripts/link-local-engine.cjs` |

Do **not** use `link-local-engine.cjs` for web-ui — the npm workspace link is enough.

### Changesets

Only published packages need a changeset (`@beatbax/engine`, `@beatbax/cli`, plugins as configured). `@beatbax/app-core`, `@beatbax/desktop`, and `@beatbax/web-ui` are in `.changeset/config.json` `ignore`.

### Volume slide vs envelopes

Applying `volSlide` cancels scheduled envelope automation on that note (`cancelScheduledValues`) so the two do not fight. Prefer low-but-nonzero start volumes (`env=1,…`) when fading in from silence. Demo: `songs/effects/volume_slide.bax`.

### Noise mix level (WebAudio)

Game Boy noise WebAudio gain is intentionally lower than pulse (≈ `0.3`) so the mix matches PCM/CLI. Do not “fix” loudness by bumping it back toward `0.8` without re-checking pulse balance.

### Noise notes in UGE

Noise pitch maps 1:1 to hUGETracker indices (no automatic +36 transpose). hUGETracker *displays* notes one octave higher than BeatBax MIDI naming; typical percussion often sits around C5–C6. Prefer `note=` / `uge_transpose=` on instruments — see [docs/exports/uge-export-guide.md](docs/exports/uge-export-guide.md) and [docs/language/instrument-note-mapping-guide.md](docs/language/instrument-note-mapping-guide.md).

### Chip registry listing

- `ChipRegistry.list()` — canonical names **plus** aliases (needed so `chip gb` parses).
- `listCanonical()` / `aliasesFor()` — use these for Settings / `list-chips` UI so aliases are not double-counted.

### Browser vs Node resolver

Engine song resolution uses conditional exports (`resolver.ts` vs `resolver.browser.ts`). Browser cannot do `local:` file imports; `github:` / `https:` still work. Vite “externalized Node module” warnings for unused `fs`/`path` paths are expected.

### Debug hooks

- Web-ui: Settings → Advanced → debug overlay / log level / expose `window.__beatbax_player`.
- Console flags: `localStorage.setItem('beatbax-debug', 'true')` (or `beatbax-debug-playback`); reload after changing.
- Tests mute console via setup; set `SHOW_CONSOLE=1` when you need Jest output.

## Feature pointers

| Topic | Where |
| --- | --- |
| Copilot (Desktop) | `DesktopCopilotPanel.tsx`, `copilot-context.ts`, IPC `createAIChatCompletion`; [docs/features/complete/ai-chatbot-assistant.md](docs/features/complete/ai-chatbot-assistant.md), [docs/qa/copilot-test-scenarios.md](docs/qa/copilot-test-scenarios.md) |
| Pattern Tracker / Grid grips | [docs/features/tracker-pattern-editor.md](docs/features/tracker-pattern-editor.md), `specs/complete/105-tracker-pattern-editor/` |
| WAV → DMC | `beatbax convert wav2dmc`; `packages/plugins/chip-nes/src/dmcEncode.ts` |
| UGE reader / writer | [docs/api/uge-reader.md](docs/api/uge-reader.md), [docs/exports/uge-export-guide.md](docs/exports/uge-export-guide.md), [docs/formats/uge-v6-spec.md](docs/formats/uge-v6-spec.md) |
| Effects (vib, port, arp, …) | [docs/language](https://beatbax.com/docs/language/effects) + demos under `songs/effects/` |
| Client split | [docs/features/complete/desktop-first-client-split.md](docs/features/complete/desktop-first-client-split.md) |
| Releases | [docs/release/releasing.md](docs/release/releasing.md) |

## Build / ESM note

Relative imports in compiled ESM use explicit `.js` specifiers (rewritten at build via `scripts/add-js-extensions.cjs`). Jest maps those back to TypeScript via `scripts/jest-resolver.cjs`. Prefer that over patching `dist/` after the fact.
