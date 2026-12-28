# ADR 0017: the API finds a path, and the explorer asks it

- **Status:** accepted, 2026-12-28. Amends [ADR 0007](0007-api.md) and [ADR 0009](0009-graph-renderer.md)
- **Evidence:** [spec 008](../../specs/008-paths.md); the speed is in [`spikes/database/RESULTS.md`](../../spikes/database/RESULTS.md)
- **Code:** `packages/graph/src/paths.ts`, `apps/api/src/paths.ts`

## Context

ADR 0007 and ADR 0009 expected the explorer to find a path in the graph that the
browser already holds. The path finder of M2 shows more than a chain of nodes. Each
step is a sentence with its note and its sources, and the browser does not hold those.

## Decision

1. **`GET /api/paths` answers the whole question:** the chains in their order, with the
   words and the sources of each step. The explorer asks it and draws the answer.
2. **The graph is still walked in memory**, by the same package `packages/graph`. The API
   loads the graph once for each open database. The database never walks edges.
3. **The browser keeps the walks that need no words:** neighbours, filters, highlights.

## Consequences

- One request gives the pane, the graph and the page from the server the same answer. An
  address that holds a path opens complete, without a second step in the browser.
- The graph that the browser loads stays small: it has no notes and no sources.
- A path needs the server. The platform runs on the laptop of the reader, so the way is short.

## Alternatives

- **Walk in the browser, then fetch the words.** Two steps, and the order of the chains
  would exist in two places.
- **Send notes and sources with the graph.** Every reader would load the words of every
  link to see a few.

## Exit

The walk is a pure function of `packages/graph`, which runs in the browser too. A static
site without a server would call it there and ship the words as files.
