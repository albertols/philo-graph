# ADR 0006: PGlite holds the content and the search index

- **Status:** accepted, 2026-12-24
- **Evidence:** [`spikes/database/RESULTS.md`](../../spikes/database/RESULTS.md)
- **Code:** `apps/api/src/store.ts`

## Context

The platform starts with Node only ([ADR 0011](0011-run-mode.md)): no database
server, no native build. The store must search long texts in English, Spanish and
French, across word forms, missing accents and typos. It holds 3,000 nodes now and
must hold 30,000. A public deployment must later move to a server database without
a rewrite. The spike measured PGlite, two builds of LadybugDB, `node:sqlite` and
graphology at both sizes.

## Decision

1. **PGlite 0.6:** PostgreSQL 19 compiled to WebAssembly, inside the server
   process. The data is a directory, `.philo/db`, that git ignores.
2. **It holds texts, sources, edges and the search index:** Snowball stemmers for
   the three languages, `unaccent`, and a trigram index for typos.
3. **It does not walk the graph** ([ADR 0007](0007-api.md)).
4. **One process owns the directory.** The pipeline seeds a new directory; it
   never writes into an open one.
5. **Only PostgreSQL SQL**, and only inside the store adapter.

What the spike measured, on one laptop:

- The install is **26 MB**, with no native code and no install script. It covers
  macOS, Windows and Linux.
- At 30,000 nodes every kind of search answers within **7 ms** at the 95th percentile.
- Typo search puts the target in the first five results for **250 of 250** queries.

## Consequences

- **Memory:** about **280 MB** after open, at either size. Fine on a laptop, and
  a cost on a small host.
- **No lock.** A second process wrote to an open directory, and **1 of 2** writes
  was lost without an error. Rule 4 exists for this.
- PGlite has the slowest seed and the largest directory of the candidates. The
  database is rebuilt from the content, so only the seed time matters.
- Stemming misses irregular plurals such as "hypotheses". The content lists such
  forms as aliases (M2).
- Not measured: a PostgreSQL server, Windows and Linux. CI runs the store test
  on all three systems.

## Alternatives

- **LadybugDB (`@ladybugdb/core` 0.24).** A graph database with a shortest-path
  operator. It needs a native binary, an install script that pnpm blocks, and a
  download at the first seed. Its French search misses accents. No server version.
- **`lbug` 0.14.** Its extension downloads fail, so it has no full-text search.
  It has no binary for Intel Macs.
- **`node:sqlite`.** The smallest and the quickest to start. Its search stems
  English only, and no server database stands behind it.
- **graphology alone.** It stores nothing and searches nothing.
- **A PostgreSQL server in Docker.** It breaks ADR 0011 for a local run. It is
  the exit.

## Exit

The API reaches the database through one adapter with a small interface. A
PostgreSQL server is a second adapter and a Compose file. The SQL stays.
