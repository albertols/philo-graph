// Library weight: sizes of the minimal production builds in dist-min/<name>/ (scripts/build.mjs).
// Writes raw/bundle-sizes.json and prints a table. "gzip" is zlib level 9, "brotli" quality 11.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAMES = ['baseline', 'sigma', 'cytoscape', 'reagraph', 'cosmos', '3d-force-graph'];

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else out.push(full);
  }
  return out;
}

const result = {};
for (const name of NAMES) {
  const dir = path.join(ROOT, 'dist-min', name);
  const files = [];
  for (const file of await walk(dir)) {
    const buf = await readFile(file);
    const ext = path.extname(file).slice(1);
    files.push({
      file: path.relative(dir, file),
      type: ext,
      bytes: buf.length,
      gzipBytes: gzipSync(buf, { level: 9 }).length,
      brotliBytes: brotliCompressSync(buf, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length,
    });
  }
  const sum = (types, key) => files.filter((f) => types.includes(f.type)).reduce((a, f) => a + f[key], 0);
  result[name] = {
    jsMinifiedBytes: sum(['js'], 'bytes'),
    jsGzipBytes: sum(['js'], 'gzipBytes'),
    jsBrotliBytes: sum(['js'], 'brotliBytes'),
    cssGzipBytes: sum(['css'], 'gzipBytes'),
    htmlGzipBytes: sum(['html'], 'gzipBytes'),
    // Fonts and other binary assets: already compressed, counted raw.
    otherAssetBytes: files.filter((f) => !['js', 'css', 'html'].includes(f.type)).reduce((a, f) => a + f.bytes, 0),
    files,
  };
}
for (const name of NAMES) {
  const r = result[name];
  r.jsGzipBytesMinusBaseline = r.jsGzipBytes - result.baseline.jsGzipBytes;
  r.jsMinifiedBytesMinusBaseline = r.jsMinifiedBytes - result.baseline.jsMinifiedBytes;
}

await mkdir(path.join(ROOT, 'raw'), { recursive: true });
await writeFile(path.join(ROOT, 'raw', 'bundle-sizes.json'), `${JSON.stringify(result, null, 1)}\n`);

const kb = (b) => (b / 1024).toFixed(1).padStart(9);
console.log(`${'build'.padEnd(16)}${'min kB'.padStart(9)}${'gzip kB'.padStart(9)}${'brotli kB'.padStart(10)}${'gzip - baseline'.padStart(17)}${'other assets kB'.padStart(17)}`);
for (const name of NAMES) {
  const r = result[name];
  console.log(`${name.padEnd(16)}${kb(r.jsMinifiedBytes)}${kb(r.jsGzipBytes)}${kb(r.jsBrotliBytes).padStart(10)}${kb(r.jsGzipBytesMinusBaseline).padStart(17)}${kb(r.otherAssetBytes).padStart(17)}`);
}
