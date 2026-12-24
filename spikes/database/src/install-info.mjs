// Install footprint and platform coverage, read from the installed packages (no guessing).
import { readFileSync, readdirSync, statSync, realpathSync, existsSync, lstatSync } from 'node:fs'
import path from 'node:path'
import { ROOT } from './lib/config.mjs'
import { writeOut } from './lib/bench.mjs'

const nm = path.join(ROOT, 'node_modules')
const mb = (b) => +(b / 1048576).toFixed(2)
function walk(dir, fn) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f)
    const st = lstatSync(p)
    if (st.isSymbolicLink()) continue
    if (st.isDirectory()) {
      if (f === 'node_modules') continue // dependencies are counted through the closure, not twice
      walk(p, fn)
    } else fn(p, st.size)
  }
}
const dirSize = (dir) => {
  let total = 0
  walk(dir, (_, s) => (total += s))
  return total
}
// transitive dependency closure as resolved by pnpm (dependencies are siblings of the package's real path)
function closure(pkg) {
  const seen = new Map()
  const visit = (dir) => {
    const real = realpathSync(dir)
    if (seen.has(real)) return
    const json = JSON.parse(readFileSync(path.join(real, 'package.json'), 'utf8'))
    seen.set(real, { name: json.name, version: json.version, bytes: dirSize(real) })
    const scopeUp = json.name.startsWith('@') ? path.join(real, '..', '..') : path.join(real, '..')
    for (const dep of Object.keys({ ...json.dependencies, ...json.optionalDependencies })) {
      const d = path.join(scopeUp, dep)
      if (existsSync(d)) visit(d)
    }
  }
  visit(path.join(nm, pkg))
  return [...seen.values()]
}
const binaries = (pkg) => {
  const out = []
  walk(realpathSync(path.join(nm, pkg)), (p, s) => {
    if (/\.(node|wasm|dylib|so|dll)$/.test(p)) out.push({ file: path.relative(realpathSync(path.join(nm, pkg)), p), mb: mb(s) })
  })
  return out
}
const pkgJson = (pkg) => JSON.parse(readFileSync(path.join(nm, pkg, 'package.json'), 'utf8'))
const describe = (pkg) => {
  const c = closure(pkg)
  const j = pkgJson(pkg)
  return {
    package: `${j.name}@${j.version}`,
    install_script: j.scripts?.install || j.scripts?.postinstall || null,
    own_size_mb: mb(c[0].bytes),
    with_dependencies_mb: mb(c.reduce((s, x) => s + x.bytes, 0)),
    dependency_count: c.length - 1,
    largest_parts: c.sort((a, b) => b.bytes - a.bytes).slice(0, 4).map((x) => `${x.name}@${x.version}: ${mb(x.bytes)} MB`),
  }
}

const out = { measured_on: `${process.platform}-${process.arch}`, node: process.version, candidates: {} }

// --- PGlite
{
  const d = describe('@electric-sql/pglite')
  const ext = ['@electric-sql/pglite-pgvector', '@electric-sql/pglite-age', '@electric-sql/pglite-pg_textsearch'].map(describe)
  out.candidates.pglite = {
    ...d,
    kind: 'WebAssembly (wasm32), no native code: one build runs on every OS and CPU that Node supports',
    binaries: binaries('@electric-sql/pglite'),
    prebuilt: { 'darwin-arm64': 'yes (WASM)', 'darwin-x64': 'yes (WASM)', 'win32-x64': 'yes (WASM)', 'linux-x64': 'yes (WASM)', 'linux-arm64': 'yes (WASM)' },
    download_at_install: 'no (npm tarball only)',
    download_at_run_time: 'no',
    bundled_contrib_extensions: readdirSync(path.join(nm, '@electric-sql/pglite/dist')).filter((f) => f.endsWith('.tar.gz')).map((f) => f.replace('.tar.gz', '')),
    optional_extension_packages_probed: ext.map((e) => ({ package: e.package, size_mb: e.own_size_mb })),
  }
}
// --- lbug (pinned)
{
  const real = realpathSync(path.join(nm, 'lbug'))
  const prebuilt = readdirSync(path.join(real, 'prebuilt'))
  const has = (p) => (prebuilt.includes(`lbugjs-${p}.node`) ? 'yes' : 'NO: install.js falls back to a source build (cmake + C++ toolchain)')
  out.candidates.lbug = {
    ...describe('lbug'),
    kind: 'native Node addon (N-API .node)',
    binaries: binaries('lbug').filter((b) => !b.file.startsWith('lbug-source')),
    prebuilt_files_in_tarball: prebuilt,
    prebuilt: { 'darwin-arm64': has('darwin-arm64'), 'darwin-x64': has('darwin-x64'), 'win32-x64': has('win32-x64'), 'linux-x64': has('linux-x64'), 'linux-arm64': has('linux-arm64') },
    size_breakdown_mb: {
      test_datasets_shipped_in_tarball: mb(dirSize(path.join(real, 'lbug-source', 'dataset'))),
      source_tree_total: mb(dirSize(path.join(real, 'lbug-source'))),
      prebuilt_binaries_all_platforms: mb(dirSize(path.join(real, 'prebuilt'))),
    },
    download_at_install: 'no network, but the install script must be allowed to run (pnpm blocks it by default: --allow-build=lbug); it copies the prebuilt binary into place',
    download_at_run_time: 'INSTALL fts / vector / algo download native libraries from http://extension.ladybugdb.com/v0.14.0/<platform>/ (plain HTTP); that path returns 404 today',
  }
}
// --- @ladybugdb/core (current package name)
{
  const j = pkgJson('@ladybugdb/core')
  const opt = Object.keys(j.optionalDependencies || {})
  const has = (p) => (opt.includes(`@ladybugdb/core-${p}`) ? 'yes' : 'NO')
  out.candidates['ladybug-core'] = {
    ...describe('@ladybugdb/core'),
    kind: 'native Node addon (N-API .node), one optional package per platform',
    binaries: binaries('@ladybugdb/core'),
    optional_platform_packages: opt,
    prebuilt: { 'darwin-arm64': has('darwin-arm64'), 'darwin-x64': has('darwin-x64'), 'win32-x64': has('win32-x64'), 'linux-x64': has('linux-x64'), 'linux-arm64': has('linux-arm64') },
    download_at_install: 'no network beyond npm, but the install script must be allowed to run (--allow-build=@ladybugdb/core)',
    download_at_run_time: 'INSTALL fts downloads a native library from https://extension.ladybugdb.com/ into ~/.lbdb/extension/ (this spike redirects it into db/ladybug-core-home)',
    downloaded_extensions: (() => {
      const dir = path.join(ROOT, 'db', 'ladybug-core-home')
      const files = []
      if (existsSync(dir)) walk(dir, (p, s) => files.push({ file: path.relative(dir, p), mb: mb(s) }))
      return files
    })(),
  }
}
// --- node:sqlite
out.candidates.sqlite = {
  package: `node:sqlite (built into Node ${process.version})`,
  install_script: null,
  own_size_mb: 0,
  with_dependencies_mb: 0,
  kind: 'compiled into the Node binary',
  prebuilt: { 'darwin-arm64': 'yes', 'darwin-x64': 'yes', 'win32-x64': 'yes', 'linux-x64': 'yes', 'linux-arm64': 'yes' },
  download_at_install: 'no',
  download_at_run_time: 'no',
  note: 'available without a flag from Node 22.13; prints an ExperimentalWarning in Node 22',
}
// --- graphology
out.candidates.graphology = {
  ...describe('graphology'),
  shortest_path_package: describe('graphology-shortest-path'),
  kind: 'pure JavaScript (also runs in the browser)',
  prebuilt: { 'darwin-arm64': 'yes (JS)', 'darwin-x64': 'yes (JS)', 'win32-x64': 'yes (JS)', 'linux-x64': 'yes (JS)', 'linux-arm64': 'yes (JS)' },
  download_at_install: 'no',
  download_at_run_time: 'no',
}
writeOut('install', out)
for (const [k, v] of Object.entries(out.candidates)) console.log(k.padEnd(13), v.package, '| own', v.own_size_mb, 'MB | with deps', v.with_dependencies_mb, 'MB |', v.kind)
