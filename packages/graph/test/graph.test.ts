import type { GraphEdge, GraphNode } from "@philo-graph/schema";
import { describe, expect, it } from "vitest";
import { buildGraph, degrees, neighbourhood } from "../src/index.ts";

const node = (id: string): GraphNode => ({
  id,
  type: "Thinker",
  label: id,
  x: 0,
  y: 0,
  degree: 0,
  stub: false,
});
const edge = (source: string, target: string, type: GraphEdge["type"] = "influenced_by"): GraphEdge => ({
  id: `${type}:${target}:${source}`,
  type,
  source,
  target,
  unverified: false,
});

const graph = buildGraph(
  [node("thinkers/hume"), node("thinkers/kant"), node("thinkers/hegel"), node("thinkers/marx")],
  [
    edge("thinkers/hume", "thinkers/kant"),
    edge("thinkers/kant", "thinkers/hegel"),
    edge("thinkers/hegel", "thinkers/kant", "criticised"),
    edge("thinkers/hegel", "thinkers/marx"),
    edge("thinkers/nobody", "thinkers/marx"),
  ],
);

describe("the graph in memory", () => {
  it("AC-006-08 finds the links of a node in both directions, and keeps two relations between the same pair", () => {
    const { nodes, edges } = neighbourhood(graph, "thinkers/kant");
    expect([...nodes].sort()).toEqual(["thinkers/hegel", "thinkers/hume", "thinkers/kant"]);
    expect(edges.size).toBe(3);
    expect(neighbourhood(graph, "thinkers/nobody").nodes.size).toBe(0);
  });

  it("AC-005-01 counts the links of each node and leaves out an edge with a missing end", () => {
    expect(graph.size).toBe(4);
    expect(Object.fromEntries(degrees(graph))).toEqual({
      "thinkers/hume": 1,
      "thinkers/kant": 3,
      "thinkers/hegel": 3,
      "thinkers/marx": 1,
    });
  });
});
