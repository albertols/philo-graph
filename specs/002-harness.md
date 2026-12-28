---
id: "002"
title: Harness
status: accepted
milestone: M0
adr: ["0012", "0013"]
---

# Spec 002: harness

The harness is the inner loop of this repository. It tells a person or an agent, in one line,
whether the work is sound. It costs no tokens when the work is sound.

## Acceptance criteria

- **AC-002-01** `pnpm gates` runs every gate and ends in one line: `ALL N GATES PASSED`, `FAILED: <names>` or `INCOMPLETE: <reason>`.
- **AC-002-02** `pnpm gates --only <names>` runs a subset, and the verdict says that it is a subset. An unknown name exits with 2.
- **AC-002-03** The `specs` gate fails when an accepted criterion has no test, and when a test names a criterion that no spec declares.
- **AC-002-04** The `docs` gate reports a broken relative link, a mermaid block and a document over its word limit.
- **AC-002-05** The edit guard refuses an edit of a generated or vendored file and says what to edit instead.
- **AC-002-06** The edit guard refuses a content edit that adds a `human:` actor to `generated` or `verified`. A `human:` author of a source is allowed.
- **AC-002-07** The after-edit check prints nothing when the edit is sound, and prints a short reason when lint, types or content rules fail.
- **AC-002-08** After an edit of a content file the check shows the errors of that entity only, in any language, so that two agents can draft two entities side by side.
- **AC-002-09** A gate that fails prints the name of every failed test, and the end of its output.

## Out of scope

- End-to-end, accessibility and performance gates. They arrive with the first screens (M1).
