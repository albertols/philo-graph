// Spec 006: the explorer and the reading pane, driven in Chrome. The server runs on a database
// built from the test fixture (two thinkers, a school, a work, an era), so the texts are known.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Page } from "playwright-core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { fixtureDatabase, type Running, startServer } from "./lib/server.ts";

describe("the explorer and the reading pane", () => {
  let server: Running | undefined;
  let browser: Browser | undefined;
  let context: BrowserContext;
  let page: Page;
  let origin: string;
  let data: string;

  beforeAll(async () => {
    data = mkdtempSync(join(tmpdir(), "philo-screens-"));
    server = await startServer(await fixtureDatabase(data));
    origin = server.origin;
    // Chrome as it is installed on the machine. The flag lets WebGL run without a graphics card.
    browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
  }, 120_000);

  afterAll(async () => {
    await browser?.close();
    await server?.stop();
    if (data) rmSync(data, { recursive: true, force: true, maxRetries: 5 });
  });

  beforeEach(async () => {
    context = await (browser as Browser).newContext({
      viewport: { width: 1440, height: 900 },
      permissions: ["clipboard-read", "clipboard-write"],
    });
    page = await context.newPage();
  });

  afterEach(async () => {
    await context.close();
  });

  const open = async (path: string): Promise<void> => {
    await page.goto(`${origin}${path}`);
    await page.locator('[data-testid="graph"][data-ready="true"]').waitFor();
  };
  const reading = (id: string) => page.locator(`[data-testid="reading"][data-entity="${id}"]`);
  const search = (): URLSearchParams => new URL(page.url()).searchParams;

  it("AC-006-01 shows the graph, its numbers and a list of every entity", async () => {
    await open("/en/explore");
    const graph = page.getByTestId("graph");
    expect(await graph.getAttribute("data-nodes")).toBe("4");
    expect(await graph.getAttribute("data-edges")).toBe("3");
    expect(await page.getByTestId("count-nodes").textContent()).toBe("4");
    expect(await page.getByTestId("count-links").textContent()).toBe("3");

    const names = await page.locator('[data-testid="entity-list"] a').allTextContents();
    expect(names.sort()).toEqual(["Critique of Pure Reason", "David Hume", "Empiricism", "Immanuel Kant"]);
    // A link in the list takes the focus of the keyboard.
    const first = page.locator('[data-testid="entity-list"] a').first();
    await first.focus();
    expect(await first.evaluate((element) => element === document.activeElement)).toBe(true);
  });

  it("AC-006-02 opens the reading pane of a chosen entity and keeps it in the address", async () => {
    await open("/en/explore");
    await page.locator('[data-testid="entity-list"] a', { hasText: "Immanuel Kant" }).click();
    await reading("thinkers/kant").waitFor();
    expect(await reading("thinkers/kant").locator("h2").first().textContent()).toBe("Immanuel Kant");
    expect(await page.getByTestId("years").textContent()).toBe("1724 – 1804");
    expect(await page.getByTestId("text").textContent()).toContain("Kant asked what reason can know");
    expect(search().get("node")).toBe("thinkers/kant");

    const address = page.url();
    await page.goto("about:blank");
    await page.goto(address);
    await reading("thinkers/kant").waitFor();
    expect(await page.getByTestId("text").textContent()).toContain("Kant asked what reason can know");
  });

  it("AC-006-02 opens the reading pane when a node of the graph is clicked", async () => {
    await open("/en/explore");
    const at = await page.evaluate(() => {
      const graph = (window as unknown as { philoGraph: { position(id: string): { x: number; y: number } } })
        .philoGraph;
      const box = (document.querySelector('[data-testid="graph"]') as HTMLElement).getBoundingClientRect();
      const position = graph.position("thinkers/hume");
      return { x: box.left + position.x, y: box.top + position.y };
    });
    await page.mouse.click(at.x, at.y);
    await reading("thinkers/hume").waitFor();
    expect(search().get("node")).toBe("thinkers/hume");
  });

  it("AC-006-16 brings a chosen entity and all that it links to into view, with its name", async () => {
    await open("/en/explore");
    await page.locator('[data-testid="entity-list"] a', { hasText: "Immanuel Kant" }).click();
    await reading("thinkers/kant").waitFor();
    await page.waitForTimeout(900); // the move of the camera
    const view = await page.evaluate(() => {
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
    await page.setViewportSize(viewport);
    await open("/en/explore?node=thinkers%2Fkant");
    const link = page.locator('[data-testid="connections"] a', { hasText: "David Hume" }).first();
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await reading("thinkers/hume").waitFor();
    await page.waitForTimeout(100);
    const top = await reading("thinkers/hume")
      .locator("h2")
      .first()
      .evaluate((heading) => heading.getBoundingClientRect().top);
    expect(top).toBeGreaterThanOrEqual(0);
    expect(top).toBeLessThan(viewport.height);
  });

  it("AC-006-03 switches the depth, keeps it in the address and names a missing depth", async () => {
    await open("/en/explore?node=thinkers%2Fkant");
    await page.locator('a.depth[data-depth="medium"]').click();
    await page.locator('[data-testid="text"][data-depth="medium"]').waitFor();
    expect(search().get("depth")).toBe("medium");
    expect(await page.getByTestId("text").textContent()).toContain("dogmatic slumber");

    const deep = page.locator('.depth[data-depth="deep"]');
    expect(await deep.getAttribute("aria-disabled")).toBe("true");
    expect(await deep.textContent()).toContain("not written yet");
    expect(await page.locator('a.depth[data-depth="deep"]').count()).toBe(0);
  });

  it("AC-006-04 says where a text comes from: an AI draft, its citation check, Wikipedia", async () => {
    await open("/en/explore?node=schools%2Fempiricism");
    const trust = await page.getByTestId("trust").textContent();
    expect(trust).toContain("AI draft, not reviewed");
    expect(trust).toContain("Citations checked by a second agent");

    await open("/en/explore?node=thinkers%2Fkant");
    const wikipedia = page.getByTestId("wikipedia");
    expect(await wikipedia.textContent()).toContain("From Wikipedia");
    expect(await wikipedia.textContent()).toContain("Immanuel Kant was a German philosopher.");
    expect(await wikipedia.textContent()).toContain("CC BY-SA 4.0");
    expect(await wikipedia.locator("a").getAttribute("href")).toBe(
      "https://en.wikipedia.org/w/index.php?oldid=1002",
    );
    // A text that a person wrote and reviewed carries no AI badge.
    expect(await page.getByTestId("trust").textContent()).not.toContain("AI draft");
  });

  it("AC-006-05 shows the note and the source of a footnote, with a link and a copy button", async () => {
    await open("/en/explore?node=thinkers%2Fkant");
    await page.locator('[data-testid="text"] .cite a').first().click();
    const note = page.locator("#note-intro-1");
    expect(await note.evaluate((element) => element.matches(":target"))).toBe(true);
    expect(await note.textContent()).toContain("Wikidata, item Q9312");

    const source = note.locator(".source a");
    expect(await source.getAttribute("href")).toBe("https://www.wikidata.org/wiki/Q9312");
    expect(await source.getAttribute("target")).toBe("_blank");
    await note.locator("button.copy").click();
    await note.locator('button.copy[aria-label="Copied"]').waitFor();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      "https://www.wikidata.org/wiki/Q9312",
    );
  });

  it("AC-006-06 keeps the entity and the depth in another language, and names a missing translation", async () => {
    await open("/en/explore?node=thinkers%2Fkant&depth=medium");
    await page.locator('.languages a[hreflang="es"]').click();
    await page.waitForURL(/\/es\/explore/);
    await reading("thinkers/kant").waitFor();
    expect(search().get("node")).toBe("thinkers/kant");
    expect(search().get("depth")).toBe("medium");
    expect(await page.getByTestId("fallback").textContent()).toBe(
      "Este texto aún no está traducido. Se muestra en inglés.",
    );
    expect(await page.getByTestId("text").textContent()).toContain("dogmatic slumber");

    // A translated text comes without the notice.
    await open("/es/explore?node=thinkers%2Fhume");
    expect(await page.getByTestId("text").textContent()).toContain("Hume sostuvo que las ideas");
    expect(await page.getByTestId("fallback").count()).toBe(0);
  });

  it("AC-006-14 says that a translated text may hold translated quotations", async () => {
    await open("/es/explore?node=thinkers%2Fhume");
    expect(await page.getByTestId("translated").textContent()).toBe(
      "Texto traducido del inglés. Sus citas también pueden ser traducciones: comprueba la fuente antes de citarlas.",
    );
    // An English text, and an English text that stands in for a missing translation, say nothing.
    await open("/en/explore?node=thinkers%2Fhume");
    expect(await page.getByTestId("translated").count()).toBe(0);
    await open("/es/explore?node=thinkers%2Fkant");
    expect(await page.getByTestId("translated").count()).toBe(0);
  });

  it("AC-006-07 removes an unticked type from the graph and from the list", async () => {
    await open("/en/explore");
    await page.locator('input[name="kind"][value="works"]').uncheck();
    await page.locator('[data-testid="graph"][data-ready="true"][data-nodes="3"]').waitFor();
    expect(search().get("hide")).toBe("works");
    expect(await page.getByTestId("count-nodes").textContent()).toBe("3");
    expect(await page.getByTestId("count-links").textContent()).toBe("2");
    const names = await page.locator('[data-testid="entity-list"] a').allTextContents();
    expect(names).not.toContain("Critique of Pure Reason");

    // The address alone gives the same view.
    await open("/en/explore?hide=works");
    expect(await page.getByTestId("graph").getAttribute("data-nodes")).toBe("3");
    expect(await page.locator('input[name="kind"][value="works"]').isChecked()).toBe(false);
  });

  it("AC-006-08 lists the links by relation, marks a link from Wikidata alone, and follows a link", async () => {
    await open("/en/explore?node=thinkers%2Fhume");
    const member = page.locator('[data-relation="member_of-out"]');
    expect(await member.locator("h4").textContent()).toBe("Member of");
    expect(await member.locator("li").textContent()).toContain("Empiricism");
    expect(await member.locator("li .unverified").textContent()).toBe("from Wikidata, not yet verified");
    // Kant names his source for the link to Hume, so that link has no mark.
    const influenced = page.locator('[data-relation="influenced_by-in"]');
    expect(await influenced.locator("h4").textContent()).toBe("Influenced");
    expect(await influenced.locator(".unverified").count()).toBe(0);

    await member.locator("a").click();
    await reading("schools/empiricism").waitFor();
    expect(search().get("node")).toBe("schools/empiricism");
  });

  it("AC-006-09 shows the author and the licence of a portrait, with a link to its source", async () => {
    await open("/en/explore?node=thinkers%2Fhume");
    const portrait = page.locator(".portrait");
    expect(await portrait.locator("figcaption").textContent()).toBe("Portrait: Allan Ramsay, PD");
    expect(await portrait.locator("a").getAttribute("href")).toBe(
      "https://commons.wikimedia.org/wiki/File:David_Hume_Ramsay.jpg",
    );
    const image = portrait.locator("img");
    await image.evaluate((element: HTMLImageElement) => element.decode());
    expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  });

  it("AC-006-10 serves an entity as a page that is complete without JavaScript", async () => {
    const html = await (await fetch(`${origin}/en/thinkers/kant`)).text();
    expect(html).toContain("<h1>Immanuel Kant</h1>");
    expect(html).toContain("Kant asked what reason can know without experience.");
    expect(html).toContain("Wikidata, item Q9312.");
    expect(html).toContain('href="https://www.wikidata.org/wiki/Q9312"');
    expect(html).toContain("Immanuel Kant was a German philosopher.");
    expect(html).toContain('href="/en/thinkers/kant?depth=medium"');

    const medium = await (await fetch(`${origin}/en/thinkers/kant?depth=medium`)).text();
    expect(medium).toContain("interrupted his dogmatic slumber");
    expect((await fetch(`${origin}/en/thinkers/nobody`)).status).toBe(404);

    // The same in a browser that runs no script.
    const plain = await (browser as Browser).newContext({ javaScriptEnabled: false });
    const still = await plain.newPage();
    await still.goto(`${origin}/en/thinkers/kant`);
    expect(await still.locator("h1").textContent()).toBe("Immanuel Kant");
    expect(await still.getByTestId("text").textContent()).toContain("Kant asked what reason can know");
    await plain.close();
  });

  it("AC-006-11 switches the theme and keeps the choice across visits", async () => {
    await page.goto(`${origin}/en`);
    expect(await page.locator("html").getAttribute("data-theme")).toBeNull();
    await page.getByTestId("theme").click();
    expect(await page.locator("html").getAttribute("data-theme")).toBe("dark");
    const dark = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    await page.goto(`${origin}/en/explore`);
    expect(await page.locator("html").getAttribute("data-theme")).toBe("dark");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(dark);

    await page.getByTestId("theme").click();
    expect(await page.locator("html").getAttribute("data-theme")).toBe("light");
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(dark);
  });

  it("AC-006-12 collapses each side pane and opens it again", async () => {
    await open("/en/explore?node=thinkers%2Fkant");
    for (const pane of ["filters", "reading"] as const) {
      const body = page.getByTestId(pane === "filters" ? "filters" : "reader");
      const toggle = page.getByTestId(`toggle-${pane}`);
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
    await page.setViewportSize({ width: 390, height: 844 });
    const sideways = () =>
      page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

    for (const path of ["/en", "/en/thinkers/kant?depth=medium"]) {
      await page.goto(`${origin}${path}`);
      expect(await sideways(), path).toBe(0);
    }

    await open("/en/explore?node=thinkers%2Fkant");
    expect(await sideways()).toBe(0);
    expect(await page.getByTestId("toggle-filters").getAttribute("aria-expanded")).toBe("false");
    expect(await page.getByTestId("filters").count()).toBe(0);
    // The graph stands above the text.
    const graph = await page.getByTestId("graph").boundingBox();
    const reader = await page.getByTestId("reader").boundingBox();
    expect(graph?.height).toBeGreaterThan(300);
    expect(reader?.y).toBeGreaterThanOrEqual((graph?.y ?? 0) + (graph?.height ?? 0));

    await page.getByTestId("toggle-filters").click();
    expect(await page.getByTestId("filters").count()).toBe(1);
    expect(await sideways()).toBe(0);
  });
});
