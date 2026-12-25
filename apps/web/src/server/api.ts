// The API runs inside the web server: one process, one port (docs/adr/0007-api.md).
// This file runs on the server only.

import { createApp, type Health, healthSchema, openStore, VERSION } from "@philo-graph/api";
import type { EntityDocument, GraphDocument, Language } from "@philo-graph/schema";

type Api = ReturnType<typeof createApp>;

// The dev server reloads modules. The database directory takes one owner, so the
// application is kept on the global object and opened once per process.
const holder = globalThis as typeof globalThis & { __philoApi?: Promise<Api> };

function api(): Promise<Api> {
  holder.__philoApi ??= openStore(process.env.PHILO_DATA ?? ".philo/db").then((store) =>
    createApp({ store, version: VERSION }),
  );
  return holder.__philoApi;
}

/** Answers a request under /api/. */
export async function handleApi(request: Request): Promise<Response> {
  return (await api()).fetch(request);
}

// The screens read the API in process, without a network call. The API has checked each
// document against its schema, so the answer is taken as it is.
async function read<T>(path: string): Promise<T | null> {
  const response = await (await api()).request(path);
  return response.ok ? ((await response.json()) as T) : null;
}

/** What the API says about itself. */
export async function readHealth(): Promise<Health> {
  const response = await (await api()).request("/api/health");
  return healthSchema.parse(await response.json());
}

/** The graph in one language, or null when no database was built. */
export function readGraph(language: Language): Promise<GraphDocument | null> {
  return read<GraphDocument>(`/api/graph?lang=${language}`);
}

/** One entity in one language, or null when there is none with this id. */
export function readEntity(id: string, language: Language): Promise<EntityDocument | null> {
  return read<EntityDocument>(`/api/entities/${id}?lang=${language}`);
}
