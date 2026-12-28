---
id: "009"
title: Timeline
status: accepted
milestone: M2
adr: ["0015", "0016"]
---

# Spec 009: the timeline

The graph says who is linked to whom. The timeline says who was alive when: a bar for each life,
a mark for each work. It stands in the place of the graph, between the same two panes.

## Acceptance criteria

- **AC-009-01** The explorer switches between "Graph" and "Timeline". The address holds `view=timeline`, and the chosen entity stays chosen.
- **AC-009-02** Each thinker has a bar from the birth to the death, in the order of birth. A living person's bar ends open. A year that is not certain is shown with "c.".
- **AC-009-03** Each work with a year is a mark on the bar of its author, also when it appeared after the death.
- **AC-009-04** Years run from left to right in one scale inside each stretch of time. An empty stretch of more than two centuries is folded, and the fold says how many years it holds.
- **AC-009-05** The eras stand behind the bars as named bands.
- **AC-009-06** Choosing a bar or a mark opens the entity in the reading pane. With a chosen thinker, those linked by influence stand out, before and after, and the rest is dimmed.
- **AC-009-07** Unticking a type or folding a pane works as with the graph. Without thinkers the timeline says that it shows lives.
- **AC-009-08** The timeline is complete without JavaScript, every bar is a link that a keyboard reaches, and its name reads "Immanuel Kant, 1724 – 1804".
- **AC-009-09** On a screen 390 px wide the names stay readable and the page does not scroll sideways: the timeline scrolls inside its own stage.

## Out of scope

- Concepts, schools and terms: they have no single year (ADR 0015).
- Events of history that are not in the content.
