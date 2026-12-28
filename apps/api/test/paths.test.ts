// Spec 008: the path finder, against the running handler and a database in memory.

import type { PathsDocument } from "@philo-graph/schema";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, memoryStore, type Store } from "../src/index.ts";
import { makeDataset } from "./lib/dataset.ts";

const thinker = (slug: string, en: string, es = en) => ({
  type: "Thinker" as const,
  slug,
  title: { en, es },
});

describe("the paths", () => {
  let store: Store;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    store = await memoryStore(
      makeDataset(
        [
          thinker("plato", "Plato", "Platón"),
          thinker("hegel", "Hegel"),
          thinker("marx", "Marx"),
          thinker("lonely", "Lonely"),
          { type: "Concept", slug: "dialectic", title: { en: "dialectic", es: "dialéctica" } },
        ],
        [
          {
            subject: "thinkers/hegel",
            relation: "influenced_by",
            object: "thinkers/plato",
            contested: true,
            note: "Hegel read the Parmenides.",
          },
          { subject: "thinkers/marx", relation: "influenced_by", object: "thinkers/hegel" },
          { subject: "thinkers/plato", relation: "develops", object: "concepts/dialectic" },
          { subject: "thinkers/marx", relation: "develops", object: "concepts/dialectic", unverified: true },
        ],
      ),
    );
    app = createApp({ store, version: "9.9.9" });
  }, 60_000);
  afterAll(() => store.close());

  const ask = async (parameters: Record<string, string>) => {
    const response = await app.request(`/api/paths?${new URLSearchParams(parameters)}`);
    return { status: response.status, body: (await response.json()) as PathsDocument };
  };
  const [plato, marx] = ["thinkers/plato", "thinkers/marx"];
  const chains = ({ paths }: PathsDocument) => paths.map((path) => path.nodes.map((node) => node.id));

  it("AC-008-01 returns the chains with their ends, named in the language of the reader", async () => {
    const { status, body } = await ask({ from: plato, to: marx, lang: "es" });
    expect(status).toBe(200);
    expect(body.from).toEqual({ id: plato, type: "Thinker", label: "Platón" });
    expect(body.to.label).toBe("Marx");
    expect(chains(body)).toEqual([
      [plato, "thinkers/hegel", marx],
      [plato, "concepts/dialectic", marx],
    ]);
    expect(body.paths[1]?.nodes[1]?.label).toBe("dialéctica");
  });

  it("AC-008-05 gives each step its relation, its direction, its note and its sources", async () => {
    const { body } = await ask({ from: plato, to: marx });
    expect(body.paths[0]?.steps).toEqual([
      {
        edge: "thinkers/hegel influenced_by thinkers/plato",
        relation: "influenced_by",
        // Read from Plato to Hegel, Plato is the object: "Plato influenced Hegel".
        direction: "in",
        unverified: false,
        contested: true,
        note: "Hegel read the Parmenides.",
        sources: [expect.objectContaining({ resource: "https://example.org/entry" })],
      },
      expect.objectContaining({ relation: "influenced_by", direction: "in", unverified: false }),
    ]);
    expect(body.paths[1]?.steps.map((step) => [step.direction, step.unverified])).toEqual([
      ["out", false],
      ["in", true],
    ]);
  });

  it("AC-008-03 follows influence forward only", async () => {
    expect(chains((await ask({ from: plato, to: marx, via: "influence" })).body)).toEqual([
      [plato, "thinkers/hegel", marx],
    ]);
    expect((await ask({ from: marx, to: plato, via: "influence" })).body.paths).toEqual([]);
  });

  it("AC-008-04 leaves the hidden types out of the middle", async () => {
    const { body } = await ask({ from: plato, to: marx, hide: "concepts,works" });
    expect(chains(body)).toEqual([[plato, "thinkers/hegel", marx]]);
    expect((await ask({ from: plato, to: marx, hide: "planets" })).status).toBe(400);
  });

  it("AC-008-06 refuses what has no answer, and says where else to look", async () => {
    expect((await ask({ from: plato, to: "thinkers/nobody" })).status).toBe(404);
    expect((await ask({ from: plato, to: plato })).status).toBe(400);
    expect((await ask({ from: plato })).status).toBe(400);
    expect((await ask({ from: plato, to: "'; drop" })).status).toBe(400);
    expect((await ask({ from: marx, to: plato, via: "influence" })).body).toMatchObject({
      paths: [],
      elsewhere: { any: true, back: true },
    });
    expect((await ask({ from: plato, to: "thinkers/lonely" })).body).toMatchObject({
      paths: [],
      elsewhere: { any: false, back: false },
    });
  });
});
