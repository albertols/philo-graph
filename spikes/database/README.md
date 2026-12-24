# Database spike

One measured comparison of embedded databases for philo-graph: PGlite, LadybugDB, `node:sqlite`
and in-memory graphology. Findings are in [RESULTS.md](RESULTS.md); every number is in
[results.json](results.json).

## Requirements

- Node 22.13 or newer (measured with 22.23.5) and pnpm (measured with 12.23.0).
- Internet access during the run: seeding `@ladybugdb/core` downloads its full-text extension
  (1.6 MB) from `extension.ladybugdb.com`, and two probes repeat that download on purpose.
- About 1.5 GB of free disk space: `lbug@0.14.3` alone unpacks to 483 MB.

## Reproduce from a clean clone

```sh
cd spikes/database
pnpm install --ignore-workspace --frozen-lockfile --allow-build=lbug --allow-build=@ladybugdb/core
node src/run-all.mjs
```

`run-all.mjs` deletes `data/`, `db/`, `out/` and `.cache/` inside this directory, then generates the
data, seeds every database, runs every measurement in its own process, one after another, and
writes `results.json`. The full run was not timed as a whole; the shorter pass below takes about three minutes.

The two `--allow-build` flags are required. pnpm blocks install scripts by default, and both
LadybugDB packages use one to copy their prebuilt binary into place. The `pnpm-workspace.yaml` in
this directory holds the same permission but is not read under `--ignore-workspace`.

A shorter pass, about three minutes, with one round instead of three and fewer launches:

```sh
ROUNDS=1 SEED_RUNS=1 COLD_LAUNCHES=5 node src/run-all.mjs
```

## Checking that you have the same data

The generator is seeded (`SEED = 20261224` in `src/generate.mjs`) and uses no clock and no
`Math.random`. `shasum -a 256 data/*/graph.json` must print:

```
a2e3ed697fcb6515ca8da488a9eae34ce5b301031c57c9aeee65ddf5ef99f32b  data/large/graph.json
383a7042e0306d80903b56f5c0dfa47acfd0649ac7a9fc18660f303c9bcd2218  data/small/graph.json
```

`results.json` records the same hashes under `meta.data`.

## Running one piece

```sh
node src/generate.mjs all                         # data/small (3,000 / 10,000), data/large (30,000 / 100,000)
node src/seed.mjs pglite large                    # candidates: pglite, lbug, ladybug-core, sqlite
node --expose-gc src/bench.mjs pglite large 1     # also: graphology; last argument is the round number
node src/coldstart.mjs large 200                  # process start to first answered query
node src/concurrency.mjs                          # second process against an open database
node --expose-gc src/hybrid.mjs large 1           # PGlite and graphology in one process
node src/install-info.mjs                         # sizes and platform coverage from node_modules
node src/probes/pglite-features.mjs               # extensions, SQL/PGQ, AGE, pgvector, BM25
node src/probes/pglite-fts-layout.mjs large       # where the tsvector should live
node src/probes/ladybug-features.mjs lbug         # or @ladybugdb/core
node src/aggregate.mjs                            # out/*.json -> results.json
```

## What is where

| Path | Content |
| --- | --- |
| `src/lib/words.mjs` | Word families in English, Spanish and French, real thinker names, test pairs for stemming |
| `src/generate.mjs` | Graph, query parameters and reference answers |
| `src/candidates/*.mjs` | Schema, seed and queries for each candidate; the SQL and Cypher under test |
| `src/bench.mjs` | 30 warm-up calls and 250 timed calls for each metric, checks against the reference answers |
| `src/run-all.mjs`, `src/aggregate.mjs` | Orchestration and pooling of the rounds |
| `src/portability.json` | Assessment of the move to a server database (read from documentation, not measured) |

## Reading the numbers

- Latency is wall time around one call, including turning the result into JavaScript values.
  Each metric has 750 samples: 3 process launches of 250 parameters.
- Database files are read once before a run, so the numbers are for a new process with a warm OS
  file cache. The first run after a reboot is slower.
- Other programs were running on the machine during the run. `results.json` lists the median of
  each round next to the pooled value so the spread is visible.
- Memory is resident set size as Node reports it, plus the peak that the OS reports.
- Cold start, seed time and memory depend on the machine. Agreement checks and search recall do not.

## Known failures that the run reports and continues past

- `lbug@0.14.3` cannot install its `fts`, `vector` or `algo` extensions: the download returns
  HTTP 404. Its text search metrics are therefore recorded as unavailable.
- The `lbug@0.14.3` feature probe ends with a segmentation fault at process exit, after it has
  written its output.
- `@ladybugdb/core@0.24.0` downloads the `algo` extension but cannot load it on macOS arm64.
