# Results: seed data spike

Run of 2026-12-24, fetched 18:56 to 19:02 UTC. Every count below is in `seed.json` under
`meta.stats` and describes these 32 thinkers only. The sources are live and change daily.

## Findings

**Identity, dates, labels and summaries are dependable.** All 32 names resolved to the right
person; two needed the second search hit (Aristotle, Wittgenstein). All 96 Wikipedia summaries
arrived. Limit: the check is "is a human" plus birth year, so it would not separate two people
born in the same year.

**Influence links exist but are thinly sourced.** 95 links connect the 32. One P737 statement
in three has a reference (118 of 349), and 86 of those 118 only say "imported from Wikipedia".
Only 32 statements (9%) cite anything else. P737 also mixes influence with opposition: Popper
lists Hegel but neither Hume nor Kant.

**Coverage is uneven.** Six thinkers have no "influenced by" statement; Nietzsche has 71. Seven
have no school, and several "schools" are not schools (atheism, 20th-century classical music).
Sartre and Ortega y Gasset have no notable work; Chomsky has 39. Of 50 textbook influences on a
checklist, 15 are absent from P737. Limit: the checklist is ours, not a source.

**Teacher links need more than P1066.** It yields 4 edges. Three well-known teacher and student
pairs are missing from it; Wikidata records them as doctoral advisor (P184).

**31 of 32 portraits passed the licence gate, with a caveat.** Six of the 23 "public domain"
files are public domain under one country's rule, four of them under US rules, which the
licence name does not show. They are flagged, not rejected: whether they may be redistributed
elsewhere is a legal question this spike cannot answer.

**The APIs throttle the generic User-Agent.** Two cold runs of about 215 requests took 11 and
6 minutes, nearly all of it waiting after HTTP 429. Reruns read the cache.

Not done: nothing was checked against a source outside Wikidata. `verified` is false on every
edge.

## Counts

### Nodes: 304

- thinker: 32
- school: 31
- work: 241. By a label heuristic 227 are texts and 14 are not (integral calculus, the stepped
  reckoner, the Chomsky hierarchy, eudaimonia, conatus).

### Edges: 391

| type | property | edges | with a reference | with a reference URL |
| --- | --- | --- | --- | --- |
| authored | P800 | 242 | 36 | 12 |
| influenced | P737 | 95 | 34 | 2 |
| member_of | P135 | 50 | 14 | 2 |
| student_of | P1066 | 4 | 3 | 2 |

One work has two authors (Principia Mathematica), so 242 edges reach 241 works.

### P737 "influenced by": 349 statements on the 32 thinkers

- at least one reference: 118 (33.8%)
- the only reference is "imported from Wikipedia": 86. Russian Wikipedia is named 73 times.
- a reference that is not a Wikipedia import: 32 (9.2%). 22 are "stated in" a work, 9 have a
  URL, 1 is other.
- a reference URL: 9 (2.6%)
- no reference: 231 (66.2%)
- other end inside the dataset: 95
- other end outside the dataset: 254, pointing at 196 distinct items. Most cited: Parmenides
  and Heraclitus (5 each).
- per thinker: Nietzsche 71, Foucault 30, Leibniz 29, Arendt 23. None at all: Whitehead, Freud,
  Ortega y Gasset, Escohotado, Chomsky, Marcuse.

### Influence among the 32

- 95 links out of 992 possible ordered pairs (9.6%). One pair runs both ways (Russell and
  Wittgenstein).
- no link in or out: Ortega y Gasset, Escohotado, Chomsky, Marcuse
- checklist of 50 textbook pairs: 35 in P737, 15 not
- 14 of the 15 are in none of P737, P1066, P802, P184, P185. Three examples:
  - Marx to Marcuse (also Freud to Marcuse and Hegel to Marcuse)
  - Hume to Popper and Kant to Popper
  - Schopenhauer to Freud and Nietzsche to Freud
- the other eight: Darwin to Freud, Husserl to Ortega y Gasset, Nietzsche to Ortega y Gasset,
  Descartes to Chomsky, Descartes to Husserl, Plato to Whitehead, Kierkegaard to Sartre, and
  Heidegger to Marcuse, which exists only as doctoral advisor.

### Teacher and student

- P1066 "student of": 51 statements, 23 with a reference (45.1%), 47 point outside the dataset
- the 4 edges: Plato of Socrates, Aristotle of Plato, Heidegger of Husserl, Arendt of Heidegger
- well-known pairs missing from P1066: Wittgenstein of Russell and Russell of Whitehead (both
  in P737, P184 and P185), Marcuse of Heidegger (P184 and P185 only)
- P802 "student" on Spinoza names Leibniz. Its only reference is a Wikipedia import. Leibniz
  visited Spinoza in 1676 but is not usually called his student; I would not keep it.

### Images

- P18 present: 32 of 32
- accepted and downloaded: 31
  - Public domain: 23 (by age 16, by one country's rule 6, basis not stated 1)
  - CC BY-SA 3.0: 5
  - CC BY-SA 2.0: 1
  - CC BY-SA 4.0: 1
  - CC BY 2.5: 1
- attribution required: 8 (the eight CC files)
- rejected: 1. Popper, `Karl Popper.jpg`: licence "No restrictions" (Flickr Commons, "no known
  copyright restrictions"), which is none of public domain, CC0, CC BY, CC BY-SA.
- public domain by one country's rule: Whitehead, Camus, Foucault, Beauvoir (US); Russell (UK,
  and Commons also tags it "Works copyrighted in the U.S."); Ortega y Gasset (Sweden). Basis
  not stated: Kant. Limit: read from Commons category names, not from a legal review.
- I looked at four thumbnails (Plato, Ortega y Gasset, Escohotado, Arendt). Each is a portrait
  that matches its Commons title. I cannot confirm a face; identity rests on Wikidata P18.

### Missing Spanish or French

- thinkers: nothing missing (label, description, sitelink, summary) in en, es or fr
- but 12 Spanish, 13 French and 3 English thinker labels exist only as the language-neutral
  `mul` label. A client that asks for `es` alone gets no label for Sartre, Heidegger or Marx.
- schools: Spanish label missing for 1 (existential philosophy); description missing for 5 in
  Spanish and 5 in French
- works: label missing for 3 in English, 67 in Spanish, 46 in French, out of 241. One work
  (Q120609061) has no label in any of the three.
- odd labels: Hegel is "George William Hegel" in Spanish, Spinoza is "Benedictus de Spinoza"
  in English
- summaries are short: median 70 words in English, 58 in Spanish, 45 in French

### Other gaps in Wikidata

- no school (P135): Whitehead, Freud, Escohotado, Nietzsche, Darwin, Marx, Socrates
- only school: Husserl "Western philosophy", Schopenhauer "irrationalism", Popper "liberalism",
  Ortega y Gasset "Noucentisme"
- "existentialism" and "existential philosophy" are two separate items
- no notable work (P800): Ortega y Gasset, Sartre, Socrates. Chomsky (39) and Plato (38) hold
  77 of the 241.
- works with no year: 50. Year taken from inception (P571) for 8.

### Date quirks

- BCE: Plato, Socrates, Aristotle. Year -427 means 427 BCE; there is no year zero.
- Plato: the preferred values have decade precision with bounds, shown as 428/427 and 348/347
  BCE. Three birth statements give three years (429, 428, 427 BCE).
- Socrates: birth is year precision and marked circa. Aristotle: year precision, two birth
  years (384, 383 BCE).
- Julian calendar on 10 dates of 6 thinkers (Plato, Socrates, Aristotle, Hume, Locke,
  Leibniz). Not converted: Hume's birth is 26 April 1711 Julian, 7 May Gregorian.
- 15 dates of 9 thinkers have more than one live statement. The script takes the preferred
  rank and keeps the rest under `alternatives`.
- Chomsky has no death date.
- works: 10 years have decade or century precision (Crito is "-0400, century"); 7 works carry
  several publication years and the earliest is used.

### API quirks

1. A 256 px thumbnail does not exist. The thumbnail host answers HTTP 400 for `256px-`; it
   serves fixed steps (250 and 330 px confirmed). Asked for 256, the Commons API reports
   `thumbwidth: 256` but returns the URL of the 330 px file. `thumbs/` therefore holds 29
   files 330 px wide and 2 smaller originals (318 and 305 px): 1.27 MB, median 35 KB, and
   Locke is a 193 KB PNG. One probe (Plato) weighed 27 KB at 250 px against 45 KB at 330 px.
2. HTTP 429 with `Retry-After` of 38 to 56 s: 11 times in run 1, 6 in run 2, at 220 ms
   between requests. The body points to
   https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits. In run 2 the Wikidata API
   refused exactly every 11th request. Limit: I cannot tell whether the generic User-Agent
   causes this. No service refused it outright (no 403).
3. Wikidata search answers HTTP 200 with an error body (`cirrussearch-too-busy-error`): once
   in run 1, 7 times in run 2. The first attempt of this script stopped on it.
4. Thumbnail URLs sit on `thumb.wikimedia.org` and carry `utm_*` tracking parameters.
5. The first search hit is not always the person: "Aristotle" returned a given name,
   "Ludwig Wittgenstein" a Viennese merchant (1845 to 1925).
