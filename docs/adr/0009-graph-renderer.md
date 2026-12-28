# ADR 0009: sigma draws the 2D explorer; 3D loads on demand

- **Status:** accepted, 2026-12-24. Amended by [ADR 0017](0017-api-finds-paths.md)
- **Evidence:** [`spikes/renderer/RESULTS.md`](../../spikes/renderer/RESULTS.md)
- **Code:** `apps/web/src/components/GraphCanvas.tsx`

## Context

A reader zooms, pans, hovers, filters and highlights a path. The explorer ships
with about 3,000 nodes and must hold 30,000 nodes and 100,000 edges. The owner
chose 2D first, with a switch to 3D. The pipeline bakes the positions, so the
browser runs no layout. The spike measured sigma, cosmos.gl, cytoscape in two
modes, reagraph and 3d-force-graph on the same data.

## Decision

1. **sigma 4 draws the 2D explorer**, with WebGL2, on a graphology graph.
2. **The browser holds the graph once.** The path finder walks the same graphology
   object that sigma draws ([ADR 0007](0007-api.md)).
3. **3d-force-graph draws the 3D view.** Its code loads when the reader turns 3D
   on, never before.
4. **One adapter** stands between the explorer and a renderer: mount, move the
   camera, highlight, pick. Both renderers implement it.
5. **The reading pane carries the same facts as text.** A canvas is opaque to a
   screen reader.

What the spike measured, on one laptop, in headless Chrome on a real GPU:

- At 30,000 nodes and 100,000 edges sigma holds the display's cap of **16.7 ms**
  for each frame, at the 95th percentile, for the camera and for the hover highlight.
- Its first frame takes **351 ms** at that size, and about **0.9 s** on battery
  in low power mode, where it still holds the cap.
- sigma adds **109 kB** to the page (gzip). 3d-force-graph adds **449 kB**.

## Consequences

- The explorer needs WebGL2. sigma has no other renderer.
- **Portraits and arrow heads hold the cap**, measured in M1
  ([`MARKS.md`](../../spikes/renderer/MARKS.md)). 3,000 portraits of 512 px fail,
  and of 128 px pass: cap the picture size before the library grows. Curved
  edges are not measured, and the explorer draws none.
- In 3D, labels need a sprite package, and 30,000 nodes were not measured. The 3D
  view may have to show the filtered part of the graph.
- The spike ran in one browser on one machine. The two losing candidates ran in
  low power mode; they lose by more than that mode costs. M5 checks Firefox,
  Safari and an older laptop.

## Alternatives

- **cosmos.gl 3.6.** It also holds the cap, starts faster and uses less memory.
  It has no labels, weighs twice as much and keeps its own copy of the graph.
- **cytoscape 3.35, Canvas 2D.** Fine at 3,000 nodes. At 30,000 a frame of the
  hover highlight takes a third of a second.
- **cytoscape, WebGL mode.** Experimental. At 30,000 nodes a frame of a camera
  move takes a third of a second.
- **reagraph 4.32.** It misses the cap at 3,000 nodes, and the page crashed at
  30,000 in every run.

## Exit

The adapter of decision 4 is the seam. cosmos.gl is the replacement if the graph
outgrows sigma: it passed the same test with less memory.
