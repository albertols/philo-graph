// The ontology: which kinds of node exist and which typed edges may join them.
// Decision: docs/adr/0003-ontology.md

export const LANGUAGES = ["en", "es", "fr"] as const;
export type Language = (typeof LANGUAGES)[number];

/** English is the canonical language: facts and edges live only in its bundle. */
export const CANONICAL_LANGUAGE: Language = "en";

export const ENTITY_TYPES = [
  "Thinker",
  "Work",
  "Concept",
  "Term",
  "School",
  "Era",
  "Branch",
  "Tour",
] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

/** The directory of each entity type inside a bundle. */
export const ENTITY_DIRECTORIES: Record<EntityType, string> = {
  Thinker: "thinkers",
  Work: "works",
  Concept: "concepts",
  Term: "terms",
  School: "schools",
  Era: "eras",
  Branch: "branches",
  Tour: "tours",
};

export const DEPTHS = ["intro", "medium", "deep"] as const;
export type Depth = (typeof DEPTHS)[number];

/** The body heading of each depth. The headings stay in English in every language. */
export const DEPTH_HEADINGS: Record<Depth, string> = {
  intro: "Intro",
  medium: "Medium",
  deep: "Deep",
};

/** The most words a depth may hold. Intro is a hard promise; the others are ceilings above the target. */
export const DEPTH_WORD_LIMITS: Record<Depth, number> = { intro: 120, medium: 650, deep: 2000 };

/**
 * How much longer than the English limit a translation may be. Spanish and French need more
 * words than English for the same text, and a translation leaves nothing out.
 */
export const TRANSLATION_LENGTH_FACTOR = 1.25;

/** The most words a depth may hold in a language. */
export function depthWordLimit(depth: Depth, language: Language): number {
  const limit = DEPTH_WORD_LIMITS[depth];
  return language === CANONICAL_LANGUAGE ? limit : Math.ceil(limit * TRANSLATION_LENGTH_FACTOR);
}

/**
 * An edge is stored once, in the file of its subject.
 * `flow` says which way the idea travels, so a view can draw the arrow:
 * "to-subject" for "Kant was influenced by Hume" (Hume -> Kant).
 */
export interface EdgeTypeDefinition {
  readonly from: readonly EntityType[];
  readonly to: readonly EntityType[];
  readonly flow: "from-subject" | "to-subject";
  readonly symmetric: boolean;
}

export const EDGE_TYPES = {
  influenced_by: {
    from: ["Thinker", "School", "Work"],
    to: ["Thinker", "School", "Work"],
    flow: "to-subject",
    symmetric: false,
  },
  student_of: { from: ["Thinker"], to: ["Thinker"], flow: "to-subject", symmetric: false },
  criticised: {
    from: ["Thinker", "School", "Work"],
    to: ["Thinker", "School", "Work", "Concept"],
    flow: "from-subject",
    symmetric: false,
  },
  member_of: { from: ["Thinker"], to: ["School"], flow: "from-subject", symmetric: false },
  founded: { from: ["Thinker"], to: ["School"], flow: "from-subject", symmetric: false },
  authored: { from: ["Thinker"], to: ["Work"], flow: "from-subject", symmetric: false },
  coined: { from: ["Thinker"], to: ["Term", "Concept"], flow: "from-subject", symmetric: false },
  develops: {
    from: ["Thinker", "School", "Work"],
    to: ["Concept", "Term"],
    flow: "from-subject",
    symmetric: false,
  },
  opposes: {
    from: ["Concept", "School"],
    to: ["Concept", "School"],
    flow: "from-subject",
    symmetric: true,
  },
  part_of: {
    from: ["Thinker", "Work", "Concept", "Term", "School", "Branch", "Era"],
    to: ["Concept", "School", "Branch", "Era"],
    flow: "from-subject",
    symmetric: false,
  },
} as const satisfies Record<string, EdgeTypeDefinition>;

export type EdgeType = keyof typeof EDGE_TYPES;
export const EDGE_TYPE_IDS = Object.keys(EDGE_TYPES) as [EdgeType, ...EdgeType[]];

export function isEdgeAllowed(type: EdgeType, from: EntityType, to: EntityType): boolean {
  const definition: EdgeTypeDefinition = EDGE_TYPES[type];
  return definition.from.includes(from) && definition.to.includes(to);
}

/** The concept id of OKF: the path inside the bundle without ".md", for example "thinkers/kant". */
export function conceptId(type: EntityType, slug: string): string {
  return `${ENTITY_DIRECTORIES[type]}/${slug}`;
}
