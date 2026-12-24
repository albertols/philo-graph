---
name: spec
description: Use before building or changing any behaviour (a screen, an API route, a pipeline step, a content rule, a gate). It gives the spec-driven, test-first loop of this repository.
---

# Spec first, then a failing test, then code

Decision: [ADR 0012](../../../docs/adr/0012-harness.md).

1. **Find the spec.** `specs/NNN-name.md` owns one behaviour. Extend it, or add the
   next number. Frontmatter: `id`, `title`, `status: planned`, `milestone`, `adr`.
2. **Write the acceptance criteria.** One line each, `**AC-NNN-NN**`, observable
   from outside: what a user, a caller or a command sees. No implementation words.
3. **Set `status: accepted`** when the user or the plan has agreed to the behaviour.
   From then on the `specs` gate requires a test for every criterion.
4. **Write the test first.** Put the criterion id at the start of the test name:
   `it("AC-003-02 shows the neighbours of the selected node", ...)`. Run it and
   see it fail for the right reason.
5. **Write the least code** that passes. Then refactor with the test green.
6. **Check that the test has teeth.** Break the rule in the code once; the test
   must fail. A test that survives is not a test.
7. **Run `pnpm gates`.** Report its last line as it is.

## Where a test goes

| The criterion is about | Test |
| :-- | :-- |
| a rule or a function | Vitest, `packages/*/test` or `apps/*/test` |
| an API route | Vitest against the running handler, no network |
| what a user sees or does | Playwright, `e2e/*.spec.ts` |
| the look of a screen | Playwright screenshot, compared with the committed one |

## Do not

- Change a criterion to match the code. Change it only when the behaviour changes,
  and say so in the PR.
- Name a criterion in a test that does not check it.
- Leave a criterion of an accepted spec without a test "for later". Set the spec
  back to `planned`, or split the criterion into a new planned spec.
