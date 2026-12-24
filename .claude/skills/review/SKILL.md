---
name: review
description: Use when the user wants to review, approve or reject drafted content, asks what is still unreviewed, or reports an error in a text or an edge.
---

# Help a person review content

Only a person makes a text human-reviewed. You prepare the review; you never record it.
Decision: [ADR 0005](../../../docs/adr/0005-content-trust.md).

## List what waits

```bash
pnpm content:validate --json
```

The trust tier of a file comes from `generated` and `verified` (`trustTier` in
`packages/schema/src/trust.ts`). Group the files as unverified, machine-confirmed
and human-reviewed, and show the counts per language.

## Prepare one review

1. Show the text one depth at a time, each footnoted sentence beside the passage
   of its source that supports it. Open the source; do not rely on memory.
2. Say plainly where you are unsure, and where sources disagree.
3. Apply the changes the reviewer asks for. A change of meaning updates `generated.at`.

## Record the review: the reviewer does it

The reviewer adds this line to the frontmatter by hand, or with the review screen (M4):

```yaml
verified:
  - { by: "human:<their handle>", at: "<now, RFC 3339>" }
```

The edit guard refuses this edit from an agent. Do not work around it: no shell
command, no script, no other tool. A review that an agent wrote is worth nothing
and makes every badge on the site a lie.

## An error report

1. Reproduce it: open the source that the sentence cites.
2. Fix the sentence or remove it. Update `generated.at`. The earlier review no
   longer counts, which is correct: nobody has reviewed the new sentence.
3. Tell the user which files lost their reviewed state.
