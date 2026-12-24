// The API runs inside the web server: one process, one port (docs/adr/0007-api.md).
// This file runs on the server only.

import { createApp, type Health, healthSchema, openStore, VERSION } from "@philo-graph/api";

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

/** What the API says about itself, read in process, without a network call. */
export async function readHealth(): Promise<Health> {
  const response = await (await api()).request("/api/health");
  return healthSchema.parse(await response.json());
}
