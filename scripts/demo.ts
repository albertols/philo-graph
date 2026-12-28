// Records the demo of a milestone from the running platform, with the Chrome that is installed:
// screenshots at two sizes and one GIF. The pictures of a pull request are made by this command,
// not by hand.
//
//   pnpm start                     (in another terminal)
//   node scripts/demo.ts m2        writes docs/assets/demo/m2/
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
  process.stderr.write("Usage: node scripts/demo.ts <milestone>, such as m2\n");
  process.exit(2);
}
const OUT = join(import.meta.dirname, "..", "docs", "assets", "demo", milestone);
const JPEG = { type: "jpeg", quality: 82 } as const;
const DESKTOP = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

type Theme = "light" | "dark";

async function page(browser: Browser, viewport: typeof DESKTOP, theme: Theme, scale = 2): Promise<Page> {
  const context = await browser.newContext({ viewport, deviceScaleFactor: scale });
  context.setDefaultTimeout(8_000);
  await context.addInitScript((value) => localStorage.setItem("philo-theme", value), theme);
  return context.newPage();
}

/** Opens a page and waits until it is drawn: the fonts, and the graph where there is one. */
async function open(view: Page, path: string): Promise<void> {
  await view.goto(`${BASE}${path}`);
  if (path.includes("/explore") && !path.includes("view=timeline")) await settle(view);
  await view.evaluate("document.fonts.ready");
  await view.waitForLoadState("networkidle");
}

/** Waits for the graph, then for the move of the camera to end and the portraits to load. */
async function settle(view: Page): Promise<void> {
  await view.locator('[data-testid="graph"][data-ready="true"]').waitFor();
  await view.waitForTimeout(900);
}

/** Rests the pointer on a name of the list until its card is there. */
async function pointAt(view: Page, name: string): Promise<void> {
  await view.locator('[data-testid="entity-list"] a', { hasText: name }).first().hover();
  await view.getByTestId("card").waitFor();
}

interface Shot {
  readonly viewport?: typeof DESKTOP;
  readonly theme?: Theme;
  /** What the reader does before the picture. */
  act?(view: Page): Promise<unknown>;
}

async function shot(browser: Browser, name: string, path: string, options: Shot = {}) {
  const { viewport = DESKTOP, theme = "light", act } = options;
  const view = await page(browser, viewport, theme);
  await open(view, path);
  if (act !== undefined) {
    await act(view);
    await view.waitForTimeout(600);
  }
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
  const explore = "/en/explore";
  await Promise.all([
    shot(browser, "explore-kant-medium", `${explore}?node=thinkers%2Fkant&depth=medium`),
    shot(browser, "search", explore, {
      act: async (view) => {
        await view.keyboard.press("/");
        await view.keyboard.type("dogmatic slumber");
        await view.getByTestId("search-results").getByRole("option").first().waitFor();
      },
    }),
    shot(browser, "path", `${explore}?from=thinkers%2Fplato&to=thinkers%2Fmarx`),
  ]);
  await Promise.all([
    shot(browser, "timeline", `${explore}?view=timeline&node=thinkers%2Fkant`),
    shot(browser, "card-dark", explore, {
      theme: "dark",
      act: (view) => pointAt(view, "Immanuel Kant"),
    }),
    shot(browser, "credits-fr", "/fr/credits"),
  ]);
  await Promise.all([
    shot(browser, "path-es-phone", "/es/explore?from=thinkers%2Fplato&to=thinkers%2Fmarx", {
      viewport: PHONE,
    }),
    shot(browser, "timeline-phone", `${explore}?view=timeline&node=thinkers%2Fkant`, {
      viewport: PHONE,
      theme: "dark",
    }),
  ]);

  // The walk of a student: search with a misspelt name, look at a card, find a path to Plato,
  // see both on the timeline, copy the address, change the language and the theme.
  const film = await page(browser, { width: 1200, height: 720 }, "light", 1);
  await open(film, "/en");
  const drawn = () => settle(film);
  await record(film, join(OUT, "walk.gif"), [
    () => film.keyboard.press("/"),
    () => film.keyboard.type("nietsche"),
    () => film.keyboard.press("Enter").then(drawn),
    () => pointAt(film, "Karl Marx"),
    () => film.mouse.move(600, 700).then(() => film.getByTestId("find-path").click()),
    () => film.keyboard.type("plato"),
    () => film.keyboard.press("Enter").then(drawn),
    () => film.getByTestId("view-timeline").click(),
    () => film.locator(".copy-words").click(),
    () => film.locator('.languages a[hreflang="es"]').click(),
    () => film.getByTestId("view-graph").click().then(drawn),
    () => film.getByTestId("theme").click().then(drawn),
  ]);
  await film.context().close();
} finally {
  await browser.close();
}
