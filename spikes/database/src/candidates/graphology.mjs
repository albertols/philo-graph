// Candidate 4: no database for traversal. The whole graph is held in memory with graphology 0.26.0.
// There is nothing to seed: "open" reads a JSON file and builds the graph.
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { MultiDirectedGraph, UndirectedGraph } from 'graphology'
// CommonJS package without an exports map: the file extension is required from ESM
import unweighted from 'graphology-shortest-path/unweighted.js'
import { dataDir, MAX_DEPTH } from '../lib/config.mjs'
import { memMB } from '../lib/bench.mjs'

const { bidirectional } = unweighted

export const name = 'graphology'

export async function seed(size) {
  return { steps: {}, total_ms: 0, path: path.join(dataDir(size), 'topology.json'), note: 'nothing to seed; the JSON file is the store' }
}

export function build({ nodes, edges }) {
  const graph = new MultiDirectedGraph()
  for (const n of nodes) graph.addNode(n.id, { label: n.label, type: n.type, year: n.year })
  for (const e of edges) graph.addDirectedEdge(e.src, e.dst, { type: e.type })
  return graph
}

// graphology-shortest-path follows edge direction on a directed graph, so the undirected reading of the
// brief needs an undirected projection (one edge per connected pair).
export function undirectedProjection(graph) {
  const und = new UndirectedGraph()
  graph.forEachNode((n) => und.addNode(n))
  graph.forEachEdge((e, a, s, t) => {
    if (!und.hasEdge(s, t)) und.addEdge(s, t)
  })
  return und
}

// Depth-limited bidirectional BFS written against the graphology read API (forEachNeighbor ignores direction).
export function limitedBidirectional(graph, a, b, maxDepth) {
  if (a === b) return [a]
  const parentF = new Map([[a, null]])
  const parentB = new Map([[b, null]])
  let frontF = [a]
  let frontB = [b]
  let dF = 0
  let dB = 0
  while (frontF.length && frontB.length && dF + dB < maxDepth) {
    const forward = frontF.length <= frontB.length
    const mine = forward ? parentF : parentB
    const other = forward ? parentB : parentF
    const next = []
    let meetU = null
    let meetV = null
    for (const u of forward ? frontF : frontB) {
      graph.forEachNeighbor(u, (v) => {
        if (meetU !== null || mine.has(v)) return
        if (other.has(v)) {
          meetU = u
          meetV = v
          return
        }
        mine.set(v, u)
        next.push(v)
      })
      if (meetU !== null) break
    }
    if (meetU !== null) {
      const out = []
      for (let x = forward ? meetU : meetV; x !== null; x = parentF.get(x)) out.push(x)
      out.reverse()
      for (let x = forward ? meetV : meetU; x !== null; x = parentB.get(x)) out.push(x)
      return out
    }
    if (forward) {
      frontF = next
      dF++
    } else {
      frontB = next
      dB++
    }
  }
  return null
}

export function api(graph, und) {
  return {
    graph,
    oneHop: (id) => {
      const out = []
      graph.forEachOutEdge(id, (e, attr, s, t, sa, ta) => out.push({ type: attr.type, dir: 'out', id: t, label: ta.label }))
      graph.forEachInEdge(id, (e, attr, s, t, sa) => out.push({ type: attr.type, dir: 'in', id: s, label: sa.label }))
      return out
    },
    twoHop: (id) => {
      const dist = new Map([[id, 0]])
      const out = []
      const first = []
      graph.forEachNeighbor(id, (v, attr) => {
        dist.set(v, 1)
        first.push(v)
        out.push({ id: v, label: attr.label, type: attr.type, dist: 1 })
      })
      for (const u of first)
        graph.forEachNeighbor(u, (v, attr) => {
          if (dist.has(v)) return
          dist.set(v, 2)
          out.push({ id: v, label: attr.label, type: attr.type, dist: 2 })
        })
      return out
    },
    shortestPath: {
      'graphology-shortest-path bidirectional() on an undirected projection (no depth limit; paths longer than 6 discarded)': (a, b) => {
        const p = bidirectional(und, a, b)
        return p && p.length - 1 <= MAX_DEPTH ? p : null
      },
      'own depth-limited bidirectional BFS over forEachNeighbor': (a, b) => limitedBidirectional(graph, a, b, MAX_DEPTH),
    },
    unavailable: {
      search: 'not applicable: graphology has no text search',
      prefix: 'not applicable: graphology has no text search',
      typo: 'not applicable: graphology has no text search',
    },
    close: () => {},
  }
}

const gcMem = () => {
  if (globalThis.gc) {
    globalThis.gc()
    globalThis.gc()
  }
  return memMB()
}

export async function open(size, { file = 'topology.json', projection = true } = {}) {
  const t0 = performance.now()
  const text = readFileSync(path.join(dataDir(size), file), 'utf8')
  const t1 = performance.now()
  let data = JSON.parse(text)
  const t2 = performance.now()
  const graph = build(data)
  const t3 = performance.now()
  const memDirected = memMB()
  data = null
  const memDirectedGc = gcMem() // only meaningful with --expose-gc
  const t4 = performance.now()
  const und = projection ? undirectedProjection(graph) : null
  const t5 = performance.now()
  const a = api(graph, und)
  a.version = 'graphology 0.26.0 + graphology-shortest-path 2.1.0'
  a.notes = {
    file,
    load: {
      read_file_ms: +(t1 - t0).toFixed(1),
      json_parse_ms: +(t2 - t1).toFixed(1),
      build_graph_ms: +(t3 - t2).toFixed(1),
      total_ms: +(t3 - t0).toFixed(1),
      undirected_projection_ms: +(t5 - t4).toFixed(1),
    },
    mem_after_directed_graph_mb: memDirected,
    mem_after_directed_graph_gc_mb: memDirectedGc,
    mem_after_undirected_projection_gc_mb: projection ? gcMem() : null,
    order: graph.order,
    size: graph.size,
    undirected_edges: und ? und.size : null,
  }
  return a
}

// Cold start path: read the topology file, build the graph, answer one query.
export async function coldOneHop(size, id) {
  const a = await open(size, { projection: false })
  return { rows: a.oneHop(id), close: () => {} }
}
