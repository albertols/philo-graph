import { defineConfig } from 'astro/config'
import node from '@astrojs/node'
import react from '@astrojs/react'

export default defineConfig({
  // Default output is 'static': every page is prerendered unless it says `export const prerender = false`.
  // The adapter adds a Node server for those pages; it also serves the prerendered files.
  adapter: node({ mode: 'standalone' }),
  integrations: [react()],
  // URLs as specified: /en/explore and /en/thinkers/kant, without a trailing slash.
  trailingSlash: 'never',
  build: { format: 'file' },
  i18n: {
    locales: ['en', 'es', 'fr'],
    defaultLocale: 'en',
    routing: { prefixDefaultLocale: true },
  },
})
