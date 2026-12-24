import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const SIZES = {
  small: { nodes: 3000, edges: 10000 },
  large: { nodes: 30000, edges: 100000 },
}
export const dataDir = (size) => path.join(ROOT, 'data', size)
export const dbDir = (candidate, size) => path.join(ROOT, 'db', `${candidate}-${size}`)
export const outDir = path.join(ROOT, 'out')
export const MAX_DEPTH = 6
