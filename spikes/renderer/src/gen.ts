// Deterministic synthetic knowledge graph. Same (nNodes, nEdges, seed) => same graph, byte for byte.
// Shapes the workload like the product: typed nodes in clusters, typed directed edges that are
// mostly intra-cluster with preferential attachment, and positions baked in advance (no layout cost).

export type NodeKind = 'thinker' | 'concept' | 'work' | 'school';

export interface GNode {
  id: string;
  index: number;
  kind: NodeKind;
  label: string;
  year: number;
  cluster: number;
  degree: number;
  /** Radius in world units, derived from degree. */
  size: number;
  /** World coordinates, y pointing up. */
  x: number;
  y: number;
  /** Only used by the 3D candidate. */
  z: number;
}

export interface GEdge {
  id: string;
  index: number;
  source: number;
  target: number;
  type: string;
  typeIndex: number;
}

export interface GraphData {
  nodes: GNode[];
  edges: GEdge[];
  clusters: { x: number; y: number }[];
  /** adjacency[i] = indices of neighbouring nodes; incident[i] = indices of incident edges. */
  adjacency: number[][];
  incident: number[][];
  bbox: { minX: number; maxX: number; minY: number; maxY: number };
}

export const EDGE_TYPES = [
  'influenced',
  'critiqued',
  'taught',
  'wrote',
  'belongs_to',
  'developed',
  'opposed',
  'translated',
  'cited',
  'refined',
] as const;

export const KIND_COLORS: Record<NodeKind, string> = {
  thinker: '#3b6fd4',
  concept: '#2a9d8f',
  work: '#e09f3e',
  school: '#c1436d',
};

// Opaque, low-contrast edge colours (one per edge type). Opaque on purpose: blending cost
// should not differ between candidates because of alpha.
export const EDGE_COLORS = [
  '#b9c4d6',
  '#d6c0b9',
  '#bcd6b9',
  '#d6d2b9',
  '#c9b9d6',
  '#b9d6d3',
  '#d6b9c8',
  '#c4c4c4',
  '#b9cbd6',
  '#d0d6b9',
];

export const DIM_NODE = '#e4e6ea';
export const DIM_EDGE = '#eff0f3';
export const ACTIVE_EDGE = '#39404f';
export const BACKGROUND = '#fafafa';

const ADJ = [
  'Transcendental', 'Analytic', 'Dialectical', 'Stoic', 'Platonic', 'Kantian', 'Moral', 'Radical',
  'Critical', 'Pure', 'Practical', 'Natural', 'Social', 'Logical', 'Modal', 'Formal', 'Absolute',
  'Rational', 'Empirical', 'Skeptical', 'Cynic', 'Hegelian', 'Scholastic', 'Humanist', 'Secular',
  'Pragmatic', 'Existential', 'Structural', 'Ordinary', 'Ideal', 'Material', 'Eternal', 'Finite',
  'Infinite', 'Common', 'Primary', 'Negative', 'Positive', 'Virtuous', 'Sublime',
];
const NOUN = [
  'Idealism', 'Ethics', 'Reason', 'Being', 'Substance', 'Virtue', 'Logic', 'Justice', 'Knowledge',
  'Monad', 'Dialectic', 'Imperative', 'Contract', 'Will', 'Mind', 'Language', 'Truth', 'Cause',
  'Form', 'Matter', 'Duty', 'Freedom', 'Method', 'Doubt', 'Nature', 'Critique', 'Meditations',
  'Treatise', 'Republic', 'Organon', 'School', 'Academy', 'Paradox', 'Category', 'Judgment',
  'Sense', 'Reference', 'Power', 'Time', 'Space',
];

/** mulberry32: small, fast, well-distributed 32-bit PRNG. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rand: () => number): number {
  // Box-Muller; rand() is in [0, 1), guard the log.
  const u = 1 - rand();
  const v = rand();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

export function generate(nNodes: number, nEdges: number, seed = 42): GraphData {
  const rand = mulberry32(seed);
  const nClusters = Math.max(1, Math.round(nNodes / 50));

  // Cluster centres: phyllotaxis spiral (even spread), stretched 1.5x on x to suit a 16:10 screen.
  const SPACING = 110;
  const SIGMA = 42;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const clusters: { x: number; y: number }[] = [];
  for (let c = 0; c < nClusters; c++) {
    const r = SPACING * Math.sqrt(c + 0.5);
    const th = c * GOLDEN;
    clusters.push({ x: 1.5 * r * Math.cos(th), y: r * Math.sin(th) });
  }

  const nodes: GNode[] = [];
  const byCluster: number[][] = Array.from({ length: nClusters }, () => []);
  for (let i = 0; i < nNodes; i++) {
    const k = rand();
    const kind: NodeKind = k < 0.3 ? 'thinker' : k < 0.75 ? 'concept' : k < 0.95 ? 'work' : 'school';
    const cluster = Math.floor(rand() * nClusters);
    const label = `${ADJ[Math.floor(rand() * ADJ.length)]} ${NOUN[Math.floor(rand() * NOUN.length)]}`;
    // Years: each cluster has an era, nodes scatter around it. Range roughly 600 BCE..2020 CE.
    const era = -600 + (cluster / nClusters) * 2600;
    const year = Math.round(Math.max(-600, Math.min(2020, era + gaussian(rand) * 60)));
    const cc = clusters[cluster];
    nodes.push({
      id: `n${i}`,
      index: i,
      kind,
      label,
      year,
      cluster,
      degree: 0,
      size: 0,
      x: cc.x + gaussian(rand) * SIGMA,
      y: cc.y + gaussian(rand) * SIGMA,
      z: gaussian(rand) * SIGMA * 3,
    });
    byCluster[cluster].push(i);
  }

  // Edges. 85 % intra-cluster, 15 % cross-cluster.
  // Every node gets a heavy-tailed "fame" (Pareto, alpha 1.1, capped at 400) so the graph has real
  // hubs, as a knowledge graph has (a few thinkers linked to everything).
  //  - intra-cluster: preferential attachment. The target is drawn (p = 0.85) from a list with one
  //    entry per previous edge endpoint in that cluster, seeded with min(fame, 60) entries per node.
  //  - cross-cluster: the target is drawn (p = 0.85) in proportion to fame squared.
  const edges: GEdge[] = [];
  const seen = new Set<number>();
  const endpointsByCluster: number[][] = Array.from({ length: nClusters }, () => []);
  const cumFame = new Float64Array(nNodes);
  let fameTotal = 0;
  for (let i = 0; i < nNodes; i++) {
    const fame = Math.min(400, Math.pow(1 - rand(), -1 / 1.1));
    const local = Math.floor(Math.min(60, fame));
    for (let k = 0; k < local; k++) endpointsByCluster[nodes[i].cluster].push(i);
    fameTotal += fame * fame;
    cumFame[i] = fameTotal;
  }
  const pickByFame = (): number => {
    const r = rand() * fameTotal;
    let lo = 0;
    let hi = nNodes - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cumFame[mid] < r) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  const adjacency: number[][] = Array.from({ length: nNodes }, () => []);
  const incident: number[][] = Array.from({ length: nNodes }, () => []);
  let guard = 0;
  while (edges.length < nEdges && guard < nEdges * 50) {
    guard++;
    const source = Math.floor(rand() * nNodes);
    const intra = rand() < 0.85;
    const preferential = rand() < 0.85;
    let target: number;
    if (intra) {
      const c = nodes[source].cluster;
      const pool = preferential ? endpointsByCluster[c] : byCluster[c];
      target = pool[Math.floor(rand() * pool.length)];
    } else {
      target = preferential ? pickByFame() : Math.floor(rand() * nNodes);
    }
    const typeIndex = Math.floor(rand() * EDGE_TYPES.length);
    if (target === source) continue;
    // Undirected de-duplication so every candidate can use a simple (non-multi) graph.
    const lo = Math.min(source, target);
    const hi = Math.max(source, target);
    const key = lo * nNodes + hi;
    if (seen.has(key)) continue;
    seen.add(key);
    const index = edges.length;
    edges.push({ id: `e${index}`, index, source, target, type: EDGE_TYPES[typeIndex], typeIndex });
    nodes[source].degree++;
    nodes[target].degree++;
    adjacency[source].push(target);
    adjacency[target].push(source);
    incident[source].push(index);
    incident[target].push(index);
    endpointsByCluster[nodes[source].cluster].push(source);
    endpointsByCluster[nodes[target].cluster].push(target);
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    n.size = Math.min(22, 2.5 + 1.5 * Math.sqrt(n.degree));
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
  }

  return { nodes, edges, clusters, adjacency, incident, bbox: { minX, maxX, minY, maxY } };
}

/** Stable 32-bit checksum of a generated graph, used to prove determinism in results.json. */
export function checksum(data: GraphData): string {
  let h = 2166136261;
  const mix = (v: number) => {
    h ^= v | 0;
    h = Math.imul(h, 16777619);
  };
  for (const n of data.nodes) {
    mix(Math.round(n.x * 1000));
    mix(Math.round(n.y * 1000));
    mix(n.cluster);
    mix(n.degree);
    mix(n.label.length);
    mix(n.year);
  }
  for (const e of data.edges) {
    mix(e.source);
    mix(e.target);
    mix(e.typeIndex);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function hexToRgb01(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}
