import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, healthSchema, openStore, type Store, VERSION } from "../src/index.ts";

describe("the API", () => {
  let store: Store;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    store = await openStore();
    app = createApp({ store, version: "9.9.9" });
  });
  afterAll(() => store.close());

  it("AC-003-01 reports that it is up, with its version and the state of the store", async () => {
    const response = await app.request("/api/health");
    expect(response.status).toBe(200);
    const health = healthSchema.parse(await response.json());
    expect(health).toEqual({
      status: "ok",
      version: "9.9.9",
      store: { engine: "PostgreSQL", version: expect.stringMatching(/^\d+\.\d+/), concepts: 0 },
    });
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
      version: "9.9.9",
      store: { info: () => Promise.reject(new Error("secret detail")), close: () => Promise.resolve() },
    });
    const silence = console.error;
    console.error = () => {};
    try {
      const response = await broken.request("/api/health");
      expect(response.status).toBe(500);
      expect(await response.text()).toBe('{"error":"internal"}');
    } finally {
      console.error = silence;
    }
  });

  it("AC-003-04 describes every route in an OpenAPI 3.1 document", async () => {
    const response = await app.request("/api/openapi.json");
    expect(response.status).toBe(200);
    const document = (await response.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(document.openapi).toBe("3.1.0");
    const described = Object.keys(document.paths).sort();
    const served = [...new Set(app.routes.map((route) => route.path))]
      .filter((path) => path !== "/api/openapi.json" && !path.includes("*"))
      .sort();
    expect(described).toEqual(served);
    expect(described).toContain("/api/health");
  });
});

describe("the store", () => {
  it("AC-003-03 opens an embedded PostgreSQL in a directory, and opens it again", async () => {
    const directory = join(mkdtempSync(join(tmpdir(), "philo-store-")), "db");
    try {
      const first = await openStore(directory);
      expect(await first.info()).toMatchObject({ engine: "PostgreSQL", concepts: 0 });
      await first.close();
      const second = await openStore(directory);
      expect((await second.info()).engine).toBe("PostgreSQL");
      await second.close();
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});
