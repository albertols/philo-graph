# ADR 0014: open data gives identity and leads, not verified claims

- **Status:** accepted, 2026-12-24
- **Evidence:** [`spikes/seed-data/RESULTS.md`](../../spikes/seed-data/RESULTS.md)
- **Code:** `spikes/seed-data/fetch.mjs` (the pipeline takes it over in M1)

## Context

The graph needs 2,000 to 3,000 skeleton nodes, and a portrait and a summary for
each core thinker. The spike fetched 32 thinkers from Wikidata, Wikipedia and
Wikimedia Commons to see what is dependable.

| Measured on 32 thinkers | Result |
|---|---|
| Right person, dates, names in en, es, fr | 32 of 32 |
| Wikipedia summaries in three languages | 96 of 96 |
| "Influenced by" statements (P737) | 349 |
| ... with any reference | 118 (33.8%) |
| ... with a reference that is not "imported from Wikipedia" | 32 (9.2%) |
| Textbook influences missing from P737 | 15 of 50 (the checklist is ours, not a source) |
| Portraits with a free licence | 31 of 32 |
| ... public domain in one country only | 6 of those 31 |

## Decision

1. **Wikidata (CC0) gives identity and the skeleton:** the QID, names, dates, and the
   stub nodes. A name falls back to the language-neutral label.
2. **Wikipedia gives the summary** (CC BY-SA 4.0), stored with its revision and shown
   with its attribution.
3. **A Wikidata edge is a lead.** It may enter the graph with the source kind
   `wikidata`, and the interface marks it "from Wikidata, not yet verified".
   A core edge needs a better source before a text relies on it.
4. **Teacher links** come from P1066 and from doctoral advisor (P184).
5. **Schools pass an allow-list.** Wikidata lists atheism as a movement.
6. **Portraits:** public domain worldwide, CC0, CC BY or CC BY-SA only. "No known
   restrictions" is refused. Public domain in one country only is held back until
   a person accepts it. No free portrait means a monogram.
7. **Fetching is a build step** with a cache, a generic User-Agent and a wait after
   HTTP 429. The browser never calls these services, so the platform runs offline.

## Consequences

- The skeleton is cheap and its identity data is sound.
- Most influence edges start unverified. The badge says so, and M4 budgets the
  work of sourcing the core edges.
- Seven of the first 32 portraits show a monogram until the owner rules on six.
- A cold fetch is slow: 215 requests took 6 to 11 minutes because of throttling.

## Alternatives

- **Trust P737 as it is.** Rejected: it mixes influence with opposition (Popper lists
  Hegel, not Hume or Kant) and two statements in three have no reference.
- **InPhO.** Good philosophy-specific links, but its data licence is not confirmed.
  Not used until it is.
- **Stanford and Internet Encyclopedia.** Copyrighted. Cited and linked, never copied.

## Exit

Every imported value keeps its origin (`x-philo-wikidata`, the source kind, the
revision). A better source replaces a Wikidata edge by a change of its `sources`,
with no change of format.
