# ADR 0005: every text shows where it came from and who checked it

- **Status:** accepted, 2026-12-24
- **Code:** `packages/schema/src/trust.ts`, `scripts/hooks/guard.ts`

## Context

An agent drafts most of the text: about three million words at the first release.
Philosophy is easy to get subtly wrong, and a confident wrong sentence teaches a
student the wrong thing. The owner reviews, but not everything, and not at once.

## Decision

Each node offers three things, kept apart on the screen:

1. **A Wikipedia summary** in the reader's language, with its attribution.
2. **Curated links**: encyclopedias, primary texts, lectures.
3. **Our own text** at three depths, drafted by an agent.

For our own text:

- **Every factual sentence has a footnote** to an entry in `sources`. No source, no sentence.
- **Every edge names a source.**
- **`generated` names the tool** that wrote the text. `verified` lists who checked it.
- **The trust tier is computed**, as OKF section 5.3 defines: unverified,
  machine-confirmed, human-reviewed. A check that is older than the last change
  of the text does not count.
- **A second agent checks the citations** before a text is machine-confirmed: it
  opens each source and confirms each footnoted sentence.
- **Anything below human-reviewed shows the badge "AI draft, not reviewed".**
- **Only a person records a human review.** The edit guard refuses an agent's edit
  that adds a `human:` actor.
- **A living person** gets an Intro only until a person has reviewed the longer texts.
- **Disputed readings** are shown as a debate with sources, without a verdict.

## Consequences

- A reader always knows what kind of text they are reading.
- A correction of meaning removes the reviewed state of that file. That is correct
  and it costs the reviewer a second look.
- The first release will show many badges. They are honest.
- Stanford and Internet Encyclopedia articles are cited and linked, never copied:
  they are copyrighted.

## Alternatives

- **Wikipedia and links only.** Lowest risk, but no three depths and no voice that
  fits a student. Kept as the floor: it is always there beside our text.
- **Only human-written text.** Highest trust; the graph would stay very small.
- **Show drafts without a badge.** Rejected: it spends the reader's trust.

## Exit

The badge rule is one function. If a university adopts the platform and reviews
its content, it can raise the bar to "show only human-reviewed text" with a filter.
