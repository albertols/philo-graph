# Spike: which 2D graph renderer?

A measured comparison of sigma, cytoscape (Canvas 2D and its WebGL mode), reagraph and cosmos.gl
on one generated knowledge graph, plus 3d-force-graph for the future 3D toggle.
The outcome is in [RESULTS.md](RESULTS.md); [MARKS.md](MARKS.md) adds arrow heads and portraits
in sigma. Every number is in [results.json](results.json).

## Reproduce

Needs Node 22, pnpm 12 and Google Chrome (the stable channel, driven through Playwright; no
`playwright install` is needed). Run from this directory:

```sh
pnpm install --ignore-workspace
pnpm run build      # dist/ (benchmark pages) and dist-min/<library>/ (minimal builds)
pnpm run sizes      # raw/bundle-sizes.json and a size table
pnpm run bench      # raw/*.json, screenshots/*.jpg, results.json; 25 to 40 minutes
```

`pnpm run bench` opens no window (headless Chrome). It stops at once if WebGL reports a software
renderer; in that case run `node bench/run.mjs --headed`.

Parts of the run:

```sh
node bench/gpu-probe.mjs                              # WebGL renderer string and rAF cadence
node bench/run.mjs --only=sigma,cosmos --sizes=small  # some candidates, one size
node bench/run.mjs --passes=labels --runs=3           # one pass, fewer runs
node bench/collect.mjs                                # rebuild results.json from raw/
node bench/report.mjs --write                         # write the tables of RESULTS.md and MARKS.md
node bench/try.mjs sigma 30000 100000 --shot=/tmp/s.png   # one candidate once, verbose
node bench/check-min.mjs                              # screenshot every minimal build
pnpm run typecheck
```

Candidate ids: `sigma`, `cytoscape-canvas`, `cytoscape-webgl`, `reagraph`, `cosmos`,
`3d-force-graph`, `3d-force-graph-instanced`, `baseline` (data only, no library). For MARKS.md:
`sigma-plain`, `sigma-arrows`, `sigma-portraits` (512 px), `sigma-portraits-128`; use
`--passes=labels`.

## What is where

| Path | Content |
| --- | --- |
| `src/gen.ts` | Seeded generator (mulberry32, seed 42): nodes, edges, clusters, positions |
| `src/harness.ts` | Page-side measurement: first frame, frame times, heap, label counts |
| `src/adapters/*.ts(x)` | One adapter per candidate: mount, set camera, highlight, count labels |
| `min/<library>/` | Minimal page per library, built alone to measure its weight |
| `bench/run.mjs` | Driver: fresh Chrome per run, 5 runs per combination, medians |
| `bench/collect.mjs` | Merges `raw/` into `results.json` |
| `scripts/build.mjs`, `scripts/sizes.mjs` | Vite production builds and their minified, gzip and brotli sizes |
| `raw/` | One file per candidate, size and pass, with every frame time of every run |
| `screenshots/` | Per candidate at 3,000 nodes, labels on: the fit view, and a crop at the 4x stop in device pixels |

## Reading results.json

`candidates.<id>.<small|large>.<labels|nolabels>` holds, for each metric, `median`, `min`, `max`
and `runs` (the value of every run, in run order). `status` is `ok`, `partial` or `failed`, and
`errors` keeps the message of every failed run. `environment` records the machine, the browser,
the WebGL renderer string and the Chrome flags; `method` defines each metric in one sentence.

## Limits

- One machine, one browser, headless, a 60 Hz frame cap. Other programs were running on the
  machine during the run (`environment.loadavg1mAtStartOfEachCombination`).
- Each run starts a new Chrome process with an empty profile, after one discarded warm-up load per
  invocation. The first shader compilation after the machine had been idle was about 0.6 s slower
  in trials; that case is not in the numbers.
- Generated data with precomputed positions. No force layout is measured anywhere.
- `3d-force-graph@1.81.9` was one day old on the day of the run. The spike installed it with an
  exclusion from pnpm's minimum release age; that exclusion is removed, so `pnpm install` here
  passes from 2026-12-25 04:32 UTC. The product pins a version that has passed the age check.
- Two power states: see "Method" in RESULTS.md.
