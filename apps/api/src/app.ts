// The API as a value: `createApp` takes a store and gives a Hono application. The web server
// mounts it under its own port, and `server.ts` runs it alone. It only reads.
// Decision: docs/adr/0007-api.md. Specs: specs/005-api.md, specs/007-search.md, specs/008-paths.md, specs/010-hover-cards.md, specs/011-credits.md

import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi";
import {
  CANONICAL_LANGUAGE,
  cardDocument,
  creditsDocument,
  ENTITY_DIRECTORIES,
  ENTITY_ID,
  type EntityType,
  entityDocument,
  graphDocument,
  LANGUAGES,
  PATH_VIAS,
  pathsDocument,
  SEARCH_LIMIT,
  searchDocument,
} from "@philo-graph/schema";
import type { Store } from "@philo-graph/store";
import { cardOf } from "./card.ts";
import { createCredits } from "./credits.ts";
import { createPathFinder } from "./paths.ts";

export const healthSchema = z
  .object({
    status: z.literal("ok"),
    version: z.string().openapi({ example: "0.2.0" }),
    store: z.object({
      engine: z.string().openapi({ example: "PostgreSQL" }),
      version: z.string().openapi({ example: "19.0" }),
      dataset: z
        .string()
        .nullable()
        .openapi({ description: "The version of the dataset, or null when the database is empty." }),
      entities: z.number().int().nonnegative(),
      edges: z.number().int().nonnegative(),
    }),
  })
  .openapi("Health");
export type Health = z.infer<typeof healthSchema>;

export const errorSchema = z
  .object({ error: z.enum(["not_found", "bad_request", "no_dataset", "internal"]) })
  .openapi("Error");

const json = <T extends z.ZodType>(description: string, schema: T) => ({
  description,
  content: { "application/json": { schema } },
});
const language = z
  .enum(LANGUAGES)
  .default(CANONICAL_LANGUAGE)
  .openapi({ param: { name: "lang", in: "query" }, example: "es" });
const failures = {
  400: json("The request is not valid.", errorSchema),
  404: json("There is no such thing.", errorSchema),
};

const TYPE_OF = new Map(
  Object.entries(ENTITY_DIRECTORIES).map(([type, directory]) => [directory, type as EntityType]),
);
/** Directories separated by commas, "works,terms", as the types that they hold. */
const kinds = z
  .string()
  .transform((value, context) => {
    const types = value.split(",").map((directory) => TYPE_OF.get(directory));
    if (types.includes(undefined)) context.addIssue({ code: "custom", message: "unknown type" });
    return types.filter((type) => type !== undefined);
  })
  .optional();

const healthRoute = createRoute({
  method: "get",
  path: "/api/health",
  summary: "Is the platform up, and what does the store hold?",
  responses: { 200: json("The platform is up.", healthSchema) },
});

const graphRoute = createRoute({
  method: "get",
  path: "/api/graph",
  summary: "Every node and every edge, with the labels of one language.",
  request: { query: z.object({ lang: language }) },
  responses: {
    200: json("The graph.", graphDocument),
    400: failures[400],
    503: json("The database holds no dataset yet.", errorSchema),
  },
});

/** The two parts of the id of an entity, as its address has them. */
const entityPath = z.object({
  directory: z
    .enum(Object.values(ENTITY_DIRECTORIES) as [string, ...string[]])
    .openapi({ example: "thinkers" }),
  slug: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]*$/)
    .openapi({ example: "kant" }),
});

const entityRoute = createRoute({
  method: "get",
  path: "/api/entities/{directory}/{slug}",
  summary: "One entity: its facts, its texts at three depths, its sources and its links.",
  request: {
    params: entityPath,
    query: z.object({ lang: language }),
  },
  responses: { 200: json("The entity.", entityDocument), ...failures },
});

const cardRoute = createRoute({
  method: "get",
  path: "/api/entities/{directory}/{slug}/card",
  summary: "One entity in one look: its facts, its picture and the first sentences about it.",
  request: { params: entityPath, query: z.object({ lang: language }) },
  responses: { 200: json("The card.", cardDocument), ...failures },
});

const searchRoute = createRoute({
  method: "get",
  path: "/api/search",
  summary: "Entities by name, by a name spelt almost so, and by the words of their texts.",
  request: {
    query: z.object({
      q: z.string().max(SEARCH_LIMIT).default("").openapi({ example: "nietzche" }),
      lang: language,
      kind: kinds.openapi({
        type: "string",
        description: "Keep these types only, as directories separated by commas.",
        example: "thinkers,concepts",
      }),
      limit: z.coerce.number().int().min(1).max(50).default(20),
    }),
  },
  responses: { 200: json("The hits, best first.", searchDocument), 400: failures[400] },
});

const pathsRoute = createRoute({
  method: "get",
  path: "/api/paths",
  summary: "The shortest chains of links between two entities, at most five.",
  request: {
    query: z.object({
      from: z.string().regex(ENTITY_ID).openapi({ example: "thinkers/plato" }),
      to: z.string().regex(ENTITY_ID).openapi({ example: "thinkers/marx" }),
      lang: language,
      via: z.enum(PATH_VIAS).default("any").openapi({
        description: 'With "influence", only the links of influence and of teaching, forward in time.',
      }),
      hide: kinds.openapi({
        type: "string",
        description: "Types that may not stand between the two ends, separated by commas.",
        example: "works,terms",
      }),
    }),
  },
  responses: { 200: json("The chains, best first.", pathsDocument), ...failures },
});

const creditsRoute = createRoute({
  method: "get",
  path: "/api/credits",
  summary: "Every image with its author and licence, and everything that the texts cite.",
  request: { query: z.object({ lang: language }) },
  responses: { 200: json("The credits.", creditsDocument), ...failures },
});

const assetRoute = createRoute({
  method: "get",
  path: "/api/assets/{kind}/{directory}/{file}",
  summary: "An image of the bundle, such as a portrait.",
  request: {
    params: z.object({
      kind: z.string().openapi({ example: "images" }),
      directory: z.string().openapi({ example: "thinkers" }),
      file: z.string().openapi({ example: "kant.jpg" }),
    }),
  },
  responses: {
    200: {
      description: "The image.",
      content: { "image/*": { schema: z.string().openapi({ format: "binary" }) } },
    },
    404: failures[404],
  },
});

export interface AppOptions {
  readonly store: Store;
  /** The version of the platform, as the root package.json states it. */
  readonly version: string;
}

export function createApp({ store, version }: AppOptions): OpenAPIHono {
  const app = new OpenAPIHono({
    // A request that does not fit its route: one short code, not the inner words of the validator.
    defaultHook: (result, context) => {
      if (!result.success) {
        const missing = result.target === "param";
        return context.json({ error: missing ? "not_found" : "bad_request" } as const, missing ? 404 : 400);
      }
      return undefined;
    },
  });

  app.openapi(healthRoute, async (context) =>
    context.json({ status: "ok" as const, version, store: await store.info() }, 200),
  );

  app.openapi(graphRoute, async (context) => {
    const graph = await store.graph(context.req.valid("query").lang);
    if (graph === undefined) return context.json({ error: "no_dataset" } as const, 503);
    return context.json(graph, 200);
  });

  app.openapi(entityRoute, async (context) => {
    const { directory, slug } = context.req.valid("param");
    const entity = await store.entity(`${directory}/${slug}`, context.req.valid("query").lang);
    if (entity === undefined) return context.json({ error: "not_found" } as const, 404);
    return context.json(entity, 200);
  });

  app.openapi(cardRoute, async (context) => {
    const { directory, slug } = context.req.valid("param");
    const entity = await store.entity(`${directory}/${slug}`, context.req.valid("query").lang);
    if (entity === undefined) return context.json({ error: "not_found" } as const, 404);
    return context.json(cardOf(entity), 200);
  });

  app.openapi(searchRoute, async (context) => {
    const { q, lang, kind, limit } = context.req.valid("query");
    const options = { language: lang, limit, ...(kind === undefined ? {} : { types: kind }) };
    return context.json(await store.search(q, options), 200);
  });

  const findPaths = createPathFinder(store);
  app.openapi(pathsRoute, async (context) => {
    const { from, to, lang, via, hide = [] } = context.req.valid("query");
    if (from === to) return context.json({ error: "bad_request" } as const, 400);
    const found = await findPaths({ from, to, language: lang, via, avoid: new Set(hide) });
    if (found === undefined) return context.json({ error: "not_found" } as const, 404);
    return context.json(found, 200);
  });

  const credits = createCredits(store);
  app.openapi(creditsRoute, async (context) =>
    context.json(await credits(context.req.valid("query").lang), 200),
  );

  app.openapi(assetRoute, async (context) => {
    const { kind, directory, file } = context.req.valid("param");
    const asset = await store.asset(`${kind}/${directory}/${file}`);
    if (asset === undefined) return context.json({ error: "not_found" } as const, 404);
    // The dataset never changes an image in place: a new image is a new database.
    return context.body(new Uint8Array(asset.bytes), 200, {
      "content-type": asset.mediaType,
      "cache-control": "public, max-age=31536000, immutable",
    }) as never;
  });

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
