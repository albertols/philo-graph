# philo-graph

An open e-learning platform for philosophy. A reader explores a knowledge graph of
thinkers, ideas, schools and terms, and reads each thinker at three depths, in English,
Spanish or French. It runs on your own laptop.

<img src="docs/assets/demo/m1/explore-kant-medium.jpg" width="820" alt="The explorer with Immanuel Kant chosen. Left: filters by kind and the list of thinkers. Centre: the graph, with Kant's links to Hume, Leibniz, Hegel, Schopenhauer and others drawn as arrows and the rest dimmed. Right: the reading pane with Kant's portrait, the depths Intro, Medium and Deep, the badge 'AI draft, not reviewed' and the Medium text with footnotes.">

**Status: version 0.2, the walking skeleton.** 32 thinkers with their works, ideas and
schools go the whole way: content files, database, API, explorer, reading pane. Noam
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

<img src="docs/assets/demo/m1/walk.gif" width="720" alt="A walk through the platform: the landing page, the graph, Kant chosen from the list, the Medium and Deep texts, a jump to Hume through a link, the page in Spanish and in French, and the dark theme.">

- **Explore.** Choose a thinker in the graph or in the list. The graph keeps that
  thinker's links and dims the rest: who influenced whom, who criticised what, which
  idea a thinker developed, which school a thinker belongs to. Time runs from left to
  right.
- **Read at your depth.** Intro (a minute), Medium (the arguments) and Deep (the texts
  and the debates). Change the depth and stay on the same thinker.
- **See where a claim comes from.** A footnote names the source and the passage, and
  links it. A badge says who wrote the text and whether a person has reviewed it. A
  link that comes from Wikidata alone is marked as not yet verified.
- **Follow the links.** Encyclopedias and primary texts open in a new tab. One click
  copies a citation.
- **Change the language** between English, Spanish and French at any point. The address
  holds the whole view, so a link shares it.
- **Use the light or the dark theme,** on a wide screen or a phone. Each pane collapses.

| Dark theme | A text as a page | On a phone |
| :-: | :-: | :-: |
| <img src="docs/assets/demo/m1/explore-plato-dark.jpg" width="300" alt="The explorer in the dark theme with Plato chosen: a night sky and golden links to Socrates, Aristotle and later thinkers."> | <img src="docs/assets/demo/m1/page-nietzsche-deep.jpg" width="300" alt="Nietzsche's Deep text as a page of its own: a serif reading column with sections, footnotes and sources."> | <img src="docs/assets/demo/m1/explore-kant-phone.jpg" width="120" alt="The explorer on a phone in the dark theme: the graph on top, Kant's reading pane below."> |

## What comes next

| Version | Milestone | A person can |
| :-- | :-- | :-- |
| 0.1 | Foundations | run the skeleton, read the decisions, choose the design |
| **0.2** | **Walking skeleton** | **explore 32 thinkers at three depths, in three languages** |
| 0.3 | Explore | search, find a path, use the timeline, share a view |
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
- **Images:** each keeps the licence of its source. The reading pane names the author
  and the licence under each portrait.

Why: [ADR 0010](docs/adr/0010-licences.md).
