---
name: release
description: Use when a milestone is complete and it is time to open its pull request, and when the user asks for a version, a changelog entry or a demo.
---

# Close a milestone with one pull request

The user reviews at milestone boundaries. One branch, one PR, one demo; the user merges.

1. **Run `pnpm format`, then `pnpm gates`.** Copy the last line as it is. Anything
   but `ALL N GATES PASSED` goes in the PR in plain words, with the output.
2. **Check the work in the browser** with the `graph-ux-check` skill, and keep its
   screenshots and its GIF.
3. **Update `CHANGELOG.md`:** one section per version, newest first, with what a
   user can now do, what changed for a developer, and what is known to be missing.
4. **Set the version** in the root `package.json`: M0 is 0.1.0, M1 is 0.2.0, and so on.
5. **Commit on the milestone branch** (`m1-walking-skeleton`), never on `main`.
   Small commits, each one passing the gates.
6. **Push and open the PR.** The description holds, in this order:
   - what a person can now do, in three lines;
   - the demo: screenshots and the GIF, committed under `docs/assets/demo/<milestone>/`;
   - the gates verdict line;
   - the decisions taken (links to the new ADRs) and the questions left for the user;
   - what was planned and is not in it, with the reason.
7. **Stop.** Do not merge. Do not start the next milestone on top of an unmerged one.

The tag `vX.Y.0` is made on `main` after the user has merged, when they ask for it.
