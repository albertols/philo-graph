// A small dataset made by hand, for the tests of the API that need more entities than the fixture
// of the pipeline holds. The texts are short, and nothing here depends on content/.

import {
  type Dataset,
  type Depth,
  type EdgeType,
  ENTITY_DIRECTORIES,
  type EntityDocument,
  type EntityType,
  type GraphDocument,
  LANGUAGES,
  type Language,
} from "@philo-graph/schema";

type PerLanguage = Partial<Record<Language, string>> & { en: string };

export interface EntityInput {
  readonly type: EntityType;
  readonly slug: string;
  readonly title: PerLanguage;
  /** The birth, the publication or the start of an era. */
  readonly year?: number;
  /** The death, or the end of an era. */
  readonly until?: number;
  readonly circa?: boolean;
  readonly living?: boolean;
  readonly era?: string;
  readonly texts?: Partial<Record<Language, Partial<Record<Depth, string>>>>;
}

export interface EdgeInput {
  readonly subject: string;
  readonly relation: EdgeType;
  readonly object: string;
  readonly unverified?: boolean;
  readonly contested?: boolean;
  readonly note?: string;
}

/** The relations whose idea travels from the object to the subject. */
const TO_SUBJECT: ReadonlySet<EdgeType> = new Set(["influenced_by", "student_of"]);

export function makeDataset(inputs: readonly EntityInput[], edges: readonly EdgeInput[] = []): Dataset {
  const idOf = (input: EntityInput) => `${ENTITY_DIRECTORIES[input.type]}/${input.slug}`;
  const byId = new Map(inputs.map((input) => [idOf(input), input]));
  const label = (id: string, language: Language) => {
    const { title } = byId.get(id) as EntityInput;
    return title[language] ?? title.en;
  };
  const source = {
    id: "sep",
    resource: "https://example.org/entry",
    title: "An entry",
    kind: "encyclopedia",
  } as const;

  const graphOf = (language: Language): GraphDocument => ({
    version: "test",
    language,
    nodes: inputs.map((input, index) => {
      const id = idOf(input);
      return {
        id,
        type: input.type,
        label: label(id, language),
        x: index,
        y: 0,
        degree: edges.filter((edge) => edge.subject === id || edge.object === id).length,
        stub: false,
        ...(input.year === undefined ? {} : { year: input.year }),
        ...(input.until === undefined || input.type === "Era" ? {} : { died: { year: input.until } }),
        ...(input.circa === undefined ? {} : { circa: input.circa }),
        ...(input.living === undefined ? {} : { living: input.living }),
        ...(input.era === undefined ? {} : { era: input.era }),
      };
    }),
    edges: edges.map((edge) => {
      const back = TO_SUBJECT.has(edge.relation);
      return {
        id: `${edge.subject} ${edge.relation} ${edge.object}`,
        type: edge.relation,
        source: back ? edge.object : edge.subject,
        target: back ? edge.subject : edge.object,
        unverified: edge.unverified ?? false,
        ...(edge.contested === undefined ? {} : { contested: edge.contested }),
      };
    }),
    eras: inputs
      .filter((input) => input.type === "Era")
      .map((input) => ({
        id: idOf(input),
        label: label(idOf(input), language),
        from: input.year ?? 0,
        ...(input.until === undefined ? {} : { to: input.until }),
      })),
  });

  const documentOf = (input: EntityInput, language: Language): EntityDocument => {
    const id = idOf(input);
    const own = input.texts?.[language];
    const texts = own ?? input.texts?.en ?? {};
    return {
      id,
      type: input.type,
      language,
      textLanguage: own === undefined ? "en" : language,
      fallback: own === undefined && input.texts?.en !== undefined,
      stale: false,
      title: label(id, language),
      description: "",
      stub: false,
      texts: Object.fromEntries(
        Object.entries(texts).map(([depth, html]) => [depth, { html, notes: [], words: 10, minutes: 1 }]),
      ),
      trust: { tier: "unverified", humanAuthored: false, verifiedBy: [] },
      sources: [source],
      resources: [],
      links: edges
        .filter((edge) => edge.subject === id || edge.object === id)
        .map((edge) => {
          const other = edge.subject === id ? edge.object : edge.subject;
          return {
            relation: edge.relation,
            direction: edge.subject === id ? ("out" as const) : ("in" as const),
            entity: { id: other, type: (byId.get(other) as EntityInput).type, label: label(other, language) },
            unverified: edge.unverified ?? false,
            ...(edge.contested === undefined ? {} : { contested: edge.contested }),
            ...(edge.note === undefined ? {} : { note: edge.note }),
            sources: [source],
          };
        }),
    } as EntityDocument;
  };

  const perLanguage = <T>(make: (language: Language) => T) =>
    Object.fromEntries(LANGUAGES.map((language) => [language, make(language)])) as Record<Language, T>;
  return {
    version: "test",
    graphs: perLanguage(graphOf),
    entities: perLanguage((language) => inputs.map((input) => documentOf(input, language))),
    assets: [],
  };
}
