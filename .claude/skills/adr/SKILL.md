---
name: adr
description: Use when a choice is made that is costly to reverse (a framework, a database, a format, a licence, a rule of the content or of the harness), or when a later choice changes an earlier one.
---

# Write an architecture decision record

1. **Take the next number** in `docs/adr/`. File name: `NNNN-short-title.md`.
2. **Fill the template** below, in 500 words at most. Follow the writing rules of
   the `visual-first-documentation` skill.
3. **Link the evidence.** A measured choice links the `RESULTS.md` of its spike and
   quotes at most five numbers. Do not copy the table; the spike owns the numbers.
4. **Add one line** to `docs/adr/README.md`.
5. **Point the code at it.** The first comment of the file that carries the
   decision names the ADR: `// Decision: docs/adr/0006-database.md`.
6. **Run `pnpm gates --only docs`.**

```markdown
# ADR NNNN: <decision in a few words>

- **Status:** accepted, 2026-12-24
- **Evidence:** [spike](../../spikes/<name>/RESULTS.md)

## Context
What forces the choice. Two to four sentences.

## Decision
What we do, in the present tense. One short paragraph, then a list if needed.

## Consequences
What gets easier, what gets harder, what we must now keep true.

## Alternatives
Each one in a line: what it is, and the reason it lost.

## Exit
What would make us change this, and what the change would cost.
```

## Change a decision

Do not rewrite an accepted ADR. Write a new one, and add "Amended by ADR NNNN" or
"Superseded by ADR NNNN" to the status of the old one. The old decision stays readable.
