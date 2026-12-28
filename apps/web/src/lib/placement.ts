// Where a card stands: beside what it explains, whole, and never over it. Spec: AC-010-07

import type { Box } from "./stage.ts";

interface Size {
  readonly width: number;
  readonly height: number;
}

/** Between the card and its target. The pointer crosses it to reach the card. */
const GAP = 8;
/** Between the card and the edge of the window. */
const EDGE = 8;

/** Under the target when there is room. `beside` tries the sides first, for a name in a list. */
export function placeCard(
  target: Box,
  card: Size,
  stage: Size,
  beside = false,
): { left: number; top: number } {
  const across = (left: number) => Math.max(EDGE, Math.min(left, stage.width - EDGE - card.width));
  const along = (top: number) => Math.max(EDGE, Math.min(top, stage.height - EDGE - card.height));
  const upright = [
    {
      room: stage.height - EDGE - target.bottom - GAP - card.height,
      left: across(target.left),
      top: target.bottom + GAP,
    },
    {
      room: target.top - GAP - card.height - EDGE,
      left: across(target.left),
      top: target.top - GAP - card.height,
    },
  ];
  const sideways = [
    {
      room: stage.width - EDGE - target.right - GAP - card.width,
      left: target.right + GAP,
      top: along(target.top),
    },
    {
      room: target.left - GAP - card.width - EDGE,
      left: target.left - GAP - card.width,
      top: along(target.top),
    },
  ];
  const places = beside ? [...sideways, ...upright] : [...upright, ...sideways];
  // A window that has no room on any side shows the whole card all the same.
  const { left, top } = places.find(({ room }) => room >= 0) ?? {
    left: across(target.left),
    top: along(target.bottom),
  };
  return { left, top };
}
