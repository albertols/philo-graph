// Prints the number tables of RESULTS.md and MARKS.md from results.json, so that no number is typed by hand.
//
//   node bench/report.mjs           print the tables
//   node bench/report.mjs --write   replace the block between the "numbers" markers in both files
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = JSON.parse(await readFile(path.join(ROOT, 'results.json'), 'utf8'));
const { candidates, bundleSizes, datasets } = results;

const ORDER = ['sigma', 'cosmos', 'cytoscape-canvas', 'cytoscape-webgl', 'reagraph'];
const ORDER_3D = ['3d-force-graph', '3d-force-graph-instanced'];
const BUNDLE_OF = {
  sigma: 'sigma',
  cosmos: 'cosmos',
  'cytoscape-canvas': 'cytoscape',
  'cytoscape-webgl': 'cytoscape',
  reagraph: 'reagraph',
  '3d-force-graph': '3d-force-graph',
  '3d-force-graph-instanced': '3d-force-graph',
};

const fmt = (v, digits = 1) => {
  if (v === undefined || v === null || Number.isNaN(v)) return 'none';
  if (Math.abs(v) >= 100) return Math.round(v).toLocaleString('en-US');
  return v.toFixed(digits).replace(/\.0+$/, '');
};
const med = (cell, ...keys) => {
  let value = cell;
  for (const key of keys) value = value?.[key];
  return value?.median;
};
const cell = (id, size, pass) => candidates[id]?.[size]?.[pass];
const baselineHeap = (size) => med(cell('baseline', size, 'labels'), 'heapAfterLoadMB') ?? 0;
const runs = (c) => (c ? `${c.runsOk}/${c.runsOk + c.runsFailed}` : 'not run');

function table2d(size) {
  const rows = [
    ['Runs that finished', (id) => runs(cell(id, size, 'labels'))],
    ['Generating the data, ms (speed of the machine)', (id) => `${fmt(genMedian(cell(id, size, 'labels')))} / ${fmt(genMedian(cell(id, size, 'nolabels')))}`],
    ['First frame, ms', (id) => fmt(med(cell(id, size, 'labels'), 'firstFrameMs'))],
    [
      'Heap above the data alone, MB',
      (id) => {
        const heap = med(cell(id, size, 'labels'), 'heapAfterLoadMB');
        return heap === undefined ? 'none' : fmt(heap - baselineHeap(size));
      },
    ],
    ['Camera move, frame time p50/p95, ms', (id) => pair(cell(id, size, 'labels'), 'camera')],
    ['Camera move, main thread busy, %', (id) => fmt(med(cell(id, size, 'labels'), 'camera', 'mainThreadBusyPct'))],
    ['Hover highlight, frame time p50/p95, ms', (id) => pair(cell(id, size, 'labels'), 'hover')],
    ['Hover highlight, script cost p95, ms', (id) => fmt(med(cell(id, size, 'labels'), 'hover', 'updateCostP95Ms'), 2)],
    ['Labels off: camera p95, ms', (id) => fmt(med(cell(id, size, 'nolabels'), 'camera', 'frameP95Ms'))],
    ['Labels off: hover p95, ms', (id) => fmt(med(cell(id, size, 'nolabels'), 'hover', 'frameP95Ms'))],
    [
      'Labels on screen, fit view / 4x',
      (id) => `${fmt(med(cell(id, size, 'labels'), 'labelsAtFit'))} / ${fmt(med(cell(id, size, 'labels'), 'labelsAtZoom4x'))}`,
    ],
  ];
  const ids = ORDER.filter((id) => candidates[id]);
  const lines = [`| Measure | ${ids.join(' | ')} |`, `| :-- | ${ids.map(() => '--:').join(' | ')} |`];
  for (const [label, value] of rows) lines.push(`| ${label} | ${ids.map(value).join(' | ')} |`);
  return lines.join('\n');
}

// sigma against itself, in one session: arrow heads, then portraits at two picture sizes.
const ORDER_MARKS = [
  ['sigma-plain', 'plain'],
  ['sigma-arrows', 'arrow heads'],
  ['sigma-portraits', 'and portraits, 512 px'],
  ['sigma-portraits-128', 'and portraits, 128 px'],
];

function tableMarks(size) {
  const c = (id) => cell(id, size, 'labels');
  const rows = [
    ['Runs that finished', (id) => runs(c(id))],
    ['First frame, ms', (id) => fmt(med(c(id), 'firstFrameMs'))],
    ['All portraits drawn, ms', (id) => fmt(med(c(id), 'contentDrawnMs'))],
    ['Longest frame until then, ms', (id) => fmt(med(c(id), 'longestFrameUntilContentMs'))],
    ['Heap above the data alone, MB', (id) => (c(id)?.runsOk ? fmt(med(c(id), 'heapAfterLoadMB') - baselineHeap(size)) : 'none')],
    ['Picture textures, MB', (id) => fmt(med(c(id), 'atlasMB'))],
    ['Camera move, frame time p50/p95, ms', (id) => pair(c(id), 'camera')],
    ['Hover highlight, frame time p50/p95, ms', (id) => pair(c(id), 'hover')],
  ];
  const lines = [`| Measure | ${ORDER_MARKS.map(([, name]) => name).join(' | ')} |`, `| :-- | ${ORDER_MARKS.map(() => '--:').join(' | ')} |`];
  for (const [label, value] of rows) lines.push(`| ${label} | ${ORDER_MARKS.map(([id]) => value(id)).join(' | ')} |`);
  return lines.join('\n');
}

function genMedian(c) {
  const values = [...(c?.genMs ?? [])].sort((a, b) => a - b);
  return values.length > 0 ? values[Math.floor(values.length / 2)] : undefined;
}

function pair(c, phase) {
  const p50 = med(c, phase, 'frameP50Ms');
  const p95 = med(c, phase, 'frameP95Ms');
  return p50 === undefined ? 'none' : `${fmt(p50)}/${fmt(p95)}`;
}

function table3d() {
  const ids = ORDER_3D.filter((id) => candidates[id]);
  const lines = [`| Measure | ${ids.join(' | ')} |`, `| :-- | ${ids.map(() => '--:').join(' | ')} |`];
  const c = (id) => cell(id, 'small', 'labels');
  lines.push(`| First frame, ms | ${ids.map((id) => fmt(med(c(id), 'firstFrameMs'))).join(' | ')} |`);
  lines.push(`| Heap above the data alone, MB | ${ids.map((id) => fmt(med(c(id), 'heapAfterLoadMB') - baselineHeap('small'))).join(' | ')} |`);
  lines.push(`| Camera move, frame time p50/p95, ms | ${ids.map((id) => pair(c(id), 'camera')).join(' | ')} |`);
  return lines.join('\n');
}

function tableSizes() {
  const seen = new Set();
  const lines = ['| Library | Minified, kB | Gzip, kB |', '| :-- | --: | --: |'];
  for (const id of [...ORDER, ...ORDER_3D]) {
    const key = BUNDLE_OF[id];
    const size = bundleSizes[key];
    if (!size || seen.has(key)) continue;
    seen.add(key);
    lines.push(`| ${key} | ${fmt(size.jsMinifiedBytesMinusBaseline / 1000)} | ${fmt(size.jsGzipBytesMinusBaseline / 1000)} |`);
  }
  return lines.join('\n');
}

const isMark = (id) => ORDER_MARKS.some(([mark]) => mark === id);

function failures(wanted) {
  const lines = [];
  for (const [id, sizes] of Object.entries(candidates)) {
    if (!wanted(id)) continue;
    for (const size of ['small', 'large']) {
      for (const pass of ['labels', 'nolabels']) {
        const c = sizes?.[size]?.[pass];
        if (!c || c.runsFailed === 0) continue;
        const reason = String(c.errors?.[0]?.message ?? c.errors?.[0] ?? 'no message').trim().split('\n')[0].slice(0, 160);
        lines.push(`- ${id}, ${datasets[size].nodes.toLocaleString('en-US')} nodes, labels ${pass === 'labels' ? 'on' : 'off'}: ${c.runsFailed} of ${c.runsOk + c.runsFailed} runs failed. First error: \`${reason}\``);
      }
    }
  }
  return lines.length > 0 ? lines.join('\n') : '- No run failed.';
}

const n = (size) => `${datasets[size].nodes.toLocaleString('en-US')} nodes, ${datasets[size].edges.toLocaleString('en-US')} edges`;
const out = [
  `### ${n('large')}`,
  '',
  'Medians over the runs that finished: 5 runs with labels, 3 without. The display caps a frame at 16.7 ms.',
  'The second row is the time to generate the data, with labels on / off: it is the same code in every column, so a higher value means a slower machine during that run.',
  '',
  table2d('large'),
  '',
  `### ${n('small')}`,
  '',
  table2d('small'),
  '',
  `### 3D candidates, ${n('small')}`,
  '',
  table3d(),
  '',
  '### Weight of each library',
  '',
  'One minimal page for each library, built alone, minus the same page without a library.',
  '',
  tableSizes(),
  '',
  '### Runs that failed',
  '',
  failures((id) => !isMark(id)),
].join('\n');

const marks = [
  `### ${n('large')}, 3,000 portraits`,
  '',
  tableMarks('large'),
  '',
  `### ${n('small')}, 300 portraits`,
  '',
  tableMarks('small'),
  '',
  '### Runs that failed',
  '',
  failures(isMark),
].join('\n');

async function writeBlock(name, block) {
  const file = path.join(ROOT, name);
  const text = await readFile(file, 'utf8');
  const start = '<!-- numbers: generated by bench/report.mjs --write -->';
  const end = '<!-- numbers: end -->';
  if (!text.includes(start) || !text.includes(end)) throw new Error(`${name} has no numbers markers`);
  await writeFile(file, `${text.split(start)[0]}${start}\n\n${block}\n\n${end}${text.split(end)[1]}`);
  console.log(`${name} updated`);
}

if (process.argv.includes('--write')) {
  await writeBlock('RESULTS.md', out);
  await writeBlock('MARKS.md', marks);
} else {
  console.log(`${out}\n\n${marks}`);
}
