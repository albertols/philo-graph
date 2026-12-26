// Small helpers that several screens share.

import { DEPTHS, type Depth, type EntityDocument } from "@philo-graph/schema";

/** "thinkers/kant" as the two parameters of the entity page. */
export function entityParams(id: string): { directory: string; slug: string } {
  const [directory = "", slug = ""] = id.split("/");
  return { directory, slug };
}

/** The depth to show: the one that was asked for when it exists, else the first that does. */
export function chosenDepth(entity: EntityDocument, asked: Depth | undefined): Depth | undefined {
  if (asked !== undefined && entity.texts[asked] !== undefined) return asked;
  return DEPTHS.find((depth) => entity.texts[depth] !== undefined);
}

export const isDepth = (value: unknown): value is Depth => DEPTHS.some((depth) => depth === value);
