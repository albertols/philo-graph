// usage: node src/seed.mjs <candidate> <small|large>
// Builds the candidate's on-disk database from data/<size>/ and prints one JSON line with the timings.
import { pathSize, mb, memMB } from './lib/bench.mjs'

const [candidate, size = 'small'] = process.argv.slice(2)
const mod = await import(`./candidates/${candidate}.mjs`)
const r = await mod.seed(size)
const out = {
  candidate,
  size,
  ...r,
  disk_mb: mb(r.disk_bytes_measured_before_extras ?? pathSize(r.path)),
  mem_after_seed_mb: memMB(),
}
console.log('RESULT ' + JSON.stringify(out))
