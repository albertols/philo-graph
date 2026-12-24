# Changelog

Newest first. One section per milestone. The plan of the milestones is in the README.

## 0.1.0: M0 Foundations (unreleased)

Nothing to explore yet. This version decides how the platform is built and gives
the tools that keep later work honest.

### What a person can do

- Read the decisions: 14 ADRs in `docs/adr/`, the measured ones backed by spikes in `spikes/`.
- Choose the visual direction from three prototypes built on real data.
- Run the stack skeleton with `pnpm install` and `pnpm start`.

### What changed for a developer

- **Content contract** ([spec 001](specs/001-content-format.md)): OKF v0.3 bundles per language, typed
  and sourced edges, trust tiers, translations as prose overlays. `philo validate` enforces it.
- **Harness** ([spec 002](specs/002-harness.md)): `pnpm gates` runs eight gates and ends in one
  verdict line. A spec criterion without a test fails the gate.
- **Stack skeleton** ([spec 003](specs/003-stack-skeleton.md)): TanStack Start with the Hono API
  mounted under `/api` and PGlite inside, one process on one port. The `stack` gate builds it,
  starts it and checks it over HTTP.
- **Agent setup:** `CLAUDE.md`, nine skills in `.claude/skills/`, and two hooks: a guard for
  generated files and human reviews, and a silent check after each edit.
- **Documentation rules:** D2 figures, word limits, no mermaid, checked by the `docs` gate.
- **CI:** the gates on Linux, macOS and Windows.

### Known gaps

- No content yet: the first 30 thinkers arrive with M1.
- `pnpm start` does not seed the database yet: the pipeline's seed step arrives with M1.
- No browser-driven, accessibility or performance gate yet: they arrive with the first screens.
