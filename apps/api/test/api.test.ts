import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDataset, datasetVersion, loadContent, readWikimedia } from "@philo-graph/pipeline";
import { entityDocument, graphDocument } from "@philo-graph/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, healthSchema, memoryStore, openStore, type Store, VERSION } from "../src/index.ts";

const FIXTURE = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../../packages/pipeline/test/fixtures/sample",
);

describe("the API", () => {
  let store: Store;
  let app: ReturnType<typeof createApp>;
  let version: string;

  beforeAll(async () => {
    version = datasetVersion(FIXTURE);
    store = await memoryStore(
      buildDataset({ content: loadContent(FIXTURE), wikimedia: readWikimedia(FIXTURE), version }),
    );
    app = createApp({ store, version: "9.9.9" });
  });
  afterAll(() => store.close());

  const get = async (path: string) => {
    const response = await app.request(path);
    return { status: response.status, body: (await response.json()) as Record<string, unknown> };
  };

  it("AC-003-01 reports that it is up, with its version and the state of the store", async () => {
    const response = await app.request("/api/health");
    expect(response.status).toBe(200);
    expect(healthSchema.parse(await response.json())).toMatchObject({
      status: "ok",
      version: "9.9.9",
      store: { engine: "PostgreSQL", version: expect.stringMatching(/^\d+\.\d+/) },
    });
  });

  it("AC-005-07 reports the version of the dataset and how much it holds", async () => {
    const health = healthSchema.parse((await get("/api/health")).body);
    expect(health.store).toMatchObject({ dataset: version, entities: 5, edges: 3 });
    const empty = await openStore();
    const response = await createApp({ store: empty, version: "9.9.9" }).request("/api/health");
    expect(healthSchema.parse(await response.json()).store).toMatchObject({
      dataset: null,
      entities: 0,
      edges: 0,
    });
    await empty.close();
  });

  it("AC-003-01 takes the version of the platform from the root package.json", () => {
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("AC-003-02 answers an unknown path with a JSON 404", async () => {
    const response = await app.request("/api/no-such-route");
    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(await response.json()).toEqual({ error: "not_found" });
  });

  it("AC-003-02 answers a failure with a JSON 500 that hides the reason", async () => {
    const broken = createApp({
      store: {
        ...store,
        info: () => Promise.reject(new Error("the disk is on fire")),
      },
      version: "9.9.9",
    });
    const response = await broken.request("/api/health");
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "internal" });
  });

  it("AC-005-01 returns every node and every edge with the labels of the language", async () => {
    const { status, body } = await get("/api/graph?lang=es");
    expect(status).toBe(200);
    const graph = graphDocument.parse(body);
    expect(graph).toMatchObject({ language: "es", version });
    expect(graph.nodes).toHaveLength(5);
    expect(graph.nodes.find((node) => node.id === "works/critique-of-pure-reason")).toMatchObject({
      type: "Work",
      label: "Crítica de la razón pura",
      degree: 1,
      era: "eras/early-modern",
      year: 1781,
      stub: true,
    });
    expect(graph.nodes.find((node) => node.id === "thinkers/hume")?.image).toBe("images/thinkers/hume.png");
    expect(graph.edges).toContainEqual(
      expect.objectContaining({
        type: "influenced_by",
        source: "thinkers/hume",
        target: "thinkers/kant",
        unverified: false,
      }),
    );
  });

  it("AC-005-02 returns an entity with its facts, its depths, its sources and its summary", async () => {
    const { status, body } = await get("/api/entities/thinkers/kant?lang=en");
    expect(status).toBe(200);
    const kant = entityDocument.parse(body);
    expect(kant).toMatchObject({
      id: "thinkers/kant",
      type: "Thinker",
      title: "Immanuel Kant",
      born: { year: 1724 },
      trust: { tier: "human-reviewed" },
      wikipedia: { language: "en", revision: "1002", licence: "CC BY-SA 4.0" },
    });
    expect(kant.texts.medium?.notes.map((note) => note.source)).toEqual(["prolegomena", "sep"]);
    expect(kant.sources.map((source) => source.id)).toEqual(["wikidata", "prolegomena", "sep"]);
    expect(kant.resources[0]?.url).toBe("https://plato.stanford.edu/entries/kant/");
  });

  it("AC-005-03 lists the links of an entity in both directions with the other end named", async () => {
    const hume = entityDocument.parse((await get("/api/entities/thinkers/hume?lang=es")).body);
    expect(
      hume.links.map((link) => [link.relation, link.direction, link.entity.id, link.unverified]),
    ).toEqual([
      ["member_of", "out", "schools/empiricism", true],
      ["influenced_by", "in", "thinkers/kant", false],
    ]);
    expect(hume.links[1]?.sources.map((source) => source.resource)).toEqual([
      "https://www.gutenberg.org/ebooks/52821",
    ]);
  });

  it("AC-005-04 answers an unknown entity with 404 and an unknown language with 400", async () => {
    expect(await get("/api/entities/thinkers/nobody")).toEqual({ status: 404, body: { error: "not_found" } });
    expect(await get("/api/entities/planets/mars")).toEqual({ status: 404, body: { error: "not_found" } });
    expect(await get("/api/entities/thinkers/kant?lang=de")).toEqual({
      status: 400,
      body: { error: "bad_request" },
    });
    expect(await get("/api/graph?lang=xx")).toEqual({ status: 400, body: { error: "bad_request" } });
    expect((await get("/api/entities/thinkers/kant")).body.language).toBe("en");
    expect((await get("/api/graph")).body.language).toBe("en");
  });

  it("AC-005-04 says that there is no dataset when the database is empty", async () => {
    const empty = await openStore();
    const response = await createApp({ store: empty, version: "9.9.9" }).request("/api/graph");
    expect([response.status, await response.json()]).toEqual([503, { error: "no_dataset" }]);
    await empty.close();
  });

  it("AC-005-05 gives the English text and says so when there is no translation", async () => {
    const kant = entityDocument.parse((await get("/api/entities/thinkers/kant?lang=fr")).body);
    expect(kant).toMatchObject({ language: "fr", textLanguage: "en", fallback: true });
    const hume = entityDocument.parse((await get("/api/entities/thinkers/hume?lang=es")).body);
    expect(hume).toMatchObject({ language: "es", textLanguage: "es", fallback: false });
  });

  it("AC-005-06 returns an image with its media type and a long cache life", async () => {
    const response = await app.request("/api/assets/images/thinkers/hume.png");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("cache-control")).toContain("immutable");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(await get("/api/assets/images/thinkers/nobody.png")).toEqual({
      status: 404,
      body: { error: "not_found" },
    });
  });

  it("AC-003-04 describes itself as OpenAPI 3.1", async () => {
    const document = (await get("/api/openapi.json")).body as {
      openapi: string;
      paths: Record<string, unknown>;
    };
    expect(document.openapi).toBe("3.1.0");
    expect(Object.keys(document.paths)).toContain("/api/health");
  });

  it("AC-005-08 describes every route in the OpenAPI document", async () => {
    const document = (await get("/api/openapi.json")).body as { paths: Record<string, unknown> };
    expect(Object.keys(document.paths).sort()).toEqual([
      "/api/assets/{kind}/{directory}/{file}",
      "/api/credits",
      "/api/entities/{directory}/{slug}",
      "/api/entities/{directory}/{slug}/card",
      "/api/graph",
      "/api/health",
      "/api/paths",
      "/api/search",
    ]);
  });
});
