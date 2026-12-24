// The store: an embedded PostgreSQL (PGlite) in a directory. Nothing to install, nothing to start.
// The pipeline seeds it from the content files (M1); nobody edits it by hand.
// Decision: docs/adr/0006-database.md

import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export interface StoreInfo {
  /** The database engine, for example "PostgreSQL". */
  readonly engine: string;
  /** The version of the engine, for example "19.0". */
  readonly version: string;
  /** How many concepts are seeded, in the canonical language. */
  readonly concepts: number;
}

export interface Store {
  info(): Promise<StoreInfo>;
  close(): Promise<void>;
}

const SCHEMA = `
  create table if not exists concept (
    path  text primary key,
    type  text not null,
    title text not null
  );
`;

/**
 * Opens the store. With a directory the data stays on disk; without one it lives in memory,
 * which is what a test wants.
 */
export async function openStore(directory?: string): Promise<Store> {
  if (directory !== undefined) mkdirSync(directory, { recursive: true });
  const database = await PGlite.create(directory);
  await database.exec(SCHEMA);

  return {
    async info() {
      const version = await database.query<{ version: string }>("select version() as version");
      const count = await database.query<{ concepts: number }>(
        "select count(*)::int as concepts from concept",
      );
      const [engine = "unknown", number = "unknown"] = (version.rows[0]?.version ?? "").split(" ");
      return { engine, version: number, concepts: count.rows[0]?.concepts ?? 0 };
    },
    async close() {
      await database.close();
    },
  };
}
