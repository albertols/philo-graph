---
id: "004"
title: Dataset
status: accepted
milestone: M1
adr: ["0004", "0005", "0006", "0014", "0015"]
---

# Spec 004: the dataset

The database is a projection of `content/`. `philo build` reads the bundles and writes a new
database directory; nothing ever edits one. `philo ingest` is the only step that uses the network:
it refreshes the names and summaries that come from Wikidata and Wikipedia, and its result is
committed in `content/wikimedia/`, so a start needs no network.

## Acceptance criteria

- **AC-004-01** `philo build <content> <directory>` writes a database from valid content and prints one line with its counts. With a content error it writes nothing and exits with 1.
- **AC-004-02** An entity holds its facts once. Each language holds a title, a description and the depths that exist. A language without a translation gets the English text and says so.
- **AC-004-03** A depth text is stored as HTML. A footnote becomes a numbered reference, and the text carries the list of its notes, each with its source. HTML written in a text is shown as text.
- **AC-004-04** A link to another concept becomes a link to that entity in the language of the text. A web link opens in a new tab.
- **AC-004-05** An edge runs the way the idea travels: "Kant was influenced by Hume" runs from Hume to Kant. An edge whose sources are all of the kind `wikidata` is marked unverified.
- **AC-004-06** Every entity has a position. The same content gives the same positions on every run, and thinkers stand from left to right in the order of their birth.
- **AC-004-07** A thinker gets the era that holds the year 45 years after the birth.
- **AC-004-08** A stub, and an entity without a translation, gets its title and description in Spanish and French from Wikidata.
- **AC-004-09** Each depth states its number of words and its reading time at 220 words a minute.
- **AC-004-10** `philo ingest <content>` stores, for each entity with a Wikidata id and each language, the label, the description and the Wikipedia summary with its page, revision and licence. An entity that fails keeps what was stored before.
- **AC-004-11** The dataset has a version: a hash of the content, the Wikimedia files and the builder. `pnpm start` builds a new database only when no database of that version exists.
- **AC-004-12** An image of an entity is stored with its type, author, licence and source.
- **AC-004-13** In a French text the space before `:`, `;`, `?`, `!` and `»`, and the space after `«`, never breaks a line.
- **AC-004-14** The description of a thinker does not repeat the years of the life: they are facts of their own. Wikidata often writes "German philosopher (1724-1804)".

## Out of scope

- Search tables and path queries (M2).
- The Wikidata skeleton of stub nodes (M4).
