// sigma 4.1.4 + graphology 0.26.0, in three variants that share this file:
//   sigma            plain lines, plain discs (the candidate of ADR 0009)
//   sigma-arrows     the same, and every edge ends in an arrow head
//   sigma-portraits  the same as sigma-arrows, and one node in ten shows a picture
//                    (@sigma/node-image 4.0.3, as the explorer sets it up)
//   sigma-portraits-128  the same as sigma-portraits, and the atlas stores a picture at 128 px
//                    at most, not at 512 px
// API taken from node_modules/sigma/dist/declarations and https://www.sigmajs.org (v4 docs):
// styles + primitives declaration, custom state flags, camera.setState.
import Graph from 'graphology';
import Sigma from 'sigma';
import type { PrimitivesDeclaration } from 'sigma/primitives';
import { extremityArrow, layerFill, pathLine, sdfCircle } from 'sigma/rendering';
import { ACTIVE_EDGE, BACKGROUND, DIM_EDGE, DIM_NODE, EDGE_COLORS, KIND_COLORS, type GraphData } from '../gen';
import type { Adapter, ContentReport, MountOptions } from '../harness';

/** One node in this many shows a picture: the nodes whose index is a multiple of it. */
export const PORTRAIT_EVERY = 10;
const PORTRAIT_TIMEOUT_MS = 180_000;

/** What the portrait variant needs; loaded before the timed part of the page. */
export interface Portraits {
  /** File names that the benchmark server offers under `portraits/`. */
  files: string[];
  kit: typeof import('@sigma/node-image');
}

export interface SigmaVariant {
  arrows?: boolean;
  portraits?: Portraits;
  /** The longest side of a picture in the atlas, in px. The image package takes 512 by default. */
  pictureMaxPx?: number;
  /**
   * The work-around of the explorer (`keepPickingApart`): a spare texture unit is made active
   * before each frame, so the picking texture never lands on a unit that the image layer reads.
   */
  pickingApart?: boolean;
}

/** Loads the image package and the list of pictures. Only the portrait page calls it. */
export async function loadPortraits(): Promise<Portraits> {
  const [kit, response] = await Promise.all([import('@sigma/node-image'), fetch('portraits/index.json')]);
  if (!response.ok) throw new Error(`portraits/index.json: HTTP ${response.status}`);
  const files = (await response.json()) as string[];
  if (files.length === 0) throw new Error('the benchmark server offers no picture');
  return { files, kit };
}

export function makeSigmaAdapter(variant: SigmaVariant = {}): Adapter {
  const { arrows = false, portraits, pictureMaxPx, pickingApart = false } = variant;
  let renderer: any;
  let graph: Graph;
  let data: GraphData;
  let pxPerUnitAtRatio1 = 1;
  let prevNodes: string[] = [];
  let prevEdges: string[] = [];
  let content: Promise<ContentReport> | undefined;

  const adapter: Adapter = {
    name: portraits ? (pictureMaxPx ? `sigma-portraits-${pictureMaxPx}` : 'sigma-portraits') : arrows ? 'sigma-arrows' : 'sigma',
    notes: {
      renderer: 'WebGL2 (sigma has no other renderer)',
      labels: 'built in, GPU SDF text, density grid LOD (labelDensity 1 and labelGridCellSize 100: defaults; labelRenderedSizeThreshold = shared label rule, default 6)',
      sizes: 'itemSizesReference "positions" + linear zoomToSizeRatioFunction, so sizes are world units like the other candidates',
      edgePaths: 'only pathLine registered (sigma performance guide: unused paths cost vertices)',
      edgeHeads: arrows
        ? 'extremityArrow() with its defaults (5 edge widths long, 4 wide) and defaultHead "arrow": every edge has a head at its target'
        : 'none',
      portraits: portraits
        ? `layerImage({ padding: 0.1 }) over layerFill(), the layers of the explorer; a node whose index is a multiple of ${PORTRAIT_EVERY} has a picture, each under its own address, so sigma loads and stores each one; TextureManager: a picture takes at most ${pictureMaxPx ?? 512} px${pictureMaxPx ? '' : ' (default)'} in an atlas texture of at most 4096 px, new atlas at most every 500 ms (defaults)`
        : 'none',
      pickingApart,
      highlight: 'custom node/edge state isActive + graph state hasActiveSubgraph, conditional style rules (the pattern in the v4 hover guide); only changed elements get setNodesState/setEdgesState',
      camera: 'camera.setState({x, y, ratio}) every frame',
    },

    mount(container: HTMLElement, d: GraphData, opts: MountOptions) {
      data = d;
      graph = new Graph({ type: 'directed', multi: false, allowSelfLoops: false });
      const wanted: string[] = [];
      for (const n of d.nodes) {
        const attributes: Record<string, unknown> = { x: n.x, y: n.y, size: n.size, label: n.label, color: KIND_COLORS[n.kind], kind: n.kind };
        if (portraits) {
          // The explorer gives a node without a portrait the empty string.
          attributes.image = '';
          if (n.index % PORTRAIT_EVERY === 0) {
            const file = portraits.files[(n.index / PORTRAIT_EVERY) % portraits.files.length];
            attributes.image = `portraits/${file}?n=${n.index}`;
            wanted.push(attributes.image as string);
          }
        }
        graph.addNode(n.id, attributes);
      }
      for (const e of d.edges) {
        graph.addDirectedEdgeWithKey(e.id, d.nodes[e.source].id, d.nodes[e.target].id, {
          size: opts.edgeWidth,
          color: EDGE_COLORS[e.typeIndex],
          etype: e.type,
        });
      }

      // The plain variant declares what it declared in the first run: one path, nothing for nodes.
      const primitives: PrimitivesDeclaration = {
        edges: arrows ? { paths: [pathLine()], extremities: [extremityArrow()], defaultHead: 'arrow' } : { paths: [pathLine()] },
      };
      let textures: InstanceType<Portraits['kit']['TextureManager']> | undefined;
      if (portraits) {
        textures = new portraits.kit.TextureManager(pictureMaxPx ? { size: { mode: 'max', value: pictureMaxPx } } : {});
        primitives.nodes = {
          // The image layer reads the address of the picture from this variable.
          variables: { image: { type: 'string', default: '' } },
          shapes: [sdfCircle()],
          layers: [layerFill(), portraits.kit.layerImage({ padding: 0.1, textureManager: textures })],
        };
        content = watchPortraits(textures, wanted, () => renderer);
      }

      renderer = new Sigma(graph, container, {
        customNodeState: { isActive: false },
        customEdgeState: { isActive: false },
        customGraphState: { hasActiveSubgraph: false },
        primitives,
        settings: {
          renderLabels: opts.labels,
          labelRenderedSizeThreshold: opts.labelMinRadiusPx,
          itemSizesReference: 'positions',
          zoomToSizeRatioFunction: (ratio: number) => ratio,
          stagePadding: 30,
          minEdgeThickness: 1,
        },
        styles: {
          stage: { background: BACKGROUND },
          nodes: [
            {
              x: { attribute: 'x' },
              y: { attribute: 'y' },
              size: { attribute: 'size' },
              color: { attribute: 'color' },
              label: { attribute: 'label' },
              labelColor: '#1d2330',
              ...(portraits ? { image: { attribute: 'image' } } : {}),
            },
            {
              when: (_attrs, state, graphState) => graphState.hasActiveSubgraph && !state.isActive,
              then: { color: DIM_NODE, label: '' },
            },
            {
              whenState: 'isActive',
              then: { depth: 'topNodes', labelVisibility: 'visible' },
            },
          ],
          edges: [
            {
              size: { attribute: 'size' },
              color: { attribute: 'color' },
            },
            {
              when: (_attrs, state, graphState) => graphState.hasActiveSubgraph && !state.isActive,
              then: { color: DIM_EDGE },
            },
            {
              whenState: 'isActive',
              then: { depth: 'topEdges', color: ACTIVE_EDGE },
            },
          ],
        },
      });

      if (pickingApart) {
        const gl = container.querySelector('canvas')?.getContext('webgl2');
        if (gl) {
          const spare = gl.TEXTURE0 + gl.getParameter(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS) - 1;
          renderer.on('beforeRender', () => gl.activeTexture(spare));
        }
      }

      const a = renderer.graphToViewport({ x: 0, y: 0 });
      const b = renderer.graphToViewport({ x: 1, y: 0 });
      pxPerUnitAtRatio1 = Math.hypot(b.x - a.x, b.y - a.y);
      (window as any).__sigma = renderer;
    },

    setCamera(cx, cy, scale) {
      const f = renderer.graphToFramedGraph({ x: cx, y: cy });
      renderer.getCamera().setState({ x: f.x, y: f.y, ratio: pxPerUnitAtRatio1 / scale });
    },

    highlight(index) {
      if (prevNodes.length) renderer.setNodesState(prevNodes, { isActive: false });
      if (prevEdges.length) renderer.setEdgesState(prevEdges, { isActive: false });
      if (index === null) {
        prevNodes = [];
        prevEdges = [];
        renderer.setGraphState({ hasActiveSubgraph: false });
        return;
      }
      const id = data.nodes[index].id;
      prevNodes = [id, ...graph.neighbors(id)];
      prevEdges = graph.edges(id);
      renderer.setNodesState(prevNodes, { isActive: true });
      renderer.setEdgesState(prevEdges, { isActive: true });
      renderer.setGraphState({ hasActiveSubgraph: true });
    },

    labelCount() {
      return renderer.getNodeDisplayedLabels().size;
    },
  };

  if (portraits) adapter.contentDrawn = () => content as Promise<ContentReport>;
  return adapter;
}

/**
 * Resolves at the end of the first frame that sigma renders after the atlas holds every wanted
 * picture. The image layer listens to the same event after this function does, and it renders
 * in its listener: that render is the frame with all the pictures.
 */
function watchPortraits(
  textures: InstanceType<Portraits['kit']['TextureManager']>,
  wanted: string[],
  renderer: () => any,
): Promise<ContentReport> {
  const NEW_TEXTURE = 'newTexture'; // TextureManager.NEW_TEXTURE_EVENT
  let atlasUpdates = 0;
  let done = false;
  const report = (): ContentReport => {
    const atlas = textures.getAtlas();
    // Not in the declared API: the state of each address (loading, ready, error).
    const states = ((textures as any).imageStates ?? {}) as Record<string, { status: string }>;
    let drawn = 0;
    let failed = 0;
    for (const source of wanted) {
      if (typeof atlas[source]?.textureIndex === 'number') drawn++;
      else if (states[source]?.status === 'error') failed++;
    }
    const sizes = textures.getTextures().map((t) => ({ width: t.width, height: t.height }));
    return {
      wanted: wanted.length,
      drawn,
      failed,
      atlasUpdates,
      atlasTextures: sizes,
      atlasMB: sizes.reduce((sum, t) => sum + t.width * t.height * 4, 0) / 1048576,
      at: performance.now(),
    };
  };
  return new Promise((resolve, reject) => {
    const state = () => {
      const r = report();
      return `${r.drawn} of ${r.wanted} pictures in the atlas, ${r.failed} failed, ${r.atlasTextures.length} atlas textures`;
    };
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      reject(new Error(`pictures not drawn after ${PORTRAIT_TIMEOUT_MS} ms: ${state()}`));
    }, PORTRAIT_TIMEOUT_MS);
    // An error in an atlas update leaves the image package waiting for ever: no later update
    // comes. The run ends here, with the error, and does not wait for the timeout.
    window.addEventListener('error', (event) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(new Error(`${event.message} (${state()})`));
    });
    // The class extends the EventEmitter of the `events` package, which ships no types here.
    (textures as unknown as { on(event: string, listener: () => void): void }).on(NEW_TEXTURE, () => {
      atlasUpdates++;
      if (done) return;
      const r = report();
      if (r.drawn + r.failed < r.wanted) return;
      done = true;
      clearTimeout(timer);
      if (r.failed > 0) {
        reject(new Error(`${r.failed} of ${r.wanted} pictures failed to load`));
        return;
      }
      renderer().once('afterRender', () => resolve(report()));
    });
  });
}

export const adapter: Adapter = makeSigmaAdapter();
