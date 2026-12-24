---
name: visual-first-documentation
description: Use when writing, updating or shortening any document of this repository (README, ADR, spec, how-to, PR description with a figure), when drawing or redrawing an architecture, module, flow or sequence diagram, and when replacing a mermaid block.
---

# Visual-first documentation

A reader gets the answer from the figure and the first sentence. The rest is
detail, and it is short. Decision: [ADR 0013](../../../docs/adr/0013-documentation.md).

**Two sources of truth.** A measured number is typed once, in the `RESULTS.md` of
its spike. A diagram is drawn once, in a `.d2` or `.drawio` file. Everything else
links or shows them.

## Work in this order

1. **Read the code** that the document describes, and run its commands. Old text is
   a claim, not evidence.
2. **Write the claim** of each figure in one sentence. No claim, no figure.
3. **Choose the form** (next table). Search `docs/assets/diagrams/` first, and reuse
   a figure that exists.
4. **Write the text** around the figures, with the rules below.
5. **Look at every figure** you rendered, at the width a page gives it (900 px).
6. **Run the checks** (last section).

## Choose the form

| The reader asks | Use |
| :-- | :-- |
| What is this system and what is around it? | D2 or draw.io context figure |
| Which services or packages are there, and what goes between them? | D2, top-down or left to right |
| Who calls whom, in what order? | D2 sequence |
| Which case am I in? | table, or D2 decision tree from 4 cases up |
| How big, how fast? | the number list of the spike, or a chart (load the `dataviz` skill) |
| What are the values, names or limits? | table |
| Is it one number? | one sentence |

**One level per figure** ([C4 model](https://c4model.com/diagrams)): context (the
system and its neighbours), container (web, API, database, pipeline, content),
component (modules in one of them). Do not put a function name in a context figure.

Never add a mermaid block. The `docs` gate fails on one.

## Draw

Read [`references/diagrams.md`](references/diagrams.md) before you draw: the D2
skeleton, the classes, how to render and what goes wrong.

- **Colour names the layer:** green content, slate pipeline, blue database, orange
  API, purple web, white outside data. Never use it for status.
- **At most 9 boxes, 3 lines per box, 5 words per arrow.** More means two figures.
- **Alt text says what the figure says**, not what it is ("Architecture diagram").
- **An animation explains a change over time.** One idea per animation, with a
  pause control and a still frame for `prefers-reduced-motion`.

## Write

The rules follow [ASD-STE100](https://www.asd-ste100.org/), adapted to software.

- One idea per sentence. At most **20 words** in an instruction, **25** elsewhere.
- Active voice, present tense. Name the actor: "The pipeline seeds the database."
- One name per thing. Do not alternate "node", "entity" and "concept" for variety.
- No hyperbole, no filler, no history of how the text came to be.
- State limits next to the claim: "measured on one laptop, headed Chrome".
- Instructions are numbered steps that start with a verb. Facts are not steps.
- Bold is for the words a reader scans for, not for whole paragraphs.

## Give each document one job

| Document | Its one job | Words, at most |
| :-- | :-- | --: |
| README | what it is, proof, first command, where to go next | 1,200 |
| CLAUDE.md | what an agent must know in every session | 900 |
| ADR | context, decision, consequences, alternatives | 500 |
| Spec | one behaviour and its acceptance criteria | 700 |
| How-to | one task from start to a checked result | 800 |
| Spike `RESULTS.md` | the evidence behind one ADR | 1,500 |

The count is `wc -w` of the file. A document over its limit has two jobs. Split it,
or link the page that owns the other one. Another page owns the fact? Link it, do
not repeat it.

## Shorten a document

1. List its decisions, numbers, limits and warnings before you cut.
2. Check each against the code. Leave out what is out of date, and report it to the user.
3. Rewrite. Keep each item of the list, or link the page that now holds it.
4. For an ADR, the decision must not change. When a later ADR replaces part of it,
   write "Amended by" with a link in the status, and keep the original decision.

## Cite

A decision that leans on an outside method links its primary source on the spot:
the specification or the vendor's own page, not a blog. Code comments name the ADR
or the spec, never a URL.

## Check

```bash
node scripts/render-diagrams.ts --fix   # render what is stale (needs d2)
pnpm gates --only docs                  # links, word limits, diagrams, no mermaid
```

No private name in a figure, a caption or an example. The repository is public.
