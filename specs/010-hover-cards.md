---
id: "010"
title: Hover cards
status: accepted
milestone: M2
adr: ["0016"]
---

# Spec 010: hover cards

A reader who meets a name wants to know who it is without losing the page. A card answers in one
look and opens the entity in a tab of its own.

## Acceptance criteria

- **AC-010-01** `GET /api/entities/{directory}/{slug}/card?lang=fr` returns the title, the type, the years, the era, the description, the image with its author and licence, the first sentences of the Intro or of the Wikipedia summary, and which of the two it is.
- **AC-010-02** The pointer that rests on a node of the graph, on a bar of the timeline or on a link to an entity shows its card. A pointer that only passes shows nothing.
- **AC-010-03** The focus of the keyboard on a link to an entity shows the card too.
- **AC-010-04** The card stays while the pointer is on it, and closes with Escape, with no move of the pointer.
- **AC-010-05** The card names the state of its text: "AI draft, not reviewed" or "From Wikipedia".
- **AC-010-06** The card opens the entity as a page in a new tab.
- **AC-010-07** The card is never cut by the edge of the window, and never stands under the pointer.
- **AC-010-08** A touch opens the entity at once, without a card.
- **AC-010-09** The card of a name in a list stands beside the list where the window has room, so that the next names stay visible.

## Out of scope

- A card for a source or for an address outside the platform.
