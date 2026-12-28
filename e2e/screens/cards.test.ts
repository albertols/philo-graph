// Spec 010: hover cards, driven in Chrome on the fixture (Hume and Kant, a school, a work).

import type { Locator } from "playwright-core";
import { describe, expect, it } from "vitest";
import { useScreen } from "../lib/screen.ts";

describe("the hover cards", () => {
  const screen = useScreen();
  const { open, reading, visit } = screen;
  const card = () => screen.page.getByTestId("card");
  const inList = (name: string) => screen.page.locator('[data-testid="entity-list"] a', { hasText: name });
  const cardOf = async () => {
    await card().waitFor();
    return card().getAttribute("data-card");
  };
  /** The middle of a node of the graph, in the window. */
  const nodeAt = (id: string) =>
    screen.page.evaluate((node) => {
      const { philoGraph } = window as unknown as {
        philoGraph: { position(id: string): { x: number; y: number } };
      };
      const stage = (document.querySelector('[data-testid="graph"]') as HTMLElement).getBoundingClientRect();
      const at = philoGraph.position(node);
      return { x: stage.left + at.x, y: stage.top + at.y };
    }, id);
  const boxes = async (target: Locator) => {
    const [one, other] = [await card().boundingBox(), await target.boundingBox()];
    if (one === null || other === null) throw new Error("not on the screen");
    return { card: one, target: other };
  };

  it("AC-010-02 shows who it is when the pointer rests on a link", async () => {
    await open("/en/explore");
    await inList("David Hume").hover();
    expect(await cardOf()).toBe("thinkers/hume");
    const text = await card().textContent();
    expect(text).toContain("David Hume");
    expect(text).toContain("1711 – 1776");
    expect(await screen.page.getByTestId("card-text").textContent()).not.toBe("");
    // The pointer goes away, and the card with it.
    await screen.page.mouse.move(720, 30);
    await expect.poll(() => card().count()).toBe(0);
  });

  it("AC-010-02 shows nothing to a pointer that only passes", async () => {
    await open("/en/explore");
    await inList("David Hume").hover();
    await screen.page.waitForTimeout(120);
    await screen.page.mouse.move(720, 30);
    await screen.page.waitForTimeout(700);
    expect(await card().count()).toBe(0);
  });

  it("AC-010-02 shows the card of a node of the graph, of a bar of the timeline and of a link in a text", async () => {
    await open("/en/explore");
    const { page } = screen;
    const at = await nodeAt("thinkers/kant");
    await page.mouse.move(at.x - 60, at.y - 60);
    await page.mouse.move(at.x, at.y, { steps: 4 });
    expect(await cardOf()).toBe("thinkers/kant");

    await visit("/en/explore?view=timeline");
    await page.locator('.life-link[data-entity="thinkers/hume"]').hover();
    expect(await cardOf()).toBe("thinkers/hume");

    await visit("/en/thinkers/kant?depth=medium");
    const link = page.locator('.text a[href^="/en/"]').first();
    await link.hover();
    expect(`/en/${await cardOf()}`).toBe(await link.getAttribute("href"));
    // The number of a footnote is a link too, but not to an entity.
    await page.mouse.move(5, 500);
    await expect.poll(() => card().count()).toBe(0);
    await page.locator('.text a[href^="#"]').first().hover();
    await page.waitForTimeout(700);
    expect(await card().count()).toBe(0);
  });

  it("AC-010-03 shows the card to the keyboard", async () => {
    await open("/en/explore");
    const { page } = screen;
    await page.locator('input[value="works"]').focus();
    const focusedEntity = () =>
      page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.entity);
    for (let step = 0; step < 6 && (await focusedEntity()) === undefined; step++) {
      await page.keyboard.press("Tab");
    }
    const focused = await focusedEntity();
    expect(focused).toBeDefined();
    expect(await cardOf()).toBe(focused);
    // A screen reader reads the card with the link.
    expect(await page.evaluate(() => document.activeElement?.getAttribute("aria-describedby"))).toBe(
      "hover-card",
    );
  });

  it("AC-010-04 stays while the pointer is on it, and closes with Escape", async () => {
    await open("/en/explore");
    const { page } = screen;
    await inList("David Hume").hover();
    await cardOf();
    const { card: box } = await boxes(inList("David Hume"));
    await page.mouse.move(box.x + 60, box.y + 40, { steps: 5 });
    await page.waitForTimeout(700);
    expect(await cardOf()).toBe("thinkers/hume");
    await page.keyboard.press("Escape");
    expect(await card().count()).toBe(0);
    await page.waitForTimeout(500);
    expect(await card().count()).toBe(0);
  });

  it("AC-010-04 stays when the pointer goes from a node of the graph to its card", async () => {
    await open("/en/explore");
    const { page } = screen;
    const at = await nodeAt("thinkers/kant");
    await page.mouse.move(at.x - 60, at.y - 60);
    await page.mouse.move(at.x, at.y, { steps: 4 });
    await cardOf();
    const box = await card().boundingBox();
    await page.mouse.move((box?.x ?? 0) + 30, (box?.y ?? 0) + 30);
    await page.waitForTimeout(700);
    expect(await cardOf()).toBe("thinkers/kant");
  });

  it("AC-010-05 names the state of its text", async () => {
    await open("/es/explore");
    await inList("David Hume").hover();
    await cardOf();
    expect(await screen.page.getByTestId("card-state").textContent()).toMatch(/IA|revisa/i);
  });

  it("AC-010-06 opens the entity as a page in a new tab", async () => {
    await open("/en/explore");
    const { page } = screen;
    await inList("David Hume").hover();
    await cardOf();
    const next = page.context().waitForEvent("page");
    await page.getByTestId("card-open").click();
    const tab = await next;
    await tab.locator('[data-testid="reading"][data-entity="thinkers/hume"]').waitFor();
    expect(new URL(tab.url()).pathname).toBe("/en/thinkers/hume");
    expect(new URL(page.url()).pathname).toBe("/en/explore");
  });

  it("AC-010-07 stands whole in the window and beside its link", async () => {
    await screen.page.setViewportSize({ width: 1000, height: 560 });
    await open("/en/explore");
    for (const name of ["David Hume", "Immanuel Kant"]) {
      await inList(name).hover();
      await expect.poll(() => card().locator(".card-title").textContent()).toBe(name);
      const { card: one, target } = await boxes(inList(name));
      expect(one.x).toBeGreaterThanOrEqual(0);
      expect(one.y).toBeGreaterThanOrEqual(0);
      expect(one.x + one.width).toBeLessThanOrEqual(1000);
      expect(one.y + one.height).toBeLessThanOrEqual(560);
      const isApart =
        one.y >= target.y + target.height ||
        one.y + one.height <= target.y ||
        one.x >= target.x + target.width;
      expect(isApart).toBe(true);
    }
  });

  it("AC-010-09 leaves the names of the list visible", async () => {
    await open("/en/explore");
    const { page } = screen;
    const list = page.getByTestId("entity-list");
    await list.locator("a").first().hover();
    await card().waitFor();
    const [names, at] = [await list.boundingBox(), await card().boundingBox()];
    if (names === null || at === null) throw new Error("the list and its card are on the page");
    expect(at.x).toBeGreaterThanOrEqual(names.x + names.width - 8);
  });

  it("AC-010-08 opens the entity at once under a finger, without a card", async () => {
    const context = await screen.browser.newContext({
      hasTouch: true,
      viewport: { width: 1000, height: 800 },
    });
    try {
      const page = await context.newPage();
      await page.goto(`${screen.origin}/en/explore`);
      await page.waitForLoadState("networkidle");
      await page.locator('[data-testid="entity-list"] a', { hasText: "David Hume" }).tap();
      await page.locator('[data-testid="reading"][data-entity="thinkers/hume"]').waitFor();
      await page.waitForTimeout(700);
      expect(await page.getByTestId("card").count()).toBe(0);
    } finally {
      await context.close();
    }
  });

  it("AC-010-02 closes when the reader opens the entity", async () => {
    await open("/en/explore");
    await inList("David Hume").hover();
    await cardOf();
    await inList("David Hume").click();
    await reading("thinkers/hume").waitFor();
    expect(await card().count()).toBe(0);
  });
});
