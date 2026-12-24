import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { nitro } from 'nitro/vite'
import viteReact from '@vitejs/plugin-react'
import { LANGS, fetchEntityList } from '../shared/src/index.ts'

const API_BASE = process.env.VITE_API_BASE ?? 'http://127.0.0.1:4300'

/** Every entity page in every language. The API must be running when `vite build` runs. */
async function entityPagePaths(): Promise<string[]> {
  const entities = await fetchEntityList(API_BASE, 'en')
  return LANGS.flatMap((lang) => entities.map((e) => `/${lang}/${e.type}s/${e.slug}`))
}

/**
 * Who prerenders the entity pages. Both write the same HTML files into `.output/public`.
 *  - 'nitro' (default): Nitro prerenders before it builds the server, so the Node server knows the
 *    files and serves them as static assets.
 *  - 'start': TanStack Start's own `prerender` option, the one its docs describe. It runs after
 *    the server is built, so the Node server does not know the files and renders those pages again
 *    on every request (measured with `measure/prerender-check.mjs`). Fine behind a static host.
 * Only the explorer is left to the server on purpose: its HTML depends on the query string.
 */
const prerenderWith = process.env.PRERENDER_WITH === 'start' ? 'start' : 'nitro'

export default defineConfig(async ({ command }) => {
  const pages = command === 'build' ? await entityPagePaths() : []
  return {
    plugins: [
      tanstackStart(
        prerenderWith === 'start'
          ? {
              prerender: { enabled: true, autoStaticPathsDiscovery: false, crawlLinks: false, failOnError: true },
              pages: pages.map((path) => ({ path, prerender: { enabled: true } })),
            }
          : {},
      ),
      // Nitro turns the build into a Node server: `node .output/server/index.mjs`.
      nitro(prerenderWith === 'nitro' ? { prerender: { routes: pages, crawlLinks: false, failOnError: true } } : {}),
      // The React plugin must come after the Start plugin.
      viteReact(),
    ],
  }
})
