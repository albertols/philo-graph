// Spec 009: where each life, work and era stands on the timeline. Plain numbers in years, so it is
// tested without a browser.

import type { GraphDocument, GraphNode } from "@philo-graph/schema";
import { describe, expect, it } from "vitest";
import { foreground, layTimeline } from "../src/lib/timeline.ts";

const roles = (...[chosen, path]: [string | undefined, string[]?]) =>
  [...foreground(graph, chosen, path)].map(([id, { role }]) => [id, role]);

const node = (id: string, more: Partial<GraphNode> = {}): GraphNode => ({
  id,
  type: id.startsWith("works/") ? "Work" : id.startsWith("concepts/") ? "Concept" : "Thinker",
  label: id.split("/")[1] as string,
  x: 0,
  y: 0,
  degree: 0,
  stub: false,
  ...more,
});
const link = (
  source: string,
  target: string,
  type: GraphDocument["edges"][number]["type"] = "influenced_by",
) => ({
  id: `${type}:${source}:${target}`,
  type,
  source,
  target,
  unverified: false,
});
const graph: GraphDocument = {
  version: "test",
  language: "en",
  nodes: [
    node("thinkers/kant", { year: 1724, died: { year: 1804 } }),
    node("thinkers/aristotle", { year: -384, died: { year: -322 } }),
    node("thinkers/plato", { year: -428, circa: true, died: { year: -348 } }),
    node("thinkers/chomsky", { year: 1928, living: true }),
    node("thinkers/nobody"),
    node("works/critique", { year: 1781 }),
    node("works/late", { year: 1817 }),
    node("works/prolegomena", { year: 1783 }),
    node("works/undated"),
    node("works/orphan", { year: 1790 }),
    node("concepts/duty"),
  ],
  edges: [
    link("thinkers/kant", "works/critique", "authored"),
    link("thinkers/kant", "works/late", "authored"),
    link("thinkers/kant", "works/prolegomena", "authored"),
    link("thinkers/kant", "works/undated", "authored"),
    link("thinkers/plato", "thinkers/aristotle", "student_of"),
    link("thinkers/aristotle", "thinkers/kant"),
    link("thinkers/kant", "thinkers/chomsky"),
    link("thinkers/chomsky", "thinkers/plato", "criticised"),
    link("thinkers/kant", "concepts/duty", "develops"),
  ],
  eras: [
    { id: "eras/ancient", label: "Ancient", from: -600, to: 500 },
    { id: "eras/medieval", label: "Medieval", from: 500, to: 1500 },
    { id: "eras/early-modern", label: "Early modern", from: 1500, to: 1800 },
    { id: "eras/nineteenth", label: "Nineteenth", from: 1800, to: 1900 },
    { id: "eras/twentieth", label: "Twentieth", from: 1900 },
  ],
};
const timeline = layTimeline(graph, 2026);
const life = (id: string) => timeline.lives.find((item) => item.id === id);

describe("the timeline", () => {
  it("AC-009-02 has a bar for each life with a year of birth, in the order of birth", () => {
    expect(timeline.lives.map((item) => item.id)).toEqual([
      "thinkers/plato",
      "thinkers/aristotle",
      "thinkers/kant",
      "thinkers/chomsky",
    ]);
    const kant = life("thinkers/kant");
    expect((kant?.end.years ?? 0) - (kant?.start.years ?? 0)).toBe(80);
    expect(kant?.isOpen).toBe(false);
  });

  it("AC-009-02 leaves the bar of a living person open, up to this year", () => {
    const chomsky = life("thinkers/chomsky");
    expect(chomsky?.isOpen).toBe(true);
    expect((chomsky?.end.years ?? 0) - (chomsky?.start.years ?? 0)).toBe(98);
  });

  it("AC-009-03 puts each dated work on the row of its author, also after the death", () => {
    const kant = life("thinkers/kant");
    expect(kant?.marks.map((mark) => mark.id)).toEqual(["works/critique", "works/prolegomena", "works/late"]);
    const late = kant?.marks[2];
    expect((late?.at.years ?? 0) - (kant?.end.years ?? 0)).toBe(13);
    expect(kant?.tail).toEqual(late?.at);
    expect(life("thinkers/plato")?.tail).toBeUndefined();
    // Two years apart: one of them moves down, so that both can be seen and pressed.
    expect(kant?.marks.map((mark) => mark.lane)).toEqual([0, 1, 0]);
  });

  it("AC-009-04 keeps one scale in each stretch, and folds what is empty for over two centuries", () => {
    expect(timeline.stretches.map(({ from, to }) => [from, to])).toEqual([
      [-450, -300],
      [1700, 2030],
    ]);
    expect(timeline.folds).toEqual([{ from: -300, to: 1700, years: 1999, eras: ["Medieval"] }]);
    expect(timeline.years).toBe(150 + 330);
    expect(life("thinkers/plato")?.start).toEqual({ years: 22, folds: 0 });
    expect(life("thinkers/kant")?.start).toEqual({ years: 150 + 24, folds: 1 });
  });

  it("AC-009-04 does not fold two centuries, and counts no year 0", () => {
    const two = (first: number, second: number) =>
      layTimeline(
        {
          ...graph,
          edges: [],
          nodes: [
            node("thinkers/a", { year: first - 50, died: { year: first } }),
            node("thinkers/b", { year: second, died: { year: second + 50 } }),
          ],
        },
        2026,
      );
    expect(two(1300, 1500).folds).toEqual([]);
    expect(two(1300, 1501).folds).toHaveLength(1);
    const across = two(-10, 10);
    const [a, b] = across.lives;
    expect((b?.start.years ?? 0) - (a?.end.years ?? 0)).toBe(19);
    expect(across.ticks.map((tick) => tick.year)).toEqual([-50, 50]);
  });

  it("AC-009-05 cuts the bands of the eras at the stretches", () => {
    expect(timeline.bands.map(({ id, start, end }) => [id, start.years, end.years])).toEqual([
      ["eras/ancient", 0, 150],
      ["eras/early-modern", 150, 250],
      ["eras/nineteenth", 250, 350],
      ["eras/twentieth", 350, 480],
    ]);
  });

  it("AC-009-06 brings forward who influenced a thinker, and whom the thinker influenced", () => {
    expect(roles("thinkers/kant")).toEqual([
      ["thinkers/kant", "chosen"],
      ["thinkers/aristotle", "before"],
      ["thinkers/chomsky", "after"],
    ]);
    // Criticism is no influence, and teaching is.
    expect(roles("thinkers/plato")).toEqual([
      ["thinkers/plato", "chosen"],
      ["thinkers/aristotle", "after"],
    ]);
    expect(foreground(graph, "thinkers/plato", undefined).get("thinkers/aristotle")?.relation).toBe(
      "student_of",
    );
  });

  it("AC-009-06 brings forward the author of a work, the thinkers of a concept, and a path", () => {
    expect(roles("works/critique")).toEqual([
      ["works/critique", "chosen"],
      ["thinkers/kant", "linked"],
    ]);
    expect(roles("concepts/duty")[1]).toEqual(["thinkers/kant", "linked"]);
    expect(roles(undefined, ["thinkers/plato", "thinkers/kant"])).toEqual([
      ["thinkers/plato", "linked"],
      ["thinkers/kant", "linked"],
    ]);
    expect(roles(undefined)).toEqual([]);
  });

  it("AC-009-07 has no lives where there are no thinkers", () => {
    const empty = layTimeline(
      { ...graph, nodes: graph.nodes.filter((item) => item.type !== "Thinker") },
      2026,
    );
    expect(empty).toEqual({ years: 0, stretches: [], folds: [], bands: [], ticks: [], lives: [] });
  });
});
