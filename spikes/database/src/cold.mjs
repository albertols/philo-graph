// Child process for the cold start measurement.
// usage: node src/cold.mjs <candidate> <size> <nodeId> [--no-close]
// Prints the time from process start (performance.timeOrigin) to the first answered query.
const [candidate, size, id, flag] = process.argv.slice(2)
if (candidate === 'node-baseline') {
  console.log('COLD ' + JSON.stringify({ ms: performance.now(), rows: 0 }))
  process.exit(0)
}
const mod = await import(`./candidates/${candidate}.mjs`)
const { rows, close } = await mod.coldOneHop(size, id)
const ms = performance.now()
console.log('COLD ' + JSON.stringify({ ms: +ms.toFixed(1), rows: rows.length, rss_mb: +(process.memoryUsage().rss / 1048576).toFixed(1) }))
if (flag === '--no-close') process.exit(0) // simulates a killed process: no clean shutdown
await close()
