// Records the demo of a milestone from the running platform, with the Chrome that is installed:
// screenshots at two sizes and one GIF. The pictures of a pull request are made by this command,
// not by hand.
//
//   pnpm start                     (in another terminal)
//   node scripts/demo.ts m1        writes docs/assets/demo/m1/
//
// PHILO_URL names another address than http://127.0.0.1:4300.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import gifenc from "gifenc";
import { type Browser, chromium, type Page } from "playwright-core";
import { PNG } from "pngjs";

const BASE = process.env.PHILO_URL ?? "http://127.0.0.1:4300";
const milestone = process.argv[2];
if (milestone === undefined || !/^m\d+$/.test(milestone)) {
  process.stderr.write("Usage: node scripts/demo.ts <milestone>, such as m1\n");
  process.exit(2);
}
const OUT = join(import.meta.dirname, "..", "docs", "assets", "demo", milestone);
const JPEG = { type: "jpeg", quality: 82 } as const;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

type Theme = "light" | "dark";

async function page(browser: Browser, viewport: typeof DESKTOP, theme: Theme, scale = 2): Promise<Page> {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale });
  await context.addInitScript((value) => localStorage.setItem("philo-theme", value), theme);
  return context.newPage();
}

/** Opens a page and waits until it is drawn: the fonts, and the graph where there is one. */
async function open(view: Page, path: string): Promise<void> {
  await view.goto(`${BASE}${path}`);
  if (path.includes("/explore")) await settle(view);
  await view.evaluate("document.fonts.ready");
  await view.waitForLoadState("networkidle");
}

/** Waits for the graph, then for the move of the camera to end and the portraits to load. */
async function settle(view: Page): Promise<void> {
  await view.locator('[data-testid="graph"][data-ready="true"]').waitFor();
  await view.waitForTimeout(900);
}

async function shot(
  browser: Browser,
  name: string,
  path: string,
  viewport = DESKTOP,
  theme: Theme = "light",
) {
  const view = await page(browser, viewport, theme);
  await open(view, path);
  await view.screenshot({ path: join(OUT, `${name}.jpg`), ...JPEG });
  await view.context().close();
  process.stdout.write(`shot ${name}\n`);
}

/** Records the page as a GIF: one frame at the start and one after each step. */
async function record(
  view: Page,
  file: string,
  steps: (() => Promise<unknown>)[],
  hold = 1400,
): Promise<void> {
  const frames: PNG[] = [];
  const grab = async () => frames.push(PNG.sync.read(await view.screenshot({ type: "png" })));
  await grab();
  for (const step of steps) {
    await step();
    await view.waitForTimeout(900);
    await grab();
  }
  const first = frames[0];
  if (first === undefined) return;
  const gif = gifenc.GIFEncoder();
  for (const frame of frames) {
    const palette = gifenc.quantize(frame.data, 256);
    gif.writeFrame(gifenc.applyPalette(frame.data, palette), first.width, first.height, {
      palette,
      delay: hold,
    });
  }
  gif.finish();
  writeFileSync(file, gif.bytes());
  process.stdout.write(`film ${file}\n`);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
try {
  await shot(browser, "landing", "/en");
  await shot(browser, "explore", "/en/explore");
  await shot(browser, "explore-kant-medium", "/en/explore?node=thinkers%2Fkant&depth=medium");
  await shot(browser, "explore-plato-dark", "/en/explore?node=thinkers%2Fplato", DESKTOP, "dark");
  await shot(browser, "page-nietzsche-deep", "/en/thinkers/nietzsche?depth=deep");
  await shot(browser, "explore-hume-es", "/es/explore?node=thinkers%2Fhume&depth=medium");
  await shot(browser, "landing-phone", "/en", PHONE);
  await shot(browser, "explore-kant-phone", "/en/explore?node=thinkers%2Fkant", PHONE, "dark");
  await shot(browser, "page-kant-fr-phone", "/fr/thinkers/kant?depth=medium", PHONE);

  // The walk of a student: land, open the graph, choose a thinker, go deeper, follow a link,
  // change the language, change the theme.
  const film = await page(browser, { width: 1200, height: 720 }, "light", 1);
  await open(film, "/en");
  const list = (name: string) => () =>
    film
      .locator('[data-testid="entity-list"] a', { hasText: name })
      .first()
      .click()
      .then(() => settle(film));
  await record(film, join(OUT, "walk.gif"), [
    () =>
      film
        .locator('a[href$="/en/explore"]')
        .first()
        .click()
        .then(() => settle(film)),
    list("Immanuel Kant"),
    () => film.locator('a.depth[data-depth="medium"]').click(),
    () => film.locator('a.depth[data-depth="deep"]').click(),
    () =>
      film
        .locator('[data-testid="connections"] a', { hasText: "David Hume" })
        .first()
        .click()
        .then(() => settle(film)),
    () =>
      film
        .locator('.languages a[hreflang="es"]')
        .click()
        .then(() => settle(film)),
    () =>
      film
        .locator('.languages a[hreflang="fr"]')
        .click()
        .then(() => settle(film)),
    () =>
      film
        .getByTestId("theme")
        .click()
        .then(() => settle(film)),
    list("Friedrich Nietzsche"),
  ]);
  await film.context().close();
} finally {
  await browser.close();
}
