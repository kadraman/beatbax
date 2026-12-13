# Global specifications

Cross-cutting contracts. Feature specs MUST NOT silently contradict these files.

| File | Invariants |
|------|------------|
| [language.md](language.md) | Grammar, AST, ISM, compile-time transforms |
| [architecture.md](architecture.md) | Pipeline and client profiles |
| [plugins.md](plugins.md) | Chip and exporter plugin rules |
| [compatibility.md](compatibility.md) | Stability, determinism, breaking changes |
| [testing.md](testing.md) | Required tests for new behavior |
| [ui-vocabulary.md](ui-vocabulary.md) | Shared Desktop / FM-1 pages, cells, colours, selection, knobs, and controls |
| [ux/](ux/) | Desktop UX standards: principles, shell, design tokens, components, theme architecture, agent rules |

These are short MUST/MUST NOT docs with pointers into `docs/` and shipped feature specs. Full composer references stay in `docs/grammar/`, `docs/chips/`, and `docs/exports/`.
