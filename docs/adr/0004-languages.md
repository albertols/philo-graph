# ADR 0004: English is canonical; Spanish and French are prose overlays

- **Status:** accepted, 2026-12-24
- **Code:** `packages/pipeline/src/validate.ts`, `packages/schema/src/frontmatter.ts`

## Context

The platform speaks English, Spanish and French. A fact written three times goes
out of step three times. Most open scholarly sources are in English.

## Decision

- **English holds the facts.** Years, edges, images, resources and the Wikidata id
  are written only in `content/en`.
- **A translation is a file at the same path** in `content/es` or `content/fr`. It
  holds `title`, `description`, the body and its own trust fields. The validator
  rejects a fact key in a translation.
- **A translation records the hash of the English text** it was made from
  (`x-philo-translation-of`). When the English text changes, the validator reports
  `translation-stale`, and the screen can say that the translation is behind.
- **Each language has its own trust state.** A review of the English text does not
  review the Spanish one.
- **Names and terms follow the language**, not a literal translation: "Platón",
  "Critique de la raison pure". The `translate` skill gives the rules.
- **The body headings stay in English** (`# Intro`, `# Medium`, `# Deep`). They are
  keys; the screen shows its own labels.
- **Wikipedia summaries are not translated.** Each language shows the summary of its
  own Wikipedia.
- **The interface strings** are a separate matter, owned by the web application.

## Consequences

- A fact is corrected in one place and is right in three languages.
- A missing translation is visible: a warning now, an error under `--strict` at a release.
- The English bundle must exist first. A text written first in Spanish is
  translated to English before it enters the graph.
- Adding a fourth language is one line in `LANGUAGES` and one directory.

## Alternatives

- **Spanish as canonical.** The first audience speaks Spanish. Rejected for now:
  the sources to cite are mostly English, and translating out of English is the
  better-trodden path. The owner chose English.
- **Three independent texts**, each from its own tradition. Best quality, three
  times the review. Kept as an option for single entities: a translation may be
  rewritten freely as long as its facts stay in the English file.
- **All languages in one file.** Rejected: long files, noisy diffs, and no
  separate trust state per language.

## Exit

The canonical language is one constant, `CANONICAL_LANGUAGE`. Changing it means
moving the fact keys from one bundle to another with a script.
