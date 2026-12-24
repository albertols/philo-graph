---
name: graph-ux-check
description: Use after any change to a screen, the graph explorer, a style or an animation, before saying that it works, and when recording the demo of a milestone.
---

# Look at it in a real browser

Tests say that the code does what the spec says. Only a look says that it is good.
Use the Claude in Chrome extension; load its tools in one `ToolSearch` call first.

## The loop

1. **Start the stack:** `pnpm start`, in the background. Wait for the "ready" line
   and take the URL from it.
2. **Open a new tab** on that URL. Never reuse a tab of the user.
3. **Walk the path of the change**, as a student would: land, search, select a
   node, read the three depths, switch language, follow an edge, go back.
4. **Take a screenshot at each step**, at 1440 x 900 and at 390 x 844.
5. **Read the console** with the pattern `error|warn|failed`. An error is a defect
   even when the screen looks right.
6. **Judge it** against the list below. Fix, then walk the path again.
7. **Record the demo** with `gif_creator` when the path is right: extra frames
   before and after each action, a name that says what it shows.
8. **Stop the stack** by its process id.

## Judge

- **First second:** does the screen say what it is and what to do next, without scrolling?
- **Legibility:** every label readable at the default zoom; contrast at least 4.5:1.
- **The graph:** the selected node is obvious; its neighbours stand out; the rest
  recedes but stays visible. No label overlaps another at rest.
- **Motion:** a camera move takes 300 to 600 ms and ends where the eye expects.
  Nothing moves when `prefers-reduced-motion` is set.
- **Keyboard:** every action is reachable; focus is always visible.
- **Languages:** switch to es and fr. No English left over, no clipped text.
- **Trust:** a draft shows its "AI draft, not reviewed" badge; an image shows its
  author and licence on hover.
- **Empty and broken states:** no result, a stub node, a missing translation, the
  API stopped. Each one says what happened and what to do.

## Report

Say what you walked, what you saw, what you fixed and what you left, with the
screenshots. "Looks good" is not a report.

If the extension does not answer after two tries, say so and fall back to
Playwright screenshots. Do not claim a visual check that did not happen.
