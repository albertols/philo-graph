# philo-graph: what an agent must know

An e-learning platform for philosophy, built around a knowledge graph that a reader
explores. It runs on a laptop with Node only. The repository is public.

## Commands

| To | Run |
| :-- | :-- |
| Install | `pnpm install` |
| Start the platform | `pnpm start` (http://127.0.0.1:4300) |
| Work on a screen | `pnpm dev` |
| Check everything | `pnpm gates` |
| Check a part | `pnpm gates --only types,lint,unit` (`--list` names the gates) |
| Fix format and imports | `pnpm format` |
| Check the content | `pnpm content:validate` |
| Refresh names and summaries | `node packages/pipeline/src/cli.ts ingest content` (network) |
| Render the figures | `node scripts/render-diagrams.ts --fix` |

`pnpm gates` ends in one line: `ALL 9 GATES PASSED`, `FAILED: <names>` or
`INCOMPLETE: <reason>`. Quote that line when you report. Do not say that work is
done on `INCOMPLETE`.

## Map

| Path | Holds |
| :-- | :-- |
| `content/{en,es,fr}/` | The source of truth: OKF v0.3 bundles. English holds facts and edges |
| `content/wikimedia/` | Names and summaries, written by `philo ingest` only |
| `packages/schema/` | The ontology and the zod schemas, one per shape |
| `packages/pipeline/` | `philo validate`, `ingest`, `build`: content to database |
| `packages/store/` | The database (PGlite): build it, read it |
| `packages/graph/` | Graph walks, for the API and the browser |
| `apps/api/` | The Hono application |
| `apps/web/` | TanStack Start. It mounts the API under `/api` |
| `e2e/` | Tests of the built server, over HTTP and in Chrome |
| `specs/` | Behaviour, as numbered acceptance criteria |
| `docs/adr/` | Decisions. Read the index before you propose a change of stack |
| `scripts/` | Gates, hooks, the figure renderer |
| `spikes/` | Evidence behind ADRs. Read `RESULTS.md`, not the raw files |
| `third_party/` | Unchanged copies. Never edit |

## The loop

1. **Spec first.** A behaviour gets acceptance criteria in `specs/NNN-*.md`
   (`AC-NNN-NN`). Load the `spec` skill.
2. **Test first.** The name of each test starts with the id of its criterion. The
   `specs` gate fails on a criterion with no test.
3. **Code**, then `pnpm gates --only <the gates you touched>`.
4. **Look at it.** After a change to a screen, load `graph-ux-check` and drive the
   page in Chrome. A passing test does not show a broken layout.
5. **Full `pnpm gates`** before a commit.

Two hooks run on every edit: a guard for generated files, and a check that is
silent when the edit is sound. When it speaks, fix the cause.

## Rules that the code does not show

- **Only a person records a review.** Never write a `human:` actor into `generated`
  or `verified`. Drafted text stays "AI draft, not reviewed" until the owner reviews it.
- **Every text and every edge has a source.** Never copy text from the Stanford or
  the Internet Encyclopedia of Philosophy: cite them and write new prose.
- **Images are free-licensed only**, each with author, licence and source. An image
  that is public domain in one country only is held back.
- **English is canonical.** Spanish and French files hold prose only, with the
  hash of the English text that they translate.
- **The database is rebuilt, never edited.** `pnpm start` builds it when the content
  changed. One process owns a directory of `.philo/db`: never write into an open one.
- **Do not edit generated files:** `*.gen.ts`, `docs/assets/diagrams/*.svg`,
  `pnpm-lock.yaml`. Edit their source.
- **No mermaid.** Figures are D2, in `docs/assets/diagrams/`. A measured number is
  typed once, in the `RESULTS.md` of its spike.
- **No private name** in a file, a figure, a commit or an example.
- **Living people** get the Intro depth only, until a person has reviewed it.

## Versions are newer than your training

TypeScript 7, zod 4, Vitest 5, Biome 2, Hono 5, TanStack Start 1.170, Nitro 3,
PGlite 0.6, Vite 8, React 19.3, sigma 4. Before you use an API from memory, read the types
or the README of the installed package in `node_modules/`.

pnpm refuses a package that was published less than a day ago. Pin the version
before it. Do not add an exclusion.

Node runs the TypeScript of `packages/`, `apps/api/` and `scripts/` directly. Use
erasable syntax only (no `enum`, no parameter properties) and write the `.ts`
extension in imports.

## Skills

| When | Skill |
| :-- | :-- |
| Any new or changed behaviour | `spec` |
| A choice that is costly to reverse | `adr` |
| Any document or figure | `visual-first-documentation` |
| A new thinker, concept, school or edge | `add-entity` |
| Intro, Medium or Deep text | `draft-content` |
| A Spanish or French file | `translate` |
| The owner reviews content | `review` |
| A screen changed | `graph-ux-check` |
| A milestone is complete | `release` |

## Working with the owner

- **One branch and one pull request for each milestone**, with a demo: screenshots,
  a GIF, the verdict line of the gates. Then stop. The owner merges.
- Never push to `main`. Never merge.
- Report a failure with its output. Say what you did not check.

## Spend few tokens

- Search with a pattern before you read a whole file.
