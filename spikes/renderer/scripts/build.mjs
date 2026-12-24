// Builds (1) the benchmark pages into dist/ and (2) one minimal page per library into
// dist-min/<name>/, all with `vite build` defaults (production mode, minified).
import { rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MIN_BUILDS = ['baseline', 'sigma', 'cytoscape', 'reagraph', 'cosmos', '3d-force-graph'];

await build({ root: ROOT, logLevel: 'warn' });
console.log('built dist/');

await rm(path.join(ROOT, 'dist-min'), { recursive: true, force: true });
for (const name of MIN_BUILDS) {
  await build({
    root: path.join(ROOT, 'min', name),
    configFile: false,
    base: './',
    logLevel: 'warn',
    build: {
      outDir: path.join(ROOT, 'dist-min', name),
      emptyOutDir: true,
      target: 'es2022',
      chunkSizeWarningLimit: 5000,
    },
  });
  console.log(`built dist-min/${name}/`);
}
