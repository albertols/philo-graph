# ADR 0015: the pipeline bakes the layout, with thinkers on a time axis

- **Status:** accepted, 2026-12-25
- **Evidence:** [`spikes/renderer/RESULTS.md`](../../spikes/renderer/RESULTS.md), [spec 004](../../specs/004-dataset.md)
- **Code:** `packages/pipeline/src/layout.ts`

## Context

A reader learns a map by its shape. A layout that the browser computes on each
visit moves every node, costs seconds on a large graph, and differs between two
students who look at the same link. [ADR 0009](0009-graph-renderer.md) already
assumes that the browser runs no layout. The graph also has a natural order that a
free force layout loses: time.

## Decision

The pipeline computes one position for each entity when it builds the database.

1. **Thinkers stand on a time axis**, from left to right in the order of birth.
   The step between two neighbours follows the years between them, within a
   minimum and a maximum, so that antiquity is not a line of 2,000 empty years.
2. **Everything else settles around them** in a force simulation (d3-force): a
   work stays close to its author, a concept between the thinkers who share it.
3. **Each node keeps room** for its label. A node without a link takes no part:
   it stands in rows under the graph.
4. **The same content gives the same positions.** The start positions come from a
   hash of the id, and the simulation runs a fixed number of steps.
5. **The positions travel with the graph document** of the API. The browser draws
   them and never moves a node.
6. **A thinker's era** is the era that holds the year 45 years after the birth:
   the time of the mature work, not of the childhood.

## Consequences

- A node is where the reader last saw it, on every machine and in every language.
- The explorer opens without a layout step; a link to a view shows the same picture.
- The axis lets a reader see who could have read whom.
- New content moves the neighbours of the new node. A change of a constant in
  `layout.ts` moves every node, so `BUILDER_VERSION` must change with it.
- The vertical position carries no meaning. The legend must not suggest one. The
  explorer draws it 1.5 times higher, to fill the stage.

## Alternatives

- **Layout in the browser** (ForceAtlas2 in a worker): no build step, but a moving
  picture, seconds of settling at 30,000 nodes, and no stable link.
- **A free force layout, baked:** stable, but it hides the order in time.
- **Hand-placed positions:** the best picture at 30 thinkers, not maintainable at 3,000.
- **A strict timeline for every node:** concepts and schools have no single year.

## Exit

A reader who wants another arrangement (by school, by branch) gets a second baked
layout beside this one; the graph document then holds a position for each
arrangement. A layout in the browser stays possible, because the renderer accepts
any position. Neither change touches the content.
