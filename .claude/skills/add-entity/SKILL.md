---
name: add-entity
description: Use when adding or changing a thinker, work, concept, term, school, era, branch or tour in content/, or an edge between two of them.
---

# Add an entity or an edge

The contract is [spec 001](../../../specs/001-content-format.md). The types and the
edges are in `packages/schema/src/ontology.ts`. Read that file; do not guess an edge type.

1. **Check that it is new.** Search `content/en/` for the name and for its Wikidata id.
2. **Create the English file** in the directory of its type, lower case and hyphenated:
   `content/en/thinkers/ortega-y-gasset.md`. Copy the shape from
   `packages/pipeline/test/fixtures/sample/en/thinkers/kant.md`.
3. **Fill the facts once, here only:** `x-philo-wikidata`, the years (a negative year
   is BCE, `circa: true` when approximate), the image, the resources.
4. **Add each edge to the file of its subject.** "Kant was influenced by Hume" goes in
   `kant.md` as `influenced_by` with target `/thinkers/hume.md`. Every edge names at
   least one id from `sources`. Mark a disputed edge `contested: true` and say who
   disputes it in `note`.
5. **Add the image** only with a free licence (PD, CC0, CC BY, CC BY-SA). Record
   licence, author and source page. No free image: leave the key out.
6. **Set the trust fields honestly:** `status: draft`, and `generated` names the
   tool that wrote the text. Never write a `human:` actor; the edit guard refuses it.
7. **Run** `pnpm content:validate`. Fix every error. A `translation-missing`
   warning is expected until the `translate` skill has run.

## Edge or prose?

An edge is a claim that a scholar would recognise and a source states. "Read with
interest" is prose. When in doubt, write it in the Medium text with a footnote and
add no edge.

## A stub

A node that exists only to be linked gets `x-philo-stub: true`, a title, a
description and its Wikidata source. It needs no translation and no body.
