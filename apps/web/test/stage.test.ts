// Spec 006: what the graph shows at rest. The rules are plain geometry, so they are tested
// without a browser; the screens gate checks that the drawing uses them.

import { describe, expect, it } from "vitest";
import { type Box, type Candidate, frame, overlap, placeNames, sideBoxes } from "../src/lib/stage.ts";

const STAGE = { width: 400, height: 300 };
const at = (id: string, x: number, y: number, more: Partial<Candidate> = {}): Candidate => ({
  id,
  x,
  y,
  radius: 10,
  width: 90,
  height: 16,
  rank: 0,
  forced: false,
  ...more,
});
/** The boxes of the names that were placed. */
function placed(candidates: Candidate[]): Map<string, Box> {
  const sides = placeNames(candidates, [], STAGE);
  return new Map(
    candidates.flatMap((one) => {
      const side = sides.get(one.id);
      return side === undefined ? [] : [[one.id, sideBoxes(one)[side]] as const];
    }),
  );
}

describe("the names on the graph", () => {
  it("AC-006-15 never lets a name cover another name or leave the stage", () => {
    // A crowd: more names than the stage has room for.
    const crowd = Array.from({ length: 60 }, (_, index) =>
      at(`n${index}`, (index * 67) % 400, (index * 41) % 300, { rank: index }),
    );
    const boxes = [...placed(crowd).values()];
    expect(boxes.length).toBeGreaterThan(5);
    expect(boxes.length).toBeLessThan(60);
    for (const [index, box] of boxes.entries()) {
      expect(box.left >= 0 && box.top >= 0 && box.right <= 400 && box.bottom <= 300).toBe(true);
      for (const other of boxes.slice(index + 1)) expect(overlap(box, other)).toBe(false);
    }
  });

  it("AC-006-15 gives the room to the name of the higher rank, and puts the other one elsewhere", () => {
    const sides = placeNames([at("low", 150, 100), at("high", 200, 100, { rank: 9 })], [], STAGE);
    expect(sides.get("high")).toBe("below");
    expect(sides.get("low")).toBe("above");
  });

  it("AC-006-15 keeps a name off the portrait of another thinker", () => {
    const portrait = { left: 180, right: 220, top: 110, bottom: 150 };
    expect(placeNames([at("one", 200, 95)], [portrait], STAGE).get("one")).toBe("above");
  });

  it("AC-006-15 always shows the name of the chosen entity", () => {
    const sides = placeNames(
      [at("chosen", 5, 295, { forced: true }), at("other", 60, 290, { rank: 99 })],
      [{ left: 0, right: 400, top: 0, bottom: 300 }],
      STAGE,
    );
    expect(sides.has("chosen")).toBe(true);
    expect(sides.has("other")).toBe(false);
  });
});

describe("the camera", () => {
  const WHOLE = { width: 1, height: 1 };

  it("AC-006-16 frames an entity with everything it links to", () => {
    const camera = frame(
      [
        { x: 0.9, y: 0.5 },
        { x: 0.3, y: 0.4 },
        { x: 0.7, y: 0.8 },
      ],
      WHOLE,
      STAGE,
    );
    // The middle of what it shows, not the entity itself.
    expect(camera.x).toBeCloseTo(0.6);
    expect(camera.y).toBeCloseTo(0.6);
    for (const x of [0.9, 0.3]) expect(Math.abs(x - camera.x)).toBeLessThan(camera.ratio / 2);
    for (const y of [0.4, 0.8]) expect(Math.abs(y - camera.y)).toBeLessThan(camera.ratio / 2);
  });

  it("AC-006-16 does not come closer than a view that shows some surroundings", () => {
    expect(frame([{ x: 0.5, y: 0.5 }], WHOLE, STAGE).ratio).toBe(0.4);
  });
});
