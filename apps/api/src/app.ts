// The API as a value: `createApp` takes a store and gives a Hono application. The web server
// mounts it under its own port, and `server.ts` runs it alone. Decision: docs/adr/0007-api.md

import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import type { Store } from "./store.ts";

export const healthSchema = z
  .object({
    status: z.literal("ok"),
    version: z.string().openapi({ example: "0.1.0" }),
    store: z.object({
      engine: z.string().openapi({ example: "PostgreSQL" }),
      version: z.string().openapi({ example: "19.0" }),
      concepts: z.number().int().nonnegative(),
    }),
  })
  .openapi("Health");
export type Health = z.infer<typeof healthSchema>;

export const errorSchema = z.object({ error: z.string() }).openapi("Error");

const healthRoute = createRoute({
  method: "get",
  path: "/api/health",
  summary: "Is the platform up, and what does the store hold?",
  responses: {
    200: { description: "The platform is up.", content: { "application/json": { schema: healthSchema } } },
  },
});

export interface AppOptions {
  readonly store: Store;
  /** The version of the platform, as the root package.json states it. */
  readonly version: string;
}

export function createApp({ store, version }: AppOptions): OpenAPIHono {
  const app = new OpenAPIHono();

  app.openapi(healthRoute, async (context) =>
    context.json({ status: "ok" as const, version, store: await store.info() }, 200),
  );

  app.doc31("/api/openapi.json", {
    openapi: "3.1.0",
    info: { title: "philo-graph API", version },
  });

  app.notFound((context) => context.json({ error: "not_found" }, 404));
  // The reason goes to the log of the server, never to the reader.
  app.onError((error, context) => {
    console.error(error);
    return context.json({ error: "internal" }, 500);
  });

  return app;
}
