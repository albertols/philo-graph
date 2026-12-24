// Interface strings. English is the canonical language (docs/adr/0004-languages.md).

import type { Language } from "@philo-graph/schema";

const en = {
  tagline: "An open map of philosophy: thinkers, ideas, schools and the links between them.",
  skeleton:
    "This is the stack skeleton of version 0.1. The first 30 thinkers arrive with the next milestone.",
  status: "Status",
  version: "Version",
  store: "Store",
  concepts: "Concepts",
  language: "Language",
  notFound: "This page does not exist.",
};

export type Strings = typeof en;

export const STRINGS: Record<Language, Strings> = {
  en,
  es: {
    tagline: "Un mapa abierto de la filosofía: pensadores, ideas, escuelas y los vínculos entre ellos.",
    skeleton:
      "Este es el esqueleto técnico de la versión 0.1. Los primeros 30 pensadores llegan con el próximo hito.",
    status: "Estado",
    version: "Versión",
    store: "Almacén",
    concepts: "Conceptos",
    language: "Idioma",
    notFound: "Esta página no existe.",
  },
  fr: {
    tagline: "Une carte ouverte de la philosophie : penseurs, idées, écoles et les liens entre eux.",
    skeleton:
      "Ceci est le squelette technique de la version 0.1. Les 30 premiers penseurs arrivent avec le prochain jalon.",
    status: "État",
    version: "Version",
    store: "Stockage",
    concepts: "Concepts",
    language: "Langue",
    notFound: "Cette page n'existe pas.",
  },
};
