// The stand-in canvas and the explorer view must be the same code in both candidates,
// or the comparison would measure my components instead of the frameworks.
//
//   node check-identical.mjs      (exit code 1 if a pair differs)
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
let differs = false
for (const file of ['GraphCanvas.tsx', 'ExplorerView.tsx']) {
  const a = readFileSync(resolve(root, 'tanstack-start/src/components', file), 'utf8')
  const b = readFileSync(resolve(root, 'astro/src/components', file), 'utf8')
  console.log(`${file}: ${a === b ? 'identical' : 'DIFFERENT'}`)
  if (a !== b) differs = true
}
process.exit(differs ? 1 : 0)
