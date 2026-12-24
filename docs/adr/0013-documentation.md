# ADR 0013: figures first, one owner per fact, no mermaid

- **Status:** accepted, 2026-12-24
- **Code:** `scripts/docs-check.ts`, `scripts/render-diagrams.ts`, the `visual-first-documentation` skill

## Context

The owner and the first readers learn from pictures. Long documents rot: the same
fact appears in three places and is true in one.

## Decision

- **A reader gets the answer from the figure and the first sentence.**
- **Each document has one job and a word limit:** README 1,200, CLAUDE.md 900,
  ADR 500, spec 700, how-to 800. A document over its limit is split.
- **One owner per fact.** A number lives in the `RESULTS.md` of its spike. A
  diagram lives in one `.d2` or `.drawio` file. Other pages link them.
- **Diagrams are D2**, rendered with the ELK layout engine, or draw.io when the
  position of a box carries meaning. Source and SVG are committed side by side.
- **No mermaid.** The gate fails on a mermaid block.
- **Each figure states its claim** in a comment, and the code to read when it must change.
- **One level per figure**, after the C4 model: context, container, component.
- **Colour names the layer:** green content, slate pipeline, blue database, orange
  API, purple web, white outside data. Never status.
- **Plain technical English**, after ASD-STE100: one idea per sentence, active
  voice, one name per thing, limits stated beside the claim.

The `docs` gate checks links, word limits, mermaid, the claim comment, that every
figure is rendered and shown by some page, and that the ADR index is complete.

## Consequences

- The architecture can be read from four figures: context, containers, the content
  pipeline, and a request through the stack.
- A changed diagram is a changed text file, so a pull request shows what moved.
- Rendering needs the `d2` program. Without it the SVGs can be read but not rebuilt.
- Writers must cut. The limit is the feature.

## Alternatives

- **Mermaid.** Renders on GitHub with no build. Rejected by the owner: weak layout
  control and no shared style.
- **Hand-drawn images.** Good to look at; nobody updates them.
- **A documentation site generator.** Useful when there is much to read. Not yet.

## Exit

D2 files are text. If the tool is abandoned, the committed SVGs still render, and
the sources convert to another graph language with a script.
