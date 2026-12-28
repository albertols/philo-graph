---
id: "001"
title: Content format
status: accepted
milestone: M0
adr: ["0002", "0003", "0004", "0005", "0010"]
---

# Spec 001: content format

The content is the database of record. A person or an agent edits Markdown files; `philo validate`
says whether the files keep the contract. Every other part of the system trusts a bundle that passed.

**Layout.** One OKF v0.3 bundle per language: `content/en`, `content/es`, `content/fr`. The English
bundle is canonical: it holds the facts, the edges and the images. A translation has the same path
and holds prose only.

## Acceptance criteria

- **AC-001-01** A canonical concept needs `type`, `title` and `description`. The validator reports each missing key.
- **AC-001-02** Unknown keys are kept, as OKF requires. An unknown key that starts with `x-philo-` gives a warning.
- **AC-001-03** A concept lives in the directory of its type, with a lower-case, hyphenated file name.
- **AC-001-04** The trust tier follows OKF section 5.3. A verification older than `generated.at` does not count.
- **AC-001-05** An edge names a type, a target and at least one source. The target exists, and the ontology allows that pair of types.
- **AC-001-06** Each source id of an edge and each footnote label of a body is an id in `sources` of the English file.
- **AC-001-07** An edge is written once. A duplicate and a self-loop are errors.
- **AC-001-08** A body holds only the sections `# Intro`, `# Medium` and `# Deep`, in that order.
- **AC-001-09** A translation has an English file at the same path, the same `type`, and no fact keys.
- **AC-001-10** A translation records the hash of the English text. A different hash gives the warning `translation-stale`.
- **AC-001-11** An image names its file, licence, author and source. The file is in the bundle, and the licence is PD, CC0, CC BY or CC BY-SA.
- **AC-001-12** A living thinker gets a Medium or Deep text only with a current human verification.
- **AC-001-13** `philo validate` prints one verdict line and exits with 1 on an error. With `--strict` a warning fails too.
- **AC-001-14** A tour lists at least two stops, and each stop exists.
- **AC-001-15** The English bundle passes the OKF v0.3 reference validator with `--strict`. A translation bundle passes it without errors; its footnotes cite the sources of the English file.
- **AC-001-16** `philo hash <content> <path>` prints the hash that a translation of that English file records.
- **AC-001-17** An Intro holds 120 words at most, a Medium 650 and a Deep 2,000. The validator reports a longer one.
- **AC-001-22** A translation may be a quarter longer than those limits (150, 813 and 2,500 words): Spanish and French need more words than English, and a translation leaves nothing out.
- **AC-001-18** A depth text cites at least one source. A text without a footnote is an error.

- **AC-001-19** A footnote that a text uses has its note in the body. A source may be one section of a longer text, with its own address, so that a claim can be checked where it stands.
- **AC-001-20** A link to another concept leads to a file of the bundle.
- **AC-001-21** A source names its writer under `x-philo-author`. OKF keeps `author` for an actor, such as a tool or a reviewer id, so the name of a person there is an error.
- **AC-001-23** A work is not older than its author: a year before the birth is an error. Wikidata writes "4th century BC" as 400 BC, which is before Aristotle was born.

## Out of scope

- The Wikidata skeleton of stub nodes (M4).
- Wikipedia summaries, which the pipeline stores beside the bundles ([spec 004](004-dataset.md)).
