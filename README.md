# philo-graph

An open e-learning platform for philosophy. A reader explores a knowledge graph of
thinkers, ideas, schools and terms, and reads each one at three depths, in English,
Spanish or French. It runs on your own laptop.

**Status: version 0.1, foundations.** The stack, the content rules and the design
directions are in place. The first 30 thinkers arrive with version 0.2.

<img src="docs/assets/diagrams/context.svg" width="520" alt="philo-graph runs on one laptop. A reviewer edits content bundles in git, open data from Wikidata, Wikipedia and Wikimedia Commons enters at build time, and a student or lecturer explores the result in the browser, which links out to encyclopedias and primary texts.">

## Run it

You need [Node](https://nodejs.org/) 22.18 or newer. Nothing else: no Docker, no
database server.

```sh
corepack enable          # gives you pnpm
pnpm install
pnpm start               # http://127.0.0.1:4300
```

Version 0.1 shows a status page in three languages. It proves that the web
application, the API and the embedded database work together on your machine.
`PORT=5000 pnpm start` uses another port.

## See where it is going

Three design directions exist as working prototypes, on real data: 32 thinkers,
their links from Wikidata, summaries from Wikipedia and portraits from Wikimedia
Commons.

| A. Constellation | B. Editorial | C. Clean product |
| :-: | :-: | :-: |
| <img src="docs/assets/prototypes/constellation-explore-desktop.jpg" width="280" alt="Explorer in the constellation direction: a dark sky, the graph fills the page, glass panes float over it."> | <img src="docs/assets/prototypes/editorial-explore-desktop.jpg" width="280" alt="Explorer in the editorial direction: paper and serif type, the article on the left, the graph as a plate on the right."> | <img src="docs/assets/prototypes/product-explore-desktop.jpg" width="280" alt="Explorer in the clean product direction: light, three panes for filters, graph and reading."> |

```sh
pnpm --filter @philo-graph/prototypes dev     # http://localhost:4310
```

[Compare the three directions](docs/design/prototypes.md), with a recording of each.

## What it will do

- **Explore.** Click a thinker and see who taught, influenced and criticised whom.
  Zoom, filter, highlight a path between two thinkers, share the view as a link.
- **Read at your depth.** Every entry has an intro (120 words), a medium text and a
  deep dive, each with its sources.
- **Trust what you read.** Every text shows where it came from: a Wikipedia
  summary, an AI draft that nobody has reviewed, or a text that a person has checked.
- **Follow the links.** Encyclopedias, primary texts and lectures open in a new tab.
- **Other views.** A timeline, a map of branches and schools, guided tours.

## How it is built

One Node process serves the pages, the API and the graph on one port. The database
is a directory beside it.

<img src="docs/assets/diagrams/containers.svg" width="460" alt="The browser holds the pages and the graph explorer. One Node process holds the web server, the API under /api and the graph in memory. The API reads texts and search results from an embedded PGlite database, which the pipeline seeds from the content bundles in git.">

The content files are the only source of truth. The database and the graph file
are rebuilt from them and never edited.

<img src="docs/assets/diagrams/pipeline.svg" width="400" alt="Open data, a drafting session and a reviewer all write to the content directory in git. English holds facts, edges, images and texts; Spanish and French hold translated texts, and a hash marks a stale translation. On every commit the pipeline validates the content, bakes the layout and seeds the database and the graph file, which are not in git.">

| Part | Choice | Why |
| :-- | :-- | :-- |
| Content | [OKF v0.3](https://github.com/open-knowledge-format/open-knowledge-format) bundles, Markdown in git | [ADR 0002](docs/adr/0002-content-format-okf.md) |
| Database | PGlite: PostgreSQL in WebAssembly | [ADR 0006](docs/adr/0006-database.md) |
| API | Hono, with an OpenAPI contract | [ADR 0007](docs/adr/0007-api.md) |
| Web | TanStack Start, React | [ADR 0008](docs/adr/0008-web-framework.md) |
| Graph | 2D first, 3D on demand | [ADR 0009](docs/adr/0009-graph-renderer.md) |

[All decisions](docs/adr/README.md), each in 500 words at most. The measured ones
link the numbers of their spike in `spikes/`.

## Milestones

| Version | Milestone | A person can |
| :-- | :-- | :-- |
| 0.1 | Foundations | run the skeleton, read the decisions, choose the design |
| 0.2 | Walking skeleton | explore 30 thinkers at three depths, in three languages |
| 0.3 | Explore | search, find a path, use the timeline, share a view |
| 0.4 | Learn | follow guided tours, read the map of branches and schools |
| 0.5 | Breadth | explore the full core and about 3,000 linked entries |
| 1.0 | Scale | switch to 3D, use a small screen, deploy with Docker |

[CHANGELOG.md](CHANGELOG.md) says what each version changed.

## Develop

```sh
pnpm dev        # the web application with reload
pnpm gates      # every check; ends in one verdict line
```

Work starts from a spec in [`specs/`](specs/), with numbered acceptance criteria.
Each criterion has a test that names it. [`CLAUDE.md`](CLAUDE.md) holds the rules
for people and for coding agents, and `.claude/skills/` holds the step-by-step
methods.

## Licences

- **Code:** [Apache-2.0](LICENSE).
- **Content:** [CC BY-SA 4.0](content/LICENSE.md).
- **Images:** each keeps the licence of its source.
  [Credits of the prototype portraits](docs/assets/prototypes/CREDITS.md).

Why: [ADR 0010](docs/adr/0010-licences.md).
