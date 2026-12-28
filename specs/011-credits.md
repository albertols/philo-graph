---
id: "011"
title: Credits
status: accepted
milestone: M2
adr: ["0014"]
---

# Spec 011: credits

The platform stands on the work of others. One page names all of it, so that a teacher who
borrows a picture or a text knows whom to credit and under which licence.

## Acceptance criteria

- **AC-011-01** `/en/credits` lists every image that the platform shows, with its author, its licence and a link to its source, next to the entity that it shows.
- **AC-011-02** It names Wikidata, Wikipedia and Wikimedia Commons, says what comes from each, and gives the licence of each.
- **AC-011-03** It says under which licence the texts and the code of the platform may be used, and that the texts are AI drafts.
- **AC-011-04** It lists the encyclopedias and books that the texts cite, by number of citations, each with a link.
- **AC-011-05** Every page links to it from its foot or its top bar, in the three languages.
- **AC-011-06** The explorer copies the address of the current view with one button, and says that it did.

## Out of scope

- The licences of the software libraries: `pnpm licenses list` gives them.
