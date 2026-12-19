## Contributing to BeatBax

Thanks for your interest in contributing. Keep changes small and focused — one feature or bug fix per PR.

## Local development

```bash
git clone https://github.com/kadraman/beatbax.git
cd beatbax
npm install
npm run build-all
npm test
```

Useful commands:

| Command | Purpose |
| --- | --- |
| `npm run desktop:dev` | BeatBax Desktop IDE |
| `npm run web-ui:dev` | Web-lite client at http://localhost:5173 |
| `npm run cli:dev` | Fast CLI iteration (rebuilds engine, then runs CLI) |
| `npm run engine:build` | Rebuild `@beatbax/engine` after engine source changes |
| `npm test` | Full test suite (runs package builds via `pretest`) |

Package map:

| Path | Role |
| --- | --- |
| `packages/engine` | Language, parser, playback, export/import |
| `packages/app-core` | Shared client logic (editor, playback, stores) |
| `packages/cli` | `@beatbax/cli` |
| `packages/plugins` | Chip and exporter plugins |
| `apps/desktop` | Desktop IDE (`desktop-full`) |
| `apps/web-ui` | Browser try/edit/play (`web-lite`) |
| `specs/` | Spec-driven engineering source of truth |
| `docs/` | In-repo technical notes (user docs: [beatbax.com/docs](https://beatbax.com/docs/intro)) |

After changing `packages/engine/src/`, rebuild with `npm run engine:build`. For web-ui, restart the Vite server (or `npm run web-ui:dev` with a clean cache if deps look stale). For CLI outside `cli:dev`, link the built engine with `node scripts/link-local-engine.cjs`.

Maintainer pitfalls and deeper wiring notes live in [DEVNOTES.md](DEVNOTES.md). Fresh-machine gotchas (missing Electron binary, Playwright browser for parity tests, no sound under WSL, git email privacy) are in [docs/contributing/dev-environment.md](docs/contributing/dev-environment.md). Site toolchain docs: [Development overview](https://beatbax.com/docs/development/overview).

## Spec-driven development

Engineering behaviour is specified under [`specs/`](specs/README.md). Read the [constitution](specs/constitution.md) before changing language, AST, ISM, scheduler, or plugins.

1. Open a GitHub Feature or Spec issue.
2. Add `specs/features/NNN-slug/spec.md` → `plan.md` → `tasks.md` (next `NNN` from [`specs/STATUS.md`](specs/STATUS.md)).
3. Implement from `tasks.md` and open a PR that links the spec.

User-facing composer docs stay in [`docs/`](docs/) and on beatbax.com. Do not add new feature specs under `docs/features/`. Templates: [`specs/_templates/`](specs/_templates/).

## Branching and PRs

- Branch from `main`: `feat/<short-desc>` or `fix/<short-desc>`.
- Open a PR against `main` with rationale and testing notes.
- Include small examples when the change affects language or exports.
- Prefer additive public API changes; avoid unrelated reformatting.

## Testing

- Add unit tests for parser/expansion behaviour when those areas change.
- Package tests live under `packages/*/tests/` and `apps/*/tests/` (Jest + `ts-jest`).
- Run `npm test` before opening a PR. For quick CLI loops, prefer `npm run cli:dev`. The engine parity tests need a Playwright browser (`npx playwright install chromium`) — see [docs/contributing/dev-environment.md](docs/contributing/dev-environment.md).

## Releasing

- npm packages (`@beatbax/engine`, `@beatbax/cli`, …): add a [changeset](https://github.com/changesets/changesets) on the feature branch when a **published** package changes, then follow [docs/release/releasing.md](docs/release/releasing.md) (`changeset` → `version-packages` → `release`).
- Private packages (`@beatbax/app-core`, `@beatbax/desktop`, `@beatbax/web-ui`) are ignored by Changesets — no npm changeset required for Desktop-only UI work.
- Desktop installers: tag `desktop-v*` for a stable GitHub Release, or merge desktop changes to `main` for the rolling Development pre-release — see [docs/release/releasing.md](docs/release/releasing.md).

## License

By contributing you agree your changes are included under the project's existing license.
