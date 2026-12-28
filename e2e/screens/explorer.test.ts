// Spec 006: the explorer, driven in Chrome.

import { describe, expect, it } from "vitest";
import { useScreen } from "../lib/screen.ts";

describe("the explorer", () => {
  const screen = useScreen();
  const { open, reading, search } = screen;

  it("AC-006-01 shows the graph, its numbers and a list of every entity", async () => {
    await open("/en/explore");
    const graph = screen.page.getByTestId("graph");
    expect(await graph.getAttribute("data-nodes")).toBe("4");
    expect(await graph.getAttribute("data-edges")).toBe("3");
    expect(await screen.page.getByTestId("count-nodes").textContent()).toBe("4");
    expect(await screen.page.getByTestId("count-links").textContent()).toBe("3");

    const names = await screen.page.locator('[data-testid="entity-list"] a').allTextContents();
    expect(names.sort()).toEqual(["Critique of Pure Reason", "David Hume", "Empiricism", "Immanuel Kant"]);
    // A link in the list takes the focus of the keyboard.
    const first = screen.page.locator('[data-testid="entity-list"] a').first();
    await first.focus();
    expect(await first.evaluate((element) => element === document.activeElement)).toBe(true);
  });

  it("AC-006-02 opens the reading pane of a chosen entity and keeps it in the address", async () => {
    await open("/en/explore");
    await screen.page.locator('[data-testid="entity-list"] a', { hasText: "Immanuel Kant" }).click();
    await reading("thinkers/kant").waitFor();
    expect(await reading("thinkers/kant").locator("h2").first().textContent()).toBe("Immanuel Kant");
    expect(await screen.page.getByTestId("years").textContent()).toBe("1724 – 1804");
    expect(await screen.page.getByTestId("text").textContent()).toContain("Kant asked what reason can know");
    expect(search().get("node")).toBe("thinkers/kant");

    const address = screen.page.url();
    await screen.page.goto("about:blank");
    await screen.page.goto(address);
    await reading("thinkers/kant").waitFor();
    expect(await screen.page.getByTestId("text").textContent()).toContain("Kant asked what reason can know");
  });

  it("AC-006-02 opens the reading pane when a node of the graph is clicked", async () => {
    await open("/en/explore");
    const at = await screen.page.evaluate(() => {
      const graph = (window as unknown as { philoGraph: { position(id: string): { x: number; y: number } } })
        .philoGraph;
      const box = (document.querySelector('[data-testid="graph"]') as HTMLElement).getBoundingClientRect();
      const position = graph.position("thinkers/hume");
      return { x: box.left + position.x, y: box.top + position.y };
    });
    await screen.page.mouse.click(at.x, at.y);
    await reading("thinkers/hume").waitFor();
    expect(search().get("node")).toBe("thinkers/hume");
  });

  it("AC-006-16 brings a chosen entity and all that it links to into view, with its name", async () => {
    await open("/en/explore");
    await screen.page.locator('[data-testid="entity-list"] a', { hasText: "Immanuel Kant" }).click();
    await reading("thinkers/kant").waitFor();
    await screen.page.waitForTimeout(900); // the move of the camera
    const view = await screen.page.evaluate(() => {
      type At = { x: number; y: number };
      const { philoGraph: graph } = window as unknown as {
        philoGraph: { position(id: string): At; names(): string[] };
      };
      const stage = (document.querySelector('[data-testid="graph"]') as HTMLElement).getBoundingClientRect();
      const linked = ["thinkers/kant", "thinkers/hume", "works/critique-of-pure-reason"];
      return {
        names: graph.names(),
        inside: linked.map((id) => {
          const { x, y } = graph.position(id);
          return x > 0 && y > 0 && x < stage.width && y < stage.height;
        }),
      };
    });
    expect(view.inside).toEqual([true, true, true]);
    expect(view.names).toContain("thinkers/kant");
  });

  it.each([
    ["in the pane", { width: 1440, height: 420 }],
    ["on a phone", { width: 390, height: 600 }],
  ])("AC-006-17 shows the beginning of the text behind a link, %s", async (_where, viewport) => {
    await screen.page.setViewportSize(viewport);
    await open("/en/explore?node=thinkers%2Fkant");
    const link = screen.page.locator('[data-testid="connections"] a', { hasText: "David Hume" }).first();
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await reading("thinkers/hume").waitFor();
    await screen.page.waitForTimeout(100);
    const top = await reading("thinkers/hume")
      .locator("h2")
      .first()
      .evaluate((heading) => heading.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(viewport.height);
  });

  it("AC-006-07 removes an unticked type from the graph and from the list", async () => {
    await open("/en/explore");
    await screen.page.locator('input[name="kind"][value="works"]').uncheck();
    await screen.page.locator('[data-testid="graph"][data-ready="true"][data-nodes="3"]').waitFor();
    expect(search().get("hide")).toBe("works");
    expect(await screen.page.getByTestId("count-nodes").textContent()).toBe("3");
    expect(await screen.page.getByTestId("count-links").textContent()).toBe("2");
    const names = await screen.page.locator('[data-testid="entity-list"] a').allTextContents();
    expect(names).not.toContain("Critique of Pure Reason");

    // The address alone gives the same view.
    await open("/en/explore?hide=works");
    expect(await screen.page.getByTestId("graph").getAttribute("data-nodes")).toBe("3");
    expect(await screen.page.locator('input[name="kind"][value="works"]').isChecked()).toBe(false);
  });

  it("AC-006-11 switches the theme and keeps the choice across visits", async () => {
    await screen.page.goto(`${screen.origin}/en`);
    expect(await screen.page.locator("html").getAttribute("data-theme")).toBeNull();
    await screen.page.getByTestId("theme").click();
    expect(await screen.page.locator("html").getAttribute("data-theme")).toBe("dark");
    const dark = await screen.page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    await screen.page.goto(`${screen.origin}/en/explore`);
    expect(await screen.page.locator("html").getAttribute("data-theme")).toBe("dark");
    expect(await screen.page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(dark);

    await screen.page.getByTestId("theme").click();
    expect(await screen.page.locator("html").getAttribute("data-theme")).toBe("light");
    expect(await screen.page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(dark);
  });

  it("AC-006-12 collapses each side pane and opens it again", async () => {
    await open("/en/explore?node=thinkers%2Fkant");
    for (const pane of ["filters", "reading"] as const) {
      const body = screen.page.getByTestId(pane === "filters" ? "filters" : "reader");
      const toggle = screen.page.getByTestId(`toggle-${pane}`);
      expect(await body.count()).toBe(1);
      await toggle.click();
      expect(await body.count()).toBe(0);
      expect(await toggle.getAttribute("aria-expanded")).toBe("false");
      await toggle.click();
      expect(await body.count()).toBe(1);
      expect(await toggle.getAttribute("aria-expanded")).toBe("true");
    }
  });

  it("AC-006-13 fits a screen 390 px wide, with the list folded until it is asked for", async () => {
    await screen.page.setViewportSize({ width: 390, height: 844 });
    const sideways = () =>
      screen.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    for (const path of ["/en", "/en/thinkers/kant?depth=medium"]) {
      await screen.page.goto(`${screen.origin}${path}`);
      expect(await sideways(), path).toBe(0);
    }

    await open("/en/explore?node=thinkers%2Fkant");
    expect(await sideways()).toBe(0);
    expect(await screen.page.getByTestId("toggle-filters").getAttribute("aria-expanded")).toBe("false");
    expect(await screen.page.getByTestId("filters").count()).toBe(0);
    // The graph stands above the text.
    const graph = await screen.page.getByTestId("graph").boundingBox();
    const reader = await screen.page.getByTestId("reader").boundingBox();
    expect(graph?.height).toBeGreaterThan(300);
    expect(reader?.y).toBeGreaterThanOrEqual((graph?.y ?? 0) + (graph?.height ?? 0));

    await screen.page.getByTestId("toggle-filters").click();
    expect(await screen.page.getByTestId("filters").count()).toBe(1);
    expect(await sideways()).toBe(0);
  });
});
