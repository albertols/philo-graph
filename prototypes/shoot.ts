// Takes the screenshots of the three directions with the Chrome that is installed, so the pictures
// in the pull request are made by a command and not by hand.
//
//   pnpm --filter @philo-graph/prototypes shoot            (needs the dev server: pnpm dev)
//
// Output: docs/assets/prototypes/<theme>-<page>-<desktop|mobile>.jpg and <theme>-explore.gif

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import gifenc from "gifenc";
import { chromium, type Page } from "playwright-core";
import { PNG } from "pngjs";

const BASE = process.env.PROTOTYPES_URL ?? "http://localhost:4310";
const OUT = join(import.meta.dirname, "..", "docs", "assets", "prototypes");
const THEMES = ["constellation", "editorial", "product"] as const;
const only = process.argv.slice(2).filter((argument) => !argument.startsWith("--"));
const themes = only.length > 0 ? THEMES.filter((theme) => only.includes(theme)) : THEMES;
const withGif = !process.argv.includes("--no-gif");
const JPEG = { type: "jpeg", quality: 84 } as const;

async function open(page: Page, hash: string): Promise<void> {
  await page.goto(`${BASE}/${hash}`);
  await page.waitForSelector(".minigraph");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
}

/** Records the page as a GIF: one frame after each step. */
async function record(
  page: Page,
  file: string,
  steps: (() => Promise<unknown>)[],
  hold = 900,
): Promise<void> {
  const frames: PNG[] = [];
  const grab = async () => frames.push(PNG.sync.read(await page.screenshot({ type: "png" })));
  await grab();
  for (const step of steps) {
    await step();
    await page.waitForTimeout(260);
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
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const theme of themes) {
    const desktop = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await desktop.newPage();
    await open(page, `#/${theme}/explore?select=kant`);
    await page.screenshot({ path: join(OUT, `${theme}-explore-desktop.jpg`), ...JPEG });
    await desktop.close();

    // The whole landing page at the size of the screen: twice the pixels would be a heavy file.
    const tall = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const landing = await tall.newPage();
    await open(landing, `#/${theme}`);
    await landing.screenshot({ path: join(OUT, `${theme}-landing-desktop.jpg`), fullPage: true, ...JPEG });
    await tall.close();

    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      isMobile: true,
      hasTouch: true,
    });
    const phone = await mobile.newPage();
    await open(phone, `#/${theme}`);
    await phone.screenshot({ path: join(OUT, `${theme}-landing-mobile.jpg`), ...JPEG });
    await open(phone, `#/${theme}/explore?select=kant&lang=es`);
    await phone.screenshot({ path: join(OUT, `${theme}-explore-mobile.jpg`), ...JPEG });
    await mobile.close();

    if (withGif) {
      const small = await browser.newContext({
        viewport: { width: 1200, height: 720 },
        deviceScaleFactor: 1,
      });
      const film = await small.newPage();
      await open(film, `#/${theme}/explore`);
      const pick = (name: string) => () => film.getByRole("button", { name, exact: true }).first().click();
      await record(film, join(OUT, `${theme}-explore.gif`), [
        pick("Immanuel Kant"),
        pick("David Hume"),
        pick("Georg Wilhelm Friedrich Hegel"),
        pick("Karl Marx"),
        () => film.goto(`${BASE}/#/${theme}/explore?select=marx&lang=es`),
        () => film.goto(`${BASE}/#/${theme}/explore?select=sartre&lang=fr`),
      ]);
      await small.close();
    }
    process.stdout.write(`shot ${theme}\n`);
  }
} finally {
  await browser.close();
}
