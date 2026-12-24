---
name: draft-content
description: Use when writing or rewriting the Intro, Medium or Deep text of an entity in content/en. It sets the sourcing rules, the three depth levels and the independent citation check.
---

# Draft the three depths

Philosophy is easy to get subtly wrong. A draft is useful only when a reader can
check it. Decision: [ADR 0005](../../../docs/adr/0005-content-trust.md).

## Sources, in this order

1. **Primary texts** in a public-domain edition: Project Gutenberg, Wikisource,
   Internet Archive. Give the work and the section, not a page of one printing.
2. **Peer-reviewed encyclopedias:** Stanford Encyclopedia of Philosophy, Internet
   Encyclopedia of Philosophy. Cite and link them. Never copy or closely paraphrase
   them: they are copyrighted.
3. **Wikidata** for dates, places and identifiers.

Open each source in this session before you cite it. Do not cite from memory. A
quotation is word for word from a text you have open, in quotation marks, with its
locator. No source for a claim: leave the claim out.

## The three depths

| Depth | Reader | Length | Holds |
| :-- | :-- | :-- | :-- |
| `# Intro` | a curious 16-year-old | 120 words at most | who or what, why it matters, one image or example. No jargon without a gloss. |
| `# Medium` | an undergraduate | about 500 words | the main claims and arguments, key terms linked to their own files, the main critics |
| `# Deep` | a master's or PhD student | about 1,500 words | the arguments in order, primary passages, readings that disagree, open problems |

- Each depth stands alone. Medium does not say "as said above".
- Link another entity with a normal Markdown link the first time it appears.
- Every factual sentence ends with a footnote whose label is an id in `sources`.
- **Disputed readings** go in a `## Debates` part: name each position and its
  source. Give no verdict. Hard biography (a thinker's politics, crimes, prejudice)
  is stated plainly, sourced, and neither excused nor used to dismiss the work.
- **A living person** gets an Intro only. Medium and Deep wait for a human review;
  the validator enforces it.

## Record what happened

```yaml
status: draft
generated: { by: "claude-code/<model id>", at: "<now, RFC 3339>" }
```

Change `generated.at` when the meaning of the text changes, not for a typo.

## The citation check: a second agent, not you

1. Start a fresh agent with the file path only. Do not give it your reasoning.
2. It opens every cited source and checks each footnoted sentence: does the source
   say this? It lists every failure with the sentence and the reason.
3. You fix or remove each failed sentence, then it checks again.
4. Only when nothing fails, add
   `verified: [{ by: "citation-checker/<model id>", at: "<now>" }]`.

That makes the text machine-confirmed. It still shows the "AI draft, not reviewed"
badge until a person reviews it (the `review` skill).

## Finish

Run `pnpm content:validate`, then the `translate` skill.
