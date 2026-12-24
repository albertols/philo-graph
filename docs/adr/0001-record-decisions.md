# ADR 0001: record decisions as short ADRs

- **Status:** accepted, 2026-12-24

## Context

Most of this repository is written by an agent, in sessions that do not remember each
other. A choice that lives only in a conversation is lost, and the next session
makes it again, differently.

## Decision

Every choice that is costly to reverse gets one file in `docs/adr/`, 500 words at
most, with the same five headings: context, decision, consequences, alternatives, exit.

- A measured choice links the `RESULTS.md` of its spike in `spikes/`. The spike
  owns the numbers; the ADR quotes at most five.
- The code that carries a decision names its ADR in a comment.
- An accepted ADR is not rewritten. A later ADR amends or supersedes it, and the
  old status says so.
- `CLAUDE.md` lists the constraints that follow from the ADRs, not their reasons.

The recipe is the `adr` skill.

## Consequences

- A new session learns the state of the project from `CLAUDE.md`, the ADR index and the specs.
- A decision costs ten minutes to write. That is the point: it is cheaper than making it twice.
- The `docs` gate checks the word limit, the links and the index.

## Alternatives

- **One long design document.** It has many jobs, so nobody keeps it true.
- **Decisions in commit messages or PR descriptions.** Nobody reads them before coding.

## Exit

None needed: an ADR that turns out wrong is superseded by the next one.
