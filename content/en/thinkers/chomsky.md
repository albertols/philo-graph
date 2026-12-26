---
type: Thinker
title: "Noam Chomsky"
description: "American linguist and activist (born 1928)"
status: draft
sources:
  - { id: wikidata, resource: "https://www.wikidata.org/wiki/Q9049", title: "Wikidata: Noam Chomsky", x-philo-kind: wikidata }
  - { id: iep-chomsky, resource: "https://iep.utm.edu/chomsky-philosophy/", title: "Noam Chomsky (Internet Encyclopedia of Philosophy), introduction", x-philo-author: "Casey A. Enos", x-philo-kind: encyclopedia }
  - { id: iep-chomsky-2a, resource: "https://iep.utm.edu/chomsky-philosophy/#SH2a", title: "Noam Chomsky (Internet Encyclopedia of Philosophy), section 2a: Behaviorism and linguistics", x-philo-author: "Casey A. Enos", x-philo-kind: encyclopedia }
  - { id: iep-chomsky-3, resource: "https://iep.utm.edu/chomsky-philosophy/#H3", title: "Noam Chomsky (Internet Encyclopedia of Philosophy), section 3: The development of Chomsky's linguistic theory", x-philo-author: "Casey A. Enos", x-philo-kind: encyclopedia }
  - { id: iep-chomsky-3a, resource: "https://iep.utm.edu/chomsky-philosophy/#SH3a", title: "Noam Chomsky (Internet Encyclopedia of Philosophy), section 3a: Logical constructivism", x-philo-author: "Casey A. Enos", x-philo-kind: encyclopedia }
  - { id: iep-chomsky-3b, resource: "https://iep.utm.edu/chomsky-philosophy/#SH3b", title: "Noam Chomsky (Internet Encyclopedia of Philosophy), section 3b: The standard model", x-philo-author: "Casey A. Enos", x-philo-kind: encyclopedia }
  - { id: iep-chomsky-4a, resource: "https://iep.utm.edu/chomsky-philosophy/#SH4a", title: "Noam Chomsky (Internet Encyclopedia of Philosophy), section 4a: Universal grammar", x-philo-author: "Casey A. Enos", x-philo-kind: encyclopedia }
  - { id: iep-chomsky-4b, resource: "https://iep.utm.edu/chomsky-philosophy/#SH4b", title: "Noam Chomsky (Internet Encyclopedia of Philosophy), section 4b: Plato's problem and language acquisition", x-philo-author: "Casey A. Enos", x-philo-kind: encyclopedia }
  - { id: sep-innateness-language, resource: "https://plato.stanford.edu/entries/innateness-language/", title: "Innateness and Language (Stanford Encyclopedia of Philosophy), preamble", x-philo-author: "Gabe Dupre", x-philo-kind: encyclopedia }
  - { id: sep-innateness-language-2, resource: "https://plato.stanford.edu/entries/innateness-language/#ChoPovStiArg", title: "Innateness and Language (Stanford Encyclopedia of Philosophy), section 2: Chomsky's poverty of the stimulus argument", x-philo-author: "Gabe Dupre", x-philo-kind: encyclopedia }
  - { id: sep-innateness-cognition-4, resource: "https://plato.stanford.edu/entries/innateness-cognition/#LangAcqu", title: "Innateness and Contemporary Theories of Cognition (Stanford Encyclopedia of Philosophy), section 4: Language acquisition", x-philo-author: "Mark Cain", x-philo-kind: encyclopedia }
  - { id: sep-rationalism-empiricism-3, resource: "https://plato.stanford.edu/entries/rationalism-empiricism/#InnaKnowThes", title: "Rationalism vs. Empiricism (Stanford Encyclopedia of Philosophy), section 3: The innate knowledge thesis", x-philo-author: "Peter Markie and M. Folescu", x-philo-kind: encyclopedia }
  - { id: chomsky-responsibility, resource: "https://chomsky.info/19670223/", title: "The Responsibility of Intellectuals (The New York Review of Books, 23 February 1967)", x-philo-author: "Noam Chomsky", x-philo-kind: primary }
  - { id: chomsky-anarchism, resource: "https://chomsky.info/1970____/", title: "Notes on Anarchism (1970)", x-philo-author: "Noam Chomsky", x-philo-kind: primary }
  - { id: chomsky-foucault-debate, resource: "https://chomsky.info/1971xxxx/", title: "Human Nature: Justice versus Power (debate, 1971)", x-philo-author: "Noam Chomsky and Michel Foucault", x-philo-kind: primary }
  - { id: propaganda-model, resource: "https://chomsky.info/consent01/", title: "A Propaganda Model (excerpt from Manufacturing Consent, 1988)", x-philo-author: "Edward S. Herman and Noam Chomsky", x-philo-kind: primary }
generated: { by: "claude-code/claude-opus-5-6", at: "2026-12-26T15:04:52Z" }
verified:
  - { by: "citation-checker/claude-opus-5-6", at: "2026-12-26T15:05:01Z" }
x-philo-wikidata: Q9049
x-philo-born: 1928
x-philo-living: true
x-philo-image:
  file: /images/thinkers/chomsky.jpg
  licence: CC-BY-SA-2.0
  author: "Augusto Starita / Ministerio de Cultura de la Nación"
  source: "https://commons.wikimedia.org/wiki/File:Noam_Chomsky_portrait_2015.jpg"
x-philo-edges:
  - { type: member_of, target: /schools/anarcho-syndicalism.md, sources: [wikidata, chomsky-foucault-debate] }
  - { type: authored, target: /works/syntactic-structures.md, sources: [wikidata, iep-chomsky-3a] }
  - { type: authored, target: /works/aspects-of-the-theory-of-syntax.md, sources: [wikidata, iep-chomsky-3b] }
  - { type: authored, target: /works/manufacturing-consent.md, sources: [wikidata, propaganda-model] }
  - { type: authored, target: /works/cartesian-linguistics.md, sources: [wikidata, chomsky-anarchism] }
  - type: develops
    target: /concepts/generative-grammar.md
    sources: [iep-chomsky-3, iep-chomsky-3a]
    note: He looked for a finite set of rules that yields every sentence of a language and nothing else.
  - type: develops
    target: /concepts/universal-grammar.md
    sources: [iep-chomsky-4a, sep-innateness-cognition-4]
    note: He argued that all human beings are born with the same basic framework for language.
  - type: develops
    target: /concepts/poverty-of-the-stimulus.md
    sources: [iep-chomsky-4b, sep-innateness-language-2]
    note: He argued that what children hear is too little to explain the grammar that they come to know.
  - type: develops
    target: /concepts/propaganda-model.md
    sources: [propaganda-model]
    note: With Edward S. Herman he described five filters that shape what the mass media report.
  - type: influenced_by
    target: /thinkers/descartes.md
    sources: [iep-chomsky-3b]
    note: The source names Descartes among the rationalists who inspired his idea of innate mechanisms for language.
  - type: influenced_by
    target: /thinkers/leibniz.md
    sources: [iep-chomsky-3b]
    note: The source names Leibniz among the rationalists who inspired his idea of innate mechanisms for language.
  - type: influenced_by
    target: /schools/rationalism.md
    sources: [iep-chomsky-3b, sep-rationalism-empiricism-3]
    note: Early modern rationalists inspired his innate mechanisms; Cottingham doubts that his theory continues their account of knowledge.
  - type: criticised
    target: /schools/empiricism.md
    sources: [iep-chomsky-2a, sep-innateness-language]
    note: He argued that experience alone cannot explain how a language is acquired.
x-philo-resources:
  - { title: "Noam Chomsky (Wikipedia)", url: "https://en.wikipedia.org/wiki/Noam_Chomsky", kind: wikipedia, lang: en }
  - { title: "Noam Chomsky (Wikipedia)", url: "https://es.wikipedia.org/wiki/Noam_Chomsky", kind: wikipedia, lang: es }
  - { title: "Noam Chomsky (Wikipedia)", url: "https://fr.wikipedia.org/wiki/Noam_Chomsky", kind: wikipedia, lang: fr }
  - { title: "Noam Chomsky (Internet Encyclopedia of Philosophy)", url: "https://iep.utm.edu/chomsky-philosophy/", kind: encyclopedia, lang: en }
  - { title: "Innateness and Language (Stanford Encyclopedia of Philosophy)", url: "https://plato.stanford.edu/entries/innateness-language/", kind: encyclopedia, lang: en }
  - { title: "Philosophy of Linguistics (Stanford Encyclopedia of Philosophy)", url: "https://plato.stanford.edu/entries/linguistics/", kind: encyclopedia, lang: en }
  - { title: "A Review of B. F. Skinner's Verbal Behavior (chomsky.info)", url: "https://chomsky.info/1967____/", kind: primary, lang: en }
  - { title: "The Responsibility of Intellectuals (chomsky.info)", url: "https://chomsky.info/19670223/", kind: primary, lang: en }
  - { title: "Notes on Anarchism (chomsky.info)", url: "https://chomsky.info/1970____/", kind: primary, lang: en }
  - { title: "Human Nature: Justice versus Power, debate with Michel Foucault (chomsky.info)", url: "https://chomsky.info/1971xxxx/", kind: primary, lang: en }
  - { title: "A Propaganda Model, excerpt from Manufacturing Consent (chomsky.info)", url: "https://chomsky.info/consent01/", kind: primary, lang: en }
---
# Intro

Noam Chomsky, an American linguist born in 1928, asked how people understand sentences they have never met.[^iep-chomsky] In [*Syntactic Structures*](../works/syntactic-structures.md) (1957) he showed how a few rules, a [generative grammar](../concepts/generative-grammar.md), can build endless sentences.[^iep-chomsky-3][^iep-chomsky-3a] For example, *the cat sleeps* can become *Ana thinks the cat sleeps*, and so on.[^iep-chomsky-3a] In 1959 he attacked B. F. Skinner's behaviourism, which explained speech as trained responses.[^iep-chomsky-2a] Children, he argued, master their language from a small, often untidy sample, so they must be born with a [universal grammar](../concepts/universal-grammar.md), shared by all humans.[^iep-chomsky-4a][^iep-chomsky-4b] Critics reply that general learning does most of the work.[^iep-chomsky-4b] He also condemned the Vietnam War,[^chomsky-responsibility] and in [*Manufacturing Consent*](../works/manufacturing-consent.md) (1988), with Edward Herman, argued that wealth and power shape the news.[^propaganda-model]

[^iep-chomsky]: Enos, "Noam Chomsky", IEP, introduction.
[^iep-chomsky-2a]: Enos, "Noam Chomsky", IEP, section 2a.
[^iep-chomsky-3]: Enos, "Noam Chomsky", IEP, section 3.
[^iep-chomsky-3a]: Enos, "Noam Chomsky", IEP, section 3a.
[^iep-chomsky-4a]: Enos, "Noam Chomsky", IEP, section 4a.
[^iep-chomsky-4b]: Enos, "Noam Chomsky", IEP, section 4b.
[^chomsky-responsibility]: Chomsky, "The Responsibility of Intellectuals", *The New York Review of Books*, 23 February 1967.
[^propaganda-model]: Herman and Chomsky, "A Propaganda Model", excerpt from *Manufacturing Consent* (1988).
