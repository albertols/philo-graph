// The store: an embedded PostgreSQL (PGlite) in a directory. Nothing to install, nothing to start.
// A database is built once from a dataset and then only read: nobody edits it.
// Decision: docs/adr/0006-database.md. Specs: specs/004-dataset.md, specs/007-search.md

import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type {
  AssetDocument,
  Dataset,
  EntityDocument,
  GraphDocument,
  GraphNode,
  Language,
  SearchDocument,
} from "@philo-graph/schema";
import { LANGUAGES } from "@philo-graph/schema";
import { EXTENSIONS, SEARCH_SCHEMA, type SearchOptions, search, writeSearch } from "./search.ts";

export interface StoreInfo {
  /** The database engine, for example "PostgreSQL". */
  readonly engine: string;
  /** The version of the engine, for example "19.0". */
  readonly version: string;
  /** The version of the dataset, or null when the database is empty. */
  readonly dataset: string | null;
  readonly entities: number;
  readonly edges: number;
}

export interface Store {
  info(): Promise<StoreInfo>;
  graph(language: Language): Promise<GraphDocument | undefined>;
  entity(id: string, language: Language): Promise<EntityDocument | undefined>;
  /** Every entity in one language, in the order of the ids. */
  entities(language: Language): Promise<EntityDocument[]>;
  asset(path: string): Promise<AssetDocument | undefined>;
  search(query: string, options: SearchOptions): Promise<SearchDocument>;
  close(): Promise<void>;
}

const SCHEMA = `
  create table if not exists meta (
    key   text primary key,
    value text not null
  );
  create table if not exists graph (
    language text primary key,
    document jsonb not null
  );
  create table if not exists entity (
    id       text not null,
    language text not null,
    type     text not null,
    document jsonb not null,
    primary key (id, language)
  );
  create table if not exists asset (
    path       text primary key,
    media_type text not null,
    bytes      bytea not null
  );
  ${SEARCH_SCHEMA}
`;

/**
 * Opens the store. With a directory the data stays on disk; without one it lives in memory,
 * which is what a test wants.
 */
export async function openStore(directory?: string): Promise<Store> {
  if (directory !== undefined) mkdirSync(directory, { recursive: true });
  const database = await PGlite.create({
    ...(directory === undefined ? {} : { dataDir: directory }),
    extensions: EXTENSIONS,
  });
  await database.exec(SCHEMA);
  return wrap(database);
}

function wrap(database: PGlite): Store {
  // The dataset does not change while the store is open, so the nodes are read once a language.
  const nodes = new Map<Language, Promise<ReadonlyMap<string, GraphNode>>>();
  const nodesOf = (language: Language) => {
    const known =
      nodes.get(language) ??
      database
        .query<{ document: GraphDocument }>("select document from graph where language = $1", [language])
        .then(({ rows }) => new Map((rows[0]?.document.nodes ?? []).map((node) => [node.id, node])));
    nodes.set(language, known);
    return known;
  };
  return {
    async info() {
      const version = await database.query<{ version: string }>("select version() as version");
      const dataset = await database.query<{ value: string }>("select value from meta where key = 'dataset'");
      const counts = await database.query<{ entities: number; edges: number }>(
        `select (select count(*)::int from entity where language = 'en') as entities,
                coalesce((select jsonb_array_length(document -> 'edges') from graph where language = 'en'), 0) as edges`,
      );
      const [engine = "unknown", number = "unknown"] = (version.rows[0]?.version ?? "").split(" ");
      return {
        engine,
        version: number,
        dataset: dataset.rows[0]?.value ?? null,
        entities: counts.rows[0]?.entities ?? 0,
        edges: counts.rows[0]?.edges ?? 0,
      };
    },
    async graph(language) {
      const result = await database.query<{ document: GraphDocument }>(
        "select document from graph where language = $1",
        [language],
      );
      return result.rows[0]?.document;
    },
    async entity(id, language) {
      const result = await database.query<{ document: EntityDocument }>(
        "select document from entity where id = $1 and language = $2",
        [id, language],
      );
      return result.rows[0]?.document;
    },
    async entities(language) {
      const result = await database.query<{ document: EntityDocument }>(
        "select document from entity where language = $1 order by id",
        [language],
      );
      return result.rows.map((row) => row.document);
    },
    async asset(path) {
      const result = await database.query<{ media_type: string; bytes: Uint8Array }>(
        "select media_type, bytes from asset where path = $1",
        [path],
      );
      const row = result.rows[0];
      return row === undefined ? undefined : { path, mediaType: row.media_type, bytes: row.bytes };
    },
    search: (query, options) => search(database, nodesOf, query, options),
    async close() {
      await database.close();
    },
  };
}

/** Writes a dataset into an open database. A test uses it on a database in memory. */
export async function writeDataset(database: PGlite, dataset: Dataset): Promise<void> {
  await database.exec(SCHEMA);
  await database.transaction(async (transaction) => {
    await transaction.query("insert into meta (key, value) values ('dataset', $1)", [dataset.version]);
    for (const language of LANGUAGES) {
      await transaction.query("insert into graph (language, document) values ($1, $2::text::jsonb)", [
        language,
        JSON.stringify(dataset.graphs[language]),
      ]);
      for (const entity of dataset.entities[language]) {
        await transaction.query(
          "insert into entity (id, language, type, document) values ($1, $2, $3, $4::text::jsonb)",
          [entity.id, language, entity.type, JSON.stringify(entity)],
        );
      }
    }
    for (const asset of dataset.assets) {
      await transaction.query("insert into asset (path, media_type, bytes) values ($1, $2, $3)", [
        asset.path,
        asset.mediaType,
        asset.bytes,
      ]);
    }
    await writeSearch(transaction, dataset);
  });
}

/** A store in memory that holds the dataset. */
export async function memoryStore(dataset: Dataset): Promise<Store> {
  const database = await PGlite.create({ extensions: EXTENSIONS });
  await writeDataset(database, dataset);
  return wrap(database);
}

/**
 * Builds a new database directory. It is written beside its final place and moved there when it
 * is complete, so a reader never opens half a database.
 */
export async function buildStore(directory: string, dataset: Dataset): Promise<void> {
  if (existsSync(directory))
    throw new Error(`${directory} exists; a database is built once and never edited`);
  const draft = `${directory}.building-${process.pid}`;
  rmSync(draft, { recursive: true, force: true });
  mkdirSync(dirname(directory), { recursive: true });
  const database = await PGlite.create({ dataDir: draft, extensions: EXTENSIONS });
  try {
    await writeDataset(database, dataset);
  } finally {
    await database.close();
  }
  renameSync(draft, directory);
}
