// Spec 011: the credits page and the address of a view, driven in Chrome on the fixture.

import { describe, expect, it } from "vitest";
import { useScreen } from "../lib/screen.ts";

describe("the credits", () => {
  const screen = useScreen();
  const { open, visit } = screen;

  it("AC-011-01 lists each image with its author, its licence and its source", async () => {
    await visit("/en/credits");
    const images = screen.page.getByTestId("credits-images").locator("li");
    expect(await images.count()).toBe(1);
    const [image] = await images.all();
    expect(await image?.textContent()).toContain("David Hume");
    expect(await image?.textContent()).toContain("Allan Ramsay, public domain");
    expect(await image?.locator('a[target="_blank"]').last().getAttribute("href")).toMatch(/^https:\/\//);
  });

  it("AC-011-02 AC-011-03 names the open data and the licences of the texts and the code", async () => {
    await visit("/en/credits");
    const { page } = screen;
    const data = page.getByTestId("credits-data");
    for (const name of ["Wikidata", "Wikipedia", "Wikimedia Commons", "CC0 1.0", "CC BY-SA 4.0"]) {
      expect(await data.getByRole("link", { name, exact: true }).count()).toBe(1);
    }
    const use = page.getByTestId("credits-use");
    expect(await use.textContent()).toContain("AI draft, not reviewed");
    expect(await use.getByRole("link", { name: "CC BY-SA 4.0" }).count()).toBe(1);
    expect(await use.getByRole("link", { name: "Apache License 2.0" }).count()).toBe(1);
  });

  it("AC-011-04 lists what the texts cite, each with a link and the number of citations", async () => {
    await visit("/en/credits");
    const { page } = screen;
    const encyclopedias = page.getByTestId("credits-encyclopedias");
    expect(await encyclopedias.textContent()).toContain("Stanford Encyclopedia of Philosophy");
    await encyclopedias
      .locator("summary")
      .first()
      .click({ position: { x: 5, y: 5 } });
    const article = encyclopedias.locator("li").first();
    expect(await article.isVisible()).toBe(true);
    expect(await article.locator("a").getAttribute("href")).toContain("https://plato.stanford.edu/entries/");
    expect(Number(await article.locator(".count").textContent())).toBeGreaterThan(0);
  });

  it("AC-011-05 is one step away from every page, at every width, in the three languages", async () => {
    const { page } = screen;
    for (const [language, name] of [
      ["en", "Credits"],
      ["es", "Créditos"],
      ["fr", "Crédits"],
    ] as const) {
      for (const path of ["", "/explore", "/thinkers/kant"]) {
        for (const width of [1440, 390]) {
          await page.setViewportSize({ width, height: 844 });
          await page.goto(`${screen.origin}/${language}${path}`);
          const seen = page.locator(`a[href="/${language}/credits"]:visible`);
          expect(await seen.allTextContents(), `${language}${path} at ${width}`).toEqual([name]);
        }
      }
    }
    await page.locator('a[href="/fr/credits"]:visible').click();
    await page.getByRole("heading", { level: 1, name: "Crédits" }).waitFor();
  });

  it("AC-011-06 copies the address of the view, and says so", async () => {
    await open("/en/explore?node=thinkers%2Fkant");
    const { page } = screen;
    await page.getByTestId("view-timeline").click();
    await page.getByTestId("timeline").waitFor();
    await page.getByRole("button", { name: "Copy link" }).click();
    await page.getByRole("button", { name: "Link copied" }).waitFor();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(page.url());
    expect(copied).toContain("view=timeline");
    expect(copied).toContain("node=thinkers%2Fkant");
  });
});
