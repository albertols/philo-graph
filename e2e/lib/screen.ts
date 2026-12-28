// What every test of a screen needs: the built server on the database of the fixture (two
// thinkers, a school, a work, an era, so the texts are known), and a page in Chrome. Each test
// file has its own server and its own Chrome, so the files run side by side.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type Browser, type BrowserContext, chromium, type Locator, type Page } from "playwright-core";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import type { Dataset } from "../../packages/schema/src/index.ts";
import { buildStore } from "../../packages/store/src/index.ts";
import { fixtureDatabase, type Running, startServer } from "./server.ts";

export interface Screen {
  readonly page: Page;
  readonly browser: Browser;
  /** The address of the server, without a slash at the end. */
  readonly origin: string;
  /** Opens a page of the explorer and waits until the graph is drawn. */
  open(path: string): Promise<void>;
  /** Opens any page and waits until it answers a click. */
  visit(path: string): Promise<void>;
  /** The text of an entity, in the pane or on its own page. */
  reading(id: string): Locator;
  /** The state that the address holds. */
  search(): URLSearchParams;
  /** True when the element has the focus of the keyboard. */
  isFocused(testid: string): Promise<boolean>;
}

/**
 * Call it once in a `describe`. The page is a new one in each test. Without a dataset the server
 * runs on the fixture.
 */
export function useScreen(dataset?: Dataset): Screen {
  let server: Running | undefined;
  let browser: Browser | undefined;
  let context: BrowserContext | undefined;
  let page: Page | undefined;
  let data: string | undefined;

  beforeAll(async () => {
    data = mkdtempSync(join(tmpdir(), "philo-screens-"));
    const own = join(data, "own-db");
    if (dataset !== undefined) await buildStore(own, dataset);
    server = await startServer(dataset === undefined ? await fixtureDatabase(data) : own);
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
    // Sooner than the limit of the test, so that a failure names the element that is missing.
    page.setDefaultTimeout(12_000);
  });

  afterEach(async () => {
    await context?.close();
  });

  const screen: Screen = {
    get page() {
      return page as Page;
    },
    get browser() {
      return browser as Browser;
    },
    get origin() {
      return (server as Running).origin;
    },
    async open(path) {
      await screen.page.goto(`${screen.origin}${path}`);
      await screen.page.locator('[data-testid="graph"][data-ready="true"]').waitFor();
    },
    async visit(path) {
      await screen.page.goto(`${screen.origin}${path}`);
      await screen.page.waitForLoadState("networkidle");
    },
    reading: (id) => screen.page.locator(`[data-testid="reading"][data-entity="${id}"]`),
    search: () => new URL(screen.page.url()).searchParams,
    isFocused: (testid) =>
      screen.page.getByTestId(testid).evaluate((element) => element === document.activeElement),
  };
  return screen;
}
