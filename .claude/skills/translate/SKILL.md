---
name: translate
description: Use when creating or refreshing the Spanish or French file of an entity, and when the validator reports translation-missing or translation-stale.
---

# Translate an entity

English is canonical. A translation is prose only, at the same path in
`content/es/` or `content/fr/`. Decision: [ADR 0004](../../../docs/adr/0004-languages.md).

1. **Translate `title`, `description` and the body.** Keep the headings `# Intro`,
   `# Medium`, `# Deep` in English: they are keys, and the screen shows its own labels.
2. **Use the name the language uses.** Take the title from that language's
   Wikipedia or Wikidata label: "Platón", "Platon"; "Crítica de la razón pura",
   "Critique de la raison pure".
3. **Use the established term, not a calque.** Look the term up in a translation
   that scholars use, and keep one rendering for the whole bundle. Keep terms that
   stay in the original (*Dasein*, *a priori*, *razón vital*) in italics, with a
   gloss the first time.
   The renderings in use are in [`references/glossary.md`](references/glossary.md):
   follow it, and add the term you settle.
4. **Keep every footnote label and every link target as they are.** Translate only
   the link text and the footnote text.
5. **Quote the original when you have it.** If the author wrote in your language and the
   cited source holds the original wording, use exactly that. Otherwise translate the
   quotation. Never write the original wording from memory: a reader takes it for the
   author's own. The page says that a quotation may be a translation (AC-006-14).
6. **Leave nothing out, and do not pad.** A translation may be a quarter longer than
   the English limits: 150, 813 and 2,500 words. Tighten the wording if it goes over.
7. **Copy no facts.** No years, edges, image or resources: the validator rejects them.
8. **Record the source text:**

   ```yaml
   type: <same as the English file>
   status: draft
   generated: { by: "claude-code/<model id>", at: "<now, RFC 3339>" }
   x-philo-translation-of: { sha256: "<hash of the English text>" }
   ```

   Get the hash with `node packages/pipeline/src/cli.ts hash content /thinkers/kant.md`.

9. **Run** `pnpm content:validate`.

A translation has its own trust state. A review of the English text does not
review the Spanish one.
