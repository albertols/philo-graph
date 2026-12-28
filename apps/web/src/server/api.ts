// The API runs inside the web server: one process, one port (docs/adr/0007-api.md).
// This file runs on the server only.

import { createApp, type Health, healthSchema, openStore, VERSION } from "@philo-graph/api";
import type {
  CardDocument,
  CreditsDocument,
  EntityDocument,
  GraphDocument,
  Language,
  PathsDocument,
  SearchDocument,
} from "@philo-graph/schema";

type Store = Awaited<ReturnType<typeof openStore>>;
type Api = { readonly app: ReturnType<typeof createApp>; readonly store: Store };

// The dev server reloads modules. The database directory takes one owner, so the
// application is kept on the global object and opened once per process.
const holder = globalThis as typeof globalThis & { __philoApi?: Promise<Api> };

async function api(): Promise<Api["app"]> {
  holder.__philoApi ??= openStore(process.env.PHILO_DATA ?? ".philo/db").then((store) => ({
    app: createApp({ store, version: VERSION }),
    store,
  }));
  return (await holder.__philoApi).app;
}

/** Closes the database, if a request has opened it. An open database keeps the process alive. */
export async function closeApi(): Promise<void> {
  const opened = await holder.__philoApi?.catch(() => undefined);
  await opened?.store.close();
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

/** What a search finds. It throws when the question is refused. */
export async function readSearch(query: string, language: Language, kind?: string): Promise<SearchDocument> {
  const parameters = new URLSearchParams({
    q: query,
    lang: language,
    ...(kind === undefined ? {} : { kind }),
  });
  const found = await read<SearchDocument>(`/api/search?${parameters}`);
  if (found === null) throw new Error("The search was refused");
  return found;
}

/** What a hover card says of an entity, or null when there is no such entity. */
export function readCard(id: string, language: Language): Promise<CardDocument | null> {
  return read<CardDocument>(`/api/entities/${id}/card?lang=${language}`);
}

/** Whom the platform credits. */
export function readCredits(language: Language): Promise<CreditsDocument | null> {
  return read<CreditsDocument>(`/api/credits?lang=${language}`);
}

/** The shortest chains between two entities, or null when one of them does not exist. */
export function readPaths(question: Record<string, string>): Promise<PathsDocument | null> {
  return read<PathsDocument>(`/api/paths?${new URLSearchParams(question)}`);
}

/** One entity in one language, or null when there is none with this id. */
export function readEntity(id: string, language: Language): Promise<EntityDocument | null> {
  return read<EntityDocument>(`/api/entities/${id}?lang=${language}`);
}
