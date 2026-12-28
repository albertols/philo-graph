---
id: "007"
title: Search
status: accepted
milestone: M2
adr: ["0006", "0007"]
---

# Spec 007: search

One box finds a thinker by a misspelt name, an idea by its name in another language, and a
passage by the words in it. A result opens the entity in the graph.

## Acceptance criteria

### The API

- **AC-007-01** `GET /api/search?q=kant&lang=es` returns hits, best first. Each hit has the id, the type, the label in that language, the era, the year, the image, and `match`: `name`, `close` or `text`.
- **AC-007-02** A name is found by its beginning, by any of its words, and without its accents: `kier`, `gasset`, `soren`.
- **AC-007-03** A name is found in each of the three languages, whatever the language of the reader: `Aristóteles` finds Aristotle in English.
- **AC-007-04** A misspelt name is found as a `close` match: `nietzche`, `schoppenhauer`, `witgenstein`.
- **AC-007-05** Words of the texts are found in the language of the reader, in another form of the word, and without accents. The hit gives a passage with the words marked, and the depth that holds it.
- **AC-007-06** A name comes before a close name, and a close name before a text. An exact name comes first of all.
- **AC-007-07** `kind=thinkers,concepts` keeps those types only. The answer counts the hits of each type before that filter.
- **AC-007-08** An empty `q` gives no hits. A `q` of more than 100 characters gives 400. No text of the reader is read as a query language or as HTML.

### The screen

- **AC-007-09** A button in the top bar of every page, `Ctrl K` or `⌘ K`, and `/` open the search. `/` types a slash when the reader is writing. Escape closes it and gives the focus back.
- **AC-007-10** The arrow keys move through the results and Enter opens one. A screen reader hears the number of results and the current one.
- **AC-007-11** Opening a result shows the entity in the explorer, and the camera moves to it. A passage opens at the depth that holds it.
- **AC-007-12** The reader narrows the results to one type, and sees how many each type has.
- **AC-007-13** Without a result the box says so. When the server does not answer, it says that too.
- **AC-007-14** Enter opens the first answer to what the reader typed last, also when that answer is still on its way.

## Out of scope

- Search by meaning ("who wrote about free will?"), which needs a language model.
- Search inside the Wikipedia summaries: their text is not ours to rank.
