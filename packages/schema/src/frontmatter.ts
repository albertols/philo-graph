// The frontmatter contract of a content file: the OKF v0.3 keys plus our "x-philo-" keys.
// Decision: docs/adr/0002-content-format-okf.md

import { z } from "zod";
import { EDGE_TYPE_IDS, ENTITY_TYPES } from "./ontology.ts";

/** OKF section 7: "<producer>/<version>" or "<scheme>:<id>". */
const ACTOR = /^([^\s/:]+\/\S+|[A-Za-z][A-Za-z0-9+.-]*:\S+)$/;
/** OKF section 5: an RFC 3339 date-time or a full date. */
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}([Tt]\d{2}:\d{2}:\d{2}(\.\d+)?([Zz]|[+-]\d{2}:\d{2}))?$/;
const SOURCE_ID = /^[a-z0-9][a-z0-9-]*$/;
/** A path from the bundle root to a concept: "/thinkers/kant.md". */
export const CONCEPT_PATH = /^\/[a-z]+\/[a-z0-9][a-z0-9-]*\.md$/;
/** Free licences only: public domain, CC0, CC BY and CC BY-SA. Decision: docs/adr/0010-licences.md */
export const FREE_LICENCE = /^(PD|CC0-1\.0|CC-BY(-SA)?-\d\.\d(-[A-Z]{2,3})?)$/;

const actor = z.string().regex(ACTOR, "must be an OKF actor such as human:ana or drafter/1.0");
const timestamp = z.string().regex(TIMESTAMP, "must be an RFC 3339 date or date-time");

/** OKF accepts one item where a list is expected (section 11.2). */
function oneOrMany<T extends z.ZodType>(item: T) {
  return z.preprocess((value) => (value == null || Array.isArray(value) ? value : [value]), z.array(item));
}

export const SOURCE_KINDS = [
  "primary",
  "encyclopedia",
  "secondary",
  "wikipedia",
  "wikidata",
  "lecture",
] as const;

const source = z.looseObject({
  id: z.string().regex(SOURCE_ID, "must be lower case letters, digits and hyphens"),
  resource: z.string().min(1),
  title: z.string().min(1).optional(),
  // OKF keeps `author` for the actor that produced the source. The name of a writer is ours.
  author: z
    .string()
    .regex(ACTOR, "must be an OKF actor such as drafter/1.0; the name of a writer goes in x-philo-author")
    .optional(),
  "x-philo-author": z.string().min(1).optional(),
  last_modified: timestamp.optional(),
  "x-philo-kind": z.enum(SOURCE_KINDS).optional(),
});

const edge = z.strictObject({
  type: z.enum(EDGE_TYPE_IDS),
  target: z.string().regex(CONCEPT_PATH, 'must be a bundle path such as "/thinkers/hume.md"'),
  sources: z.array(z.string()).min(1, "an edge needs at least one source"),
  note: z.string().min(1).optional(),
  contested: z.boolean().optional(),
});

/** A year of the common era; a negative year is BCE. `circa` marks an approximate date. */
const year = z.preprocess(
  (value) => (typeof value === "number" ? { year: value } : value),
  z.strictObject({ year: z.int(), circa: z.boolean().optional() }),
);

const image = z.strictObject({
  file: z.string().regex(/^\/[\w./-]+\.(jpg|jpeg|png|webp|svg)$/, "must be a bundle path to an image"),
  licence: z.string().regex(FREE_LICENCE, "must be a free licence: PD, CC0-1.0, CC-BY-x.y or CC-BY-SA-x.y"),
  author: z.string().min(1),
  source: z.url(),
});

const resource = z.strictObject({
  title: z.string().min(1),
  url: z.url(),
  kind: z.enum(SOURCE_KINDS),
  lang: z.string().min(2).optional(),
});

/** Keys of OKF that every file may carry. Unknown keys are kept, as OKF requires. */
const okf = {
  title: z.string().min(1),
  description: z.string().min(1),
  tags: oneOrMany(z.string()).optional(),
  sources: oneOrMany(source).optional(),
  generated: z.looseObject({ by: actor, at: timestamp.optional() }).optional(),
  verified: oneOrMany(z.looseObject({ by: actor, at: timestamp })).optional(),
  status: z.enum(["draft", "stable", "deprecated"]).optional(),
  stale_after: timestamp.optional(),
};

/** Facts. They live only in the canonical (English) file, so each one is written once. */
const facts = {
  "x-philo-wikidata": z
    .string()
    .regex(/^Q\d+$/)
    .optional(),
  "x-philo-edges": z.array(edge).optional(),
  "x-philo-resources": z.array(resource).optional(),
  "x-philo-image": image.optional(),
  "x-philo-stub": z.boolean().optional(),
};

const byType = {
  Thinker: {
    "x-philo-born": year.optional(),
    "x-philo-died": year.optional(),
    "x-philo-living": z.boolean().optional(),
  },
  Work: { "x-philo-year": year.optional() },
  Era: { "x-philo-from": year, "x-philo-to": year.optional() },
  Tour: {
    "x-philo-stops": z.array(z.string().regex(CONCEPT_PATH)).min(2, "a tour needs at least two stops"),
  },
  Concept: {},
  Term: {},
  School: {},
  Branch: {},
} as const;

function canonical<T extends keyof typeof byType>(type: T) {
  return z.looseObject({ type: z.literal(type), ...okf, ...facts, ...byType[type] });
}

export const canonicalFrontmatter = z.discriminatedUnion("type", [
  canonical("Thinker"),
  canonical("Work"),
  canonical("Concept"),
  canonical("Term"),
  canonical("School"),
  canonical("Era"),
  canonical("Branch"),
  canonical("Tour"),
]);
export type CanonicalFrontmatter = z.infer<typeof canonicalFrontmatter>;

/** A translation carries prose only, and the hash of the English text it was made from. */
export const translationFrontmatter = z.looseObject({
  type: z.enum(ENTITY_TYPES),
  ...okf,
  "x-philo-translation-of": z.strictObject({
    sha256: z.string().regex(/^[0-9a-f]{64}$/, "must be a SHA-256 in hex"),
  }),
});
export type TranslationFrontmatter = z.infer<typeof translationFrontmatter>;

/** Every "x-philo-" key that some schema defines. Another one is most likely a typo. */
export const KNOWN_EXTENSION_KEYS: ReadonlySet<string> = new Set([
  ...Object.keys(facts),
  ...Object.values(byType).flatMap((shape) => Object.keys(shape)),
  "x-philo-translation-of",
]);

/** The keys a translation must not carry, because the canonical file owns them. */
export const FACT_KEYS: ReadonlySet<string> = new Set(
  [...KNOWN_EXTENSION_KEYS].filter((key) => key !== "x-philo-translation-of"),
);

export type SchemaError = z.ZodError;
export type Edge = z.infer<typeof edge>;
export type Source = z.infer<typeof source>;
export type Year = z.infer<typeof year>;
export type Image = z.infer<typeof image>;
