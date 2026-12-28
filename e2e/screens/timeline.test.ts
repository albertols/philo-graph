// Spec 009: the timeline, driven in Chrome on a small dataset made by hand.

import { describe, expect, it } from "vitest";
import { makeDataset } from "../../apps/api/test/lib/dataset.ts";
import { useScreen } from "../lib/screen.ts";

const thinker = (slug: string, en: string, year: number, more = {}) => ({
  type: "Thinker" as const,
  slug,
  title: { en },
  year,
  texts: { en: { intro: `<p>About ${en}.</p>` } },
  ...more,
});
const DATASET = makeDataset(
  [
    {
      type: "Era",
      slug: "ancient",
      title: { en: "Ancient philosophy", es: "Filosofía antigua" },
      year: -600,
      until: 500,
    },
    { type: "Era", slug: "medieval", title: { en: "Medieval philosophy" }, year: 500, until: 1500 },
    { type: "Era", slug: "modern", title: { en: "Modern philosophy" }, year: 1500 },
    thinker("hume", "David Hume", 1711, { until: 1776 }),
    thinker("kant", "Immanuel Kant", 1724, { until: 1804 }),
    thinker("plato", "Plato", -428, { circa: true, until: -348 }),
    thinker("hegel", "Hegel", 1770, { until: 1831 }),
    thinker("living", "Somebody Living", 1950, { living: true }),
    { type: "Work", slug: "critique", title: { en: "Critique of Pure Reason" }, year: 1781 },
    { type: "Work", slug: "dialogues", title: { en: "Dialogues" }, year: 1779 },
  ],
  [
    { subject: "thinkers/kant", relation: "influenced_by", object: "thinkers/hume" },
    { subject: "thinkers/hegel", relation: "influenced_by", object: "thinkers/kant" },
    { subject: "thinkers/kant", relation: "authored", object: "works/critique" },
    { subject: "thinkers/hume", relation: "authored", object: "works/dialogues" },
  ],
);
const TIMELINE = "/en/explore?view=timeline";

describe("the timeline", () => {
  const screen = useScreen(DATASET);
  const { open, reading, search, visit } = screen;
  const life = (slug: string) => screen.page.locator(`.life:has(.life-link[data-entity="thinkers/${slug}"])`);
  const bar = (slug: string) => life(slug).locator(".life-bar");
  const boxOf = async (slug: string) => {
    const box = await bar(slug).boundingBox();
    return { left: box?.x ?? 0, right: (box?.x ?? 0) + (box?.width ?? 0), width: box?.width ?? 0 };
  };

  it("AC-009-01 switches between the graph and the timeline and keeps the chosen entity", async () => {
    await open("/en/explore?node=thinkers%2Fkant");
    const { page } = screen;
    await page.getByTestId("view-timeline").click();
    await page.getByTestId("timeline").waitFor();
    expect(search().get("view")).toBe("timeline");
    expect(search().get("node")).toBe("thinkers/kant");
    expect(await reading("thinkers/kant").isVisible()).toBe(true);
    expect(await page.getByTestId("graph").count()).toBe(0);
    expect(await page.locator(".view-switch [aria-current]").allTextContents()).toEqual(["Timeline"]);
    await page.getByTestId("view-graph").click();
    await page.locator('[data-testid="graph"][data-ready="true"]').waitFor();
    expect(search().get("view")).toBeNull();
    expect(search().get("node")).toBe("thinkers/kant");
  });

  it("AC-009-02 draws the lives in the order of birth, to one scale, and leaves a living one open", async () => {
    await visit(TIMELINE);
    expect(await screen.page.locator(".life-name b").allTextContents()).toEqual([
      "Plato",
      "David Hume",
      "Immanuel Kant",
      "Hegel",
      "Somebody Living",
    ]);
    const [hume, kant] = [await boxOf("hume"), await boxOf("kant")];
    // 80 years against 65, and a birth 13 years later.
    expect(kant.width / hume.width).toBeCloseTo(80 / 65, 1);
    expect((kant.left - hume.left) / (kant.width / 80)).toBeCloseTo(13, 0);
    expect(await life("plato").textContent()).toContain("c. 428 BCE – 348 BCE");
    expect(await life("living").textContent()).toContain("born 1950, living");
    expect(await bar("living").getAttribute("data-open")).toBe("true");
    expect(await bar("kant").getAttribute("data-open")).toBeNull();
  });

  it("AC-009-03 marks a work on the bar of its author, also after the death", async () => {
    await visit(TIMELINE);
    const centre = async (id: string) => {
      const box = await screen.page.locator(`.work-mark[data-entity="${id}"]`).boundingBox();
      return (box?.x ?? 0) + (box?.width ?? 0) / 2;
    };
    const [hume, kant] = [await boxOf("hume"), await boxOf("kant")];
    expect(((await centre("works/critique")) - kant.left) / (kant.width / 80)).toBeCloseTo(57, 0);
    expect(await centre("works/dialogues")).toBeGreaterThan(hume.right);
  });

  it("AC-009-04 AC-009-05 folds the empty centuries and names the eras behind the bars", async () => {
    await visit("/es/explore?view=timeline");
    const { page } = screen;
    expect(await page.getByTestId("fold-years").allTextContents()).toEqual(["2009 años"]);
    expect(await page.getByTestId("band").allTextContents()).toEqual([
      "Filosofía antigua",
      "Modern philosophy",
    ]);
    // The era that the fold hides is named in it.
    expect(await page.getByTestId("fold").textContent()).toContain("Medieval philosophy");
  });

  it("AC-009-06 opens a life and a work, and brings forward the links of influence", async () => {
    await visit(TIMELINE);
    const { page } = screen;
    await life("kant").locator(".life-link").click();
    await reading("thinkers/kant").waitFor();
    expect(await life("hume").getAttribute("data-role")).toBe("before");
    expect(await life("hume").textContent()).toContain("influenced Immanuel Kant");
    expect(await life("hegel").getAttribute("data-role")).toBe("after");
    expect(await life("hegel").textContent()).toContain("was influenced by Immanuel Kant");
    const opacity = (slug: string) =>
      life(slug).evaluate((element) => Number(getComputedStyle(element).opacity));
    expect(await opacity("plato")).toBeLessThan(0.5);
    expect(await opacity("hume")).toBe(1);
    await page.locator('.work-mark[data-entity="works/critique"]').click();
    await reading("works/critique").waitFor();
    expect(search().get("view")).toBe("timeline");
    expect(await life("kant").getAttribute("data-role")).toBe("linked");
  });

  it("AC-009-07 leaves out what is unticked, and says that it shows lives", async () => {
    await visit(TIMELINE);
    const { page } = screen;
    expect(await page.locator(".work-mark").count()).toBe(2);
    await page.locator('input[value="works"]').click();
    await expect.poll(() => page.locator(".work-mark").count()).toBe(0);
    const before = (await boxOf("kant")).width;
    await page.getByTestId("toggle-filters").click();
    await expect.poll(async () => (await boxOf("kant")).width).toBeGreaterThan(before);
    await page.getByTestId("toggle-filters").click();
    await page.locator('input[value="thinkers"]').click();
    await page.getByTestId("timeline-empty").waitFor();
  });

  it("AC-009-08 is complete without a script, and each bar is a link with a full name", async () => {
    const context = await screen.browser.newContext({ javaScriptEnabled: false });
    try {
      const page = await context.newPage();
      await page.goto(`${screen.origin}${TIMELINE}`);
      const kant = page.getByRole("link", { name: "Immanuel Kant, 1724 – 1804", exact: true });
      expect(await kant.count()).toBe(1);
      expect(
        (await page.locator('.life-link[data-entity="thinkers/kant"] .life-bar').boundingBox())?.width,
      ).toBeGreaterThan(80);
      expect(
        await page.getByRole("link", { name: "Critique of Pure Reason, 1781", exact: true }).count(),
      ).toBe(1);
      await kant.click();
      await page.locator('[data-testid="reading"][data-entity="thinkers/kant"]').waitFor();
      expect(page.url()).toContain("view=timeline");
    } finally {
      await context.close();
    }
  });

  it("AC-009-08 reaches each bar with the keyboard", async () => {
    await visit(TIMELINE);
    const { page } = screen;
    await life("hume").locator(".life-link").focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.entity)).toBe(
      "thinkers/kant",
    );
    await page.keyboard.press("Enter");
    await reading("thinkers/kant").waitFor();
  });

  it("AC-009-09 scrolls inside its own stage on a phone, and brings the chosen life into view", async () => {
    await screen.page.setViewportSize({ width: 390, height: 844 });
    await visit(`${TIMELINE}&node=thinkers%2Fliving`);
    const { page } = screen;
    const sizes = () =>
      page.evaluate(() => {
        const stage = document.querySelector('[data-testid="timeline"]') as HTMLElement;
        return {
          page: document.documentElement.scrollWidth - innerWidth,
          stage: stage.scrollWidth - stage.clientWidth,
          left: stage.scrollLeft,
        };
      });
    const { page: over, stage } = await sizes();
    expect(over).toBeLessThanOrEqual(0);
    expect(stage).toBeGreaterThan(0);
    await expect.poll(async () => (await sizes()).left).toBeGreaterThan(50);
    await expect
      .poll(async () => {
        const box = await life("living").locator(".life-name b").boundingBox();
        return (box?.x ?? -1) >= 0 && (box?.x ?? 0) + (box?.width ?? 0) <= 390;
      })
      .toBe(true);
    const size = await life("kant")
      .locator(".life-name b")
      .evaluate((element) => getComputedStyle(element).fontSize);
    expect(Number.parseFloat(size)).toBeGreaterThanOrEqual(13);
  });
});
