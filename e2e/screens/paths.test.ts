// Spec 008: the path finder, driven in Chrome on a small dataset made by hand.

import { describe, expect, it } from "vitest";
import { makeDataset } from "../../apps/api/test/lib/dataset.ts";
import { useScreen } from "../lib/screen.ts";

const thinker = (slug: string, en: string, es = en) => ({
  type: "Thinker" as const,
  slug,
  title: { en, es },
  texts: { en: { intro: `<p>About ${en}.</p>` } },
});
const DATASET = makeDataset(
  [
    thinker("plato", "Plato", "Platón"),
    thinker("hegel", "Hegel"),
    thinker("marx", "Marx"),
    thinker("lonely", "Lonely"),
    thinker("camus", "Camus"),
    { type: "Concept", slug: "dialectic", title: { en: "dialectic", es: "dialéctica" } },
  ],
  [
    {
      subject: "thinkers/hegel",
      relation: "influenced_by",
      object: "thinkers/plato",
      note: "Hegel read the Parmenides.",
    },
    { subject: "thinkers/marx", relation: "influenced_by", object: "thinkers/hegel" },
    { subject: "thinkers/plato", relation: "develops", object: "concepts/dialectic" },
    { subject: "thinkers/marx", relation: "develops", object: "concepts/dialectic", unverified: true },
    { subject: "thinkers/camus", relation: "criticised", object: "thinkers/marx" },
  ],
);
const PATH = "/en/explore?from=thinkers%2Fplato&to=thinkers%2Fmarx";

describe("the path finder", () => {
  const screen = useScreen(DATASET);
  const { open, reading, search } = screen;
  const steps = () => screen.page.locator('[data-testid="path-step"]');
  const onChain = () =>
    screen.page
      .locator('[data-testid="path-node"]')
      .evaluateAll((nodes) => nodes.map((node) => (node as HTMLElement).dataset.entity));

  it("AC-008-07 asks for the other end in the search box and holds both in the address", async () => {
    await open("/en/explore?node=thinkers%2Fplato");
    await screen.page.getByTestId("find-path").click();
    await screen.page.keyboard.type("plato");
    expect(await screen.page.getByTestId("search-purpose").textContent()).toBe("Path from Plato to…");
    // The entity itself is no answer.
    await expect.poll(() => screen.page.getByTestId("search-status").textContent()).toContain("plato");
    expect(await screen.page.locator('[role="option"]').count()).toBe(0);
    await screen.page.getByTestId("search-input").fill("marx");
    await screen.page.locator('[role="option"][data-entity="thinkers/marx"]').click();
    await steps().first().waitFor();
    expect(search().get("from")).toBe("thinkers/plato");
    expect(search().get("to")).toBe("thinkers/marx");
    expect(search().get("node")).toBeNull();
    expect(await onChain()).toEqual(["thinkers/plato", "thinkers/hegel", "thinkers/marx"]);
  });

  it("AC-008-08 reads each step as a sentence, with its note, its source and its doubt", async () => {
    await open(PATH);
    const first = steps().first();
    expect(await first.getByTestId("path-sentence").textContent()).toBe("Plato influenced Hegel");
    expect(await first.textContent()).toContain("Hegel read the Parmenides.");
    expect(await first.locator('a[target="_blank"]').getAttribute("href")).toBe("https://example.org/entry");
    await open("/es/explore?from=thinkers%2Fplato&to=thinkers%2Fmarx&chain=2");
    expect(await steps().getByTestId("path-sentence").allTextContents()).toEqual([
      "Platón desarrolla la idea de dialéctica",
      "dialéctica es una idea que desarrolla Marx",
    ]);
    expect(await steps().nth(0).textContent()).not.toContain("sin verificar");
    expect(await steps().nth(1).textContent()).toContain("sin verificar");
  });

  it("AC-008-09 draws the chain in view, with every name", async () => {
    await open(PATH);
    await screen.page.waitForTimeout(700);
    const view = await screen.page.evaluate(() => {
      type At = { x: number; y: number };
      const { philoGraph: graph } = window as unknown as {
        philoGraph: {
          position(id: string): At;
          names(): string[];
          active(): { nodes: string[]; edges: string[] };
        };
      };
      const stage = (document.querySelector('[data-testid="graph"]') as HTMLElement).getBoundingClientRect();
      const chain = ["thinkers/plato", "thinkers/hegel", "thinkers/marx"];
      return {
        names: graph.names().sort(),
        active: graph.active(),
        inside: chain
          .map(graph.position)
          .every((at) => at.x > 0 && at.y > 0 && at.x < stage.width && at.y < stage.height),
      };
    });
    expect(view.names).toEqual(["thinkers/hegel", "thinkers/marx", "thinkers/plato"]);
    expect(view.active.nodes).toHaveLength(3);
    expect(view.active.edges).toHaveLength(2);
    expect(view.inside).toBe(true);
  });

  it("AC-008-10 steps through the chains, swaps the ends, follows influence only, and leaves", async () => {
    await open(PATH);
    const { page } = screen;
    expect(await page.getByTestId("path-count").textContent()).toMatch(/1.*2/);
    await page.getByTestId("path-next").click();
    await expect.poll(onChain).toEqual(["thinkers/plato", "concepts/dialectic", "thinkers/marx"]);
    expect(search().get("chain")).toBe("2");
    await page.getByTestId("path-swap").click();
    await expect.poll(onChain).toEqual(["thinkers/marx", "thinkers/hegel", "thinkers/plato"]);
    expect(search().get("from")).toBe("thinkers/marx");
    await page.getByTestId("path-swap").click();
    await expect.poll(onChain).toEqual(["thinkers/plato", "thinkers/hegel", "thinkers/marx"]);
    await page.getByTestId("path-influence").click();
    await expect.poll(() => search().get("via")).toBe("influence");
    await expect.poll(() => page.getByTestId("path-count").count()).toBe(0);
    await page.getByTestId("path-leave").click();
    await expect.poll(() => search().get("from")).toBeNull();
    await expect.poll(() => steps().count()).toBe(0);
    await reading("thinkers/plato").waitFor();
  });

  it("AC-008-10 keeps the path while the reader opens an entity on it, and leaves it for another", async () => {
    await open(PATH);
    const { page } = screen;
    await page.locator('[data-testid="path-node"][data-entity="thinkers/hegel"] a').click();
    await reading("thinkers/hegel").waitFor();
    expect(search().get("from")).toBe("thinkers/plato");
    await page.getByTestId("path-back").click();
    await steps().first().waitFor();
    expect(search().get("node")).toBeNull();
    await page.locator('[data-testid="entity-list"] a', { hasText: "Camus" }).click();
    await reading("thinkers/camus").waitFor();
    expect(search().get("from")).toBeNull();
  });

  it("AC-008-11 says when there is no chain, and where there is one", async () => {
    await open("/en/explore?from=thinkers%2Fmarx&to=thinkers%2Fplato&via=influence");
    const { page } = screen;
    await page.getByTestId("path-none").waitFor();
    // The graph still marks the two ends.
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            (window as unknown as { philoGraph?: { active(): { nodes: string[] } } }).philoGraph?.active()
              .nodes,
        ),
      )
      .toEqual(["thinkers/marx", "thinkers/plato"]);
    await page.getByTestId("path-try-back").click();
    await expect.poll(onChain).toEqual(["thinkers/plato", "thinkers/hegel", "thinkers/marx"]);
    await open("/en/explore?from=thinkers%2Fmarx&to=thinkers%2Fplato&via=influence");
    await page.getByTestId("path-try-any").click();
    await expect.poll(onChain).toEqual(["thinkers/marx", "thinkers/hegel", "thinkers/plato"]);
    await open("/en/explore?from=thinkers%2Fplato&to=thinkers%2Flonely");
    await page.getByTestId("path-none").waitFor();
    expect(await page.getByTestId("path-try-any").count()).toBe(0);
    expect(await page.getByTestId("path-try-back").count()).toBe(0);
  });

  it("AC-008-04 leaves a hidden type out of the middle, and draws a hidden end", async () => {
    await open(`${PATH}&hide=concepts`);
    const { page } = screen;
    await steps().first().waitFor();
    expect(await page.getByTestId("path-count").count()).toBe(0);
    await open("/en/explore?from=concepts%2Fdialectic&to=thinkers%2Fhegel&hide=concepts");
    await expect.poll(onChain).toEqual(["concepts/dialectic", "thinkers/plato", "thinkers/hegel"]);
    expect(await page.getByTestId("graph").getAttribute("data-nodes")).toBe("6");
  });
});
