// Spec 007: the search box, driven in Chrome.

import { describe, expect, it } from "vitest";
import { useScreen } from "../lib/screen.ts";

describe("the search box", () => {
  const screen = useScreen();
  const { open, visit, reading, search, isFocused } = screen;

  const openSearch = async () => {
    await screen.page.getByTestId("open-search").click();
    await screen.page.getByTestId("search-input").waitFor();
  };

  const results = () => screen.page.locator('[data-testid="search-results"] [role="option"]');
  /** Types, and waits for the answer to all of it: a slow machine answers the first letters too. */
  const ask = async (words: string) => {
    await screen.page.keyboard.type(words);
    await expect
      .poll(() => screen.page.getByTestId("search-results").getAttribute("aria-busy"))
      .toBe("false");
    await results().first().waitFor();
  };

  it("AC-007-09 opens the search from every page by button and by key, and closes it", async () => {
    for (const path of ["/en", "/en/explore", "/en/thinkers/kant", "/fr"]) {
      await visit(path);
      await openSearch();
      expect(await isFocused("search-input"), path).toBe(true);
      await screen.page.keyboard.press("Escape");
      await screen.page.getByTestId("search-input").waitFor({ state: "detached" });
      expect(await isFocused("open-search"), path).toBe(true);
    }
    await screen.page.keyboard.press("Control+k");
    await screen.page.getByTestId("search-input").waitFor();
    // A slash is a character of the question here.
    await screen.page.keyboard.type("a/b");
    expect(await screen.page.getByTestId("search-input").inputValue()).toBe("a/b");
    await screen.page.keyboard.press("Escape");
    await screen.page.getByTestId("search-input").waitFor({ state: "detached" });
    await screen.page.keyboard.press("/");
    await screen.page.getByTestId("search-input").waitFor();
    expect(await screen.page.getByTestId("search-input").inputValue()).toBe("");
  });

  it("AC-007-10 moves through the results with the arrow keys and names the current one", async () => {
    await visit("/en");
    await openSearch();
    await ask("reason");
    const count = await results().count();
    expect(count).toBeGreaterThan(1);
    expect(await screen.page.getByTestId("search-status").textContent()).toContain(String(count));
    const current = async () => {
      const id = await screen.page.getByTestId("search-input").getAttribute("aria-activedescendant");
      const option = screen.page.locator(`[id="${id}"]`);
      expect(await option.getAttribute("aria-selected")).toBe("true");
      return (await option.getAttribute("data-entity")) ?? "";
    };
    const first = await current();
    expect(first).toBe("works/critique-of-pure-reason");
    await screen.page.keyboard.press("ArrowDown");
    const second = await current();
    expect(second).not.toBe(first);
    await screen.page.keyboard.press("ArrowUp");
    expect(await current()).toBe(first);
    // Before the first comes the last.
    await screen.page.keyboard.press("ArrowUp");
    expect(await current()).toBe(await results().last().getAttribute("data-entity"));
    await screen.page.keyboard.press("ArrowDown");
    await screen.page.keyboard.press("Enter");
    await reading("works/critique-of-pure-reason").waitFor();
  });

  it("AC-007-11 opens a result in the explorer, a passage at its own depth", async () => {
    await visit("/en");
    await openSearch();
    await ask("disagree");
    expect(await results().first().locator("mark").allTextContents()).toEqual(["disagree"]);
    await results().first().click();
    await reading("thinkers/kant").waitFor();
    expect(new URL(screen.page.url()).pathname).toBe("/en/explore");
    expect(search().get("node")).toBe("thinkers/kant");
    expect(search().get("depth")).toBe("medium");
    expect(await screen.page.getByTestId("text").textContent()).toContain("Readers disagree");
    await screen.page.locator('[data-testid="graph"][data-ready="true"]').waitFor();
    await screen.page.waitForTimeout(900); // the move of the camera
    const names = await screen.page.evaluate(() =>
      (window as unknown as { philoGraph: { names(): string[] } }).philoGraph.names(),
    );
    expect(names).toContain("thinkers/kant");
  });

  it("AC-007-14 opens the answer to the last words, however early the reader presses Enter", async () => {
    await visit("/en/explore");
    await screen.page.route("**/_serverFn/**", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.continue();
    });
    await openSearch();
    await screen.page.keyboard.type("hume");
    await screen.page.keyboard.press("Enter");
    await reading("thinkers/hume").waitFor();
    // An older answer is on the screen when the reader types another name over the first.
    await openSearch();
    await ask("hume");
    await screen.page.getByTestId("search-input").fill("kant");
    await screen.page.keyboard.press("Enter");
    await reading("thinkers/kant").waitFor();
    expect(search().get("node")).toBe("thinkers/kant");
  });

  it("AC-007-12 narrows the results to one type and counts each", async () => {
    await open("/en/explore");
    await openSearch();
    await ask("reason");
    const work = screen.page.locator('[data-testid="search-kinds"] button[data-kind="Work"]');
    expect(await work.textContent()).toMatch(/Works\s*1/);
    await work.click();
    await expect.poll(() => results().count()).toBe(1);
    expect(await results().first().getAttribute("data-entity")).toBe("works/critique-of-pure-reason");
    expect(await work.getAttribute("aria-pressed")).toBe("true");
    // The reader goes on typing without another click.
    expect(await isFocused("search-input")).toBe(true);
  });

  it("AC-007-13 says that nothing was found, and that the server does not answer", async () => {
    await open("/es/explore");
    await openSearch();
    await screen.page.keyboard.type("zzzz");
    await expect.poll(() => screen.page.getByTestId("search-status").textContent()).toContain("zzzz");
    expect(await results().count()).toBe(0);
    await screen.page.route("**/_serverFn/**", (route) => route.abort());
    await screen.page.keyboard.type("y");
    await expect.poll(() => screen.page.getByTestId("search-status").textContent()).toContain("no responde");
  });
});
