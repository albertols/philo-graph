---
id: "008"
title: Path finder
status: accepted
milestone: M2
adr: ["0003", "0007"]
---

# Spec 008: the path finder

How does Plato reach Marx? The reader names two entities and sees the shortest chain of links
between them, each step with its sentence and its source.

## Acceptance criteria

### The walk

- **AC-008-01** `GET /api/paths?from=thinkers/plato&to=thinkers/marx` returns the shortest chains between the two, at most five, each as a list of nodes and the link between each pair. A link counts in both directions.
- **AC-008-02** Among chains of the same length, the one with the fewest unverified links comes first, then the one with the fewest contested links, then the one with the most links of influence or teaching. The same question always has the same answer.
- **AC-008-03** `via=influence` follows only the links of influence and of teaching, and only forward. It answers "did it reach?", so the answer from Marx to Plato is empty.
- **AC-008-04** `hide=works,terms` leaves those types out of the middle of a chain. The two ends may be of a hidden type.
- **AC-008-05** Each step carries the relation, its direction, its note, its sources and whether it is unverified or contested.
- **AC-008-06** An entity that does not exist gives 404. The same entity twice gives 400. Two entities with no chain give an empty list, and the answer says whether every kind of link, or the way back, would give one.

### The screen

- **AC-008-07** The reading pane of an entity offers "Find a path". The reader names the other end with the search box, and the address holds `from` and `to`.
- **AC-008-08** The pane lists the steps from top to bottom. Each step reads as a sentence in the language of the reader, shows its note and its sources, and names an unverified link as such.
- **AC-008-09** The graph shows the chain in the foreground with every name, dims the rest, and moves the camera so that the whole chain is in view.
- **AC-008-10** The reader steps through the other chains of the same length, swaps the two ends, switches to influence only, and leaves the path.
- **AC-008-11** Without a chain the pane says so, and offers the other way of looking when there is one.

## Out of scope

- The longest or the "most interesting" path.
- A path through more than two named entities (guided tours, M3).
