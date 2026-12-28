# philo-graph

An open e-learning platform for philosophy. A reader explores a knowledge graph of
thinkers, ideas, schools and terms, and reads each thinker at three depths, in English,
Spanish or French. It runs on your own laptop.

<img src="docs/assets/demo/m2/path.jpg" width="820" alt="The path finder. Centre: Plato, Hegel and Marx joined by two arrows, with the rest of the graph dimmed. Right: the same path as sentences, 'Plato influenced Georg Wilhelm Friedrich Hegel', each with its sources.">

**Status: version 0.3, Explore.** 32 thinkers with their works, ideas and schools. Noam
Chomsky has the Intro only: a living person gets more after a person has reviewed it.
[CHANGELOG.md](CHANGELOG.md) says what each version changed.

> **Every text is an AI draft that no person has reviewed.** Each one says so on the
> page and cites its sources sentence by sentence. A second agent checked each English
> text against those sources. The Spanish and French texts are translations of the
> English, and so are most of their quotations. Read them as a study aid, not as an authority.

## Run it

You need [Node](https://nodejs.org/) 22.18 or newer. Nothing else: no Docker, no
database server.

```sh
corepack enable          # gives you pnpm
pnpm install
pnpm start               # http://127.0.0.1:4300
```

The first start builds the database from the content, in a few seconds.
`PORT=5000 pnpm start` uses another port.

## What you can do

<img src="docs/assets/demo/m2/walk.gif" width="720" alt="A walk through the platform: a search for a misspelt 'nietsche', Nietzsche in the graph, a hover card for Marx, the path from Nietzsche to Plato, the timeline, the copied link, the Spanish page and the dark theme.">

- **Search.** Press `/` on any page. A misspelt name works, and so do the words of a passage.
- **Explore.** Choose a thinker in the graph or in the list. The graph keeps that
  thinker's links and dims the rest. Time runs from left to right.
- **Find a path** between two entries. Each step is a sentence with its sources.
- **Use the timeline:** each life is a bar, each work a mark. It shows who came before a
  thinker and who followed.
- **Read at your depth.** Intro (a minute), Medium (the arguments) and Deep (the texts
  and the debates).
- **See where a claim comes from.** A footnote links the passage. A badge says who wrote
  the text and whether a person has reviewed it. A link that comes from Wikidata alone
  is marked as not yet verified.
- **Rest the pointer** on an entry, and a card says who or what it is.
- **Share the view.** The address holds all of it: entry, depth, path, language. One button copies it.
- **Use the light or the dark theme,** on a wide screen or a phone. Each pane collapses.

| Timeline | Hover card, dark theme | On a phone, in Spanish |
| :-: | :-: | :-: |
| <img src="docs/assets/demo/m2/timeline.jpg" width="300" alt="The timeline with Kant chosen: Descartes, Locke, Spinoza, Leibniz and Hume point to him, Hegel and Schopenhauer point back."> | <img src="docs/assets/demo/m2/card-dark.jpg" width="300" alt="The explorer in the dark theme. A card beside the list shows Kant's portrait, years, first sentences and the badge 'AI draft, not reviewed'."> | <img src="docs/assets/demo/m2/path-es-phone.jpg" width="120" alt="The path from Plato to Marx on a phone, in Spanish: the graph on top, the steps below."> |

## What comes next

| Version | Milestone | A person can |
| :-- | :-- | :-- |
| 0.1 | Foundations | run the skeleton, read the decisions, choose the design |
| 0.2 | Walking skeleton | explore 32 thinkers at three depths, in three languages |
| **0.3** | **Explore** | **search, find a path, use the timeline, share a view** |
| 0.4 | Learn | follow guided tours, read the map of branches and schools |
| 0.5 | Breadth | explore the full core and about 3,000 linked entries |
| 1.0 | Scale | switch to 3D, deploy with Docker |

## How it is built

<img src="docs/assets/diagrams/context.svg" width="520" alt="philo-graph runs on one laptop. A reviewer edits content bundles in git, open data from Wikidata, Wikipedia and Wikimedia Commons enters at build time, and a student or lecturer explores the result in the browser, which links out to encyclopedias and primary texts.">

One Node process serves the pages, the API and the graph on one port. The database
is a directory beside it.

<img src="docs/assets/diagrams/containers.svg" width="460" alt="The browser holds the pages with the reading pane, and the graph explorer on a WebGL canvas. One Node process on one port holds the web server and the API under /api. The API reads documents from an embedded PGlite database, a directory. At start, when the content changed, the pipeline builds a new database directory from the content bundles in git.">

The content files are the only source of truth. The database is rebuilt from them and
never edited.

<img src="docs/assets/diagrams/pipeline.svg" width="400" alt="Wikidata, Wikipedia and Wikimedia Commons enter through 'philo ingest' as names and summaries. A drafting session writes English texts with footnotes, and a reviewer records a review. English holds facts, edges, images and texts. Spanish and French hold translated texts only, and a hash marks a stale translation. The pipeline validates the content, bakes the layout and builds the database, which is not in git.">

| Part | Choice | Why |
| :-- | :-- | :-- |
| Content | [OKF v0.3](https://github.com/open-knowledge-format/open-knowledge-format) bundles, Markdown in git | [ADR 0002](docs/adr/0002-content-format-okf.md) |
| Database | PGlite: PostgreSQL in WebAssembly | [ADR 0006](docs/adr/0006-database.md) |
| API | Hono, with an OpenAPI contract | [ADR 0007](docs/adr/0007-api.md) |
| Web | TanStack Start, React | [ADR 0008](docs/adr/0008-web-framework.md) |
| Graph | sigma on WebGL, 2D first | [ADR 0009](docs/adr/0009-graph-renderer.md) |
| Layout | baked at build time, time from left to right | [ADR 0015](docs/adr/0015-baked-layout.md) |
| Design | three panes, a serif reading column, two themes | [ADR 0016](docs/adr/0016-design-system.md) |

[All decisions](docs/adr/README.md), each in 500 words at most. The measured ones
link the numbers of their spike in `spikes/`. The three design directions that led to
the look are in [docs/design/prototypes.md](docs/design/prototypes.md).

## Develop

```sh
pnpm dev                    # the web application with reload
pnpm gates                  # every check; ends in one verdict line
pnpm content:validate       # the content rules alone
```

Work starts from a spec in [`specs/`](specs/), with numbered acceptance criteria.
Each criterion has a test that names it, and the screens are driven in Chrome.
[`CLAUDE.md`](CLAUDE.md) holds the rules for people and for coding agents.
`.claude/skills/` holds the step-by-step methods: how to add a thinker, draft a text,
check its citations, translate it and review it.

## Licences

- **Code:** [Apache-2.0](LICENSE).
- **Content:** [CC BY-SA 4.0](content/LICENSE.md).
- **Images:** each keeps the licence of its source. The page "Credits" lists them all.

Why: [ADR 0010](docs/adr/0010-licences.md).
