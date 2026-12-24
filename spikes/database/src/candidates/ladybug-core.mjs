// Candidate 2b, added by the spike: the same engine under its current package name, @ladybugdb/core@0.24.0.
// lbug@0.14.3 is the last release under the old name and its extension downloads return HTTP 404.
import { make } from './ladybug-common.mjs'
export const { name, seed, open, home, coldOneHop, connect, loadFts } = make({ moduleName: '@ladybugdb/core', name: 'ladybug-core' })
