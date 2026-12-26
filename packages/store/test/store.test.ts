import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDataset, datasetVersion, loadContent, readWikimedia } from "@philo-graph/pipeline";
import { afterAll, describe, expect, it } from "vitest";
import { buildStore, openStore } from "../src/index.ts";

const FIXTURE = join(dirname(fileURLToPath(import.meta.url)), "../../pipeline/test/fixtures/sample");
const dataset = buildDataset({
  content: loadContent(FIXTURE),
  wikimedia: readWikimedia(FIXTURE),
  version: datasetVersion(FIXTURE),
});

const parent = mkdtempSync(join(tmpdir(), "philo-store-"));
afterAll(() => rmSync(parent, { recursive: true, force: true }));

describe("the store", () => {
  it("AC-003-03 opens an embedded PostgreSQL in a directory, and opens it again", async () => {
    const directory = join(parent, "empty");
    const first = await openStore(directory);
    expect(await first.info()).toMatchObject({ engine: "PostgreSQL", dataset: null, entities: 0 });
    await first.close();
    const second = await openStore(directory);
    expect((await second.info()).engine).toBe("PostgreSQL");
    await second.close();
    // Starting PostgreSQL on a disk takes seconds on a laptop that saves power.
  }, 60_000);

  it("AC-004-01 builds a database that returns what the dataset holds", async () => {
    const directory = join(parent, "built");
    await buildStore(directory, dataset);
    expect(readdirSync(parent).filter((name) => name.includes("building"))).toEqual([]);

    const store = await openStore(directory);
    expect(await store.info()).toMatchObject({ dataset: dataset.version, entities: 5, edges: 3 });
    expect(await store.graph("fr")).toEqual(dataset.graphs.fr);
    expect(await store.entity("thinkers/kant", "es")).toEqual(
      dataset.entities.es.find((entity) => entity.id === "thinkers/kant"),
    );
    expect(await store.entity("thinkers/nobody", "en")).toBeUndefined();
    const image = await store.asset("images/thinkers/hume.png");
    expect(image?.mediaType).toBe("image/png");
    expect([...(image?.bytes ?? [])]).toEqual([...(dataset.assets[0]?.bytes ?? [])]);
    expect(await store.asset("images/thinkers/nobody.png")).toBeUndefined();
    await store.close();
  }, 60_000);

  it("AC-004-01 refuses to build over a database that exists", async () => {
    const directory = join(parent, "twice");
    await buildStore(directory, dataset);
    await expect(buildStore(directory, dataset)).rejects.toThrow(/built once/);
    expect(existsSync(directory)).toBe(true);
  }, 60_000);
});
