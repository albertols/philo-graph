---
id: "006"
title: Explorer and reading
status: accepted
milestone: M1
adr: ["0008", "0009", "0016"]
---

# Spec 006: the explorer and the reading pane

Three panes: what to show, the graph, the text. The address holds the whole state, so every view
is a link that a student can send to another.

## Acceptance criteria

- **AC-006-01** `/en/explore` shows the graph, the number of nodes and links, and a list of every entity that a keyboard can reach.
- **AC-006-02** Choosing an entity opens its reading pane with the title, the years and the Intro, and puts `node` in the address. Opening that address shows the same entity again.
- **AC-006-03** The reader switches between Intro, Medium and Deep. The address holds `depth`. A depth that does not exist is named as missing and cannot be chosen.
- **AC-006-04** A drafted text shows "AI draft, not reviewed", and says when a second agent has checked its citations. The Wikipedia summary shows "From Wikipedia" with its licence and a link to the revision.
- **AC-006-05** A footnote number shows its note and its source. Each source is a link that opens in a new tab and has a button that copies its address.
- **AC-006-06** Switching the language keeps the entity and the depth. A text without a translation is shown in English with a notice.
- **AC-006-07** Unticking a type removes its nodes from the graph and from the list, and the address holds the choice.
- **AC-006-08** The reading pane lists the links of the entity by relation. A link from Wikidata alone is marked "from Wikidata, not yet verified". Choosing a link opens the other entity.
- **AC-006-09** A portrait shows its author and its licence, and links to its source.
- **AC-006-10** `/en/thinkers/kant` is the same text as a page of its own, complete without JavaScript.
- **AC-006-11** A button switches between the light and the dark theme, and the choice lasts across visits.
- **AC-006-12** Each side pane collapses and opens again.
- **AC-006-13** On a screen 390 px wide no page scrolls sideways. The explorer stacks its panes, with the list of entities folded until the reader opens it.
- **AC-006-14** A translated text says that it is translated from the English, and that its quotations may be translations too, to check before a reader cites them. An English text does not say so.
- **AC-006-15** At rest no name on the graph covers another name or the portrait of another thinker, or leaves the stage. The chosen entity always shows its name.
- **AC-006-16** Choosing an entity moves the camera so that the entity and everything it links to are in view.
- **AC-006-17** A link to another entity shows the beginning of its text, also when the reader had scrolled down.

## Out of scope

- Search ([spec 007](007-search.md)), path finder ([spec 008](008-paths.md)), timeline
  ([spec 009](009-timeline.md)), hover cards ([spec 010](010-hover-cards.md)).
- Phone layout beyond a readable page (M5).
