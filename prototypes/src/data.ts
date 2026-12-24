// Turns the seed data of the spike (spikes/seed-data/seed.json, from Wikidata, Wikipedia and
// Wikimedia Commons) into the small model that the prototypes draw. Nothing here is invented.

import {
  forceCollide,
  forceLink,
  forceManyBody,
  forceSimulation,
  forceX,
  forceY,
  type SimulationNodeDatum,
} from "d3-force";

export const LANGS = ["en", "es", "fr"] as const;
export type Lang = (typeof LANGS)[number];
type Text = Record<Lang, string>;

export interface Thinker {
  kind: "thinker";
  id: string;
  slug: string;
  name: Text;
  description: Text;
  born: number | undefined;
  died: number | undefined;
  image: { src: string; attribution: string; licence: string } | undefined;
  summary: Partial<Record<Lang, { extract: string; url: string }>>;
  schools: string[];
  works: { name: Text; year: number | undefined }[];
  fields: string[];
  x: number;
  y: number;
  degree: number;
}

export interface School {
  kind: "school";
  id: string;
  slug: string;
  name: Text;
  description: Text;
  members: string[];
  x: number;
  y: number;
  degree: number;
}

export type Node = Thinker | School;
export type LinkType = "influenced" | "student_of" | "member_of";
export interface Link {
  type: LinkType;
  from: string;
  to: string;
}

export interface Model {
  nodes: Map<string, Node>;
  thinkers: Thinker[];
  schools: School[];
  links: Link[];
  counts: { thinkers: number; schools: number; works: number; relations: number };
}

/** Schools that Wikidata gives to two or more of the 32 thinkers, minus two that are not schools. */
const NOT_A_SCHOOL = new Set(["atheism", "western-philosophy"]);

export interface Seed {
  nodes: {
    id: string;
    type: "thinker" | "school" | "work";
    slug: string;
    label: Text;
    description?: Partial<Text>;
    birth?: { year: number } | null;
    death?: { year: number } | null;
    fields?: { label: string }[];
    publicationYear?: number | null;
  }[];
  edges: { type: string; from: string; to: string }[];
  images: Record<
    string,
    {
      downloaded: boolean;
      localPath: string | null;
      attribution: string;
      licenceShortName: string;
      publicDomainBasis?: string;
    }
  >;
  summaries: Record<string, Partial<Record<Lang, { extract: string; url: string }>>>;
}

const text = (value: Partial<Text> | undefined, fallback: Text | undefined): Text => ({
  en: value?.en ?? fallback?.en ?? "",
  es: value?.es ?? value?.en ?? fallback?.es ?? "",
  fr: value?.fr ?? value?.en ?? fallback?.fr ?? "",
});

/** A deterministic number in [0, 1) from a string, so the layout is the same on every load. */
function hash01(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return ((h >>> 0) % 100000) / 100000;
}

export async function loadModel(): Promise<Model> {
  return buildModel((await (await fetch("/seed.json")).json()) as Seed);
}

export function buildModel(seed: Seed): Model {
  const byId = new Map(seed.nodes.map((node) => [node.id, node]));
  const nodes = new Map<string, Node>();

  const memberCount = new Map<string, number>();
  for (const edge of seed.edges) {
    if (edge.type === "member_of") memberCount.set(edge.to, (memberCount.get(edge.to) ?? 0) + 1);
  }

  for (const node of seed.nodes) {
    if (node.type === "thinker") {
      const image = seed.images[node.id];
      nodes.set(node.id, {
        kind: "thinker",
        id: node.id,
        slug: node.slug,
        name: text(node.label, undefined),
        description: text(node.description, undefined),
        born: node.birth?.year,
        died: node.death?.year,
        image:
          // A picture that is public domain in one country only is held back until a person accepts it.
          image?.downloaded === true &&
          image.localPath !== null &&
          image.publicDomainBasis !== "country-specific"
            ? { src: `/${image.localPath}`, attribution: image.attribution, licence: image.licenceShortName }
            : undefined,
        summary: seed.summaries[node.id] ?? {},
        schools: [],
        works: [],
        fields: (node.fields ?? []).map((field) => field.label),
        x: 0,
        y: 0,
        degree: 0,
      });
    } else if (
      node.type === "school" &&
      (memberCount.get(node.id) ?? 0) >= 2 &&
      !NOT_A_SCHOOL.has(node.slug)
    ) {
      nodes.set(node.id, {
        kind: "school",
        id: node.id,
        slug: node.slug,
        name: text(node.label, undefined),
        description: text(node.description, undefined),
        members: [],
        x: 0,
        y: 0,
        degree: 0,
      });
    }
  }

  const links: Link[] = [];
  let works = 0;
  for (const edge of seed.edges) {
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (edge.type === "authored" && from?.kind === "thinker") {
      const work = byId.get(edge.to);
      if (work !== undefined) {
        works += 1;
        from.works.push({ name: text(work.label, undefined), year: work.publicationYear ?? undefined });
      }
    } else if (edge.type === "member_of" && from?.kind === "thinker" && to?.kind === "school") {
      from.schools.push(to.id);
      to.members.push(from.id);
      links.push({ type: "member_of", from: from.id, to: to.id });
    } else if (
      (edge.type === "influenced" || edge.type === "student_of") &&
      from?.kind === "thinker" &&
      to?.kind === "thinker"
    ) {
      links.push({ type: edge.type, from: from.id, to: to.id });
    }
  }
  for (const node of nodes.values()) {
    if (node.kind === "thinker") node.works.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
  }

  layout(nodes, links);
  const all = [...nodes.values()];
  return {
    nodes,
    thinkers: all.filter((node): node is Thinker => node.kind === "thinker"),
    schools: all.filter((node): node is School => node.kind === "school"),
    links,
    counts: {
      thinkers: 32,
      schools: seed.nodes.filter((node) => node.type === "school").length,
      works,
      relations: seed.edges.length,
    },
  };
}

/** How much wider than tall the layout is. The views are landscape. */
const ASPECT = 1.5;

interface Body extends SimulationNodeDatum {
  id: string;
  kind: Node["kind"];
}

/** A force layout with a fixed start, so every load and every screenshot shows the same picture. */
function layout(nodes: Map<string, Node>, links: Link[]): void {
  const degree = new Map<string, number>();
  const seen = new Set<string>();
  const springs: { source: string; target: string; type: LinkType }[] = [];
  for (const link of links) {
    const key = [link.from, link.to].sort().join(" ");
    if (seen.has(key)) continue;
    seen.add(key);
    springs.push({ source: link.from, target: link.to, type: link.type });
    degree.set(link.from, (degree.get(link.from) ?? 0) + 1);
    degree.set(link.to, (degree.get(link.to) ?? 0) + 1);
  }
  const bodies: Body[] = [...nodes.values()].map((node) => {
    const angle = hash01(node.id) * Math.PI * 2;
    const distance = 120 + hash01(`${node.id}r`) * 260;
    return { id: node.id, kind: node.kind, x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
  });

  // A thinker without relations gets more gravity, so it stays at the rim of the others
  // and does not stretch the picture.
  const pull = (body: Body) => ((degree.get(body.id) ?? 0) === 0 ? 0.3 : 0.045);
  const simulation = forceSimulation(bodies)
    .force("charge", forceManyBody<Body>().strength(-2600).distanceMax(900))
    .force(
      "links",
      forceLink<Body, (typeof springs)[number]>(springs)
        .id((body) => body.id)
        .distance((spring) => (spring.type === "member_of" ? 110 : 200))
        .strength((spring) => (spring.type === "member_of" ? 0.4 : 0.1)),
    )
    .force("collide", forceCollide<Body>((body) => (body.kind === "school" ? 52 : 62)).strength(1))
    // Gravity is weaker sideways, so the picture comes out wider than tall.
    .force(
      "x",
      forceX<Body>(0).strength((body) => pull(body) / ASPECT),
    )
    .force(
      "y",
      forceY<Body>(0).strength((body) => pull(body) * ASPECT),
    )
    .stop();
  for (let tick = 0; tick < 500; tick++) simulation.tick();

  const xs = bodies.map((body) => body.x ?? 0);
  const ys = bodies.map((body) => body.y ?? 0);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (const body of bodies) {
    const node = nodes.get(body.id);
    if (node === undefined) continue;
    node.x = ((body.x ?? 0) - minX) / (maxX - minX || 1);
    node.y = ((body.y ?? 0) - minY) / (maxY - minY || 1);
    node.degree = degree.get(node.id) ?? 0;
  }
}

export function years(thinker: Thinker): string {
  const show = (year: number | undefined) =>
    year === undefined ? "" : year < 0 ? `${-year} BCE` : `${year}`;
  return thinker.died === undefined
    ? `${show(thinker.born)}–`
    : `${show(thinker.born)}–${show(thinker.died)}`;
}

export function initials(name: string): string {
  const parts = name.split(/\s+/).filter((part) => /^\p{Lu}/u.test(part));
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "")).toUpperCase();
}

const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Thinkers and schools whose name matches in any language. A match at the start of a word comes first. */
export function search(model: Model, query: string): Node[] {
  const wanted = fold(query.trim());
  if (wanted === "") return [];
  const scored: { node: Node; score: number }[] = [];
  for (const node of model.nodes.values()) {
    const names = LANGS.map((lang) => fold(node.name[lang]));
    const wordStart = names.some((name) => name.split(/[\s-]+/).some((word) => word.startsWith(wanted)));
    const anywhere = names.some((name) => name.includes(wanted));
    if (wordStart || anywhere) scored.push({ node, score: (wordStart ? 0 : 100) - node.degree });
  }
  return scored.sort((a, b) => a.score - b.score).map((entry) => entry.node);
}

/** The name under a node: the family name. "José Ortega y Gasset" gives "Ortega y Gasset". */
export function shortName(name: string): string {
  const parts = name.split(" ");
  const joiner = parts.indexOf("y");
  return joiner > 0 ? parts.slice(joiner - 1).join(" ") : (parts.at(-1) ?? name);
}
