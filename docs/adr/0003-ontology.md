# ADR 0003: eight kinds of node, ten kinds of edge

- **Status:** accepted, 2026-12-24
- **Code:** `packages/schema/src/ontology.ts`

## Context

A student must be able to ask the graph "who taught whom", "which school is this",
"where does this word come from". An untyped "related to" link answers none of
these. Too many types make authoring slow and the picture unreadable.

## Decision

**Nodes.** Thinker, Work, Concept, Term, School, Era, Branch, Tour. A "thinker" is
anyone whose ideas the graph traces, so Darwin, Freud and Chomsky belong. A Term is
a word (*Dasein*); a Concept is the idea, which may have several terms.

**Edges.** Each has a type, a direction and at least one source.

| Edge | From | To |
| :-- | :-- | :-- |
| `influenced_by` | Thinker, School, Work | Thinker, School, Work |
| `student_of` | Thinker | Thinker |
| `criticised` | Thinker, School, Work | Thinker, School, Work, Concept |
| `member_of`, `founded` | Thinker | School |
| `authored` | Thinker | Work |
| `coined` | Thinker | Term, Concept |
| `develops` | Thinker, School, Work | Concept, Term |
| `opposes` (symmetric) | Concept, School | Concept, School |
| `part_of` | any but Tour | Concept, School, Branch, Era |

- **An edge is written once**, in the file of its subject: "Kant was influenced by
  Hume" is in `kant.md`. The validator rejects a duplicate.
- **`flow`** in the definition says which way the idea travels, so a timeline can
  draw every arrow forward in time.
- **A disputed edge** carries `contested: true` and a note that names the dispute.
- **A Tour is not an edge.** It is a node with an ordered list of stops.

## Consequences

- Filters, the path finder and the legend all read this one table.
- There is no generic "related to". A link that fits no type is prose with a footnote.
- Adding an edge type is a change to one file, an ADR amendment and a migration of nothing.

## Alternatives

- **Wikidata properties as they are.** Rejected: hundreds of them, uneven use, and
  most "influenced by" statements carry no reference ([ADR 0014](0014-open-data-sources.md)).
- **InPhO's ontology.** A real taxonomy of philosophy built from the Stanford
  Encyclopedia. Kept as a source to consult for Branch and Concept; not adopted
  whole, because its licence terms for reuse are not clear to us yet.
- **An "Argument" node** with premises and conclusions. Valuable, and too deep for
  the first release. It can be added as a ninth type without touching the others.

## Exit

Types are data. Renaming one is a scripted change of the content files and of this table.
