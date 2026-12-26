# Changelog

Newest first. One section per milestone. The plan of the milestones is in the README.

## 0.2.0: M1 Walking skeleton (unreleased)

The first version with something to explore: 32 thinkers go the whole way from a
content file to the screen.

### What a person can do

- **Explore the graph** ([spec 006](specs/006-explorer.md)): choose a thinker in the graph
  or in the list, see the links by kind, filter by kind, zoom, fit. Time runs from left to right.
  Choosing an entity brings all its links into view, and no name covers another.
- **Read at three depths** in a reading pane or on a page of its own, with footnotes, sources
  that open in a new tab and a citation to copy.
- **See the trust state** of every text and link: an AI draft that nobody has reviewed, or a
  link that comes from Wikidata alone. A translated text says that its quotations may be
  translations too, to check before a reader cites them.
- **Change the language** (English, Spanish, French) and the theme (light, dark). The address
  holds the view. The screens work at 390 px.
- **Start with one command.** `pnpm start` builds the database from the content when the
  content changed.

### What changed for a developer

- **Dataset** ([spec 004](specs/004-dataset.md)): `philo ingest` takes names and summaries from
  Wikidata and Wikipedia, `philo build` validates the content, bakes the layout
  ([ADR 0015](docs/adr/0015-baked-layout.md)) and builds the database.
- **API** ([spec 005](specs/005-api.md)): the graph, an entity at a depth and in a language,
  and the images, with an OpenAPI contract.
- **Design system** ([ADR 0016](docs/adr/0016-design-system.md)): three panes, a serif reading
  column, two themes. The three prototypes left the repository; their pictures stay.
- **Nine gates.** The new `screens` gate drives the explorer in Chrome, one test per criterion.
  The gates build into a directory of their own, so they do not disturb a platform that runs.
- **Drafting method:** one agent drafts a thinker from sources that it opened, a second agent
  checks every footnote and edge against those sources, then two more translate.
- **Content rules:** the writer of a source goes under `x-philo-author`, because OKF reads
  `author` as an actor. A translation may be a quarter longer than the English limits.
- **Renderer:** arrow heads and portraits are measured
  ([`MARKS.md`](spikes/renderer/MARKS.md)). Both hold the frame cap. Cap the picture size
  before the library holds hundreds of portraits.
- **Shutdown:** one Ctrl+C ends the platform. Before, the open database kept the process alive.
- **Demo:** `node scripts/demo.ts m1` records the screenshots and the GIF from the running platform.

### Known gaps

- No person has reviewed a text. The citation check is a second agent, not a reviewer.
- Noam Chomsky has the Intro only, because he is alive and no person has reviewed the text.
- Antonio Escohotado has no entry in the two encyclopedias that the other texts lean on. His
  text rests on Wikipedia, newspapers, reviews and his own account.
- Six portraits are held back: they are in the public domain in one country only.
- No search, no path finder, no timeline: they arrive with M2.
- Concepts, schools and works show a Wikipedia summary, not a text of their own.
- The note on a link is in English on the Spanish and French pages too.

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
