// Builds the dataset: the projection of the content that the store keeps and the API returns.
// It reads valid content and never writes into it.
// Spec: specs/004-dataset.md

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import {
  type AssetDocument,
  CANONICAL_LANGUAGE,
  type CanonicalFrontmatter,
  canonicalFrontmatter,
  type Dataset,
  type DEPTHS,
  type DepthDocument,
  EDGE_TYPES,
  type EdgeType,
  type EntityDocument,
  type EntityType,
  type GraphDocument,
  type GraphEdge,
  type GraphEra,
  type GraphNode,
  isHumanAuthored,
  LANGUAGES,
  type Language,
  type LinkDocument,
  type SourceDocument,
  type TrustDocument,
  type TrustInput,
  trustTier,
  type Year,
} from "@philo-graph/schema";
import { type Content, type ContentFile, canonicalHash, depthTexts, footnoteDefinitions } from "./bundle.ts";
import { layout } from "./layout.ts";
import { entityIdOf, renderDepth } from "./render.ts";
import { WIKIMEDIA_DIRECTORY, type Wikimedia } from "./wikimedia.ts";

/** Change this when the builder changes what it writes, so that every database is rebuilt. */
export const BUILDER_VERSION = "7";
/** A thinker belongs to the era that holds this many years after the birth. */
export const ERA_OFFSET = 45;

const MEDIA_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
};

interface Entity {
  readonly id: string;
  readonly path: string;
  readonly file: ContentFile;
  readonly data: CanonicalFrontmatter;
}

interface Edge {
  readonly graph: GraphEdge;
  readonly relation: EdgeType;
  readonly subject: string;
  readonly object: string;
  readonly sources: SourceDocument[];
  readonly contested: boolean | undefined;
  readonly note: string | undefined;
}

function sourcesOf(data: CanonicalFrontmatter): SourceDocument[] {
  return (data.sources ?? []).map((source) => ({
    id: source.id,
    resource: source.resource,
    ...(source.title === undefined ? {} : { title: source.title }),
    ...(source["x-philo-author"] === undefined ? {} : { author: source["x-philo-author"] }),
    ...(source["x-philo-kind"] === undefined ? {} : { kind: source["x-philo-kind"] }),
  }));
}

function trustOf(frontmatter: Record<string, unknown> | undefined): TrustDocument {
  const input = (frontmatter ?? {}) as TrustInput;
  const changed = input.generated?.at === undefined ? undefined : Date.parse(input.generated.at);
  const current = (input.verified ?? []).filter(
    (event) => changed === undefined || Number.isNaN(changed) || Date.parse(event.at) >= changed,
  );
  return {
    tier: trustTier(input),
    humanAuthored: isHumanAuthored(input),
    ...(input.generated?.by === undefined ? {} : { generatedBy: input.generated.by }),
    ...(input.generated?.at === undefined ? {} : { generatedAt: input.generated.at }),
    verifiedBy: current.map((event) => event.by),
  };
}

/** The year that places an entity in time. */
function momentOf(data: CanonicalFrontmatter): Year | undefined {
  if (data.type === "Thinker") return data["x-philo-born"];
  if (data.type === "Work") return data["x-philo-year"];
  if (data.type === "Era") return data["x-philo-from"];
  return undefined;
}

const yearOf = (data: CanonicalFrontmatter): number | undefined => momentOf(data)?.year;

/** The end of a life, for the timeline. */
function lifeEnd(data: CanonicalFrontmatter): Pick<GraphNode, "died" | "living"> {
  if (data.type !== "Thinker") return {};
  const died = data["x-philo-died"];
  return {
    ...(died === undefined ? {} : { died }),
    ...(data["x-philo-living"] === true ? { living: true } : {}),
  };
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

const capital = (value: string): string => value.charAt(0).toUpperCase() + value.slice(1);

export interface DatasetInput {
  readonly content: Content;
  readonly wikimedia: Wikimedia;
  /** The version of the inputs, from `datasetVersion`. */
  readonly version: string;
}

export function buildDataset({ content, wikimedia, version }: DatasetInput): Dataset {
  const canonical = content.bundles.get(CANONICAL_LANGUAGE);
  if (canonical === undefined) throw new Error("the content has no English bundle");

  const entities: Entity[] = [];
  for (const [path, file] of canonical.concepts) {
    const parsed = canonicalFrontmatter.safeParse(file.frontmatter);
    if (parsed.success) entities.push({ id: entityIdOf(path), path, file, data: parsed.data });
  }
  entities.sort((a, b) => a.id.localeCompare(b.id));
  const byId = new Map(entities.map((entity) => [entity.id, entity]));

  // ---- eras
  const eraEntities = entities
    .filter((entity) => entity.data.type === "Era")
    .sort((a, b) => (yearOf(a.data) as number) - (yearOf(b.data) as number));
  const eraOf = (entity: Entity): string | undefined => {
    const year = yearOf(entity.data);
    if (year === undefined || (entity.data.type !== "Thinker" && entity.data.type !== "Work"))
      return undefined;
    const moment = entity.data.type === "Thinker" ? year + ERA_OFFSET : year;
    return eraEntities.find((era) => {
      if (era.data.type !== "Era") return false;
      const to = era.data["x-philo-to"]?.year;
      return moment >= era.data["x-philo-from"].year && (to === undefined || moment < to);
    })?.id;
  };

  // ---- edges, turned the way the idea travels
  const edges: Edge[] = [];
  for (const entity of entities) {
    const sources = sourcesOf(entity.data);
    for (const edge of entity.data["x-philo-edges"] ?? []) {
      const object = entityIdOf(edge.target);
      if (!byId.has(object)) continue;
      const cited = edge.sources.flatMap((id) => sources.filter((source) => source.id === id));
      const forward = EDGE_TYPES[edge.type].flow === "from-subject";
      edges.push({
        graph: {
          id: `${edge.type}:${entity.id}:${object}`,
          type: edge.type,
          source: forward ? entity.id : object,
          target: forward ? object : entity.id,
          unverified: cited.length === 0 || cited.every((source) => source.kind === "wikidata"),
          ...(edge.contested === undefined ? {} : { contested: edge.contested }),
        },
        relation: edge.type,
        subject: entity.id,
        object,
        sources: cited,
        contested: edge.contested,
        note: edge.note,
      });
    }
  }
  const degree = new Map<string, number>();
  for (const { subject, object } of edges) {
    degree.set(subject, (degree.get(subject) ?? 0) + 1);
    degree.set(object, (degree.get(object) ?? 0) + 1);
  }

  // ---- positions
  const positions = layout(
    entities.map((entity) => ({
      id: entity.id,
      anchored: entity.data.type === "Thinker",
      year: yearOf(entity.data),
      degree: degree.get(entity.id) ?? 0,
    })),
    edges.map((edge) => ({ source: edge.graph.source, target: edge.graph.target })),
  );

  // ---- names in each language: the translation, then Wikidata, then English
  const translation = (entity: Entity, language: Language): ContentFile | undefined =>
    language === CANONICAL_LANGUAGE ? entity.file : content.bundles.get(language)?.concepts.get(entity.path);
  const titleOf = (entity: Entity, language: Language): string =>
    text(translation(entity, language)?.frontmatter?.title) ??
    text(wikimedia[language].entities[entity.id]?.label) ??
    entity.data.title;
  const descriptionOf = (entity: Entity, language: Language): string => {
    const own = text(translation(entity, language)?.frontmatter?.description);
    const fetched = text(wikimedia[language].entities[entity.id]?.description);
    const chosen = own ?? (fetched === undefined ? entity.data.description : capital(fetched));
    // The years of a life are facts of their own: "German philosopher (1724-1804)".
    return entity.data.type === "Thinker" ? chosen.replace(/\s*\([^()]*\d{3,4}[^()]*\)$/, "") : chosen;
  };
  const imagePath = (entity: Entity): string | undefined =>
    entity.data["x-philo-image"]?.file.replace(/^\//, "");

  const graphOf = (language: Language): GraphDocument => {
    const nodes: GraphNode[] = entities.map((entity) => {
      const position = positions.get(entity.id) ?? { x: 0, y: 0 };
      const era = eraOf(entity);
      const year = yearOf(entity.data);
      const image = imagePath(entity);
      return {
        id: entity.id,
        type: entity.data.type,
        label: titleOf(entity, language),
        x: position.x,
        y: position.y,
        degree: degree.get(entity.id) ?? 0,
        ...(era === undefined ? {} : { era }),
        ...(year === undefined ? {} : { year }),
        ...(momentOf(entity.data)?.circa === true ? { circa: true } : {}),
        ...lifeEnd(entity.data),
        ...(image === undefined ? {} : { image }),
        stub: entity.data["x-philo-stub"] === true,
      };
    });
    const eras: GraphEra[] = eraEntities.map((era) => {
      const to = era.data.type === "Era" ? era.data["x-philo-to"]?.year : undefined;
      return {
        id: era.id,
        label: titleOf(era, language),
        from: yearOf(era.data) as number,
        ...(to === undefined ? {} : { to }),
      };
    });
    return { version, language, nodes, edges: edges.map((edge) => edge.graph), eras };
  };

  const documentOf = (entity: Entity, language: Language): EntityDocument => {
    const own = translation(entity, language);
    const file = own ?? entity.file;
    const textLanguage = own === undefined ? CANONICAL_LANGUAGE : language;
    const definitions = footnoteDefinitions(file.body);
    const texts: Partial<Record<(typeof DEPTHS)[number], DepthDocument>> = {};
    for (const [depth, markdown] of Object.entries(depthTexts(file.body))) {
      if (markdown.trim() === "") continue;
      texts[depth as (typeof DEPTHS)[number]] = renderDepth(markdown, {
        path: entity.path,
        language,
        anchor: depth,
        definitions,
        exists: (path) => byId.has(entityIdOf(path)),
      });
    }
    const hasText = Object.keys(texts).length > 0;

    const end = (id: string): LinkDocument["entity"] => {
      const other = byId.get(id) as Entity;
      return { id, type: other.data.type as EntityType, label: titleOf(other, language) };
    };
    const links: LinkDocument[] = edges
      .filter((edge) => edge.subject === entity.id || edge.object === entity.id)
      .map((edge) => ({
        relation: edge.relation,
        direction: edge.subject === entity.id ? ("out" as const) : ("in" as const),
        entity: end(edge.subject === entity.id ? edge.object : edge.subject),
        unverified: edge.graph.unverified,
        ...(edge.contested === undefined ? {} : { contested: edge.contested }),
        ...(edge.note === undefined ? {} : { note: edge.note }),
        sources: edge.sources,
      }));

    const summary =
      wikimedia[language].entities[entity.id]?.wikipedia ??
      wikimedia[CANONICAL_LANGUAGE].entities[entity.id]?.wikipedia;
    const summaryLanguage =
      wikimedia[language].entities[entity.id]?.wikipedia === undefined ? CANONICAL_LANGUAGE : language;
    const image = entity.data["x-philo-image"];
    const era = eraOf(entity);
    const year = (key: string): Year | undefined =>
      (entity.data as Record<string, unknown>)[key] as Year | undefined;
    const born = year("x-philo-born");
    const died = year("x-philo-died");
    const published = year("x-philo-year");

    return {
      id: entity.id,
      type: entity.data.type,
      language,
      textLanguage,
      fallback: hasText && own === undefined,
      stale:
        own !== undefined &&
        language !== CANONICAL_LANGUAGE &&
        (own.frontmatter?.["x-philo-translation-of"] as { sha256?: string } | undefined)?.sha256 !==
          canonicalHash(entity.file),
      title: titleOf(entity, language),
      description: descriptionOf(entity, language),
      stub: entity.data["x-philo-stub"] === true,
      ...(entity.data["x-philo-wikidata"] === undefined ? {} : { wikidata: entity.data["x-philo-wikidata"] }),
      ...(born === undefined ? {} : { born }),
      ...(died === undefined ? {} : { died }),
      ...(entity.data.type === "Thinker" && entity.data["x-philo-living"] !== undefined
        ? { living: entity.data["x-philo-living"] }
        : {}),
      ...(published === undefined ? {} : { year: published }),
      ...(era === undefined ? {} : { era: { id: era, label: titleOf(byId.get(era) as Entity, language) } }),
      ...(image === undefined
        ? {}
        : {
            image: {
              path: image.file.replace(/^\//, ""),
              author: image.author,
              licence: image.licence,
              source: image.source,
            },
          }),
      texts,
      trust: trustOf(file.frontmatter),
      sources: sourcesOf(entity.data),
      resources: (entity.data["x-philo-resources"] ?? []).map((resource) => ({
        title: resource.title,
        url: resource.url,
        kind: resource.kind,
        ...(resource.lang === undefined ? {} : { lang: resource.lang }),
      })),
      links,
      ...(summary === undefined
        ? {}
        : {
            wikipedia: { ...summary, language: summaryLanguage, licence: wikimedia[summaryLanguage].licence },
          }),
    };
  };

  const assets: AssetDocument[] = [...canonical.assets]
    .filter((path) => MEDIA_TYPES[extname(path).toLowerCase()] !== undefined)
    .sort()
    .map((path) => ({
      path: path.replace(/^\//, ""),
      mediaType: MEDIA_TYPES[extname(path).toLowerCase()] as string,
      bytes: new Uint8Array(readFileSync(join(content.root, CANONICAL_LANGUAGE, path))),
    }));

  return {
    version,
    graphs: { en: graphOf("en"), es: graphOf("es"), fr: graphOf("fr") },
    entities: {
      en: entities.map((entity) => documentOf(entity, "en")),
      es: entities.map((entity) => documentOf(entity, "es")),
      fr: entities.map((entity) => documentOf(entity, "fr")),
    },
    assets,
  };
}

/** A hash of every input of the dataset: the bundles, the Wikimedia files and the builder. */
export function datasetVersion(root: string): string {
  const hash = createHash("sha256").update(`builder ${BUILDER_VERSION}\n`);
  const walk = (directory: string, prefix: string): void => {
    if (!existsSync(directory)) return;
    const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) =>
      a.name < b.name ? -1 : 1,
    );
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const path = `${prefix}/${entry.name}`;
      if (entry.isDirectory()) walk(join(directory, entry.name), path);
      else
        hash
          .update(`${path}\n`)
          .update(readFileSync(join(directory, entry.name)))
          .update("\n");
    }
  };
  for (const part of [...LANGUAGES, WIKIMEDIA_DIRECTORY]) walk(join(root, part), part);
  return hash.digest("hex").slice(0, 16);
}
