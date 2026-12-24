# ADR 0012: specs first, tests first, one verdict line

- **Status:** accepted, 2026-12-24
- **Code:** `scripts/gates.ts`, `scripts/spec-coverage.ts`, `scripts/hooks/`; [spec 002](../../specs/002-harness.md)

## Context

An agent writes most of the code and reports its own results. Its report is worth
only what a machine can confirm. Each check that prints pages of output also costs
tokens in every later turn.

## Decision

- **Spec-driven.** A behaviour has a spec in `specs/`, with numbered acceptance
  criteria: `AC-003-02`.
- **Test-first.** A test names the criterion it checks. The `specs` gate fails when
  an accepted criterion has no test, or a test names a criterion that does not exist.
- **One command, one line.** `pnpm gates` runs every gate with its own exit status
  and ends in `ALL N GATES PASSED`, `FAILED: …` or `INCOMPLETE: …`. That line is
  quoted as it is; nobody summarises it.
- **A gate that cannot run says so.** A missing tool gives `INCOMPLETE`, not a pass.
- **Hooks keep the loop short.** After each edit, a hook checks lint and types of
  that file's project, or the content rules. It prints nothing on success and at
  most 14 lines on failure.
- **A guard refuses** edits of generated files, and an agent's attempt to record a
  human review ([ADR 0005](0005-content-trust.md)).
- **A test must have teeth.** Break the rule once and see the test fail.
- **The browser is part of the loop.** Screens are checked with the Claude in
  Chrome extension (`graph-ux-check` skill), and each milestone PR carries a recording.

The gates today: types, lint, unit, specs, content, okf, docs. End-to-end,
accessibility and performance gates arrive with the first screens.

## Consequences

- "Done" has one meaning: the verdict line, and a look in the browser for a screen.
- A spec that is `planned` does not block; a spec that is `accepted` does.
- The hook never rewrites a file. Formatting is `pnpm format`, once, before the gates.
- Skills hold the recipes, so `CLAUDE.md` stays short and is cheap to load.

## Alternatives

- **GitHub Spec Kit or OpenSpec.** Fuller workflows with their own commands and
  files. Rejected for now: a Markdown file with ids and one gate gives the
  traceability we need with nothing to install.
- **A hook that runs every gate after every edit.** Thorough and slow; the cost
  lands on every turn.
- **A hook that formats the file.** It changes a file behind the agent's back, and
  each change is reported back as a diff. Net cost, no gain.

## Exit

The gates are a list in one file. Any of them can be replaced without touching the others.
