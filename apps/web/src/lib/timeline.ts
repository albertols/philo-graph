// Where each life, work and era stands on the timeline. The unit is the year, so the style sheet
// decides how wide a year is and the page is complete without a script. Spec: specs/009-timeline.md

import { INFLUENCE_LINKS } from "@philo-graph/graph";
import type { EdgeType, GraphDocument, GraphNode } from "@philo-graph/schema";

/** A place from the left: so many years drawn, and so many folds before it. */
export interface Place {
  readonly years: number;
  readonly folds: number;
}

interface Span {
  readonly from: number;
  readonly to: number;
}

export interface Stretch extends Span {
  readonly start: Place;
}

export interface Fold extends Span {
  readonly years: number;
  /** The names of the eras that the fold hides whole. */
  readonly eras: readonly string[];
}

export interface Band {
  readonly id: string;
  readonly label: string;
  readonly start: Place;
  readonly end: Place;
}

export interface Tick {
  readonly year: number;
  readonly at: Place;
}

export interface Mark {
  readonly id: string;
  readonly label: string;
  readonly year: number;
  readonly circa: boolean;
  readonly at: Place;
  /** Marks that would cover each other stand one below the other. 0 is on the bar. */
  readonly lane: number;
}

export interface Life {
  readonly id: string;
  readonly node: GraphNode;
  readonly start: Place;
  readonly end: Place;
  /** The person lives, or the year of the death is not known. */
  readonly isOpen: boolean;
  readonly marks: readonly Mark[];
  /** The last work that appeared after the death. */
  readonly tail?: Place;
}

export interface Timeline {
  /** The number of years drawn, without the folds. */
  readonly years: number;
  readonly stretches: readonly Stretch[];
  readonly folds: readonly Fold[];
  readonly bands: readonly Band[];
  readonly ticks: readonly Tick[];
  readonly lives: readonly Life[];
}

/** An empty stretch that is longer than this is folded. */
const LONGEST_GAP = 200;
/** The years kept free before the first and after the last event of a stretch. */
const AIR = 20;
const TICK = 50;
/** Two marks this near cover each other. */
const MARK = 7;
const LANES = 3;

/** There is no year 0: 1 BCE is the year before 1. */
const linear = (year: number): number => (year < 0 ? year + 1 : year);
const years = (from: number, to: number): number => linear(to) - linear(from);
const down = (year: number): number => Math.floor(year / 10) * 10;
const up = (year: number): number => Math.ceil(year / 10) * 10;

export function layTimeline(graph: Pick<GraphDocument, "nodes" | "edges" | "eras">, now: number): Timeline {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const works = new Map<string, GraphNode[]>();
  for (const { type, source, target } of graph.edges) {
    const work = nodes.get(target);
    if (type !== "authored" || work?.year === undefined) continue;
    works.set(source, [...(works.get(source) ?? []), work]);
  }
  const thinkers = graph.nodes
    .filter(
      (node): node is GraphNode & { year: number } => node.type === "Thinker" && node.year !== undefined,
    )
    .sort((a, b) => a.year - b.year || (a.id < b.id ? -1 : 1));
  // An unknown year of death leaves a bar of one year with an open end: nothing is made up.
  const endOf = (node: GraphNode & { year: number }) =>
    node.died?.year ?? (node.living === true ? now : node.year + 1);

  const spans = thinkers.map((node) => ({
    from: node.year,
    to: Math.max(endOf(node), ...(works.get(node.id) ?? []).map((work) => work.year as number)),
  }));
  const stretches = stretchesOf(spans, now);
  const place = (year: number): Place => {
    const folds = Math.max(
      0,
      stretches.findLastIndex((stretch) => year >= stretch.from),
    );
    const stretch = stretches[folds] as Stretch;
    const inside = Math.min(Math.max(year, stretch.from), stretch.to);
    return { years: stretch.start.years + years(stretch.from, inside), folds };
  };

  const folds = stretches.slice(1).map((next, index): Fold => {
    const { to: from } = stretches[index] as Stretch;
    const isHidden = (era: { from: number; to?: number | undefined }) =>
      era.from >= from && (era.to ?? Number.POSITIVE_INFINITY) <= next.from;
    return {
      from,
      to: next.from,
      years: years(from, next.from),
      eras: graph.eras.filter(isHidden).map((era) => era.label),
    };
  });

  return {
    years: stretches.reduce((sum, { from, to }) => sum + years(from, to), 0),
    stretches,
    folds,
    bands: stretches.flatMap((stretch, index) =>
      graph.eras.flatMap((era): Band[] => {
        const from = Math.max(era.from, stretch.from);
        const to = Math.min(era.to ?? stretch.to, stretch.to);
        if (from >= to) return [];
        const at = (year: number) => ({
          years: stretch.start.years + years(stretch.from, year),
          folds: index,
        });
        return [{ id: era.id, label: era.label, start: at(from), end: at(to) }];
      }),
    ),
    ticks: stretches.flatMap(({ from, to }) => {
      const ticks: Tick[] = [];
      for (let year = Math.ceil(from / TICK) * TICK; year < to; year += TICK) {
        if (year !== 0) ticks.push({ year, at: place(year) });
      }
      return ticks;
    }),
    lives: thinkers.map((node) => {
      const marks = marksOf(works.get(node.id) ?? [], place);
      const last = marks.at(-1);
      const isOpen = node.died === undefined;
      return {
        id: node.id,
        node,
        start: place(node.year),
        end: place(endOf(node)),
        isOpen,
        marks,
        ...(last !== undefined && !isOpen && last.year > endOf(node) ? { tail: last.at } : {}),
      };
    }),
  };
}

/** The stretches of time that hold something, each one rounded to decades with a little air. */
function stretchesOf(spans: readonly Span[], now: number): Stretch[] {
  const held: { from: number; to: number }[] = [];
  for (const { from, to } of [...spans].sort((a, b) => a.from - b.from)) {
    const last = held.at(-1);
    if (last === undefined || years(last.to, from) > LONGEST_GAP) held.push({ from, to });
    else last.to = Math.max(last.to, to);
  }
  let drawn = 0;
  return held.map(({ from, to }, index) => {
    const stretch = {
      from: down(from - AIR),
      // Nothing is drawn in a decade that has not begun.
      to: Math.min(up(to + AIR), Math.max(up(now), up(to))),
      start: { years: drawn, folds: index },
    };
    drawn += years(stretch.from, stretch.to);
    return stretch;
  });
}

function marksOf(works: readonly GraphNode[], place: (year: number) => Place): Mark[] {
  const lanes: number[] = [];
  return works
    .map((work) => ({ ...work, year: work.year as number }))
    .sort((a, b) => a.year - b.year || (a.id < b.id ? -1 : 1))
    .map(({ id, label, year, circa }) => {
      let lane = lanes.findIndex((last) => year - last > MARK);
      if (lane === -1) lane = lanes.length < LANES ? lanes.length : lanes.indexOf(Math.min(...lanes));
      lanes[lane] = year;
      return { id, label, year, circa: circa === true, at: place(year), lane };
    });
}

/**
 * "before" influenced the chosen thinker, "after" was influenced, and "linked" belongs to the
 * chosen work or idea, or to the path.
 */
export type Role = "chosen" | "before" | "after" | "linked";

export interface Standing {
  readonly role: Role;
  /** The link that puts an entity before or after the chosen one. */
  readonly relation?: EdgeType;
}

/** What stands out, by id. Empty when nothing is chosen: then nothing is dimmed. */
export function foreground(
  graph: Pick<GraphDocument, "nodes" | "edges">,
  chosen: string | undefined,
  path: readonly string[] | undefined,
): Map<string, Standing> {
  const front = new Map<string, Standing>();
  const add = (id: string, role: Role, relation?: EdgeType) => {
    if (!front.has(id)) front.set(id, { role, ...(relation === undefined ? {} : { relation }) });
  };
  const node = graph.nodes.find((candidate) => candidate.id === chosen);
  if (node !== undefined) add(node.id, "chosen");
  if (path !== undefined) for (const id of path) add(id, "linked");
  if (path !== undefined || node === undefined) return front;
  for (const { type, source, target } of graph.edges) {
    if (source !== node.id && target !== node.id) continue;
    const other = source === node.id ? target : source;
    if (node.type !== "Thinker") add(other, "linked");
    else if (INFLUENCE_LINKS.has(type)) add(other, target === node.id ? "before" : "after", type);
  }
  return front;
}
