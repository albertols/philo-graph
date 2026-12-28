// Spec 010: where a card stands. Plain geometry in pixels, tested without a browser.

import { describe, expect, it } from "vitest";
import { placeCard } from "../src/lib/placement.ts";
import { overlap } from "../src/lib/stage.ts";

const WINDOW = { width: 1440, height: 900 };
const CARD = { width: 340, height: 220 };
const target = (left: number, top: number, width = 90, height = 18) => ({
  left,
  top,
  right: left + width,
  bottom: top + height,
});

describe("the place of a card", () => {
  it("AC-010-07 stands under what it explains, and in line with it", () => {
    expect(placeCard(target(300, 200), CARD, WINDOW)).toEqual({ left: 300, top: 226 });
  });

  it("AC-010-07 is never cut by the window and never covers its target, wherever that is", () => {
    for (let left = -40; left <= WINDOW.width - 40; left += 60) {
      for (let top = 0; top <= WINDOW.height - 18; top += 40) {
        const box = target(left, top);
        const at = placeCard(box, CARD, WINDOW);
        const card = { ...at, right: at.left + CARD.width, bottom: at.top + CARD.height };
        expect(card.left).toBeGreaterThanOrEqual(8);
        expect(card.top).toBeGreaterThanOrEqual(8);
        expect(card.right).toBeLessThanOrEqual(WINDOW.width - 8);
        expect(card.bottom).toBeLessThanOrEqual(WINDOW.height - 8);
        expect(overlap(card, box)).toBe(false);
      }
    }
  });

  it("AC-010-07 stands beside a target when there is no room above or below it", () => {
    const low = { width: 1000, height: 300 };
    const at = placeCard(target(100, 140), CARD, low);
    expect(at).toEqual({ left: 198, top: 72 });
  });

  it("AC-010-09 stands beside a name of a list, to the right first, and under it when there is no room", () => {
    expect(placeCard(target(20, 200, 240), CARD, WINDOW, true)).toEqual({ left: 268, top: 200 });
    expect(placeCard(target(1100, 200, 300), CARD, WINDOW, true)).toEqual({ left: 752, top: 200 });
    expect(placeCard(target(20, 200, 340), CARD, { width: 390, height: 844 }, true)).toEqual({
      left: 20,
      top: 226,
    });
  });

  it("AC-010-07 takes a side as soon as there is room for the card and both gaps, and not before", () => {
    // Each pair is one pixel apart. The card needs 8 + 220 + 8 above or below, and 8 + 340 + 8 beside.
    const place = (left: number, top: number, stage: { width: number; height: number }) =>
      placeCard(target(left, top), CARD, stage);
    expect(place(300, 646, WINDOW).top).toBe(672);
    expect(place(300, 647, WINDOW).top).toBe(647 - 8 - 220);
    const low = { width: 1000, height: 482 };
    expect(place(500, 236, low)).toEqual({ left: 500, top: 8 });
    expect(place(500, 235, low)).toEqual({ left: 598, top: 235 });
    expect(place(554, 235, low).left).toBe(652);
    expect(place(555, 235, low).left).toBe(555 - 8 - 340);
    const narrow = { width: 801, height: 400 };
    expect(place(356, 150, narrow)).toEqual({ left: 8, top: 150 });
    expect(place(355, 150, { width: 800, height: 400 })).toEqual({ left: 355, top: 168 });
  });

  it("AC-010-07 is not cut in a window that has no room for both", () => {
    const at = placeCard(target(20, 100, 300), CARD, { width: 360, height: 240 });
    expect(at).toEqual({ left: 12, top: 12 });
  });
});
