// Spec 006: the reading pane and the page of an entity, driven in Chrome.

import { describe, expect, it } from "vitest";
import { useScreen } from "../lib/screen.ts";

describe("the reading pane", () => {
  const screen = useScreen();
  const { open, reading, search } = screen;

  it("AC-006-03 switches the depth, keeps it in the address and names a missing depth", async () => {
    await open("/en/explore?node=thinkers%2Fkant");
    await screen.page.locator('a.depth[data-depth="medium"]').click();
    await screen.page.locator('[data-testid="text"][data-depth="medium"]').waitFor();
    expect(search().get("depth")).toBe("medium");
    expect(await screen.page.getByTestId("text").textContent()).toContain("dogmatic slumber");

    const deep = screen.page.locator('.depth[data-depth="deep"]');
    expect(await deep.getAttribute("aria-disabled")).toBe("true");
    expect(await deep.textContent()).toContain("not written yet");
    expect(await screen.page.locator('a.depth[data-depth="deep"]').count()).toBe(0);
  });

  it("AC-006-04 says where a text comes from: an AI draft, its citation check, Wikipedia", async () => {
    await open("/en/explore?node=schools%2Fempiricism");
    const trust = await screen.page.getByTestId("trust").textContent();
    expect(trust).toContain("AI draft, not reviewed");
    expect(trust).toContain("Citations checked by a second agent");

    await open("/en/explore?node=thinkers%2Fkant");
    const wikipedia = screen.page.getByTestId("wikipedia");
    expect(await wikipedia.textContent()).toContain("From Wikipedia");
    expect(await wikipedia.textContent()).toContain("Immanuel Kant was a German philosopher.");
    expect(await wikipedia.textContent()).toContain("CC BY-SA 4.0");
    expect(await wikipedia.locator("a").getAttribute("href")).toBe(
      "https://en.wikipedia.org/w/index.php?oldid=1002",
    );
    // A text that a person wrote and reviewed carries no AI badge.
    expect(await screen.page.getByTestId("trust").textContent()).not.toContain("AI draft");
  });

  it("AC-006-05 shows the note and the source of a footnote, with a link and a copy button", async () => {
    await open("/en/explore?node=thinkers%2Fkant");
    await screen.page.locator('[data-testid="text"] .cite a').first().click();
    const note = screen.page.locator("#note-intro-1");
    expect(await note.evaluate((element) => element.matches(":target"))).toBe(true);
    expect(await note.textContent()).toContain("Wikidata, item Q9312");

    const source = note.locator(".source a");
    expect(await source.getAttribute("href")).toBe("https://www.wikidata.org/wiki/Q9312");
    expect(await source.getAttribute("target")).toBe("_blank");
    await note.locator("button.copy").click();
    await note.locator('button.copy[aria-label="Copied"]').waitFor();
    expect(await screen.page.evaluate(() => navigator.clipboard.readText())).toBe(
      "https://www.wikidata.org/wiki/Q9312",
    );
  });

  it("AC-006-06 keeps the entity and the depth in another language, and names a missing translation", async () => {
    await open("/en/explore?node=thinkers%2Fkant&depth=medium");
    await screen.page.locator('.languages a[hreflang="es"]').click();
    await screen.page.waitForURL(/\/es\/explore/);
    await reading("thinkers/kant").waitFor();
    expect(search().get("node")).toBe("thinkers/kant");
    expect(search().get("depth")).toBe("medium");
    expect(await screen.page.getByTestId("fallback").textContent()).toBe(
      "Este texto aún no está traducido. Se muestra en inglés.",
    );
    expect(await screen.page.getByTestId("text").textContent()).toContain("dogmatic slumber");

    // A translated text comes without the notice.
    await open("/es/explore?node=thinkers%2Fhume");
    expect(await screen.page.getByTestId("text").textContent()).toContain("Hume sostuvo que las ideas");
    expect(await screen.page.getByTestId("fallback").count()).toBe(0);
  });

  it("AC-006-14 says that a translated text may hold translated quotations", async () => {
    await open("/es/explore?node=thinkers%2Fhume");
    expect(await screen.page.getByTestId("translated").textContent()).toBe(
      "Texto traducido del inglés. Sus citas también pueden ser traducciones: comprueba la fuente antes de citarlas.",
    );
    // An English text, and an English text that stands in for a missing translation, say nothing.
    await open("/en/explore?node=thinkers%2Fhume");
    expect(await screen.page.getByTestId("translated").count()).toBe(0);
    await open("/es/explore?node=thinkers%2Fkant");
    expect(await screen.page.getByTestId("translated").count()).toBe(0);
  });

  it("AC-006-08 lists the links by relation, marks a link from Wikidata alone, and follows a link", async () => {
    await open("/en/explore?node=thinkers%2Fhume");
    const member = screen.page.locator('[data-relation="member_of-out"]');
    expect(await member.locator("h4").textContent()).toBe("Member of");
    expect(await member.locator("li").textContent()).toContain("Empiricism");
    expect(await member.locator("li .unverified").textContent()).toBe("from Wikidata, not yet verified");
    // Kant names his source for the link to Hume, so that link has no mark.
    const influenced = screen.page.locator('[data-relation="influenced_by-in"]');
    expect(await influenced.locator("h4").textContent()).toBe("Influenced");
    expect(await influenced.locator(".unverified").count()).toBe(0);

    await member.locator("a").click();
    await reading("schools/empiricism").waitFor();
    expect(search().get("node")).toBe("schools/empiricism");
  });

  it("AC-006-09 shows the author and the licence of a portrait, with a link to its source", async () => {
    await open("/en/explore?node=thinkers%2Fhume");
    const portrait = screen.page.locator(".portrait");
    expect(await portrait.locator("figcaption").textContent()).toBe("Portrait: Allan Ramsay, public domain");
    expect(await portrait.locator("a").getAttribute("href")).toBe(
      "https://commons.wikimedia.org/wiki/File:David_Hume_Ramsay.jpg",
    );
    const image = portrait.locator("img");
    await image.evaluate((element: HTMLImageElement) => element.decode());
    expect(await image.evaluate((element: HTMLImageElement) => element.naturalWidth)).toBeGreaterThan(0);
  });

  it("AC-006-10 serves an entity as a page that is complete without JavaScript", async () => {
    const html = await (await fetch(`${screen.origin}/en/thinkers/kant`)).text();
    expect(html).toContain("<h1>Immanuel Kant</h1>");
    expect(html).toContain("Kant asked what reason can know without experience.");
    expect(html).toContain("Wikidata, item Q9312.");
    expect(html).toContain('href="https://www.wikidata.org/wiki/Q9312"');
    expect(html).toContain("Immanuel Kant was a German philosopher.");
    expect(html).toContain('href="/en/thinkers/kant?depth=medium"');

    const medium = await (await fetch(`${screen.origin}/en/thinkers/kant?depth=medium`)).text();
    expect(medium).toContain("interrupted his dogmatic slumber");
    expect((await fetch(`${screen.origin}/en/thinkers/nobody`)).status).toBe(404);

    // The same in a browser that runs no script.
    const plain = await screen.browser.newContext({ javaScriptEnabled: false });
    const still = await plain.newPage();
    await still.goto(`${screen.origin}/en/thinkers/kant`);
    expect(await still.locator("h1").textContent()).toBe("Immanuel Kant");
    expect(await still.getByTestId("text").textContent()).toContain("Kant asked what reason can know");
    await plain.close();
  });
});
