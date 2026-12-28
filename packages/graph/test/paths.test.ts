// Spec 008: the walk behind the path finder.

import type { EntityType, GraphEdge, GraphNode } from "@philo-graph/schema";
import { describe, expect, it } from "vitest";
import { buildGraph, shortestPaths } from "../src/index.ts";

const node = (id: string, type: EntityType = "Thinker"): GraphNode => ({
  id,
  type,
  label: id,
  x: 0,
  y: 0,
  degree: 0,
  stub: false,
});
const edge = (
  source: string,
  target: string,
  type: GraphEdge["type"] = "influenced_by",
  doubt: { unverified?: boolean; contested?: boolean } = {},
): GraphEdge => ({ id: `${source}>${target}:${type}`, type, source, target, unverified: false, ...doubt });

const nodes = [
  ...["plato", "aristotle", "hegel", "marx", "kant", "hume", "lonely"].map((id) => node(id)),
  node("republic", "Work"),
  node("dialectic", "Concept"),
];
const graph = buildGraph(nodes, [
  edge("plato", "aristotle"),
  edge("aristotle", "marx", "influenced_by", { unverified: true }),
  edge("plato", "hegel", "influenced_by", { contested: true }),
  edge("hegel", "marx"),
  edge("plato", "dialectic", "develops"),
  edge("marx", "dialectic", "develops"),
  edge("plato", "republic", "authored"),
  edge("hume", "republic", "criticised"),
  edge("hume", "kant"),
  edge("kant", "hume", "criticised"),
]);
const chains = (from: string, to: string, options = {}) =>
  shortestPaths(graph, from, to, options).map((path) => path.nodes.join(" "));

describe("the walk between two entities", () => {
  it("AC-008-01 finds every shortest chain, in both directions of a link", () => {
    expect(chains("plato", "marx").sort()).toEqual([
      "plato aristotle marx",
      "plato dialectic marx",
      "plato hegel marx",
    ]);
    expect(chains("marx", "plato")).toHaveLength(3);
    expect(chains("plato", "kant")).toEqual(["plato republic hume kant"]);
    expect(shortestPaths(graph, "plato", "aristotle")[0]?.edges).toEqual(["plato>aristotle:influenced_by"]);
  });

  it("AC-008-01 gives at most five chains, and the best of them", () => {
    const middle = Array.from({ length: 40 }, (_, index) => `m${String(index).padStart(2, "0")}`);
    const wide = buildGraph(
      ["a", "z", ...middle].map((id) => node(id)),
      middle.flatMap((id, index) => [
        edge("a", id, "influenced_by", { unverified: index < 36 }),
        edge(id, "z"),
      ]),
    );
    const found = shortestPaths(wide, "a", "z").map((path) => path.nodes[1]);
    expect(found).toEqual(["m36", "m37", "m38", "m39", "m00"]);
  });

  it("AC-008-02 puts the chain with the least doubt first, and always gives the same answer", () => {
    expect(chains("plato", "marx")).toEqual([
      "plato dialectic marx",
      "plato hegel marx",
      "plato aristotle marx",
    ]);
    const turned = buildGraph([...nodes].reverse(), graph.mapEdges((_, edge) => edge).reverse());
    expect(shortestPaths(turned, "plato", "marx").map((path) => path.nodes.join(" "))).toEqual(
      chains("plato", "marx"),
    );
  });

  it("AC-008-02 orders equal chains by their ids, however the graph was filled", () => {
    const links = ["m3", "m1", "m2"].flatMap((id) => [edge("a", id), edge(id, "z")]);
    const equal = buildGraph(
      ["z", "m3", "m1", "m2", "a"].map((id) => node(id)),
      links,
    );
    expect(shortestPaths(equal, "a", "z").map((path) => path.nodes[1])).toEqual(["m1", "m2", "m3"]);
  });

  it("AC-008-02 prefers influence where the doubt is the same", () => {
    const equal = buildGraph(
      ["a", "b", "c", "z"].map((id) => node(id)),
      [
        edge("b", "a", "criticised"),
        edge("b", "z", "criticised"),
        edge("a", "c"),
        edge("c", "z"),
        edge("z", "c", "criticised"),
      ],
    );
    expect(shortestPaths(equal, "a", "z")).toEqual([
      { nodes: ["a", "c", "z"], edges: ["a>c:influenced_by", "c>z:influenced_by"] },
      { nodes: ["a", "b", "z"], edges: ["b>a:criticised", "b>z:criticised"] },
    ]);
  });

  it("AC-008-02 takes the link with the least doubt between two entities", () => {
    const twice = buildGraph(
      [node("a"), node("b")],
      [edge("a", "b", "influenced_by", { unverified: true }), edge("b", "a", "criticised")],
    );
    expect(shortestPaths(twice, "a", "b")).toEqual([{ nodes: ["a", "b"], edges: ["b>a:criticised"] }]);
  });

  it("AC-008-03 follows influence forward only", () => {
    expect(chains("plato", "marx", { via: "influence" })).toEqual([
      "plato hegel marx",
      "plato aristotle marx",
    ]);
    expect(chains("marx", "plato", { via: "influence" })).toEqual([]);
    expect(chains("kant", "hume", { via: "influence" })).toEqual([]);
  });

  it("AC-008-04 leaves a type out of the middle, but not out of the ends", () => {
    expect(chains("plato", "marx", { avoid: new Set(["Concept"]) })).toHaveLength(2);
    expect(chains("plato", "kant", { avoid: new Set(["Work"]) })).toEqual([]);
    expect(chains("republic", "kant", { avoid: new Set(["Work"]) })).toEqual(["republic hume kant"]);
    expect(chains("kant", "republic", { avoid: new Set(["Work"]) })).toEqual(["kant hume republic"]);
  });

  it("AC-008-06 finds nothing where there is no chain", () => {
    expect(chains("plato", "lonely")).toEqual([]);
    expect(chains("plato", "plato")).toEqual([]);
    expect(chains("plato", "nobody")).toEqual([]);
  });
});
