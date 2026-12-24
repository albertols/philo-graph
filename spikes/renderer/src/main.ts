// Benchmark page entry: ?lib=<candidate>&n=<nodes>&e=<edges>&labels=1|0
// Each adapter is a separate chunk, so a page only downloads the candidate it measures.
import { startBench, type Adapter } from './harness';

const lib = new URLSearchParams(location.search).get('lib') ?? 'baseline';

async function pick(): Promise<Adapter | null> {
  switch (lib) {
    case 'sigma':
      return (await import('./adapters/sigma')).adapter;
    case 'cytoscape-canvas':
      return (await import('./adapters/cytoscape')).makeCytoscapeAdapter(false);
    case 'cytoscape-webgl':
      return (await import('./adapters/cytoscape')).makeCytoscapeAdapter(true);
    case 'reagraph':
      return (await import('./adapters/reagraph')).adapter;
    case 'cosmos':
      return (await import('./adapters/cosmos')).adapter;
    case '3d-force-graph':
      return (await import('./adapters/force3d')).makeForce3dAdapter(false);
    case '3d-force-graph-instanced':
      return (await import('./adapters/force3d')).makeForce3dAdapter(true);
    case 'baseline':
      return null; // data only: used for the heap baseline
    default:
      throw new Error(`unknown lib "${lib}"`);
  }
}

pick().then(
  (adapter) => startBench(adapter),
  (err) => {
    (window as any).__benchError = String(err?.stack ?? err);
    console.error(err);
  },
);
