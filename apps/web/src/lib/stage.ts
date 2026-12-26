// The geometry of the graph at rest: which names have room, and what the camera shows.
// Plain numbers in pixels, so it is tested without a browser (AC-006-15, AC-006-16).

export interface Box {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export type Side = "below" | "above" | "right" | "left";

interface Size {
  readonly width: number;
  readonly height: number;
}

interface Point {
  readonly x: number;
  readonly y: number;
}

/** A node that would like to show its name. */
export interface Candidate extends Point, Size {
  readonly id: string;
  readonly radius: number;
  /** The higher rank gets the room. */
  readonly rank: number;
  /** The name shows even when it has no room of its own. */
  readonly forced: boolean;
}

/** From the edge of a node to its name: the margin of sigma, less the ground around the text. */
const GAP = 3;
/** Half of the space that two names keep between them. */
const AIR = 1;
const SIDES: readonly Side[] = ["below", "above", "right", "left"];

/** What the camera leaves free around the nodes that it frames: half a name, and the controls. */
const MARGIN = { x: 72, y: 56 };
/** The closest view that choosing an entity gives. A smaller ratio is closer. */
const CLOSEST = 0.4;

export function overlap(one: Box, other: Box): boolean {
  return one.left < other.right && other.left < one.right && one.top < other.bottom && other.top < one.bottom;
}

/** The four places for the name of a node. */
export function sideBoxes({ x, y, radius, width, height }: Candidate): Record<Side, Box> {
  const away = radius + GAP;
  const across = { left: x - width / 2 - AIR, right: x + width / 2 + AIR };
  const along = { top: y - height / 2 - AIR, bottom: y + height / 2 + AIR };
  return {
    below: { ...across, top: y + away, bottom: y + away + height + 2 * AIR },
    above: { ...across, top: y - away - height - 2 * AIR, bottom: y - away },
    right: { ...along, left: x + away, right: x + away + width + 2 * AIR },
    left: { ...along, left: x - away - width - 2 * AIR, right: x - away },
  };
}

/**
 * Chooses a side for each name that has room: no name covers another one, an obstacle or the edge
 * of the stage. A name without room is left out.
 */
export function placeNames(
  candidates: readonly Candidate[],
  obstacles: readonly Box[],
  stage: Size,
): Map<string, Side> {
  const order = [...candidates].sort(
    (one, other) => Number(other.forced) - Number(one.forced) || other.rank - one.rank,
  );
  const taken: Box[] = [];
  const sides = new Map<string, Side>();
  for (const candidate of order) {
    const boxes = sideBoxes(candidate);
    const isFree = (side: Side): boolean => {
      const box = boxes[side];
      if (box.left < 0 || box.top < 0 || box.right > stage.width || box.bottom > stage.height) return false;
      return ![...taken, ...obstacles].some((other) => overlap(box, other));
    };
    const side = SIDES.find(isFree) ?? (candidate.forced ? "below" : undefined);
    if (side === undefined) continue;
    sides.set(candidate.id, side);
    taken.push(boxes[side]);
  }
  return sides;
}

/**
 * The camera that shows all the points. `whole` is what the stage shows at ratio 1, in the unit of
 * the points.
 */
export function frame(points: readonly Point[], whole: Size, stage: Size): Point & { ratio: number } {
  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);
  const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = {
    width: whole.width * Math.max(0.3, 1 - (2 * MARGIN.x) / stage.width),
    height: whole.height * Math.max(0.3, 1 - (2 * MARGIN.y) / stage.height),
  };
  return {
    x: (left + right) / 2,
    y: (low + high) / 2,
    ratio: Math.max(CLOSEST, (right - left) / room.width, (high - low) / room.height),
  };
}
