# Seed data spike

A first real dataset for the knowledge graph: 32 thinkers, the schools and notable works
Wikidata links them to, the influence and teacher links between them, their Wikipedia
summaries in English, Spanish and French, and one freely licensed portrait each.
It feeds the design prototypes and measures how far the open sources can be trusted.
Findings and counts are in [RESULTS.md](RESULTS.md).

## Reproduce

Needs Node 22 or newer. No dependencies, no install step.

```sh
cd spikes/seed-data
node fetch.mjs
```

This rewrites `seed.json` and `thumbs/`. Statistics go to stdout, progress to stderr.

- Every HTTP response is cached in `.cache/` (git-ignored). A second run makes no request.
- `node fetch.mjs --refresh` ignores the cache and fetches everything again.
- A cold run makes about 215 requests. The two measured runs took 11 and 6 minutes, almost
  all of it waiting on HTTP 429 `Retry-After` headers (see RESULTS.md).
- Wikidata, Wikipedia and Commons are live: a later run can return different counts.

## What the script does

1. Searches Wikidata for each of the 32 names (`wbsearchentities`) and accepts a hit only if
   it is a human (P31 = Q5) with the expected birth year. The expected years are hand-written
   in `fetch.mjs` and used for this check only.
2. Reads labels, descriptions, dates, P135, P737, P1066, P800, P101, P18 and the en/es/fr
   sitelinks (`wbgetentities`). Deprecated statements are skipped.
3. Fetches the P135 values as school nodes and the P800 values as work nodes.
4. Fetches the lead summary of each article from the English, Spanish and French Wikipedia.
5. Reads the licence of each P18 image on Commons and downloads the thumbnail only if the
   licence is public domain, CC0, CC BY or CC BY-SA. The script asks for 256 px; Wikimedia
   serves fixed widths only and answers with the 330 px file (change `THUMB_WIDTH` to 250 for
   the next step down).
6. Builds edges, computes the statistics and writes `seed.json`.

Requests go out one at a time, at least 220 ms apart (under 5 per second), with the
User-Agent `kg-seed-script/0.1 (educational knowledge-graph prototype)`. HTTP 429 and 5xx are
retried up to five times, waiting for `Retry-After` or backing off exponentially. HTTP 403
stops the run.

## Files

| File | Content |
| --- | --- |
| `fetch.mjs` | the whole pipeline |
| `seed.json` | `{ meta, nodes, edges, images, summaries }` |
| `thumbs/<slug>.jpg` or `.png` | portraits that passed the licence gate, bytes as served by Wikimedia |
| `RESULTS.md` | counts and findings of the run of 2026-12-24 |

## Shape of `seed.json`

- `meta`: fetch date, endpoints, licences, conventions, and `stats` (every count quoted in RESULTS.md).
- `nodes[]`: `id` is the Wikidata QID, `type` is `thinker`, `school` or `work`, `slug` is
  unique across all types. `label` and `description` are `{ en, es, fr }`; a value is `null`
  when Wikidata has none. `labelSource` says `mul` when the value is Wikidata's
  language-neutral default label.
  - thinker: `birth`, `death` (year, precision, calendar, `display`, `approximate`,
    `alternatives`), `movements`, `fields`, `notableWorks`, `influencedBy`, `studentOf`
    (each P737 and P1066 statement with `hasReference`, `referenceUrls`, `referenceQuality`,
    `inDataset`), `image`, `wikipedia` titles, `resolution` (how the QID was checked).
  - work: `publicationYear` (P577, else P571; see `publication.property`, `precision` and
    `approximate`), `instanceOf`, `looksLikeText` (a heuristic on the class label).
- `edges[]`: `from` and `to` are QIDs. `source` is always `"wikidata"` and `verified` is
  always `false`.

  | type | direction | property |
  | --- | --- | --- |
  | `influenced` | influencer to influenced | reverse of P737 |
  | `student_of` | student to teacher | P1066 |
  | `member_of` | thinker to school | P135 |
  | `authored` | thinker to work | P800 |

- `images{}`: keyed by thinker QID. Licence, author, credit, `attributionRequired`,
  `accepted`, `rejectionReason`, `publicDomainBasis`, `localPath`.
- `summaries{}`: keyed by thinker QID, then `en`, `es`, `fr`. Extract, URL, revision id,
  timestamp, licence and a ready-made attribution string.

Years are negative for BCE with no year zero: `-427` is 427 BCE.

## Licences

- Wikidata content (everything in `nodes` and `edges`): CC0 1.0.
- Wikipedia extracts in `summaries`: CC BY-SA 4.0. Reuse needs the attribution and the same licence.
- Images in `thumbs/`: one licence per file, recorded in `images`. Eight need attribution.
