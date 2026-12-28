// The dataset: what the pipeline builds from the content, what the store keeps and what the API
// returns. One definition of each shape, for the builder, the store, the API contract and the screens.
// Spec: specs/004-dataset.md and specs/005-api.md

import { z } from "zod";
import { SOURCE_KINDS } from "./frontmatter.ts";
import { DEPTHS, EDGE_TYPE_IDS, ENTITY_TYPES, LANGUAGES } from "./ontology.ts";
import { TRUST_TIERS } from "./trust.ts";

/** The id of an entity: its bundle path without the slashes at the ends, "thinkers/kant". */
export const ENTITY_ID = /^[a-z]+\/[a-z0-9][a-z0-9-]*$/;
const entityId = z.string().regex(ENTITY_ID);
const language = z.enum(LANGUAGES);

/** Words a minute of a careful reader of philosophy. */
export const READING_SPEED = 220;

const yearDocument = z.object({ year: z.int(), circa: z.boolean().optional() });

export const graphNode = z.object({
  id: entityId,
  type: z.enum(ENTITY_TYPES),
  label: z.string(),
  x: z.number(),
  y: z.number(),
  /** The number of links, which gives the size of the node. */
  degree: z.int().nonnegative(),
  /** The id of the era, for a thinker and a work with a year. */
  era: entityId.optional(),
  /** The year that places the entity in time: birth, publication or the start of an era. */
  year: z.int().optional(),
  /** True when that year is not certain. */
  circa: z.boolean().optional(),
  /** The end of a life. */
  died: yearDocument.optional(),
  living: z.boolean().optional(),
  /** The path of the portrait under /api/assets. */
  image: z.string().optional(),
  stub: z.boolean(),
});
export type GraphNode = z.infer<typeof graphNode>;

export const graphEdge = z.object({
  id: z.string(),
  type: z.enum(EDGE_TYPE_IDS),
  /** The idea travels from `source` to `target`. */
  source: entityId,
  target: entityId,
  /** True when Wikidata is the only source. */
  unverified: z.boolean(),
  /** True when scholars disagree about the link. */
  contested: z.boolean().optional(),
});
export type GraphEdge = z.infer<typeof graphEdge>;

export const graphEra = z.object({ id: entityId, label: z.string(), from: z.int(), to: z.int().optional() });
export type GraphEra = z.infer<typeof graphEra>;

export const graphDocument = z.object({
  version: z.string(),
  language,
  nodes: z.array(graphNode),
  edges: z.array(graphEdge),
  eras: z.array(graphEra),
});
export type GraphDocument = z.infer<typeof graphDocument>;

export const sourceDocument = z.object({
  id: z.string(),
  resource: z.string(),
  title: z.string().optional(),
  author: z.string().optional(),
  kind: z.enum(SOURCE_KINDS).optional(),
});
export type SourceDocument = z.infer<typeof sourceDocument>;

export const noteDocument = z.object({
  /** The number that the text shows. */
  number: z.int().positive(),
  /** The id of the source in `sources`. */
  source: z.string(),
  /** Where in the source the claim stands, as HTML. */
  html: z.string(),
});
export type NoteDocument = z.infer<typeof noteDocument>;

export const depthDocument = z.object({
  html: z.string(),
  notes: z.array(noteDocument),
  words: z.int().nonnegative(),
  minutes: z.int().positive(),
});
export type DepthDocument = z.infer<typeof depthDocument>;

export const trustDocument = z.object({
  tier: z.enum(TRUST_TIERS),
  /** True when a person wrote the text. */
  humanAuthored: z.boolean(),
  generatedBy: z.string().optional(),
  generatedAt: z.string().optional(),
  /** The actors of the verifications that still count. */
  verifiedBy: z.array(z.string()),
});
export type TrustDocument = z.infer<typeof trustDocument>;

export const linkDocument = z.object({
  relation: z.enum(EDGE_TYPE_IDS),
  /** "out" when this entity is the subject of the relation: "Kant influenced_by Hume" is "out" for Kant. */
  direction: z.enum(["out", "in"]),
  entity: z.object({ id: entityId, type: z.enum(ENTITY_TYPES), label: z.string() }),
  unverified: z.boolean(),
  contested: z.boolean().optional(),
  note: z.string().optional(),
  sources: z.array(sourceDocument),
});
export type LinkDocument = z.infer<typeof linkDocument>;

export const wikipediaDocument = z.object({
  language,
  title: z.string(),
  extract: z.string(),
  url: z.string(),
  revision: z.string(),
  timestamp: z.string().optional(),
  licence: z.string(),
});
export type WikipediaDocument = z.infer<typeof wikipediaDocument>;

export const entityDocument = z.object({
  id: entityId,
  type: z.enum(ENTITY_TYPES),
  /** The language that was asked for. */
  language,
  /** The language of the texts. It is English when there is no translation. */
  textLanguage: language,
  fallback: z.boolean(),
  /** True when the English text changed after this translation was made. */
  stale: z.boolean(),
  title: z.string(),
  description: z.string(),
  stub: z.boolean(),
  wikidata: z.string().optional(),
  born: yearDocument.optional(),
  died: yearDocument.optional(),
  living: z.boolean().optional(),
  year: yearDocument.optional(),
  era: z.object({ id: entityId, label: z.string() }).optional(),
  image: z
    .object({ path: z.string(), author: z.string(), licence: z.string(), source: z.string() })
    .optional(),
  texts: z.object({
    intro: depthDocument.optional(),
    medium: depthDocument.optional(),
    deep: depthDocument.optional(),
  }),
  trust: trustDocument,
  sources: z.array(sourceDocument),
  resources: z.array(
    z.object({ title: z.string(), url: z.string(), kind: z.enum(SOURCE_KINDS), lang: z.string().optional() }),
  ),
  links: z.array(linkDocument),
  wikipedia: wikipediaDocument.optional(),
});
export type EntityDocument = z.infer<typeof entityDocument>;

/** Enough to say who or what an entity is, in one look. */
export const cardDocument = entityDocument
  .pick({
    id: true,
    type: true,
    title: true,
    description: true,
    born: true,
    died: true,
    living: true,
    year: true,
    era: true,
    image: true,
  })
  .extend({
    /** The first sentences, as plain text. "own" is a text of the platform. */
    text: z
      .discriminatedUnion("origin", [
        z.object({
          origin: z.literal("own"),
          words: z.string(),
          language,
          trust: trustDocument.pick({ tier: true, humanAuthored: true }),
        }),
        z.object({
          origin: z.literal("wikipedia"),
          words: z.string(),
          language,
          licence: z.string(),
          url: z.string(),
        }),
      ])
      .optional(),
  });
export type CardDocument = z.infer<typeof cardDocument>;

/** An entity as a step of a path or a line of a list shows it. */
export const entitySummary = graphNode.pick({
  id: true,
  type: true,
  label: true,
  era: true,
  year: true,
  image: true,
});
export type EntitySummary = z.infer<typeof entitySummary>;

export const pathStep = linkDocument.omit({ entity: true }).extend({
  /** The id of the link in the graph. */
  edge: z.string(),
  /** "out" when the upper entity of the step is the subject of the relation. */
  direction: z.enum(["out", "in"]),
});
export type PathStep = z.infer<typeof pathStep>;

/** How a path may go: by any link, or by influence and teaching, forward only. */
export const PATH_VIAS = ["any", "influence"] as const;
export type PathVia = (typeof PATH_VIAS)[number];

export const pathsDocument = z.object({
  from: entitySummary,
  to: entitySummary,
  via: z.enum(PATH_VIAS),
  /** The shortest chains, best first. The step at a place joins the nodes at that place and the next. */
  paths: z.array(z.object({ nodes: z.array(entitySummary), steps: z.array(pathStep) })),
  /** Without a chain: would every kind of link give one, and would the way back? */
  elsewhere: z.object({ any: z.boolean(), back: z.boolean() }).optional(),
});
export type PathsDocument = z.infer<typeof pathsDocument>;

const cited = z.object({
  title: z.string(),
  author: z.string().optional(),
  url: z.string(),
  /** The number of footnotes in the English texts. */
  citations: z.int().positive(),
});

/** Whom the platform credits. */
export const creditsDocument = z.object({
  images: z.array(
    z.object({
      entity: graphNode.pick({ id: true, type: true, label: true }),
      path: z.string(),
      author: z.string(),
      licence: z.string(),
      source: z.string(),
    }),
  ),
  /** The number of entities with an identity from Wikidata, and with a summary from Wikipedia. */
  counts: z.object({ wikidata: z.int(), wikipedia: z.int() }),
  encyclopedias: z.array(
    z.object({ name: z.string(), url: z.string(), citations: z.int(), articles: z.array(cited) }),
  ),
  works: z.array(cited),
});
export type CreditsDocument = z.infer<typeof creditsDocument>;

/** How a search found an entity: by its name, by a name spelt almost so, or by the words of a text. */
export const SEARCH_MATCHES = ["name", "close", "text"] as const;

export const searchHit = z.object({
  id: entityId,
  type: z.enum(ENTITY_TYPES),
  label: z.string(),
  era: entityId.optional(),
  year: z.int().optional(),
  image: z.string().optional(),
  match: z.enum(SEARCH_MATCHES),
  /** The passage that holds the words, for a match in a text. It is plain text, never HTML. */
  passage: z
    .object({
      depth: z.enum(DEPTHS),
      parts: z.array(z.object({ text: z.string(), marked: z.boolean() })),
    })
    .optional(),
});
export type SearchHit = z.infer<typeof searchHit>;

/** The most characters of a question. */
export const SEARCH_LIMIT = 100;

export const searchDocument = z.object({
  query: z.string(),
  language,
  /** The number of hits of each type, before the types were narrowed. */
  counts: z.partialRecord(z.enum(ENTITY_TYPES), z.int().positive()),
  hits: z.array(searchHit),
});
export type SearchDocument = z.infer<typeof searchDocument>;

/** A file of the bundle that a screen shows, such as a portrait. */
export interface AssetDocument {
  readonly path: string;
  readonly mediaType: string;
  readonly bytes: Uint8Array;
}

/** Everything a database is built from. */
export interface Dataset {
  /** A hash of the inputs and of the builder. */
  readonly version: string;
  readonly graphs: Readonly<Record<(typeof LANGUAGES)[number], GraphDocument>>;
  /** Entity documents by language, then by id. */
  readonly entities: Readonly<Record<(typeof LANGUAGES)[number], readonly EntityDocument[]>>;
  readonly assets: readonly AssetDocument[];
}

export const DEPTH_IDS = DEPTHS;

/** What Wikidata and Wikipedia say about one entity in one language. Kept in content/wikimedia/. */
export const wikimediaEntry = z.object({
  label: z.string().optional(),
  description: z.string().optional(),
  wikipedia: z
    .object({
      title: z.string(),
      extract: z.string(),
      url: z.string(),
      revision: z.string(),
      timestamp: z.string().optional(),
    })
    .optional(),
});
export type WikimediaEntry = z.infer<typeof wikimediaEntry>;

export const wikimediaFile = z.object({
  language,
  /** The licence of the Wikipedia extracts. Labels and descriptions are CC0. */
  licence: z.literal("CC BY-SA 4.0"),
  entities: z.record(entityId, wikimediaEntry),
});
export type WikimediaFile = z.infer<typeof wikimediaFile>;
