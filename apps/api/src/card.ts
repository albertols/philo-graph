// The card of an entity: enough to say who or what it is, in one look. It is cut from the entity
// document, so it can say nothing that the page does not say. Spec: specs/010-hover-cards.md

import { type CardDocument, type EntityDocument, type Language, plainText } from "@philo-graph/schema";

/** The card takes sentences until it holds this many characters, and never more than the limit. */
const ENOUGH = 140;
const LIMIT = 320;

/** A sentence does not end after an initial or a short form: "John S. Mill", "(c. 428". */
const SHORT_FORM = /(?:^|[\s(«“"])\p{L}{1,2}\.\s*$/u;

export function firstSentences(text: string, language: Language): string {
  let taken = "";
  for (const { segment } of new Intl.Segmenter(language, { granularity: "sentence" }).segment(text)) {
    taken += segment;
    if (taken.trim().length >= ENOUGH && !SHORT_FORM.test(taken)) break;
  }
  taken = taken.trim();
  if (taken.length <= LIMIT) return taken;
  const cut = taken.slice(0, LIMIT - 1);
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:]+$/, "")}…`;
}

export function cardOf(entity: EntityDocument): CardDocument {
  const { id, type, title, description, born, died, living, year, era, image } = entity;
  const facts = { born, died, living, year, era, image };
  return {
    id,
    type,
    title,
    description,
    // JSON leaves out what is undefined.
    ...(Object.fromEntries(Object.entries(facts).filter(([, value]) => value !== undefined)) as Partial<
      typeof facts
    >),
    ...textOf(entity),
  } as CardDocument;
}

/** Our own text when there is one, else the summary of Wikipedia. */
function textOf(entity: EntityDocument): Pick<CardDocument, "text"> {
  const { texts, textLanguage, trust, wikipedia } = entity;
  const own = texts.intro ?? texts.medium ?? texts.deep;
  if (own !== undefined) {
    return {
      text: {
        origin: "own",
        words: firstSentences(plainText(own.html), textLanguage),
        language: textLanguage,
        trust: { tier: trust.tier, humanAuthored: trust.humanAuthored },
      },
    };
  }
  if (wikipedia === undefined) return {};
  return {
    text: {
      origin: "wikipedia",
      words: firstSentences(wikipedia.extract, wikipedia.language),
      language: wikipedia.language,
      licence: wikipedia.licence,
      url: wikipedia.url,
    },
  };
}
