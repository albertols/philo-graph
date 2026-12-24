# ADR 0002: the content is OKF v0.3 bundles in git

- **Status:** accepted, 2026-12-24
- **Evidence:** [OKF specification v0.3](https://github.com/open-knowledge-format/open-knowledge-format/blob/main/SPEC.md), commit `dfef2d1`; [spec 001](../../specs/001-content-format.md)

## Context

The knowledge graph must be easy to read, review and correct by people who are not
programmers, and by agents. Two frameworks were named as candidates: Google's
Open Knowledge Format and NVIDIA Auto Ontology.

## Decision

The source of truth is a directory of Markdown files with YAML frontmatter, one
[OKF v0.3](https://github.com/open-knowledge-format/open-knowledge-format) bundle
per language: `content/en`, `content/es`, `content/fr`.

- One file is one node. Its path is its id: `thinkers/kant`.
- OKF gives us, unchanged: `type`, `title`, `description`, `sources` with per-claim
  footnotes, `generated`, `verified`, `status`, and the trust tiers computed from them.
- OKF defers typed relationships and has no notion of language. We add both with
  the extension keys that its section 4.1 allows, all named `x-philo-…`. The edges
  are in `x-philo-edges`.
- The database is a projection of these files and is rebuilt from them ([ADR 0006](0006-database.md)).
- The `okf` gate runs OKF's own validator on every bundle. The English bundle
  passes with `--strict`.

## Consequences

- A lecturer can correct a sentence in the GitHub web editor. A diff shows what changed.
- Any OKF consumer, such as an agent with the `okf-consume` skill, can read the bundles.
- Typed edges are ours alone until OKF defines them. Another consumer sees them
  only as the Markdown links in the prose.
- A translation cites the sources of the English file, so the OKF validator gives
  it a warning per footnote. Translations pass without `--strict`.
- OKF is at 0.3, and a minor version may break. The validator is vendored at a
  fixed commit in `third_party/okf`, so an upgrade is a deliberate change.

## Alternatives

- **NVIDIA Auto Ontology.** Rejected: it builds a semantic layer over relational
  databases for text-to-SQL. Its inputs are SQL sources only, and it needs Docker,
  Postgres and a model endpoint. It does not read documents or open data.
- **RDF or JSON-LD files.** The standard for linked data, and Wikidata speaks it.
  Rejected as the authoring format: prose with footnotes does not live well in triples,
  and reviewers cannot read it. An RDF export stays possible.
- **Rows in a database, edited through an admin screen.** Rejected: no diff, no
  review by pull request, and a first run that needs a restore.
- **Plain Markdown with our own frontmatter.** It works, but it reinvents the
  provenance and trust fields that OKF already names.

## Exit

If OKF stalls or breaks its trust fields, we keep the files and drop the name: the
format is Markdown with YAML, and our schema in `packages/schema` already owns every key we read.
